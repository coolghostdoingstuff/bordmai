import assert from 'node:assert/strict'
import { test } from 'node:test'
import { askSuit, shareSuit, type Card, type Held } from '../src/cards.ts'
import { DEFAULT_RULES, evaluate } from '../src/rules.ts'
import { idle, newOnes, pass, type Gate, type ReaderState } from '../src/reader.ts'

const cards = <T extends Held = Card>(s: string) => s.split(' ') as T[]
const sure = (s: string): ReaderState => ({ at: 'sure', cards: cards(s) })
const NOTHING: ReaderState = { at: 'searching' }
const READING: ReaderState = { at: 'reading', cards: [] }

/** What the screens see, one state after the other, each `ms` after the last. */
function seen(old: string, ...said: [number, ReaderState][]) {
  let gate: Gate = { old: cards<Held>(old), goneSince: null }, now = 0
  return said.map(([ms, state]) => {
    now += ms
    const passed = pass(gate, state, now)
    gate = passed.gate
    return passed.state.at === 'sure' ? passed.state.cards.join(' ') : passed.state.at
  })
}

test('the hand of the last round is not read again while it lies there', () => {
  assert.deepEqual(seen('7H 8C', [0, READING], [500, sure('7H 8C')], [5000, sure('7H 8C')]), ['searching', 'searching', 'searching'])
  assert.deepEqual(seen('7? 8?', [0, sure('7H 8C')]), ['searching'], 'tapped by rank')
})

test('it may come back after the cards were gone for a second, not for a blink', () => {
  assert.deepEqual(seen('7H 8C', [0, NOTHING], [900, sure('7H 8C')], [100, NOTHING], [900, NOTHING], [50, sure('7H 8C')]).at(-1), 'searching')
  assert.deepEqual(seen('7H 8C', [0, NOTHING], [1000, NOTHING], [50, sure('7H 8C')]).at(-1), '7H 8C')
})

test('in the dark the old cards are not gone', () => {
  assert.equal(seen('7H 8C', [0, { at: 'searching', dark: true }], [3000, sure('7H 8C')]).at(-1), 'searching')
})

test('cards too small to be mine may be the old hand, put down: not gone', () => {
  assert.equal(seen('7H 8C', [0, { at: 'searching', small: true }], [3000, { at: 'searching', small: true }], [100, sure('7H 8C')]).at(-1), 'searching')
})

test('two other cards are a new hand at once; one other card beside an old one may be a misread', () => {
  assert.deepEqual(seen('7H 8C', [0, sure('KS 2D')]), ['KS 2D'])
  assert.deepEqual(seen('7H 8C', [0, sure('7H 2D')]), ['searching'])
  assert.deepEqual(seen('7H 8C', [0, { at: 'unsure', cards: cards('KS'), candidates: cards('8C 3C') }]), ['searching'])
  assert.deepEqual(seen('7H 8C', [0, { at: 'unsure', cards: cards('KS'), candidates: cards('6S 9S') }]), ['unsure'])
})

test('a third card taken back is not read again, another one is', () => {
  assert.deepEqual(seen('3D', [0, sure('3D')], [100, sure('6S')]), ['searching', '6S'])
})

test('sleeping, asking and refused always come through', () => {
  for (const at of ['off', 'asking', 'opening', 'refused'] as const) assert.deepEqual(seen('7H 8C', [0, { at }]), [at])
})

test('the new cards are those the app does not know, tapped ones too', () => {
  assert.deepEqual(newOnes(cards('7H 8C 3D'), cards('7H 8C')), ['3D'])
  assert.deepEqual(newOnes(cards('7H 7C 3D'), cards<Held>('7? 3?')), ['7C'])
})

test('two tapped as one suit and a third one read: asked once, and yes makes a straight flush', () => {
  const hand = cards<Held>('7* 8* 9H')
  assert.ok(askSuit(hand))
  assert.deepEqual([evaluate(hand, DEFAULT_RULES).kind, evaluate(shareSuit(hand), DEFAULT_RULES).kind], ['straight', 'straightFlush'])
  // Nothing to ask: all told, all read, not one suit, or the rank is there twice.
  for (const s of ['7* 8* 9*', '7H 8H 9H', '7? 8? 9H', '7* 8* 8H']) assert.ok(!askSuit(cards<Held>(s)), s)
})

test('the camera may sleep when no card comes, all are read or none is asked for, also when it was just opened; not while it opens or reads for a screen', () => {
  const unsure: ReaderState = { at: 'unsure', cards: cards('KS'), candidates: cards('6S 9S') }
  assert.deepEqual([NOTHING, sure('7H 8C'), READING, unsure].map((s) => [idle(s, true), idle(s, false)]), [[true, true], [true, true], [false, true], [false, true]])
  assert.deepEqual([idle({ at: 'opening' }, true), idle({ at: 'opening' }, false)], [false, true])
  for (const at of ['off', 'asking', 'refused'] as const) assert.ok(!idle({ at }, false), at)
})
