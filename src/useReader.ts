// Runs the reader for the screens: opens it, lets it sleep, and keeps it from reading the old hand again.
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Held } from './cards.ts'
import { GONE, idle, pass, type Gate, type Reader, type ReaderState, type Wanted } from './reader.ts'

const NONE: ReaderState = { at: 'refused' }
/** With nothing to do for so long the camera sleeps. */
const NAP = 120_000

/** `sheet` = a page lies over the game. `old` = cards that may still lie before the camera when the page opens. */
export function useReader(reader: Reader | null, wanted: Wanted | null, sheet: boolean, old: Held[]) {
  const [seen, setSeen] = useState(reader?.state() ?? NONE)
  const link = useRef({ gate: { old, goneSince: null } as Gate, check: () => {} })

  useEffect(() => {
    if (!reader) return
    let timer = 0
    const check = () => {
      const now = Date.now(), { gate, state } = pass(link.current.gate, reader.state(), now)
      link.current.gate = gate
      setSeen((before) => (before.at === 'searching' && state.at === 'searching' && before.dark === state.dark && before.small === state.small ? before : state))
      clearTimeout(timer)
      if (gate.goneSince !== null) timer = window.setTimeout(check, gate.goneSince + GONE - now + 10)
    }
    link.current.check = check
    const end = reader.subscribe(check)
    if (reader.opensItself !== false) reader.start()
    return () => {
      end()
      clearTimeout(timer)
      reader.stop()
    }
  }, [reader])

  // On a hidden page or under a sheet the camera is off. It comes back by itself only if it ran before.
  const [hidden, setHidden] = useState(document.hidden)
  useEffect(() => {
    // At once: a hidden page may be frozen before React gets to it.
    const show = () => flushSync(() => setHidden(document.hidden))
    document.addEventListener('visibilitychange', show)
    return () => document.removeEventListener('visibilitychange', show)
  }, [])
  const rest = hidden || sheet
  useEffect(() => {
    if (!reader || !rest || ['off', 'refused'].includes(reader.state().at)) return
    reader.stop()
    return () => reader.start()
  }, [reader, rest])

  /** These cards are done with: not to be read again before they have left the picture. */
  const block = (cards: Held[]) => {
    link.current.gate = { old: cards, goneSince: null }
    link.current.check()
  }

  const key = wanted ? JSON.stringify(wanted) : ''
  useEffect(() => reader?.look(key ? (JSON.parse(key) as Wanted) : null), [reader, key])

  useEffect(() => {
    if (!reader || !idle(seen, !!key)) return
    const nap = window.setTimeout(() => reader.stop(), NAP)
    return () => clearTimeout(nap)
  }, [reader, seen, key])

  return { seen, block }
}
