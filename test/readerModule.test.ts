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
const track = { stop() {}, muted: false }
let camera: () => Promise<unknown> = async () => ({ getTracks: () => [track], getVideoTracks: () => [track] })
Object.assign(globalThis, {
  Worker: FakeWorker,
  document: { hidden: false, createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4000) }) }) }) },
})
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: () => camera() } }, configurable: true })
const { openCardCamera } = await import('../public/card-reader/reader.mjs')

const settle = () => new Promise(setImmediate)
async function open() {
  const said: { kind: string; why?: string }[] = []
  const video = { videoWidth: 1080, videoHeight: 1920, readyState: 4, play: async () => {} } as unknown as HTMLVideoElement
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
