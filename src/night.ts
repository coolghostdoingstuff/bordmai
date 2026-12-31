// The round in play and tonight's rounds: one plain record, changed only by `act`. The page saves it on the phone.
import { DECK, RANKS, rankOf, suitOf, type Card, type Held } from './cards.ts'
import { adviceFor } from './advice.ts'
import { DEFAULT_RULES, evaluate, FOLD_SCORE, RULE_VALUES, type Hand, type Move, type Outcome, type Rules } from './rules.ts'

export type Round = {
  cards: Held[]
  hand: Hand
  outcome: Outcome
  score: number
  folded: boolean
  /** The dealer's pok ended the round before I drew. */
  dealerPok: boolean
  /** What the player did, and what the app had said; null when there was nothing to choose or no advice shown. */
  move: Move | null
  advice: Move | null
}

export type State = {
  rules: Rules
  showAdvice: boolean
  /** The day this night began, noon to noon. */
  night: string
  rounds: Round[]
  /**
   * `move` = what I tapped myself; null = the app's advice counts, or no hand yet.
   * `advice` = what the app had said when the third card came: with it I may tell that the suits are the same.
   */
  play: { cards: Held[]; move: Move | null; advice?: Move | null }
}

export type Action =
  /** My cards, all of them: two read, the third added, or one corrected. */
  | { do: 'cards'; cards: Held[] }
  | { do: 'move'; move: Move }
  /** Won, tie or lost: the round is saved and the next one begins. */
  | { do: 'told'; outcome: Outcome }
  /** The dealer had a pok, or I folded, before I drew: lost, neither followed nor against the advice. */
  | { do: 'quit' }
  /** About the round just lost: the dealer's multiple, or that I folded. */
  | { do: 'dealerDeng'; deng: number }
  | { do: 'folded' }
  | { do: 'undo' }
  | { do: 'restart' }
  | { do: 'rules'; rules: Partial<Rules> }
  | { do: 'showAdvice'; on: boolean }
  | { do: 'wake' }

const NO_PLAY: State['play'] = { cards: [], move: null }

export function nightOf(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - 12)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-')
}

export const newState = (now: Date): State => ({
  rules: DEFAULT_RULES,
  showAdvice: true,
  night: nightOf(now),
  rounds: [],
  play: NO_PLAY,
})

/** Yesterday's rounds go at noon; a hand in play stays. */
function tonight(s: State, now: Date): State {
  const night = nightOf(now)
  if (night === s.night) return s
  return { ...s, night, rounds: [] }
}

/** What the app says to my two cards; null for a pok, or when the advice is off and the house rule is silent. */
export function said({ play, rules, showAdvice }: State): Move | null {
  const advice = adviceFor(play.cards.slice(0, 2), rules)
  return advice && (showAdvice || advice.byRule) ? advice.move : null
}

function finish(s: State, outcome: Outcome, score: number): State {
  const { cards } = s.play, pok = evaluate(cards.slice(0, 2), s.rules).kind === 'pok'
  const round: Round = {
    cards,
    hand: evaluate(cards, s.rules),
    outcome,
    score,
    folded: false,
    dealerPok: false,
    move: pok ? null : cards.length === 3 ? 'draw' : 'stay',
    advice: s.play.advice === undefined ? said(s) : s.play.advice,
  }
  return { ...s, rounds: [...s.rounds, round], play: NO_PLAY }
}

const last = (s: State, change: Partial<Round>): State =>
  // Noon may have taken the round away since it was shown, and a hand in play has closed it.
  s.rounds.at(-1)?.outcome === 'lose' && !s.play.cards.length ? { ...s, rounds: [...s.rounds.slice(0, -1), { ...s.rounds.at(-1)!, ...change }] } : s

export function act(before: State, a: Action, now: Date): State {
  const s = tonight(before, now)
  const { play, rounds } = s
  switch (a.do) {
    case 'cards':
      // With two cards the choice was made on a wrong hand: choose again.
      if (a.cards.length === 2) return { ...s, play: { cards: a.cards, move: null } }
      return { ...s, play: { ...play, cards: a.cards, ...(play.cards.length === 2 && { advice: said(s) }) } }
    case 'move':
      return { ...s, play: { ...play, move: a.move === said(s) ? null : a.move } }
    case 'told':
      return finish(s, a.outcome, a.outcome === 'win' ? evaluate(play.cards, s.rules).deng : a.outcome === 'lose' ? -1 : 0)
    case 'quit': {
      const pok = s.rules.dealerPok === 'stops'
      return last(finish(s, 'lose', pok ? -1 : FOLD_SCORE), { move: null, advice: null, dealerPok: pok, folded: !pok })
    }
    case 'dealerDeng':
      return last(s, { score: -a.deng, folded: false })
    case 'folded':
      return last(s, { score: FOLD_SCORE, folded: true })
    case 'undo': {
      // One step back: the third card, my own choice, the hand, and then the last round.
      if (play.cards.length === 3) {
        const two = { ...s, play: { cards: play.cards.slice(0, 2), move: play.move } }
        return play.move === said(two) ? { ...two, play: { ...two.play, move: null } } : two
      }
      if (play.move) return { ...s, play: { ...play, move: null } }
      if (play.cards.length) return { ...s, play: NO_PLAY }
      const round = rounds.at(-1)
      if (!round) return s
      const back = { ...s, rounds: rounds.slice(0, -1), play: { cards: round.cards, move: round.folded ? null : round.move, ...(round.cards.length === 3 && { advice: round.advice }) } }
      return round.cards.length === 2 && round.move === said(back) ? { ...back, play: { ...back.play, move: null } } : back
    }
    case 'restart':
      return { ...s, rounds: [] }
    case 'rules':
      return { ...s, rules: { ...s.rules, ...a.rules } }
    case 'showAdvice':
      return { ...s, showAdvice: a.on }
    case 'wake':
      return s
  }
}

