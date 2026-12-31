// The rules engine: one hand against the dealer. Pure, no input or output. Numbers "HR n" are the house rules of docs/system.md.
import { oneSuit, RANKS, rankOf, type Held } from './cards.ts'

export type Rules = {
  /** HR 1: below this many points the house says draw; 0 = no such rule. */
  mustDrawBelow: 0 | 4 | 5
  /** HR 3: a dealer's pok ends the round at once, or players may still draw. */
  dealerPok: 'stops' | 'playersDraw'
  /** HR 6: the dealer is taken to draw with this many points or fewer. Only the chances use it. */
  dealerDrawsTo: 3 | 4 | 5
  /** HR 8: same hand and points: the higher multiple wins, or always a tie. */
  equal: 'deng' | 'tie'
  /** HR 9: folding after two cards, at mustDrawBelow points or more, for half a point. */
  fold: boolean
}

export const DEFAULT_RULES: Rules = {
  mustDrawBelow: 4,
  dealerPok: 'stops',
  dealerDrawsTo: 4,
  equal: 'deng',
  fold: true,
}

/** Every value a setting may have; a saved one that is not here is dropped. */
export const RULE_VALUES: { [K in keyof Rules]: readonly Rules[K][] } = {
  mustDrawBelow: [0, 4, 5],
  dealerPok: ['stops', 'playersDraw'],
  dealerDrawsTo: [3, 4, 5],
  equal: ['deng', 'tie'],
  fold: [true, false],
}

/** `strength` orders all hands: a pok, then the points, then the multiple. Higher wins, equal is a tie. */
export type Hand = { kind: 'pok' | 'points'; points: number; deng: number; strength: number }
export type Outcome = 'win' | 'tie' | 'lose'
export type Move = 'draw' | 'stay'

const value = (c: Held) => {
  const n = RANKS.indexOf(rankOf(c)) + 1
  return n > 9 ? 0 : n
}

/** HR 4 and 5: all of them have one number, or one suit; two of three do not count. */
const match = (cards: Held[]) => oneSuit(cards) || cards.every((c) => rankOf(c) === rankOf(cards[0]!))

/** What two or three cards are worth. The multiple is the number of cards that match, 3 at most; no other hands count. */
export function evaluate(cards: Held[], rules: Rules): Hand {
  const points = cards.reduce((sum, c) => sum + value(c), 0) % 10
  const pok = cards.length === 2 && points >= 8
  const deng = match(cards) ? cards.length : 1
  return { kind: pok ? 'pok' : 'points', points, deng, strength: (pok ? 100 : 0) + points * 10 + (rules.equal === 'deng' ? deng : 0) }
}

/** The house rule says draw: two cards, no pok, below the limit. */
export const mustDraw = (hand: Hand, rules: Rules) => hand.points < rules.mustDrawBelow

export const FOLD_SCORE = -0.5
