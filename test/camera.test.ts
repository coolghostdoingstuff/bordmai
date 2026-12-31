import assert from 'node:assert/strict'
import { test } from 'node:test'
// @ts-expect-error plain file served to the browser, typed in reader.d.mts
import { cardsFrom, Watch } from '../public/card-reader/core.mjs'

const card = (s: string) => ({ rank: s.slice(0, -1), suit: s.slice(-1) })
/** A card as one frame gives it; `high` = how much of the picture it takes. */
const seen = (id: string, x: number, p = 0.98, second?: string, high = 0.4) => {
  return { ...card(id), p, x, y: 0.4, h: 0.06, outline: [[0, 0], [1, 0], [1, high], [0, high]], top: [{ ...card(id), p }, ...(second ? [{ ...card(second), p: 1 - p }] : [])] }
}
/** Shows frames at 10 a second; gives the last state and the ids of its cards. */
function show(watch: InstanceType<typeof Watch>, frames: object[][], from = 0) {
  let s: any
  frames.forEach((f, i) => { s = watch.frame(f, from + i * 100) })
  return { ...s, ids: s.cards?.map((c: any) => c.rank + c.suit).join(' ') }
}
const times = (n: number, frame: object[]) => Array.from({ length: n }, () => frame)

test('two cards become sure after five frames, left to right', () => {
  const w = new Watch({ expected: 2 }), two = [seen('10H', 0.6), seen('8S', 0.3)]
  assert.equal(show(w, times(4, two)).kind, 'reading')
  const s = show(w, [two], 400)
  assert.deepEqual([s.kind, s.ids], ['sure', '8S 10H'])
})

test('a sure hand stays while a finger covers a card, and is gone when the picture is empty', () => {
  const w = new Watch({ expected: 2 }), two = [seen('8S', 0.3), seen('KD', 0.6)]
  show(w, times(8, two))
  assert.equal(show(w, times(20, [seen('8S', 0.3)]), 1000).ids, '8S KD')
  const s = show(w, times(6, []), 4000)
  assert.deepEqual([s.kind, s.left], ['searching', true])
  assert.equal(show(w, [[seen('2C', 0.3)]], 5000).left, undefined)
})

test('the third card: my two are skipped, not counted', () => {
  const w = new Watch({ expected: 1, exclude: [{ rank: '8', suit: 'S' }, { rank: 'K', suit: 'D' }] })
  const mine = [seen('8S', 0.3), seen('KD', 0.5)]
  const wait = show(w, times(30, mine))
  assert.deepEqual([wait.kind, wait.known.length], ['searching', 2])
  const s = show(w, times(5, [...mine, seen('5D', 0.7)]), 4000)
  assert.deepEqual([s.kind, s.ids, s.ms], ['sure', '5D', 400])
})

test('a mark read two ways is never sure; it asks after 1.5 s with both cards', () => {
  const w = new Watch({ expected: 2 }), eight = [seen('KD', 0.6), seen('8H', 0.3, 0.7, '3H')], three = [seen('KD', 0.6), seen('3H', 0.3, 0.7, '8H')]
  const frames = Array.from({ length: 24 }, (_, i) => (i % 3 ? eight : three))
  assert.equal(show(w, frames.slice(0, 12)).kind, 'reading')
  const s = show(w, frames.slice(12), 1200)
  assert.equal(s.kind, 'unsure')
  assert.deepEqual(s.cards.map((c: any) => c.candidates?.map((k: any) => k.rank + k.suit)), [['8H', '3H'], undefined])
})

test('while my two are held up, a corner of theirs that is misread is not the third card', () => {
  const w = new Watch({ expected: 1, exclude: [{ rank: '6', suit: 'C' }, { rank: '5', suit: 'H' }] })
  assert.equal(show(w, times(30, [seen('6S', 0.3, 0.85, '6C'), seen('5H', 0.5)])).kind, 'searching')
  const s = show(w, times(8, [seen('6C', 0.3), seen('5H', 0.5), seen('6S', 0.7)]), 4000)
  assert.deepEqual([s.kind, s.ids], ['sure', '6S'], 'read well it is another card')
})