export type Step = 'read' | 'pok' | 'choose' | 'draw' | 'stay' | 'third'

/** What the screen shows now. `choose` = no advice, both ways equal. */
export function stepOf(s: State): Step {
  const { cards, move } = s.play
  if (cards.length < 2) return 'read'
  if (cards.length === 3) return 'third'
  if (evaluate(cards, s.rules).kind === 'pok') return 'pok'
  return move ?? said(s) ?? 'choose'
}

/** The multiples a dealer may have won with; a dealer who beats a pok has a pok. */
export function dealerDengs(r: Round, rules: Rules): number[] {
  if (r.dealerPok || r.hand.kind === 'pok') return rules.twoCardDeng ? [1, 2] : [1]
  return rules.threeCards === 'home' ? [1, 2, 3, 5] : [1, 2, 3]
}

/** HR 9: folding is for two cards, no pok, that the house rule does not force to draw. */
export const canFold = (cards: Held[], rules: Rules) => {
  const hand = evaluate(cards, rules)
  return rules.fold && cards.length === 2 && hand.kind !== 'pok' && hand.points >= rules.mustDrawBelow
}

const tally = (rounds: Round[]) => ({
  count: rounds.length,
  win: rounds.filter((r) => r.outcome === 'win').length,
  tie: rounds.filter((r) => r.outcome === 'tie').length,
  lose: rounds.filter((r) => r.outcome === 'lose').length,
  score: rounds.reduce((sum, r) => sum + r.score, 0),
})
export type Tally = ReturnType<typeof tally>

export function stats(rounds: Round[]) {
  const advised = rounds.filter((r) => r.advice && !r.folded)
  return {
    ...tally(rounds),
    poks: rounds.filter((r) => r.hand.kind === 'pok').length,
    best: rounds.reduce<Round | null>((top, r) => (top && top.hand.strength >= r.hand.strength ? top : r), null),
    followed: tally(advised.filter((r) => r.move === r.advice)),
    overrode: tally(advised.filter((r) => r.move !== r.advice)),
  }
}

const KEY = 'bordmai.1'

const MOVES: unknown[] = [null, 'draw', 'stay'] satisfies (Move | null)[]
const OUTCOMES: unknown[] = ['win', 'tie', 'lose'] satisfies Outcome[]
const KINDS: unknown[] = ['pok', 'trips', 'straightFlush', 'straight', 'faces', 'points'] satisfies Hand['kind'][]

const isCard = (c: unknown): c is Held =>
  DECK.includes(c as Card) || (typeof c === 'string' && ['?', '*'].includes(suitOf(c as Held)) && RANKS.includes(rankOf(c as Held)))

/** Two or three cards, none of them twice; only `7?` may be there twice, as a pair. */
const isHand = (cards: unknown): cards is Held[] =>
  Array.isArray(cards) && (cards.length === 2 || cards.length === 3) && cards.every(isCard) && cards.every((c, i) => suitOf(c) === '?' || !cards.includes(c, i + 1))

/** One saved round, also from an older version of the page; null when it is damaged. */
function readRound(r: Partial<Round> | null): Round | null {
  if (!r || !isHand(r.cards) || !r.hand || !KINDS.includes(r.hand.kind) || !OUTCOMES.includes(r.outcome) || !MOVES.includes(r.move) || !MOVES.includes(r.advice)) return null
  const { points, deng, strength } = r.hand
  if (![r.score, points, deng, strength].every(Number.isFinite)) return null
  const { cards, hand, outcome, score, move, advice } = r as Round
  return { cards, hand, outcome, score, move, advice, folded: r.folded === true, dealerPok: r.dealerPok === true }
}

/** What was saved, as far as it is sound: damaged parts are left out, so that the page always opens. */
function read(text: string, now: Date): State {
  const saved = JSON.parse(text) as Partial<State> & { showResult?: unknown }
  const rules = { ...DEFAULT_RULES }
  const keep = <K extends keyof Rules>(k: K) => {
    const v = saved.rules?.[k]
    if (v !== undefined && RULE_VALUES[k].includes(v)) rules[k] = v
  }
  for (const k of Object.keys(RULE_VALUES) as (keyof Rules)[]) keep(k)
  const all = Array.isArray(saved.rounds) ? saved.rounds.map(readRound) : []
  const play = saved.play
  return tonight({
    rules,
    showAdvice: saved.showAdvice !== false,
    night: String(saved.night),
    rounds: all.filter((r) => r !== null),
    // An older version kept the hand of a finished round there while it showed the result.
    play: play && isHand(play.cards) && MOVES.includes(play.move) && saved.showResult !== true
      ? { cards: play.cards, move: play.move, ...(play.cards.length === 3 && play.advice !== undefined && MOVES.includes(play.advice) && { advice: play.advice }) } : NO_PLAY,
  }, now)
}

/** `store` is asked for in here, because a browser that blocks it throws already at `localStorage`. */
export function load(store: () => Pick<Storage, 'getItem'>, now: Date): State {
  try {
    const text = store().getItem(KEY)
    return text ? read(text, now) : newState(now)
  } catch {
    return newState(now)
  }
}

export function save(store: () => Pick<Storage, 'setItem'>, s: State) {
  try {
    store().setItem(KEY, JSON.stringify(s))
  } catch {
    // Storage blocked or full: the game goes on, only a reload would lose it.
  }
}
