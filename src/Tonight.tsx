import { useState } from 'react'
import { stats, type Action, type State, type Tally } from './night.ts'
import { Card, deng, Fan, Page, Word } from './parts.tsx'
import { signed, specialName } from './words.ts'

type Props = { state: State; send: (a: Action) => void; close: () => void; openRules: () => void }
const TILE = { win: 'won', tie: 'tie', lose: 'lost' }
/** So many of the last rounds are there without asking for all. */
const LAST = 12

export function Tonight({ state, send, close, openRules }: Props) {
  const { rounds } = state, t = stats(rounds), best = t.best
  const [all, setAll] = useState(false)
  const [asking, setAsking] = useState(false)
  const up = (
    <>
      <header className="bar"><button type="button" onClick={close}>‹ เล่นต่อ</button><span /><button type="button" className="night" onClick={openRules}>กติกา ›</button></header>
      <div className="sum"><h1>คืนนี้</h1><Word text={signed(t.score)} fill="var(--yel)" right /></div>
      {best && <p className="wtl"><span><b>{t.win}</b>ชนะ</span><span><b>{t.tie}</b>เสมอ</span><span><b>{t.lose}</b>แพ้</span></p>}
    </>
  )
  if (!best) return <Page name="night" top="ink" bot="paper" up={up}><div className="none"><div className="fan"><Card /><Card /></div><p>ยังไม่ได้เล่น</p></div></Page>
  return (
    <Page name={`night ${all ? 'long' : ''}`} top={t.score < 0 ? 'ink' : 'blue'} bot="paper" scroll up={up}>
      <div className="tiles">
        {rounds.slice(all ? 0 : -LAST).map((r, i) => <span key={i} className={`btn ${TILE[r.outcome]}`}>{signed(r.score)}</span>)}
      </div>
      <dl className="vs"><Way label="ทำตามแอป" t={t.followed} /><Way label="ขัดใจแอป" t={t.overrode} /></dl>
      <div className="best">
        <p>มือดีสุด<b>{best.hand.kind === 'pok' ? `ป๊อก ${best.hand.points}` : specialName(best.hand) ?? `${best.hand.points} แต้ม`}</b>{best.hand.deng > 1 && <small>{deng(best.hand)}</small>}</p>
        <Fan cards={best.cards} />
      </div>
      <div className="texts">
        {asking ? (
          <>
            <button type="button" className="text" onClick={() => { send({ do: 'restart' }); setAsking(false); setAll(false) }}>ล้างคืนนี้</button>
            <button type="button" className="text" onClick={() => setAsking(false)}>ไม่ล้าง</button>
          </>
        ) : (
          <>
            {rounds.length > LAST && <button type="button" className="text" onClick={() => setAll(!all)}>{all ? 'ดู 12 รอบล่าสุด' : 'ดูทั้งหมด'}</button>}
            <button type="button" className="text" onClick={() => setAsking(true)}>เริ่มนับใหม่</button>
          </>
        )}
      </div>
    </Page>
  )
}

const Way = ({ label, t }: { label: string; t: Tally }) => (
  <div><dt>{label}</dt><dd className={t.score > 0 ? 'plus' : ''}>{signed(t.score)}</dd><dd className="of">{t.count ? `${t.count} ครั้ง ชนะ ${t.win}` : 'ยังไม่มี'}</dd></div>
)
