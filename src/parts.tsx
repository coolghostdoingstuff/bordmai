// The parts every screen is made of: the frame with its two halves, cards, words, buttons.
import { useEffect, useRef, type ReactNode } from 'react'
import { backArt, cardArt, figureArt, smallArt, SUIT } from './art.ts'
import { oneSuit, rankOf, suitOf, type Held, type Suit } from './cards.ts'
import type { Reader } from './reader.ts'
import type { Hand } from './rules.ts'

const ICONS = {
  undo: <path d="M8.5 5 4 9.500 8.500 14M4.500 9.500H14a5.500 5.500 0 0 1 0 11h-3" />,
  camera: <><path d="M3 8.500a2 2 0 0 1 2-2h2.500L9 4h6l1.500 2.500H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /><circle cx="12" cy="13" r="3.700" /></>,
  hand: <><rect x="3.500" y="6" width="10" height="14.500" rx="1.800" transform="rotate(-8 8.500 13)" /><path d="M12.500 4.300l6.300 1.100a1.800 1.800 0 0 1 1.400 2.100l-2 11" /></>,
  crown: <path d="M4 18 3 7.500l5 4 4-6.500 4 6.500 5-4L20 18Z" />,
}
export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
)

export const Pip = ({ suit }: { suit: Suit }) => <svg className="pip" viewBox="0 0 100 100" aria-hidden="true"><path d={SUIT[suit]} fill="currentColor" /></svg>

// ---- Cards

const SUIT_NAME = { H: ' โพแดง', D: ' ข้าวหลามตัด', S: ' โพดำ', C: ' ดอกจิก', '?': '', '*': '' }
const nameOf = (c: Held) => `${rankOf(c)}${SUIT_NAME[suitOf(c)]}`

type CardProps = { card?: Held; small?: boolean; className?: string; label?: string; tag?: string; onTap?: (() => void) | undefined }
/** A card; without `card` its back. With `onTap` it is a button. */
export function Card({ card, small, className = '', label, tag, onTap }: CardProps) {
  const art = { __html: card ? (small ? smallArt(card) : cardArt(card)) : backArt() }
  const cls = `card ${className}`, says = label ?? (card ? nameOf(card) : undefined)
  if (onTap) return <button type="button" className={cls} aria-label={says} data-label={tag} onClick={onTap} dangerouslySetInnerHTML={art} />
  return <span className={cls} role={says ? 'img' : undefined} aria-label={says} dangerouslySetInnerHTML={art} />
}
export const Figure = ({ rank }: { rank: string }) => <span className="fig" dangerouslySetInnerHTML={{ __html: figureArt(rank) }} />

/** My cards in the hand. A tap on one opens the keys to correct it. */
export const Fan = ({ cards, onFix }: { cards: Held[]; onFix?: (i: number) => void }) => (
  <div className={`fan ${cards.length > 2 ? 'three' : ''}`}>
    {/* The same card can be there twice when its suit is not known. */}
    {cards.map((c, i) => <Card key={`${i}${c}`} card={c} label={onFix && `แก้ ${nameOf(c)}`} onTap={onFix && (() => onFix(i))} />)}
  </div>
)

export const deng = (h: Hand) => `${h.deng} เด้ง`
/** Why two cards count double. */
export const whyDeng = (cards: Held[]) => (oneSuit(cards) ? 'ดอกเดียวกัน' : 'เลขเหมือนกัน')

/** The points beside my cards. */
export const Points = ({ hand }: { hand: Hand }) => (
  <div className="idx"><b>{hand.points}</b><span>แต้ม</span>{hand.deng > 1 && <span className="x">{deng(hand)}</span>}</div>
)