const small = (id: string, x: number, part = 0.6) => seen(id, x, 0.98, undefined, 0.4 * part)
const EIGHT_TWO = [seen('8S', 0.3), seen('2H', 0.5)]

test('an open card of somebody else beside mine does not stop the reading', () => {
  const s = show(new Watch({ expected: 2 }), times(8, [...EIGHT_TWO, small('KC', 0.1)]))
  assert.deepEqual([s.kind, s.ids], ['sure', '8S 2H'])
  const third = { expected: 1, exclude: [card('8S'), card('2H')] }
  const t = show(new Watch(third), times(8, [...EIGHT_TWO, small('KC', 0.1), seen('5D', 0.7)]))
  assert.deepEqual([t.kind, t.ids], ['sure', '5D'])
})

test('small cards on the table are not my third card and not my next hand, also when mine are out of the picture', () => {
  const w = new Watch({ expected: 2 }), table = [small('9C', 0.2), small('5D', 0.6)]
  show(w, times(8, EIGHT_TWO))
  w.ask({ expected: 1, exclude: [card('8S'), card('2H')] })
  for (const frame of [[...EIGHT_TWO, small('KC', 0.1)], [small('KC', 0.1)]]) assert.equal(show(w, times(30, frame)).kind, 'searching')
  w.ask({ expected: 2 })
  const s = show(w, times(30, table))
  assert.deepEqual([s.kind, s.small], ['searching', true])
  assert.equal(show(new Watch({ expected: 2 }, w.size), times(30, table)).kind, 'searching', 'opened again')
  assert.equal(show(w, times(8, [...table, seen('KS', 0.3), seen('4H', 0.5)])).ids, 'KS 4H')
})

test('one picture tells the height badly: the mean of the last ones counts', () => {
  const w = new Watch({ expected: 1, exclude: [card('8S'), card('2H')] })
  const frames = Array.from({ length: 40 }, (_, i) => [...EIGHT_TWO, small('KC', 0.1, i % 8 < 3 ? 0.6 : 0.72)])
  frames.forEach((f, i) => assert.notEqual(show(w, [f], i * 100).kind, 'sure'))
  assert.equal(show(w, times(8, [...EIGHT_TWO, seen('5D', 0.7)]), 4000).ids, '5D')
})

test('a card of mine held a little further away is still mine', () => {
  const s = show(new Watch({ expected: 2 }), times(8, [seen('8S', 0.3), small('2H', 0.5, 0.72)]))
  assert.deepEqual([s.kind, s.ids], ['sure', '8S 2H'])
  const w = new Watch({ expected: 1, exclude: [card('8S'), card('2H')] })
  assert.equal(show(w, times(8, [...EIGHT_TWO, small('5D', 0.7, 0.72)])).ids, '5D')
  assert.equal(show(w, times(8, [small('8S', 0.3, 0.5), small('2H', 0.5, 0.5), small('5D', 0.7, 0.5)]), 4000).ids, '5D', 'the whole hand further away')
})

/** A mark as the finder gives it, in frame pixels. */
const mark = (x: number, y: number, o: number[][]) => ({ x, y, h: 60, up: 0, outline: o })
const ids = (l: any[]) => l.map((c) => c.rank + c.suit).join(' ')

test('two marks on one card, one of them misread: one card', () => {
  const w = 768, h = 1024, outline: [number, number][] = [[200, 300], [400, 300], [400, 580], [200, 580]]
  const out = new Float32Array(36)
  // 6 of clubs, read well; then 5 of clubs at the other corner, not so well (order of core.mjs: 13 ranks, no mark, 4 suits)
  out[5] = 9; out[14 + 3] = 9; out[18 + 4] = 4; out[18 + 5] = 2; out[18 + 14 + 3] = 9
  const turned = [...outline.slice(2), ...outline.slice(0, 2)]
  assert.equal(ids(cardsFrom(out, [mark(220, 330, outline), mark(380, 550, turned)])), '6C')
  assert.equal(ids(cardsFrom(out, [mark(220, 330, outline), mark(480, 550, turned.map(([x, y]) => [x! + w / 4, y! + h / 20]))])), '6C 5C')
})
