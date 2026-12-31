import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Card } from '../src/cards.ts'
import { DEFAULT_RULES, evaluate, mustDraw, type Hand, type Outcome, type Rules } from '../src/rules.ts'

const cards = (s: string) => s.split(' ') as Card[]
const rules = (r: Partial<Rules> = {}): Rules => ({ ...DEFAULT_RULES, ...r })

// The owner's rules (31 Dec 2026): the multiple is how many cards share one number or one suit, all of the hand; nothing else counts.
const HANDS: [hand: string, kind: Hand['kind'], points: number, deng: number, note?: string, rules?: Partial<Rules>][] = [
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
  ['7H 8C 3D', 'points', 8, 1],
  ['9S 9D KH', 'points', 8, 1, 'eight with three cards is no pok, two of three no deng'],
  ['2H 5H 9C', 'points', 6, 1, 'two of one suit in three no deng'],
  ['2H 5H 9H', 'points', 6, 3],
  ['7H 7S 7D', 'points', 1, 3, 'three of one number is no hand of its own'],
  ['KH KS KD', 'points', 0, 3],
  ['4H 5H 6H', 'points', 5, 3],
  ['4H 6C 5H', 'points', 5, 1, 'no straight'],
  ['QH KC AH', 'points', 1, 1],
  ['JH QC KH', 'points', 0, 1, 'no three faces'],
  ['JH QH KH', 'points', 0, 3, 'faces of one suit'],
  ['JH JC KH', 'points', 0, 1],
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
  ['8S JD', 'KD KC KH', 'win', 'a pok beats every other hand'],
  ['7H 2C QD', '8D QD', 'lose', 'nine with three cards loses to pok 8'],
  ['7H 7S 7D', '2S KD', 'lose', 'three of one number: only its point counts'],
  ['7H 7S 7D', 'AS KD', 'win', 'same point, higher multiple'],
  ['4S 5D 6S', 'JD 6C', 'lose', 'three in a row: only the points count'],
  ['JD QD JC', 'AS 10C', 'lose', 'three faces are 0 points'],
  ['JD QD JC', '10S KC', 'tie'],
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
