// Picking cards by hand: ranks only, no confirm. "Same suit" before the last rank when all cards share one.
import { useEffect, useState, type ReactNode } from 'react'
import { canShare, canTap, oneSuit, RANKS, rankOf, tapped, type Held } from './cards.ts'
import { Card, Figure, Icon, Page } from './parts.tsx'

type Props = {
  /** The top row; it gets what "back" does here. */
  bar: (onUndo: (() => void) | undefined) => ReactNode
  /** The slots: cards that are there, null = to fill. */
  start: (Held | null)[]
  /** So many of them were tapped already, and can be taken back. */
  had: number
  /** The card to correct; else the first empty slot is filled. */
  fix?: number
  title: ReactNode
  note?: ReactNode
  /** Above the keys until the first key is tapped: the dealer's multiple after a lost round. */
  extra?: ReactNode
  onCards: (cards: Held[]) => void
  /** Back with nothing left to take back. */
  onBack: (() => void) | undefined
  /** Only where there is a camera. */
  onCamera?: (() => void) | undefined
  /** The keys do not take taps now. */
  deaf: () => boolean
  /** Something is filled in here that would be lost with the page. */
  onHalf: (half: boolean) => void
}

export function Pick({ bar, start, had, fix, title, note, extra, onCards, onBack, onCamera, deaf, onHalf }: Props) {
  const [slots, setSlots] = useState(start)
  const [at, setAt] = useState(fix ?? start.indexOf(null))
  const [same, setSame] = useState(fix !== undefined && oneSuit(start.filter((c) => c !== null)))
  /** The slots filled by a tap, in that order, and what was there before. */
  const [taps, setTaps] = useState(() => start.slice(0, had).map((_, i): [number, Held | null] => [i, null]))
  const half = taps.length > 0
  useEffect(() => {
    onHalf(half)
    return () => onHalf(false)
  }, [half, onHalf])
  const others = slots.filter((c, i): c is Held => c !== null && i !== at)
  const shared = same && canShare(others)

  const tap = (rank: (typeof RANKS)[number]) => {
    const next = slots.with(at, `${rank}?`), empty = next.indexOf(null)
    if (empty >= 0) {
      setSlots(next)
      setAt(empty)
      setTaps([...taps, [at, slots[at]!]])
      return
    }
    const cards = tapped(others, rank, shared), mine = cards.pop()!
    onCards(cards.toSpliced(at, 0, mine))
  }
  const last = taps.at(-1)
  const takeBack = () => {
    setSlots(slots.with(...last!))
    setAt(last![0])
    setTaps(taps.slice(0, -1))
  }
  const back = last === undefined ? onBack : takeBack

  return (
    <Page name={`pick ${slots.length > 2 ? 'of3' : ''} ${extra && !taps.length ? 'more' : ''}`} top="paper" bot="ink" up={
      <>
        {bar(back)}
        <div className="headr">
          <h1>{title}{note && <small>{note}</small>}</h1>
          <div className="slots">
            {slots.map((c, i) => (i === at || !c
              ? <Card key={`${i}-`} card={i === at && fix !== undefined && c ? c : undefined} small className={i === at ? 'now' : ''} />
              : <Card key={`${i}${c}`} card={c} small className={c === start[i] ? '' : 'm-flip'} label={`แก้ ${rankOf(c)}`} onTap={() => setAt(i)} />))}
          </div>
        </div>
      </>
    }>
      {!taps.length && extra}
      <div className="keys" onClickCapture={(e) => deaf() && e.stopPropagation()}>
        {RANKS.map((r) => {
          const court = 'JQK'.includes(r), used = others.some((c) => rankOf(c) === r)
          return (
            <button key={r} type="button" className={`btn key ${used ? 'had' : ''} ${court ? 'court' : ''} ${court && r !== 'K' ? 'flip' : ''}`} disabled={!canTap(others, r, shared)} onClick={() => tap(r)}>
              {court && <Figure rank={r} />}{r}
            </button>
          )
        })}
        <button type="button" className={`btn key same ${shared ? 'on' : ''}`} aria-pressed={shared} disabled={!canShare(others)} onClick={() => setSame(!same)}>ดอกเดียวกัน</button>
        <button type="button" className="btn key del" aria-label="ลบ" disabled={last === undefined} onClick={takeBack}><Icon name="undo" /></button>
      </div>
      {onCamera && <button type="button" className="btn solid light" onClick={onCamera}><Icon name="camera" />ใช้กล้อง</button>}
    </Page>
  )
}
