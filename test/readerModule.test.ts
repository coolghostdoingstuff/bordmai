import assert from 'node:assert/strict'
import { mock, test } from 'node:test'

// Only what the module touches of a page; the worker answers as long as `alive`.
const workers: FakeWorker[] = []
let alive = true
class FakeWorker {
  onmessage: (e: { data: object }) => void = () => {}
  ended = false
  constructor() { workers.push(this); queueMicrotask(() => this.onmessage({ data: { ready: true } })) }
  postMessage({ id }: { id: number }) { if (alive) queueMicrotask(() => this.onmessage({ data: { id, cards: [] } })) }
  terminate() { this.ended = true }
}
let stopped = 0
const track = { stop() { stopped++ }, muted: false }
let camera: () => Promise<unknown> = async () => ({ getTracks: () => [track], getVideoTracks: () => [track] })
Object.assign(globalThis, {
  Worker: FakeWorker,
  document: { hidden: false, createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4000) }) }) }) },
})
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: () => camera() } }, configurable: true })
const { openCardCamera } = await import('../public/card-reader/reader.mjs')

const settle = () => new Promise(setImmediate)
/** The picture of the video moves. */
let moves = true, play = async () => {}
async function open() {
  const said: { kind: string; why?: string }[] = []
  const video = { videoWidth: 1080, videoHeight: 1920, readyState: 4, play, get currentTime() { return moves ? performance.now() : 7 } } as unknown as HTMLVideoElement
  openCardCamera(video, { expected: 2, onState: (s) => said.push(s) })
  await settle()
  return said
}

test('a reading worker that dies without a word: failed after 5 s, and the next opening gets a new one', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  const said = await open()
  assert.equal(said.at(-1)!.kind, 'searching')
  alive = false
  mock.timers.tick(100)
  mock.timers.tick(4900)
  assert.equal(said.at(-1)!.kind, 'searching', 'slow is not dead')
  mock.timers.tick(200)
  assert.deepEqual(said.at(-1), { kind: 'closed', why: 'failed' })
  alive = true
  assert.equal((await open()).at(-1)!.kind, 'searching')
  assert.deepEqual(workers.map((w) => w.ended), [true, false])
  mock.timers.reset()
})

test('each way the camera does not open has its own name', async () => {
  for (const [name, why] of [['NotAllowedError', 'refused'], ['NotFoundError', 'none'], ['NotReadableError', 'ended']]) {
    camera = () => Promise.reject(Object.assign(new Error('no'), { name }))
    assert.deepEqual((await open()).at(-1), { kind: 'closed', why })
  }
})

test('the picture stands still: play again, then the camera once more, then the keys', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let now = 0, played = 0, opened = 0
  const clock = mock.method(performance, 'now', () => now)
  const pass = async (ms: number) => { for (let i = 0; i < ms; i += 50) { now += 50; mock.timers.tick(50); await settle() } }
  play = () => { played++; return Promise.reject(new Error('refused')) }
  camera = async () => { opened++; return { getTracks: () => [track], getVideoTracks: () => [track] } }
  const said = await open()
  await pass(4000)
  assert.deepEqual([played, opened], [1, 1], 'it moves: nothing is done')
  moves = false
  stopped = 0
  await pass(2000)
  assert.deepEqual([played, opened, stopped], [2, 1, 0])
  await pass(1500)
  assert.deepEqual([played, opened, stopped, said.at(-1)!.kind], [3, 2, 1, 'searching'], 'the old one is let go, the screens hear nothing')
  await pass(3500)
  assert.deepEqual(said.at(-1), { kind: 'closed', why: 'failed' })
  assert.deepEqual([opened, stopped], [2, 2])
  moves = true
  play = async () => {}
  clock.mock.restore()
  mock.timers.reset()
})

test('the clock runs but no new picture is told of: opened again once, never closed for it', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let now = 0, opened = 0, left = 0, next: (() => void) | undefined
  // Five pictures are told of after each opening, then none.
  const tell = () => { if (left && next) setTimeout(() => { left--; const f = next; next = undefined; f?.() }, 100) }
  const clock = mock.method(performance, 'now', () => now)
  camera = async () => { opened++; left = 5; setTimeout(tell, 50); return { getTracks: () => [track], getVideoTracks: () => [track] } }
  const said: string[] = []
  const video = { videoWidth: 1080, videoHeight: 1920, readyState: 4, paused: false, play: async () => {}, get currentTime() { return now }, requestVideoFrameCallback: (f: () => void) => { next = f; tell() } } as unknown as HTMLVideoElement
  openCardCamera(video, { expected: 2, onState: (s) => said.push(s.kind) })
  await settle()
  for (let i = 0; i < 1200; i++) { now += 50; mock.timers.tick(50); await settle() }
  assert.equal(opened, 2)
  assert.ok(!said.includes('closed'), 'still open after a minute')
  clock.mock.restore()
  mock.timers.reset()
})
