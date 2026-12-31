// The teasing line on an answer and on a result, as from a friend at the table: which kind fits, and which text of it.
// The texts are the owner's: captions.json. They never tell anything about the dealer's cards.
import { adviceFor, oddsFor } from './advice.ts'
import TEXTS from './captions.json' with { type: 'json' }
import type { State, Round, Step } from './night.ts'
import { evaluate } from './rules.ts'

export type Mood = keyof typeof TEXTS
/** `id` = the screen of the round; `not` = texts that would be wrong with this hand. */
export type Joke = { mood: Mood; id: string; not: string[] }

/** Up to so much apart the two chances are close; from so much on drawing is clearly right, also without a house rule. */
const CLOSE = 0.1, CLEAR = 0.2

const BLANK = 'บอดขนาดนี้ จั่วไปเหอะ' // only with 0 points
const TRUST = 'ก้ำกึ่ง แต่เชื่อเถอะ อยู่' // only when the app says stay
const BLAME = 'จั่วมาทำไมเนี่ย' // never when the app said draw
const TOLD = ['เห็นมะ บอกให้จั่ว', 'เอ่อ... ขอโทษละกัน'] // only when the app said draw

/** For the hand in play; null when nothing is advised. */
export function answerJoke({ play, rules, rounds }: State, step: Step): Joke | null {
  const { cards } = play, id = `${rounds.length + 1} ${cards.join(' ')}`
  if (step === 'read' || step === 'choose') return null
  if (step === 'pok') return { mood: 'pok', id, not: [] }
  const advice = adviceFor(cards.slice(0, 2), rules)
  if (step === 'third') {
    // Good = more likely won than not, and no worse than the two cards were.
    const win = oddsFor(cards, rules).win
    return { mood: win >= 0.5 && win >= (advice?.stay.win ?? 0) ? 'third_good' : 'third_bad', id, not: play.advice === 'draw' ? [BLAME] : TOLD }
  }
  const { move, byRule, stay, draw } = advice!
  if (step === 'draw') {
    const must = byRule || draw.win - stay.win >= CLEAR
    return { mood: must ? 'must_draw' : 'better_draw', id, not: evaluate(cards, rules).points ? [BLANK] : [] }
  }
  // Staying against the advice: no praise for the hand.
  if (move === 'draw') return { mood: 'stay_close', id, not: [TRUST] }
  return { mood: stay.win - draw.win <= CLOSE ? 'stay_close' : 'stay', id, not: [] }
}

/** For the last round; another multiple or "folded" makes it another kind. */
export function resultJoke({ outcome, score, folded, cards }: Round, round: number): Joke {
  const big = Math.abs(score) >= 2
  const mood = folded ? 'fold' : outcome === 'tie' ? 'tie' : outcome === 'win' ? (big ? 'win_big' : 'win') : big ? 'lose_big' : 'lose'
  return { mood, id: `${round} ${cards.join(' ')}`, not: [] }
}

/** The last ones shown of each kind, newest first: which screen, which text. */
type Shown = Partial<Record<Mood, [id: string, text: string][]>>
const KEY = 'bordmai.captions'
/** So far back a step into an older round finds its text again. */
const KEEP = 8

function read(store: () => Pick<Storage, 'getItem'>): Shown {
  try {
    const saved = JSON.parse(store().getItem(KEY) ?? '{}') as Shown
    return Object.fromEntries((Object.keys(TEXTS) as Mood[]).map((m) => [m, (saved[m] ?? []).filter(([id, text]) => typeof id === 'string' && TEXTS[m].includes(text))]))
  } catch {
    return {}
  }
}

/** Gives the text: a random one, not the last of its kind, and the same again for the same screen, also after a reload. */
export function teller(store: () => Pick<Storage, 'getItem' | 'setItem'>, random = Math.random) {
  let shown: Shown | undefined
  return ({ mood, id, not }: Joke): string => {
    shown ??= read(store)
    const before = shown[mood] ?? [], old = before.find((x) => x[0] === id && !not.includes(x[1]))
    if (old && old === before[0]) return old[1]
    const free = TEXTS[mood].filter((t) => t !== before[0]?.[1] && !not.includes(t))
    const now: [string, string] = old ?? [id, free[Math.floor(random() * free.length)]!]
    shown = { ...shown, [mood]: [now, ...before.filter((x) => x[0] !== id)].slice(0, KEEP) }
    try {
      store().setItem(KEY, JSON.stringify(shown))
    } catch {
      // Storage blocked or full: only a reload would bring another text.
    }
    return now[1]
  }
}
