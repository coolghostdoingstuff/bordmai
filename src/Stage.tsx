// One screen lies on the stage; a change plays one of five moves, all under 400 ms (motion part of style.css).
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { doubled, type Tap } from './taps.ts'

/** Classes for the leaving and the entering screen. */
const MOVE = { answer: ['', 'm-answer'], open: ['m-open', 'm-third'], turn: ['m-turn', 'm-turn-in'], deal: ['m-deal', 'm-under'], up: ['', 'm-up'], down: ['m-down', ''], none: ['', ''] } as const
type Move = keyof typeof MOVE

/** Screens are named like `draw/12`: the part before the slash decides the move. */
function moveOf(from: string, to: string): Move {
  const [a, b] = [from, to].map((s) => s.split('/')[0]!) as [string, string]
  if (b === 'result') return 'turn'
  if (a === 'result') return b === 'night' ? 'up' : 'deal'
  if (b === 'night' || b === 'rules') return a === 'rules' ? 'down' : 'up'
  if (a === 'night' || a === 'rules') return 'down'
  if (b === 'third') return 'open'
  if (b === 'pick') return 'up'
  if (b === 'camera' || b === 'ask') return a === 'pick' ? 'down' : 'none'
  return 'answer'
}

const running = (box: HTMLElement) => box.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations === 1 && a.playState !== 'finished')

/** `still` = no move for this change, as after a step back. */
export function Stage({ id, still, children }: { id: string; still: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState({ n: 0, id, children, move: 'none' as Move })
  const [old, setOld] = useState<{ n: number; children: ReactNode } | null>(null)
  if (now.id !== id) {
    const move = still ? 'none' : moveOf(now.id, id)
    setOld(move === 'none' ? null : { n: now.n, children: now.children })
    setNow({ n: now.n + 1, id, children, move })
  } else if (now.children !== children) setNow({ ...now, children })

  useEffect(() => {
    let current = true
    void Promise.allSettled(running(box.current!).map((a) => a.finished)).then(() => {
      if (!current) return
      setOld(null)
      setNow((x) => ({ ...x, move: 'none' }))
    })
    return () => { current = false }
  }, [now.n])

  const screen = useEffectEvent(() => now.n)
  // A tap during a move ends the move at once and counts for what lies there now, unless it is half of a double tap.
  useEffect(() => {
    const stage = box.current!
    let eaten = false, before: Tap | null = null
    const down = (e: PointerEvent) => {
      const moves = running(stage), button = (e.target as Element).closest('button')
      const tap = { time: e.timeStamp, x: e.clientX, y: e.clientY, screen: screen(), button: button?.ariaLabel ?? button?.textContent ?? '' }
      eaten = doubled(before, tap)
      // A third tap in the same run is no more meant than the second.
      before = eaten ? { ...before!, time: tap.time } : tap
      if (eaten) return
      // In a list the finger may be about to scroll.
      if (!moves.length || (e.target as Element).closest('.scroll')) return
      for (const m of moves) m.finish()
      flushSync(() => setOld(null))
      eaten = true
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('button')?.click()
    }
    const click = (e: MouseEvent) => {
      if (!eaten || !e.isTrusted) return
      eaten = false
      e.stopPropagation()
      e.preventDefault()
    }
    stage.addEventListener('pointerdown', down, true)
    stage.addEventListener('click', click, true)
    return () => {
      stage.removeEventListener('pointerdown', down, true)
      stage.removeEventListener('click', click, true)
    }
  }, [])

  const [off, on] = MOVE[now.move]
  return (
    <div className="stage" ref={box}>
      {old && <div key={old.n} className={`layer old ${off}`} inert>{old.children}</div>}
      <div key={now.n} className={`layer ${on}`}>{now.children}</div>
    </div>
  )
}
