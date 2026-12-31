// The screens of a round. Each shows what it is given and reports taps; what comes next is decided in App.tsx.
import type { ReactNode } from 'react'
import type { Advice, Odds } from './advice.ts'
import { SUIT } from './art.ts'
import { guesses, type Card as RealCard, type Held, type Suit } from './cards.ts'
import { canFold, dealerDengs, type Round } from './night.ts'
import { Bar, Card, deng, Fan, Figure, Icon, Page, Picture, Pip, Points, whyDeng, Word } from './parts.tsx'
import type { Reader, ReaderState } from './reader.ts'
import type { Hand, Outcome, Rules } from './rules.ts'
import { handName, percent, signed, specialName } from './words.ts'

/** The top row, the same on all of them. */
type Top = { bar: ReactNode }
type Tell = { onTell: (o: Outcome) => void }

const Trio = ({ onTell }: Tell) => (
  <div className="trio">
    <button type="button" className="btn won" onClick={() => onTell('win')}><Pip suit="H" />ชนะ<Pip suit="H" /></button>
    <button type="button" className="btn tie" onClick={() => onTell('tie')}><Pip suit="D" />เสมอ<Pip suit="D" /></button>
    <button type="button" className="btn lost" onClick={() => onTell('lose')}><Pip suit="S" />แพ้<Pip suit="S" /></button>
  </div>
)

const Chance = ({ odds }: { odds: Odds }) => <p className="odds">โอกาสชนะ <b>{percent(odds.win)}</b></p>

