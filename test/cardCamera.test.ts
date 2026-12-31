import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
// @ts-expect-error plain file served to the browser, typed in reader.d.mts
import { Watch } from '../public/card-reader/core.mjs'
import { cardCamera, SLOW } from '../src/cardCamera.ts'
import type { Held } from '../src/cards.ts'
import { pass, type Gate, type Reader, type ReaderState } from '../src/reader.ts'

// Only what the wrapper touches of a page.
const element = (kind?: string) => {
  if (kind === 'video') videos++
  return { append() {}, remove() {}, setAttribute() {}, videoWidth: 1080, videoHeight: 1920, readyState: 4, getContext: () => ({ drawImage() { painted++ } }) }
}
let videos = 0, painted = 0, frames: ((now: number) => void)[] = []
const frame = (now: number) => { const all = frames; frames = []; for (const f of all) f(now) }
Object.assign(globalThis, { requestAnimationFrame: (f: (now: number) => void) => frames.push(f), document: { createElement: element, createElementNS: element, body: element() } })
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: {} }, configurable: true })

const card = (s: string) => ({ rank: s.slice(0, -1), suit: s.slice(-1) })
/** A card in one picture; `second` = what the same mark also looks like. */
const seen = (id: string, x: number, p = 0.98, second?: string) =>
  ({ ...card(id), p, x, y: 0.4, h: 0.06, outline: [[0, 0], [1, 0], [1, 1], [0, 1]], top: [{ ...card(id), p }, ...(second ? [{ ...card(second), p: 1 - p }] : [])] })
const see = (cards: string) => cards.split(' ').filter(Boolean).map((c, i) => seen(c, 0.2 + i * 0.25))

/** The wrapper with the real reading (Watch); camera and nets are played by the test, 10 pictures a second. */
function rig() {
  const opened: boolean[] = [], runs: { say: (s: any) => void; closed: boolean }[] = []
  let watch: any = null, now = 0
  const reader = cardCamera({
    opensItself: true, refused: false, onOpened: (works) => opened.push(works),
    load: async () => ({ openCardCamera: (_: unknown, { onState, ...q }: any) => {
      const run = { say: onState, closed: false }
      watch = new Watch(q)
      runs.push(run)
      onState({ kind: 'opening', allowed: false })
      return { ask: (next: any) => { watch = next && new Watch(next) }, close: () => { run.closed = true; onState({ kind: 'closed', why: 'asked' }) } }
    } }) as any,
  })
  const pictures = (cards: object[], n = 10, light = 120) => {
    for (let i = 0; i < n; i++) {
      now += 100
      if (watch) runs.at(-1)!.say({ ...watch.frame(cards, now), light, pictureMs: 80 })
    }
    return words(reader.state())
  }
  return { reader, opened, runs, pictures, now: () => now }
}
const words = (s: ReaderState) => ('cards' in s ? [s.at, ...s.cards].join(' ') : s.at)
const open = async (reader: Reader, known = '') => {
  reader.look({ want: known ? 3 : 2, known: known.split(' ').filter(Boolean) as Held[] })
  reader.start()
  await new Promise(setImmediate)
}

test('two cards, then the third beside them, never one of the two again', async () => {
  const { reader, pictures } = rig()
  await open(reader)
  assert.equal(pictures(see('7H 8C')), 'sure 7H 8C')
  reader.look({ want: 3, known: ['7H', '8C'] })
  assert.equal(reader.state().at, 'searching', 'the old answer is gone at once')
  assert.equal(pictures(see('7H 8C'), 40), 'searching')
  assert.equal(pictures(see('7H 8C 3D')), 'sure 3D')
})

test('cards tapped by rank only are left out whatever their suit; a third one of the same rank is new', async () => {
  const { reader, pictures } = rig()
  await open(reader, '7? 8?')
  assert.equal(pictures(see('7H 8C'), 40), 'searching')
  assert.equal(pictures(see('8C 3D 7H')), 'sure 3D')
  reader.look({ want: 3, known: ['7*', '8*'] })
  assert.match(pictures([...see('7H 8C'), seen('7S', 0.8)]), /^sure 7[HS]$/)
  reader.look({ want: 3, known: ['7?', '7H'] })
  assert.equal(pictures(see('7H 7C 9D')), 'sure 9D')
})

test('the hand of the last round is not read again; the next one is', async () => {
  const { reader, pictures, now } = rig()
  let gate: Gate = { old: ['7H', '8C'], goneSince: null }, shown = ''
  reader.subscribe(() => { const p = pass(gate, reader.state(), now()); gate = p.gate; shown = words(p.state) })
  await open(reader)
  pictures(see('7H 8C'), 30)
  assert.equal(shown, 'searching')
  reader.stop()
  await open(reader)
  pictures([], 1)
  pictures(see('7H 8C'), 30)
  assert.equal(shown, 'searching', 'also after the camera was away for a while')
  pictures(see('KS 2D'))
  assert.equal(shown, 'sure KS 2D')
})

