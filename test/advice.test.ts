import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advise, odds } from '../src/advice.ts'
import { DECK, realHands, suitOf, tapped, type Card, type Held, type Rank } from '../src/cards.ts'
import { DEFAULT_RULES, evaluate, type Rules } from '../src/rules.ts'
import { percent } from '../src/words.ts'

const R = DEFAULT_RULES
const cards = <T extends Held = Card>(s: string) => s.split(' ') as T[]
const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) < by, `${a} is not near ${b}`)

/** The slow way: deal every possible order of the needed cards from a small deck, and count. */
function dealtOut(mine: Card[], open: Card[], rules: Rules, draw: boolean) {
  const deck = DECK.filter((c) => !mine.includes(c) && !open.includes(c))
  const n = { win: 0, tie: 0, lose: 0 }
  const noPok = rules.dealerPok === 'stops' && evaluate(mine.slice(0, 2), rules).kind !== 'pok'
  for (const a of deck) for (const b of deck) for (const c of deck) for (const d of draw ? deck : [null]) {
    if (new Set([a, b, c, d]).size < 4) continue
    const two = evaluate([a, b], rules)
    if (noPok && two.kind === 'pok') continue
    const dealer = two.points <= rules.dealerDrawsTo ? evaluate([a, b, c], rules) : two
    const more = evaluate(d ? [...mine, d] : mine, rules).strength - dealer.strength
    n[more > 0 ? 'win' : more < 0 ? 'lose' : 'tie']++
  }
  const all = n.win + n.tie + n.lose
  return { win: n.win / all, tie: n.tie / all, lose: n.lose / all }
}

// Most of the deck lies open, so that every deal can be counted.
const few = DECK.filter((_, i) => i % 4 !== 1)
for (const hand of ['KS 4D', '3S 3D', '5C 2C', '9H KH', '7H 8C 3D'])
  for (const draw of hand === 'KS 4D' || hand === '3S 3D' || hand === '5C 2C' ? [false, true] : [false])
    for (const rules of [R, { ...R, threeCards: 'low', dealerDrawsTo: 5, equal: 'tie', dealerPok: 'playersDraw' } as Rules])
      test(`odds of ${hand}, ${draw ? 'draw' : 'stay'}, dealer draws to ${rules.dealerDrawsTo}, equal every deal counted out`, () => {
        const mine = cards(hand), open = few.filter((c) => !mine.includes(c))
        const fast = odds({ cards: mine, open }, rules, draw), slow = dealtOut(mine, open, rules, draw)
        near(fast.win, slow.win, 1e-9)
        near(fast.tie, slow.tie, 1e-9)
        near(fast.lose, slow.lose, 1e-9)
      })

test('below the limit the house rule says draw, and it is marked as the rule', () => {
  const a = advise({ cards: cards('KS 2D') }, R)!
  assert.deepEqual([a.move, a.byRule], ['draw', true])
})

test('from the limit on, the better chance decides', () => {
  assert.equal(advise({ cards: cards('KS 7D') }, R)!.move, 'stay')
  assert.equal(advise({ cards: cards('KS 4D') }, R)!.move, 'draw')
  assert.equal(advise({ cards: cards('KS 4D') }, R)!.byRule, false)
})

const win = (s: string, rules: Rules) => odds({ cards: cards(s) }, rules).win

test('a dealer\'s pok that ends the round is left out of the chance once I choose, and stays in when I hold a pok', () => {
  const plays = { ...R, dealerPok: 'playersDraw' } as Rules
  assert.ok(win('3S 3D 3H', R) > 0.99)
  assert.ok(win('3S 3D 3H', plays) < 0.85)
  assert.ok(win('KS 7D', R) > win('KS 7D', plays))
  assert.equal(win('8S KD', R), win('8S KD', plays))
  assert.ok(win('8S KD', R) < 0.95)
})

test('a chance is shown as 100% only when it is certain', () => assert.deepEqual([0.998, 1, 0.375].map(percent), ['99%', '100%', '38%']))