export type OnLost = { onDeng: (n: number) => void; onFolded: () => void }
/** The dealer's multiple, or folded, for a round just lost. Nothing to choose = nothing there. */
export function Deal({ round, rules, onDeng, onFolded }: { round: Round; rules: Rules } & OnLost) {
  const dengs = dealerDengs(round, rules), fold = canFold(round.cards, rules)
  if (round.outcome !== 'lose' || dengs.length + Number(fold) < 2) return null
  return (
    <div className="deal">
      {dengs.map((n) => {
        const on = !round.folded && round.score === -n
        return <button key={n} type="button" className={`btn ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`เจ้าได้ ${n} เด้ง`} onClick={() => onDeng(n)}>{n}</button>
      })}
      {fold && <button type="button" className={`btn wide ${round.folded ? 'on' : ''}`} aria-pressed={round.folded} onClick={onFolded}>หมอบ ½</button>}
    </div>
  )
}

const RESULT: Record<Outcome, string> = { win: 'ชนะ', tie: 'เสมอ', lose: 'แพ้' }
export const LastRound = ({ round }: { round: Round }) => <>รอบที่แล้ว {RESULT[round.outcome]} <b>{signed(round.score)}</b></>

// ---- With the camera

/** Where the cards should be: four corners and a thin line each. `view` = the part of the picture that is shown. */
const PLACES = [[-13, 64, 330], [8, 150, 318]]
const Guide = ({ view = '0 0 402 874', third }: { view?: string; third?: boolean }) => (
  <svg className="guide" viewBox={view} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {PLACES.slice(third ? 1 : 0).map(([turn, x, y]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${turn} 100 280)`} stroke="#FFFAEE">
        <rect width="200" height="280" rx="16" fill="#FFFAEE1f" strokeWidth="2" strokeOpacity=".55" />
        <path d="M0 54V16A16 16 0 0 1 16 0H48M152 0h32a16 16 0 0 1 16 16v38M200 226v38a16 16 0 0 1-16 16h-32M48 280H16a16 16 0 0 1-16-16v-38" fill="none" strokeWidth="7" strokeLinecap="round" />
      </g>
    ))}
  </svg>
)
const PickButton = ({ onPick }: { onPick: () => void }) => <button type="button" className="btn solid" onClick={onPick}><Icon name="hand" />เลือกไพ่เอง</button>

type CameraProps = Top & { reader: Reader; seen: ReaderState; onPick: () => void; onWake: () => void; last: ReactNode }
/** The camera waits for two cards, or reads them. `last` = the line about the round before. */
export function Camera({ bar, reader, seen, onPick, onWake, last }: CameraProps) {
  const pick = <PickButton onPick={onPick} />
  if (seen.at === 'off')
    return (
      <Page name="cam nap" top="ink" bot="paper" up={<>{bar}<div className="rest"><div className="fan"><Card /><Card /></div>
        <button type="button" className="btn other" onClick={onWake}><Icon name="camera" />&nbsp; แตะเพื่อเปิดกล้อง</button></div></>}>
        <h1>กล้องพักอยู่</h1>{pick}
      </Page>
    )
  if (seen.at === 'asking' || seen.at === 'opening')
    return <Page name="cam nap" top="ink" bot="paper" up={<>{bar}<div className="rest"><div className="fan"><Card /><Card /></div></div></>}><h1>{seen.at === 'asking' ? <>กดอนุญาต<br />ให้ใช้กล้อง</> : <>กำลังเปิด<br />กล้อง</>}</h1>{pick}</Page>

  const reading = seen.at === 'reading' || seen.at === 'sure' ? seen : null, covered = seen.at === 'reading' && seen.covered
  const picture = <><Picture reader={reader} />{!reading && <Guide />}<div className="shade" /></>
  return (
    <Page name="cam" top="ink" bot="paper" back={picture} up={<>{bar}{!reading && last}</>}>
      {reading ? (
        <>
          <h1 role="status">{covered ? <>นิ้วบัง<br />มุมไพ่</> : <>เห็นแล้ว<br />ถือนิ่งแป๊บนึง</>}</h1>
          <div className="right">
            <div className="slots">
              {[0, 1].map((i) => (reading.cards[i] ? <Card key={i} small card={reading.cards[i]} className="m-flip" /> : <span key={i} className="wait"><Card /></span>))}
            </div>
            {pick}
          </div>
        </>
      ) : (
        <><h1 role="status">{seen.at === 'searching' && seen.dark ? <>มืดไป<br />หันเข้าหาไฟ</> : seen.at === 'searching' && seen.small ? <>ยกไพ่ 2 ใบ<br />ใกล้กล้องอีก</> : <>ยกไพ่ 2 ใบ<br />ให้กล้องดู</>}</h1>{pick}</>
      )}
    </Page>
  )
}

type AskProps = Top & { reader: Reader; candidates: RealCard[]; held: Held[]; onCard: (c: RealCard) => void; onOther: () => void }
/** One card was not sure: up to four guesses, one tap. */
export const Ask = ({ bar, reader, candidates, held, onCard, onOther }: AskProps) => (
  <Page name="cam ask" top="ink" bot="paper" back={<><Picture reader={reader} /><div className="shade" /></>} up={bar}>
    <div className="row"><h1>ใบนี้ไพ่อะไร</h1><button type="button" className="btn solid" onClick={onOther}>ไพ่อื่น</button></div>
    <div className="guess">
      {(candidates.length > 1 ? candidates.slice(0, 4) : candidates.flatMap((c) => guesses(c, held))).map((c) => <Card key={c} small card={c} onTap={() => onCard(c)} />)}
    </div>
  </Page>
)

type SameSuitProps = Top & { reader: Reader; cards: Held[]; onSame: (same: boolean) => void }
/** Two cards tapped as one suit, the third read by the camera. */
export const SameSuit = ({ bar, reader, cards, onSame }: SameSuitProps) => (
  <Page name="cam ask" top="ink" bot="paper" back={<><Picture reader={reader} /><div className="shade" /></>} up={bar}>
    <div className="row"><h1>ดอกเดียวกันไหม</h1></div>
    <div className="guess">{cards.map((c, i) => <Card key={i} small card={c} />)}</div>
    <div className="yesno">
      <button type="button" className="btn solid" onClick={() => onSame(true)}>ใช่</button>
      <button type="button" className="btn solid" onClick={() => onSame(false)}>ไม่ใช่</button>
    </div>
  </Page>
)

// ---- The answers

type HandProps = Top & { cards: Held[]; hand: Hand; onFix: (i: number) => void }
/** The camera for the third card; null = the third card is picked by hand. */
export type ThirdBy = { reader: Reader; seen: ReaderState; onWake: () => void } | null

function Live({ by, onPick }: { by: ThirdBy; onPick: () => void }) {
  if (!by) return <Card className="live" label="ใส่ใบที่ 3" tag="แตะใส่" onTap={onPick} />
  if (by.seen.at === 'off') return <button type="button" className="live off-air" aria-label="แตะเพื่อเปิดกล้อง" onClick={by.onWake}><Icon name="camera" /></button>
  return <div className={`live ${by.seen.at === 'reading' ? 'near' : ''}`}><Picture reader={by.reader} />{by.seen.at !== 'reading' && <Guide third view="85 220 330 462" />}</div>
}

type QuitProps = { cards: Held[]; rules: Rules; onQuit: () => void }
/** The dealer's pok ends the round, or I fold: only what the house rules allow. */
function Quit({ cards, rules, onQuit }: QuitProps) {
  const label = [rules.dealerPok === 'stops' && 'เจ้าป๊อก', canFold(cards, rules) && 'หมอบ'].filter(Boolean).join(' / ')
  return label ? <button type="button" onClick={onQuit}><Icon name="crown" />{label}</button> : null
}

type DrawProps = HandProps & QuitProps & { advice: Advice; showOdds: boolean; by: ThirdBy; onPick: () => void; onStay: () => void }
export const Draw = ({ bar, cards, hand, rules, advice, showOdds, by, onFix, onPick, onStay, onQuit }: DrawProps) => (
  <Page name={`draw ${advice.byRule ? 'must' : ''}`} top="red" bot="ink" up={
    <>
      {bar}
      <div className="hand"><Points hand={hand} /><Fan cards={cards} onFix={onFix} /><Live by={by} onPick={onPick} /></div>
      {advice.byRule && <p className="why">ไม่ถึง {rules.mustDrawBelow} ต้อง</p>}
      <Word text="จั่ว" />
      {showOdds && <Chance odds={advice.draw} />}
      {by
        ? <p className="next"><Icon name="camera" />{by.seen.at === 'searching' && by.seen.dark ? 'มืดไป หันเข้าหาไฟ' : by.seen.at === 'searching' && by.seen.small ? 'ได้ใบที่ 3 แล้ว ยกใกล้กล้องอีก' : by.seen.at === 'reading' && by.seen.covered ? 'นิ้วบังมุมไพ่' : 'ได้ใบที่ 3 แล้ว ยกให้กล้องดู'}</p>
        : <button type="button" className="next" onClick={onPick}><Icon name="hand" />ได้ใบที่ 3 แล้ว แตะใส่ไพ่</button>}
    </>
  }>
    <button type="button" className="btn other" onClick={onStay}>{advice.byRule ? 'ไม่จั่ว ขออยู่' : 'ขออยู่'}{showOdds && <b>{percent(advice.stay.win)}</b>}</button>
    <div className="quiet">
      {by && <button type="button" onClick={onPick}><Icon name="hand" />เลือกไพ่เอง</button>}
      <Quit cards={cards} rules={rules} onQuit={onQuit} />
    </div>
  </Page>
)

type StayProps = HandProps & Tell & { advice: Advice; showOdds: boolean; onDraw: () => void }
export const Stay = ({ bar, cards, hand, advice, showOdds, onFix, onDraw, onTell }: StayProps) => (
  <Page name="stay" top="ink" bot="paper" up={
    <>{bar}<div className="hand"><Points hand={hand} /><Fan cards={cards} onFix={onFix} /></div><Word text="อยู่" /><Chance odds={advice.stay} /></>
  }>
    <button type="button" className="btn other" onClick={onDraw}>ขอจั่ว{showOdds && <b>{percent(advice.draw.win)}</b>}</button>
    <Trio onTell={onTell} />
  </Page>
)

type ChooseProps = HandProps & QuitProps & { by: ThirdBy; onPick: () => void; onDraw: () => void; onStay: () => void }
/** Advice off: my points are the big word, both ways are equal. */
export const Choose = ({ bar, cards, hand, rules, by, onFix, onPick, onDraw, onStay, onQuit }: ChooseProps) => (
  <Page name="off" top="ink" bot="paper" up={
    <>{bar}<div className="hand"><Fan cards={cards} onFix={onFix} /><Live by={by} onPick={onPick} /></div><Word text={`${hand.points}`} /><p className="why">แต้ม{hand.deng > 1 && ` ${deng(hand)}`}</p></>
  }>
    <div className="pair"><button type="button" className="btn d" onClick={onDraw}>จั่ว</button><button type="button" className="btn s" onClick={onStay}>อยู่</button></div>
    <div className="quiet">
      {by && <button type="button" onClick={onPick}><Icon name="hand" />เลือกไพ่เอง</button>}
      <Quit cards={cards} rules={rules} onQuit={onQuit} />
    </div>
  </Page>
)

/** One pip for each ten percent; all ten only when it is certain. */
const TEN = [[6.5, 7], [93.5, 7], [50, 7], [6.5, 29], [93.5, 29], [6.5, 71], [93.5, 71], [50, 93], [6.5, 93], [93.5, 93]]
const pips = (p: number) => (p > 1 - 1e-9 ? 10 : Math.min(9, Math.round(p * 10)))

export function Third({ bar, cards, hand, odds, onFix, onTell }: HandProps & Tell & { odds: Odds }) {
  const name = specialName(hand), n = pips(odds.win)
  return (
    <Page name={`third ${name ? 'named' : ''}`} top="paper" up={
      <>
        {bar}
        <div className="hand">{!name && <Points hand={hand} />}<Fan cards={cards} onFix={onFix} /></div>
        {name && <p className="why">{handName(hand)}</p>}
        <div className="ten">
          {TEN.map(([x, y], i) => (
            <svg key={i} className={`pip ${i < n ? '' : 'no'}`} style={{ '--n': i, left: `${x}%`, top: `${y}%`, transform: y! > 50 ? 'rotate(180deg)' : undefined } as React.CSSProperties} viewBox="0 0 100 100" aria-hidden="true"><path d={SUIT.H} fill="currentColor" /></svg>
          ))}
          <div><strong>{percent(odds.win).slice(0, -1)}<small>%</small></strong><p>โอกาสชนะเจ้า</p></div>
        </div>
        <Trio onTell={onTell} />
      </>
    } />
  )
}

const PokWord = ({ points }: { points: number }) => (
  <div className="pokw"><svg viewBox="-26 -108 304 126" role="img" aria-label={`ป๊อก ${points}`}>
    <g stroke="var(--ink)" strokeWidth="15" fill="var(--ink)"><text y="-8" className="p">ป๊อก</text><text x="164" className="n">{points}</text></g>
    <text y="-8" fill="var(--paper)" className="p">ป๊อก</text><text x="164" fill="var(--yel)" className="n">{points}</text>
  </svg></div>
)

export const Pok = ({ bar, cards, hand, odds, onFix, onTell }: HandProps & Tell & { odds: Odds }) => (
  <Page name="pok" top="yel" rays bot="paper" back={<Figure rank={hand.points === 9 ? 'K' : 'Q'} />} band={<><div className="band" /><PokWord points={hand.points} /></>} up={bar}>
    <div className="hand"><Fan cards={cards} onFix={onFix} /><div className="deng">{hand.deng > 1 ? <><b>{deng(hand)}</b><span>{whyDeng(cards)}</span></> : <b>{hand.points} แต้ม</b>}</div></div>
    <Chance odds={odds} />
    <Trio onTell={onTell} />
  </Page>
)

// ---- The moment after a result

const RAIN: [Suit, number, number, number, number][] = [['H', 6, 17, 40, -18], ['S', 82, 15, 46, 16], ['D', 90, 43, 30, 10], ['C', 3, 46, 42, -12], ['H', 80, 62, 44, 24], ['D', 12, 66, 34, -30], ['S', 44, 13, 24, 8], ['C', 68, 41, 22, -20], ['D', 26, 42, 20, 14]]
const Rain = () => (
  <div className="rain" aria-hidden="true">
    {RAIN.map(([suit, x, y, z, a], n) => (
      <i key={n} style={{ left: `${x}%`, top: `${y * 0.82}%`, width: z, rotate: `${a}deg`, '--k': ['var(--yel)', '#7F9BEB', 'var(--paper)'][n % 3], '--n': n } as React.CSSProperties}><Pip suit={suit} /></i>
    ))}
  </div>
)

type ResultProps = Top & { round: Round; rules: Rules; reader: Reader | null; onNext: () => void } & OnLost
export function Result({ bar, round, rules, reader, onNext, onDeng, onFolded }: ResultProps) {
  const { outcome, hand, cards, score } = round, ink = outcome === 'tie' ? 'var(--ink)' : undefined
  const name = hand.kind === 'pok' ? `ป๊อก ${hand.points}` : specialName(hand) ?? `${hand.points} แต้ม`
  return (
    <Page name={`res ${outcome === 'tie' ? 'even' : outcome}`} top={outcome === 'win' ? 'blue' : outcome === 'tie' ? 'paper' : 'dim'} rays={outcome === 'win'} bot="ink"
      back={outcome === 'win' && <Rain />} under={reader && <div className="see"><Picture reader={reader} /><Guide view="0 215 402 280" /></div>} onTap={onNext} up={
        <>
          {bar}
          <Word text={RESULT[outcome]} fill={ink} />
          <Word text={signed(score)} className="score" fill={outcome === 'win' ? 'var(--yel)' : ink} />
          {outcome === 'lose' ? (
            <><p className="asks">เจ้าได้กี่เด้ง ไม่กดก็ได้</p><Deal round={round} rules={rules} onDeng={onDeng} onFolded={onFolded} /></>
          ) : (
            <div className="hand"><Fan cards={cards} /><div className="deng"><b>{name}</b>{hand.deng > 1 && <span>{deng(hand)}</span>}</div></div>
          )}
        </>
      }>
      <button type="button" className="tag" onClick={onNext}>{reader ? 'รอบหน้ายกไพ่ได้เลย' : 'รอบหน้าเลือกไพ่ได้เลย'}</button>
    </Page>
  )
}

export { Bar }
