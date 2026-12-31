// Draw or stay, and the chance to beat the dealer. Uses only what the player may know: own cards, cards open on the
// table, the rules. Every unseen card is equally likely, so this is an exact count, not a simulation. One thing the rules
// tell: when a dealer's pok ends the round at once and I am still to choose or have chosen, the dealer has no pok.
import { DECK, realHands, type Card, type Held } from './cards.ts'
import { evaluate, mustDraw, type Move, type Rules } from './rules.ts'

/** `open` works only when my cards have suits. */
export type Known = { cards: Held[]; open?: Card[] }
export type Odds = { win: number; tie: number; lose: number }
export type Advice = { move: Move; byRule: boolean; stay: Odds; draw: Odds }

/**
 * Chances with my hand as it is (`draw` false), or after one more card from the deck. For cards without a suit: the
 * average over every real hand they can be, all equally likely, so it stays an exact count.
 */
export function odds({ cards, open }: Known, rules: Rules, draw = false): Odds {
  const sum = { win: 0, tie: 0, lose: 0 }
  for (const hand of realHands(cards)) {
    const o = oddsOf(hand.cards, open ?? [], rules, draw)
    for (const k of ['win', 'tie', 'lose'] as const) sum[k] += o[k] * hand.share
  }
  return sum
}

function oddsOf(cards: Card[], open: Card[], rules: Rules, draw: boolean): Odds {
  const unseen = DECK.filter((c) => !cards.includes(c) && !open.includes(c))
  const n = unseen.length
  const dealerHasNoPok = rules.dealerPok === 'stops' && evaluate(cards.slice(0, 2), rules).kind !== 'pok'
  // My possible strengths: one for each card I could get, or the one I have.
  const mine = draw ? unseen.map((c) => evaluate([...cards, c], rules).strength) : [evaluate(cards, rules).strength]
  const win = new Map<number, number>()
  const tie = new Map<number, number>()
  const beats = (d: number) => {
    if (!win.has(d)) {
      win.set(d, mine.filter((m) => m > d).length)
      tie.set(d, mine.filter((m) => m === d).length)
    }
  }
  let w = 0, t = 0, all = 0
  // One finished dealer's hand; the cards it holds cannot be my third card.
  const against = (d: number, held: number[], weight: number) => {
    beats(d)
    let wins = win.get(d)!, ties = tie.get(d)!, count = mine.length
    if (draw) {
      count -= held.length
      for (const i of held) {
        if (mine[i]! > d) wins--
        else if (mine[i] === d) ties--
      }
    }
    w += (weight * wins) / count
    t += (weight * ties) / count
    all += weight
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const two = evaluate([unseen[i]!, unseen[j]!], rules)
      if (dealerHasNoPok && two.kind === 'pok') continue
      if (two.points > rules.dealerDrawsTo) {
        against(two.strength, [i, j], 1)
        continue
      }
      for (let k = 0; k < n; k++) {
        if (k === i || k === j) continue
        against(evaluate([unseen[i]!, unseen[j]!, unseen[k]!], rules).strength, [i, j, k], 1 / (n - 2))
      }
    }
  }
  return { win: w / all, tie: t / all, lose: 1 - (w + t) / all }
}

/** Keeps the last answer: the screens ask for the round in play again and again. */
function kept<T>(work: (cards: Held[], rules: Rules) => T) {
  let last: { key: string; answer: T } | undefined
  return (cards: Held[], rules: Rules) => {
    const key = JSON.stringify([cards, rules])
    if (last?.key !== key) last = { key, answer: work(cards, rules) }
    return last.answer
  }
}
export const adviceFor = kept((cards, rules) => advise({ cards }, rules))
export const oddsFor = kept((cards, rules) => odds({ cards }, rules))

/** Advice for two cards; null for a pok, which cannot draw. */
export function advise(known: Known, rules: Rules): Advice | null {
  const hand = evaluate(known.cards, rules)
  if (hand.kind === 'pok') return null
  const stay = odds(known, rules), draw = odds(known, rules, true)
  const byRule = mustDraw(hand, rules)
  return { move: byRule || draw.win > stay.win ? 'draw' : 'stay', byRule, stay, draw }
}
