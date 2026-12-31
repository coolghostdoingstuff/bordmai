// The rules engine: one hand against the dealer. Pure, no input or output. Numbers "HR n" are the house rules of docs/system.md.
import { oneSuit, RANKS, rankOf, type Held } from './cards.ts'

export type Rules = {
  /** HR 1: below this many points the house says draw; 0 = no such rule. */
  mustDrawBelow: 0 | 4 | 5
  /** HR 3: a dealer's pok ends the round at once, or players may still draw. */
  dealerPok: 'stops' | 'playersDraw'
  /** HR 4: two cards of one suit, or a pair, count double. */
  twoCardDeng: boolean
  /** HR 5: home: trips and straight flush x5, straight, faces and flush x3. low: straight and flush x2, trips and straight flush x3. */
  threeCards: 'home' | 'low'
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
  twoCardDeng: true,
  threeCards: 'home',
  dealerDrawsTo: 4,
  equal: 'deng',
  fold: true,
}

/** Every value a setting may have; a saved one that is not here is dropped. */
export const RULE_VALUES: { [K in keyof Rules]: readonly Rules[K][] } = {
  mustDrawBelow: [0, 4, 5],
  dealerPok: ['stops', 'playersDraw'],
  twoCardDeng: [true, false],
  threeCards: ['home', 'low'],
  dealerDrawsTo: [3, 4, 5],
  equal: ['deng', 'tie'],
  fold: [true, false],
}

export type Kind = 'pok' | 'trips' | 'straightFlush' | 'straight' | 'faces' | 'points'
/** `strength` orders all hands: higher wins, equal is a tie. */
export type Hand = { kind: Kind; points: number; deng: number; strength: number }
export type Outcome = 'win' | 'tie' | 'lose'
export type Move = 'draw' | 'stay'

const TIER: Record<Kind, number> = { points: 1, faces: 2, straight: 3, straightFlush: 4, trips: 5, pok: 6 }

const value = (c: Held) => {
  const n = RANKS.indexOf(rankOf(c)) + 1
  return n > 9 ? 0 : n
}

function isStraight(cards: Held[]) {
  const [a, b, c] = cards.map((x) => RANKS.indexOf(rankOf(x)) + 1).toSorted((x, y) => x - y) as [number, number, number]
  // The ace is low in A 2 3 and high in Q K A.
  return (b === a + 1 && c === b + 1) || (a === 1 && b === 12 && c === 13)
}

/** What two or three cards are worth. */
export function evaluate(cards: Held[], rules: Rules): Hand {
  const points = cards.reduce((sum, c) => sum + value(c), 0) % 10
  const flush = oneSuit(cards)
  const oneRank = cards.every((c) => rankOf(c) === rankOf(cards[0]!))
  const home = rules.threeCards === 'home'
  let kind: Kind = 'points'
  let deng = 1
  if (cards.length === 2) {
    if (points >= 8) kind = 'pok'
    if (rules.twoCardDeng && (flush || oneRank)) deng = 2
  } else if (oneRank) {
    kind = 'trips'
    deng = home ? 5 : 3
  } else if (isStraight(cards)) {
    kind = flush ? 'straightFlush' : 'straight'
    deng = flush ? (home ? 5 : 3) : home ? 3 : 2
  } else if (home && cards.every((c) => 'JQK'.includes(rankOf(c)))) {
    kind = 'faces'
    deng = 3
  } else if (flush) {
    deng = home ? 3 : 2
  }
  // Trips compare by their card, ace lowest, king highest; every other kind by points.
  const within = kind === 'trips' ? RANKS.indexOf(rankOf(cards[0]!)) + 1 : points
  return { kind, points, deng, strength: TIER[kind] * 100 + within * 10 + (rules.equal === 'deng' ? deng : 0) }
}

/** The house rule says draw: two cards, no pok, below the limit. */
export const mustDraw = (hand: Hand, rules: Rules) => hand.points < rules.mustDrawBelow

export const FOLD_SCORE = -0.5
