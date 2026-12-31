// The place for the camera. The screens know only this file: they ask for cards and show the state they get.
// `docs/state.md` says how a real reader has to behave.
import { maybeSame, type Card, type Held } from './cards.ts'

/** Not allowed, no camera there, the reader does not run, the camera is in use elsewhere. */
export type Why = 'refused' | 'none' | 'failed' | 'ended'

export type ReaderState =
  /** Not running: never started, or stopped. */
  | { at: 'off' }
  /** The browser asks the player for the camera. */
  | { at: 'asking' }
  /** Allowed, or no question needed; the camera opens and the reader loads. */
  | { at: 'opening' }
  /** No camera. The screens go on with picking by hand, and say why. */
  | { at: 'refused'; why?: Why }
  /** No card in the picture; with `dark`, too dark to tell; with `small`, only cards too small to be mine. */
  | { at: 'searching'; dark?: boolean; small?: boolean }
  /** Cards in the picture, not all read; `cards` = those already sure, `covered` = a finger lies on a corner. */
  | { at: 'reading'; cards: Card[]; covered?: boolean }
  /** All read but one: `cards` are sure, `candidates` the best guesses for the other one, best first, up to four. */
  | { at: 'unsure'; cards: Card[]; candidates: Card[] }
  /** All the cards that were asked for. */
  | { at: 'sure'; cards: Card[] }

/** Cards wanted in my hand, and those the app has already: the reader looks for the other `want - known.length`. */
export type Wanted = { want: 2 | 3; known: Held[] }

export interface Reader {
  /** false = the first time only a tap opens it. Not there = it opens with the app. */
  opensItself?: boolean
  /** Opens the camera; also again after `refused` or `stop`. Nothing happens when it runs already. */
  start(): void
  /** Switches the camera off, also one still being opened; the state becomes `off`. */
  stop(): void
  /** What to look for from now on; the reading begins anew. null = the picture runs, nothing is read. */
  look(wanted: Wanted | null): void
  /** The state now. The same object until it changes. */
  state(): ReaderState
  subscribe(changed: () => void): () => void
  /** Puts the live picture into `box`, filling it, and gives back how to take it out. Several boxes at once are allowed. */
  show(box: HTMLElement): () => void
}

/** The cards that `known` does not hold yet: what a reader may give when a third card is wanted. */
export const newOnes = (seen: Card[], known: Held[]) => {
  const left = [...known]
  return seen.filter((c) => {
    const i = left.findIndex((k) => maybeSame(k, c))
    if (i >= 0) left.splice(i, 1)
    return i < 0
  })
}

/** Nothing happens before the camera: no card, all read, or the screen asks for none. After a while it may sleep. */
export const idle = (seen: ReaderState, wanted: boolean) =>
  seen.at === 'searching' || seen.at === 'sure' || (!wanted && ['opening', 'reading', 'unsure'].includes(seen.at))

/** After a result, or a step back, the same cards still lie before the camera. They must not be read again. */
export type Gate = { old: Held[]; goneSince: number | null }

/** No card for so long: the old hand is gone. */
export const GONE = 1000

/** Lets the state through once the old cards are gone, or when only other cards are seen; until then nothing is there. */
export function pass(gate: Gate, state: ReaderState, now: number): { gate: Gate; state: ReaderState } {
  const shut = (goneSince: number | null) => ({ gate: goneSince === gate.goneSince ? gate : { ...gate, goneSince }, state: { at: 'searching' } as ReaderState })
  if (!gate.old.length) return { gate, state }
  // While nobody looks, the second without a card does not run.
  if (state.at === 'off' || state.at === 'asking' || state.at === 'opening' || state.at === 'refused') return { gate: gate.goneSince === null ? gate : { ...gate, goneSince: null }, state }
  if (state.at === 'searching') {
    // In the dark nobody can tell whether the cards are gone; small ones may be the old hand, put down.
    if (state.dark || state.small) return { gate: { ...gate, goneSince: null }, state }
    const since = gate.goneSince ?? now
    return now - since >= GONE ? { gate: { old: [], goneSince: null }, state } : shut(since)
  }
  const seen = state.at === 'unsure' ? [...state.cards, ...state.candidates] : state.at === 'sure' ? state.cards : []
  const other = seen.length > 0 && !seen.some((c) => gate.old.some((o) => maybeSame(o, c)))
  return other ? { gate: { old: [], goneSince: null }, state } : shut(null)
}