test('one card not sure: the guesses stand still until the answer, then they are gone', async () => {
  const { reader, pictures } = rig()
  await open(reader)
  const king = seen('KD', 0.6), eight = seen('8H', 0.3, 0.7, '3H'), three = seen('3H', 0.3, 0.7, '8H')
  for (let i = 0; i < 8; i++) { pictures([king, eight], 2); pictures([king, three], 1) }
  const asked = reader.state()
  assert.deepEqual(asked, { at: 'unsure', cards: ['KD'], candidates: ['8H', '3H'] })
  pictures([king, seen('8H', 0.3)], 20)
  assert.equal(reader.state(), asked)
  assert.equal(pictures([], 10), 'searching')
})

test('two open cards are not asked about, the sure ones only are shown', async () => {
  const { reader, pictures } = rig()
  await open(reader)
  assert.equal(pictures([seen('8H', 0.3, 0.55, '3H'), seen('KD', 0.6, 0.55, 'QD')], 40), 'reading')
})

test('refused or no camera: the keys; asked for again it opens', async () => {
  const { reader, runs, opened, pictures } = rig()
  await open(reader)
  assert.deepEqual(reader.state(), { at: 'asking' })
  runs[0]!.say({ kind: 'closed', why: 'refused' })
  assert.deepEqual([reader.state(), opened], [{ at: 'refused', why: 'refused' }, [false]])
  await open(reader)
  assert.equal(pictures(see('7H 8C')), 'sure 7H 8C')
  assert.deepEqual(opened, [false, true])
})

test('the keys say why, and only a refusal is remembered', async () => {
  for (const why of ['none', 'failed', 'ended'] as const) {
    const { reader, runs, opened } = rig()
    await open(reader)
    runs[0]!.say({ kind: 'closed', why })
    assert.deepEqual([reader.state(), opened], [{ at: 'refused', why }, []])
  }
})

test('one video for the life of the page; the boxes are painted from it, a new one at once', async () => {
  const { reader } = rig(), box = element() as unknown as HTMLElement
  videos = 0
  frames = []
  const away = reader.show(box)
  await open(reader)
  painted = 0
  frame(1000)
  assert.equal(painted, 1)
  reader.show(box)
  assert.equal(painted, 3, 'both, without waiting for the next frame')
  away()
  frame(1100)
  assert.equal(painted, 4)
  reader.stop()
  frame(1200)
  assert.deepEqual([painted, frames.length], [4, 0], 'asleep: nothing is painted')
  await open(reader)
  frame(1300)
  assert.deepEqual([painted, videos], [5, 1])
})

test('without https nothing is fetched', () => {
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
  const reader = cardCamera({ load: () => assert.fail('fetched'), opensItself: true, refused: false, onOpened() {} })
  assert.equal(reader.state().at, 'refused')
  reader.start()
  assert.equal(reader.state().at, 'refused')
  Object.defineProperty(navigator, 'mediaDevices', { value: {}, configurable: true })
})

test('failed or slow files: the keys; waiting for the permission has no limit', async () => {
  const failed = cardCamera({ load: () => Promise.reject(new Error('offline')), opensItself: true, refused: false, onOpened() {} })
  await open(failed)
  assert.equal(failed.state().at, 'refused')

  mock.timers.enable({ apis: ['setTimeout'] })
  const { reader, runs } = rig()
  await open(reader)
  mock.timers.tick(SLOW * 3)
  assert.equal(reader.state().at, 'asking')
  runs[0]!.say({ kind: 'opening', allowed: true })
  assert.equal(reader.state().at, 'opening')
  mock.timers.tick(SLOW)
  assert.deepEqual([reader.state().at, runs[0]!.closed], ['refused', true])
  mock.timers.reset()
})

test('stop ends a start still under way, and what the old one says later is not heard', async () => {
  const { reader, runs, pictures } = rig()
  reader.look({ want: 2, known: [] })
  reader.start()
  reader.stop()
  await new Promise(setImmediate)
  assert.deepEqual([runs.length, reader.state().at], [0, 'off'], 'the camera is never asked for')
  await open(reader)
  reader.stop()
  assert.ok(runs[0]!.closed)
  await open(reader)
  runs[0]!.say({ kind: 'closed', why: 'failed' })
  assert.equal(pictures(see('7H 8C')), 'sure 7H 8C')
  runs[1]!.say({ kind: 'closed', why: 'ended' })
  assert.equal(reader.state().at, 'refused', 'the phone took the camera away')
})

test('too dark to tell only when nothing is seen, without flicker at the edge', async () => {
  const { reader, pictures } = rig()
  const dark = () => { const s = reader.state(); return s.at === 'searching' && !!s.dark }
  await open(reader)
  assert.deepEqual([[24, false], [12, true], [18, true], [40, false]].map(([light]) => { pictures([], 8, light as number); return dark() }), [false, true, true, false])
  assert.equal(pictures(see('7H 8C'), 10, 10), 'sure 7H 8C')
})