// ---- The big words: SVG text in a box measured for that word, so that no tone mark is cut or touches anything.
// [x, y, width, height] of the letters at 100 units, Plex Sans Thai 700. A new word needs its own.
const BOX: Record<string, [number, number, number, number]> = {
  จั่ว: [1, -104, 105, 105], อยู่: [4, -85, 110, 121], ชนะ: [4, -58, 150, 59], แพ้: [8, -92, 132, 92], เสมอ: [8, -58, 206, 59],
}
const boxOf = (t: string) => BOX[t] ?? [5, -71, [...t].reduce((w, c) => w + (c === '½' ? 86 : 60), 0) - 8, 72]
const PAD = 7.5

/** `fill` = letters, `deep` = the flat ground inside the contour. */
export function Word({ text, className = '', fill = 'var(--paper)', right }: { text: string; className?: string; fill?: string; right?: boolean }) {
  const [x, y, w, h] = boxOf(text)
  return (
    <div className={`word ${className}`}>
      <svg viewBox={`${x - PAD} ${y - PAD} ${w + PAD * 2} ${h + PAD * 2}`} preserveAspectRatio={right ? 'xMaxYMid' : 'xMidYMid'} role="img" aria-label={text}>
        <text fill={fill} stroke={fill} strokeWidth={PAD * 2 - 2}>{text}</text>
        <text fill="var(--deep)" stroke="var(--deep)" strokeWidth={PAD * 2 - 4.4}>{text}</text>
        <text fill={fill} stroke={fill} strokeWidth="1.6">{text}</text>
      </svg>
    </div>
  )
}

/** The teasing line, read after the answer. It lies over the page, so it moves nothing and takes no tap. */
export const Joke = ({ text }: { text: string }) => <p className="joke"><span>{text}</span></p>

// ---- The frame

type Color = 'red' | 'ink' | 'blue' | 'dim' | 'paper' | 'yel'
type PageProps = {
  name: string
  top: Color
  /** Without it the upper half is the whole card. */
  bot?: Color
  rays?: boolean
  /** Drawn on the halves, behind the frame. */
  back?: ReactNode
  under?: ReactNode
  /** Instead of the woven band. */
  band?: ReactNode
  up: ReactNode
  /** Laid over the band. */
  joke?: string | null
  children?: ReactNode
  scroll?: boolean
  onTap?: () => void
}
const light = (c: Color) => c === 'paper' || c === 'yel'

/** The phone as a playing card: `up` stands on the upper half, the children on the lower one. */
export const Page = ({ name, top, bot, rays, back, under, band, up, joke, children, scroll, onTap }: PageProps) => (
  // A tap anywhere ends the moment after a result; the button in it does the same, so nothing is lost for a keyboard.
  // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
  <main className={`ph ${light(top) ? 'bright' : ''}`} onClick={onTap && ((e) => (e.target as Element).closest('button') || onTap())}>
    <div className={`face ${name}`}>
      {bot && <div className={`half bot ${bot}`}><i />{under}</div>}
      <div className={`half top ${top} ${rays ? 'rays' : ''}`}><i />{back}</div>
      {bot && (band ?? <div className="sash" />)}
      <section className={`up ${light(top) ? 'onp' : ''} ${top}`}>{up}</section>
      {joke && <Joke text={joke} />}
      {children && <section className={`dn ${bot && light(bot) ? 'onp' : ''} ${scroll ? 'scroll' : ''}`}>{children}</section>}
    </div>
  </main>
)

/** The top row while playing. */
export const Bar = ({ round, night, onUndo, onNight }: { round: number; night: string; onUndo?: (() => void) | undefined; onNight: () => void }) => (
  <header className="bar">
    <button type="button" className="undo" disabled={!onUndo} onClick={onUndo}><Icon name="undo" />ย้อน</button>
    <span>รอบ {round}</span>
    <button type="button" className="night" onClick={onNight}>คืนนี้ <b>{night}</b> ›</button>
  </header>
)

/** The live picture of the reader, filling its box. */
export function Picture({ reader }: { reader: Reader }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => reader.show(box.current!), [reader])
  return <div className="pic" ref={box} />
}
