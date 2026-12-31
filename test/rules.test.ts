import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Card } from '../src/cards.ts'
import { DEFAULT_RULES, evaluate, mustDraw, type Kind, type Outcome, type Rules } from '../src/rules.ts'

const cards = (s: string) => s.split(' ') as Card[]
const rules = (r: Partial<Rules> = {}): Rules => ({ ...DEFAULT_RULES, ...r })

// UNSURE = the sources disagree or say nothing (docs/system.md section 2); the value is our default, not a known fact.
const HANDS: [hand: string, kind: Kind, points: number, deng: number, note?: string, rules?: Partial<Rules>][] = [
  ['7H 8C', 'points', 5, 1],
  ['KS 2D', 'points', 2, 1],
  ['10H JS', 'points', 0, 1],
  ['AS 9D', 'points', 0, 1],
  ['9S JD', 'pok', 9, 1],
  ['QD 8H', 'pok', 8, 1],
  ['9H KH', 'pok', 9, 2],
  ['4S 4D', 'pok', 8, 2],
  ['3S 3D', 'points', 6, 2],
  ['5C 2C', 'points', 7, 2],
  ['5C 2C', 'points', 7, 1, '', { twoCardDeng: false }],
  ['7H 8C 3D', 'points', 8, 1],
  ['9S 9D KH', 'points', 8, 1, 'eight with three cards is no pok, a pair in three cards no deng'],
  ['2H 5H 9H', 'points', 6, 3],
  ['2H 5H 9H', 'points', 6, 2, '', { threeCards: 'low' }],
  ['7H 7S 7D', 'trips', 1, 5],
  ['7H 7S 7D', 'trips', 1, 3, '', { threeCards: 'low' }],
  ['KH KS KD', 'trips', 0, 5, 'trips before three faces'],
  ['4H 5H 6H', 'straightFlush', 5, 5, 'UNSURE: value'],
  ['4H 5H 6H', 'straightFlush', 5, 3, '', { threeCards: 'low' }],
  ['4H 6C 5H', 'straight', 5, 3, 'UNSURE: value'],
  ['4H 6C 5H', 'straight', 5, 2, '', { threeCards: 'low' }],
  ['9H 10C JH', 'straight', 9, 3, 'UNSURE: value'],
  ['AH 2C 3H', 'straight', 6, 3, 'UNSURE: ace low counts'],
  ['QH KC AH', 'straight', 1, 3, 'UNSURE: ace high counts'],
  ['KH AC 2H', 'points', 3, 1, 'UNSURE: no straight round the corner'],
  ['JH QC KH', 'straight', 0, 3, 'UNSURE: straight before three faces'],
  ['JH JC KH', 'faces', 0, 3],
  ['JH JC KH', 'points', 0, 1, 'UNSURE: low set does not name three faces', { threeCards: 'low' }],
]

for (const [hand, kind, points, deng, note, r] of HANDS)
  test(`${hand} is ${kind} ${points} x${deng}${r ? ` with ${JSON.stringify(r)}` : ''}${note ? ` (${note})` : ''}`, () => {
    const h = evaluate(cards(hand), rules(r))
    assert.deepEqual([h.kind, h.points, h.deng], [kind, points, deng])
  })

const DUELS: [mine: string, dealer: string, outcome: Outcome, note?: string, rules?: Partial<Rules>][] = [
  ['7H 8C 3D', 'QS 4D 2C', 'win'],
  ['KD 5D', 'QS 4D 2C', 'lose', 'more points before a higher multiple'],
  ['6H KC', 'QS 4D 2C', 'tie'],
  ['6H KH', 'QS 4D 2C', 'win', 'same points, higher multiple'],
  ['6H KH', 'QS 4D 2C', 'tie', '', { equal: 'tie' }],
  ['9S JD', '8D QH', 'win', 'UNSURE: pok 9 over pok 8'],
  ['8S JS', '8D QH', 'win'],
  ['8S JD', 'KD KC KH', 'win', 'a pok beats the highest trips'],
  ['7H 2C QD', '8D QD', 'lose', 'nine with three cards loses to pok 8'],
  ['2H 2C 2D', '4S 5S 6S', 'win', 'UNSURE: order trips, straight flush'],
  ['AH AC AD', '2S 3S 4S', 'win', 'UNSURE: the lowest trips over a straight flush of nine'],
  ['KH KC KD', '3S 3C 3H', 'win', 'UNSURE: trips by the card, not by points'],
  ['2H 2C 2D', 'AS AC AH', 'win', 'UNSURE: trips by the card, ace lowest'],
  ['KH KC KD', 'QS QC QH', 'win', 'UNSURE: trips by the card, king highest'],
  ['4S 5D 6S', 'JD QD JC', 'win', 'UNSURE: order straight, three faces'],
  ['JD QD JC', '9S QS KD', 'win', 'three faces beat nine points'],
  ['4S 5D 6S', '3S 4D 5C', 'win', 'same kind: more points'],
]

for (const [mine, dealer, outcome, note, r] of DUELS)
  test(`${mine} against ${dealer}: ${outcome}${r ? ` with ${JSON.stringify(r)}` : ''}${note ? ` (${note})` : ''}`, () => {
    const more = evaluate(cards(mine), rules(r)).strength - evaluate(cards(dealer), rules(r)).strength
    assert.equal(more > 0 ? 'win' : more < 0 ? 'lose' : 'tie', outcome)
  })

test('the forced draw follows its limit', () => {
  const three = evaluate(cards('KS 3D'), rules()), four = evaluate(cards('KS 4D'), rules())
  assert.equal(mustDraw(three, rules()), true)
  assert.equal(mustDraw(four, rules()), false)
  assert.equal(mustDraw(four, rules({ mustDrawBelow: 5 })), true)
  assert.equal(mustDraw(three, rules({ mustDrawBelow: 0 })), false)
})
