import { Fragment } from 'react'
import type { Action, State } from './night.ts'
import { Page } from './parts.tsx'

type Props = { state: State; send: (a: Action) => void; close: () => void }

const NOTES = [
  'A นับ 1 · 10 J Q K นับ 0 · เกินสิบตัดสิบออก · จั่วได้ใบเดียว',
  'สองใบแรกได้ 8 หรือ 9 เป็นป๊อก เปิดไพ่ได้เลย · ป๊อก 9 ชนะป๊อก 8',
  'เลขเหมือนกันทุกใบ หรือดอกเดียวกันทุกใบ กี่ใบ ก็กี่เด้ง มากสุด 3 เด้ง',
  'ไม่มีตอง ไม่มีการรวม แจ็ค แหม่ม คิง',
]

export function Rules({ state, send, close }: Props) {
  const r = state.rules
  const set = (rules: Partial<State['rules']>) => send({ do: 'rules', rules })
  return (
    <Page name="rules" top="ink" bot="paper" scroll up={<><header className="bar"><button type="button" onClick={close}>‹ กลับ</button></header><h1>กติกาบ้านเรา</h1></>}>
      <Rule title="บังคับจั่ว" value={r.mustDrawBelow} onPick={(mustDrawBelow) => set({ mustDrawBelow })}
        choices={[[4, 'ต่ำกว่า 4'], [5, 'ต่ำกว่า 5'], [0, 'ไม่บังคับ']]} />
      <Rule title="แต้มเท่ากัน" value={r.equal} onPick={(equal) => set({ equal })}
        choices={[['deng', 'เด้งมากกว่าชนะ'], ['tie', 'เสมอ']]} />
      <Rule title="หมอบ" value={r.fold} onPick={(fold) => set({ fold })}
        choices={[[true, 'ได้ เสียครึ่ง'], [false, 'ไม่มี']]} />
      <Rule title="เจ้ามือได้ป๊อก" value={r.dealerPok} onPick={(dealerPok) => set({ dealerPok })} note={r.dealerPok === 'stops' ? 'โอกาสชนะจึงไม่นับป๊อกของเจ้ามือ' : undefined}
        choices={[['stops', 'จบรอบเลย'], ['playersDraw', 'ยังจั่วได้']]} />
      <Rule title="เจ้ามือมักจั่วเมื่อได้" value={r.dealerDrawsTo} onPick={(dealerDrawsTo) => set({ dealerDrawsTo })} note="ใช้คิดโอกาสชนะเท่านั้น"
        choices={[[3, '0 ถึง 3'], [4, '0 ถึง 4'], [5, '0 ถึง 5']]} />
      <Rule title="คำแนะนำจากแอป" value={state.showAdvice} onPick={(on) => send({ do: 'showAdvice', on })}
        choices={[[true, 'เปิด'], [false, 'ปิด']]} />
      <div className="notes">
        {/* Words stay whole at the end of a line. */}
        {NOTES.map((n) => <p key={n}>{n.split(' ').map((word, i) => <Fragment key={i}><span>{word}</span> </Fragment>)}</p>)}
      </div>
    </Page>
  )
}

function Rule<T extends string | number | boolean>({ title, note, value, choices, onPick }: { title: string; note?: string; value: T; choices: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="rule" role="group" aria-label={title}>
      <b>{title}</b>
      <div className="choices">
        {choices.map(([v, label]) => <button key={label} type="button" className={`btn ${v === value ? 'on' : ''}`} aria-pressed={v === value} onClick={() => onPick(v)}>{label}</button>)}
      </div>
      {note && <small>{note.split(' · ').map((n) => <span key={n}>{n}</span>)}</small>}
    </div>
  )
}
