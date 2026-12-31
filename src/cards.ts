export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export const SUITS = ['S', 'H', 'D', 'C'] as const

export type Rank = (typeof RANKS)[number]
export type Suit = (typeof SUITS)[number]
/** One card of the 52, such as "7H" or "10S". */
export type Card = `${Rank}${Suit}`

/**
 * A card in my hand. Tapped by rank only it has no suit: `7*` = all cards of the hand share one suit, not known which;
 * `7?` = they do not.
 */
export type Held = Card | `${Rank}?` | `${Rank}*`

export const DECK: Card[] = SUITS.flatMap((s) => RANKS.map((r) => `${r}${s}` as Card))

export const suitOf = (c: Held) => c.slice(-1) as Suit | '?' | '*'
export const rankOf = (c: Held) => c.slice(0, -1) as Rank
const known = (c: Held): c is Card => !/[?*]/.test(c)

/** All cards of one suit, as far as I was told. */
export const oneSuit = (cards: Held[]) => cards.every((c) => suitOf(c) === suitOf(cards[0]!) && suitOf(c) !== '?')

/** The two may be the same card of the deck. */
export const maybeSame = (a: Held, b: Held) => rankOf(a) === rankOf(b) && (suitOf(a) === suitOf(b) || !known(a) || !known(b))

/** The rank tapped after `hand`. `same` = all of them share a suit; then the ones without a suit are marked too. */
export function tapped(hand: Held[], rank: Rank, same: boolean): Held[] {
  const suit = hand.map(suitOf).find((s) => s !== '?' && s !== '*')
  if (!same) return [...hand, `${rank}?`]
  return [...hand.map((c) => (known(c) ? c : (`${rankOf(c)}${suit ?? '*'}` as Held))), `${rank}${suit ?? '*'}` as Held]
}

/** Tapped as one suit, and then one read by the camera: only the player can see whether it is the same suit. */
export const askSuit = (cards: Held[]) => cards.some((c) => suitOf(c) === '*') && cards.some(known) && canShare(cards)
/** The answer is yes: the read card names the suit. */
export const shareSuit = (cards: Held[]) => {
  const suit = suitOf(cards.find(known)!)
  return cards.map((c) => `${rankOf(c)}${suit}` as Held)
}

/** This rank can still come: four in the deck, and one suit has each rank once. */
export const canTap = (hand: Held[], rank: Rank, same: boolean) => !same || !hand.some((c) => rankOf(c) === rank)
/** All of the hand and one more card can share a suit. */
export const canShare = (hand: Held[]) =>
  new Set(hand.map(rankOf)).size === hand.length && new Set(hand.filter(known).map(suitOf)).size < 2

/**
 * The hands of real cards that `cards` can be, with how likely each is. Suits only matter by being the same or not, so
 * hands that differ just by the names of the suits are counted once.
 */
export function realHands(cards: Held[]): { cards: Card[]; share: number }[] {
  if (cards.every(known)) return [{ cards, share: 1 }]
  const one = oneSuit(cards), found = new Map<string, { cards: Card[]; share: number }>()
  let all = 0
  const fill = (done: Card[]) => {
    const next = cards[done.length]
    if (next) {
      const options = known(next) ? [next] : SUITS.map((s) => `${rankOf(next)}${s}` as Card)
      for (const c of options) if (!done.includes(c)) fill([...done, c])
      return
    }
    if (oneSuit(done) !== one || !oneSuit(done.filter((_, i) => suitOf(cards[i]!) === '*'))) return
    const suits = [...new Set(done.map(suitOf))]
    const like = done.map((c) => suits.indexOf(suitOf(c))).join()
    const hand = found.get(like)
    if (hand) hand.share++
    else found.set(like, { cards: done, share: 1 })
    all++
  }
  fill([])
  return [...found.values()].map((h) => ({ ...h, share: h.share / all }))
}
export const isRed = (s: Suit) => s === 'H' || s === 'D'

/** Four guesses for a card the reader was not sure of: the read one first, then what it is easily mixed up with. */
const ALIKE: Record<Rank, [Rank, Rank]> = {
  A: ['4', 'J'], '2': ['7', '3'], '3': ['8', '9'], '4': ['A', '9'], '5': ['6', '3'], '6': ['9', '8'], '7': ['2', 'A'],
  '8': ['3', '9'], '9': ['6', '8'], '10': ['J', 'Q'], J: ['Q', 'K'], Q: ['K', 'J'], K: ['Q', 'J'],
}
const TWIN: Record<Suit, Suit> = { S: 'C', C: 'S', H: 'D', D: 'H' }

export function guesses(card: Card, exclude: Held[]): Card[] {
  const r = rankOf(card), s = suitOf(card) as Suit, [a, b] = ALIKE[r]
  const all: Card[] = [card, `${a}${s}`, `${r}${TWIN[s]}`, `${b}${s}`]
  return all.filter((c) => !exclude.includes(c))
}