test('no advice on a pok', () => assert.equal(advise({ cards: cards('9H KH') }, R), null))

test('an open card changes the chances, because it cannot come any more', () => {
  const mine = cards('KS 4D')
  assert.ok(odds({ cards: mine, open: cards('5S 5H 5C 5D') }, R, true).win < odds({ cards: mine }, R, true).win)
})

test('the advice uses only my cards, open cards and the rules: anything else that is known changes nothing', () => {
  const seen = { cards: cards('7H 8C'), open: cards('9S JS') }
  const full = { ...seen, dealer: cards('9D KD'), others: [cards('8S QS')] }
  const other = { ...seen, dealer: cards('2D KD'), others: [cards('3S QS')] }
  assert.deepEqual(advise(full, R), advise(other, R))
  assert.deepEqual(advise(full, R), advise(seen, R))
})

// ---- Cards tapped by rank only

const SUITS = [...'SHDC']
/** Every real hand of these ranks, all of one suit or not, one by one. */
function everyHand(ranks: string[], one: boolean) {
  const all = ranks.reduce<string[][]>((hands, r) => hands.flatMap((h) => SUITS.map((s) => [...h, r + s])), [[]]) as Card[][]
  return all.filter((h) => new Set(h).size === h.length && (new Set(h.map(suitOf)).size === 1) === one)
}
const mean = (hands: Card[][], draw = false) => hands.reduce((sum, h) => sum + odds({ cards: h }, R, draw).win, 0) / hands.length

for (const [tappedAs, one] of [['7? 8?', false], ['7* 8*', true], ['4? 4?', false], ['K? 4? 7?', false], ['5* 9* J*', true], ['2? 2? 9?', false]] as const)
  test(`the chance of ${tappedAs} is the mean of all real hands it can be`, () => {
    const mine = cards<Held>(tappedAs), hands = everyHand(tappedAs.replaceAll(/[?*]/g, '').split(' '), one)
    near(odds({ cards: mine }, R).win, mean(hands), 1e-9)
    if (mine.length === 2) near(odds({ cards: mine }, R, true).win, mean(hands, true), 1e-9)
  })

test('a hand half read and half tapped: the read card keeps its suit, the other one can be any that fits', () => {
  const hands = DECK.filter((c) => c.startsWith('8') && c !== '8H').map((c) => ['7H', c] as Card[])
  near(odds({ cards: cards<Held>('7H 8?') }, R, true).win, mean(hands, true), 1e-9)
  assert.equal(realHands(cards<Held>('7H 8H')).length, 1)
})

const worth = (s: string) => { const { kind, points, deng } = evaluate(cards<Held>(s), R); return [kind, points, deng] }
test('points, pairs, straights and one suit are right without suits', () => {
  assert.deepEqual(worth('7? 8?'), ['points', 5, 1])
  assert.deepEqual(worth('7? 7?'), ['points', 4, 2])
  assert.deepEqual(worth('9* K*'), ['pok', 9, 2])
  assert.deepEqual(worth('7? 7? 7?'), ['trips', 1, 5])
  assert.deepEqual(worth('5? 6? 7?'), ['straight', 8, 3])
  assert.deepEqual(worth('5* 6* 7*'), ['straightFlush', 8, 5])
  assert.deepEqual(worth('2* 6* K*'), ['points', 8, 3])
  assert.deepEqual(worth('J? Q? J?'), ['faces', 0, 3])
})

test('"same suit" before the last rank counts for the whole hand, and takes the suit the camera read', () => {
  const tap = (hand: string, rank: Rank) => tapped(hand ? cards<Held>(hand) : [], rank, true).join(' ')
  assert.deepEqual([tap('7?', '8'), tap('7? 8?', 'K'), tap('7H 8H', 'K'), tap('7H 8?', 'K')], ['7* 8*', '7* 8* K*', '7H 8H KH', '7H 8H KH'])
  assert.deepEqual(tapped(cards<Held>('7H 8H'), 'K', false), cards('7H 8H K?'))
})
