// What is on the screen, and what a tap or a card read by the camera does. The rounds themselves live in night.ts.
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { adviceFor, oddsFor } from './advice.ts'
import { answerJoke, resultJoke, teller } from './captions.ts'
import { askSuit, shareSuit, type Card, type Held } from './cards.ts'
import { act, load, save, stats, stepOf, type Action } from './night.ts'
import { Pick } from './Pick.tsx'
import { newOnes, type Reader, type Wanted } from './reader.ts'
import { evaluate } from './rules.ts'
import { Rules } from './Rules.tsx'
import { Ask, Bar, Camera, Choose, Deal, Draw, LastRound, Pok, Result, SameSuit, Stay, Third, type ThirdBy } from './Screens.tsx'
import { Stage } from './Stage.tsx'
import { DEAF } from './taps.ts'
import { Tonight } from './Tonight.tsx'
import { useAwake } from './useAwake.ts'
import { useReader } from './useReader.ts'
import { useUpdate } from './useUpdate.ts'
import { NO_CAMERA, signed } from './words.ts'

/**
 * `keys`: picking by hand; `fix` = correct this card of mine, `had` = cards known already.
 * `suit`: do these cards share a suit?
 */
type Page = { at: 'play' } | { at: 'keys'; fix?: number; had?: Held[] } | { at: 'suit'; cards: Held[] } | { at: 'night' } | { at: 'rules' }
const PLAY: Page = { at: 'play' }
/** The moment after a result. */
const MOMENT = 1800
const tell = teller(() => localStorage)

export function App({ reader }: { reader: Reader | null }) {
  const [state, setState] = useState(() => load(() => localStorage, new Date()))
  const [page, setPage] = useState<Page>(PLAY)
  const [moment, setMoment] = useState(false)
  /** The last change was a step back: the screen changes without a move. */
  const [still, setStill] = useState(false)
  /** The first of two cards is tapped. */
  const [half, setHalf] = useState(false)
  /** When the moment last ended by itself. */
  const ended = useRef(-DEAF)
  const { rules, play, rounds, showAdvice } = state
  const cards = play.cards, last = rounds.at(-1), step = stepOf(state)
  const result = moment && !!last && step === 'read'

  // A third card is looked for as soon as the advice says draw. The reader rests on every other page.
  const wanted: Wanted | null = page.at !== 'play' ? null
    : step === 'read' ? { want: 2, known: [] }
    : step === 'draw' || step === 'choose' ? { want: 3, known: cards } : null
  const { seen, block } = useReader(reader, wanted, page.at !== 'play' && page.at !== 'suit', cards.length ? [] : last?.cards ?? [])
  const camera = reader && seen.at !== 'refused' ? reader : null

  useEffect(() => save(() => localStorage, state), [state])
  useAwake(state)
  useUpdate(step === 'read' && !result && !half && (page.at === 'play' || page.at === 'keys') && !['asking', 'opening', 'reading', 'unsure', 'sure'].includes(seen.at))
  // The page may lie open past noon.
  useEffect(() => {
    const wake = () => document.hidden || setState((s) => act(s, { do: 'wake' }, new Date()))
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])
  useEffect(() => {
    if (!result) return
    const next = setTimeout(() => {
      ended.current = performance.now()
      setMoment(false)
    }, MOMENT)
    return () => clearTimeout(next)
  }, [result, rounds])

  const send = (a: Action) => {
    const next = act(state, a, new Date())
    const gone = cards.filter((c) => !next.play.cards.includes(c))
    if (gone.length) block(gone)
    setStill(a.do === 'undo')
    setMoment(a.do === 'told' || a.do === 'quit' || (moment && next.play.cards.length === 0 && a.do !== 'undo'))
    setState(next)
  }
  const go = (to: Page) => {
    setStill(false)
    setMoment(false)
    setPage(to)
  }
  const got = (all: Held[]) => {
    send({ do: 'cards', cards: all })
    setPage(PLAY)
  }

  /** With a card read by the camera. */
  const read = (all: Held[]) => (askSuit(all) ? go({ at: 'suit', cards: all }) : got(all))

  // The camera is sure of what it was asked for. An answer to an older question has another number of new cards.
  const onSeen = useEffectEvent(() => {
    if (!wanted || seen.at !== 'sure') return
    // The reader has left out the known ones. One of the same rank as a card tapped by rank is a new one here.
    const fresh = seen.cards.filter((c) => !wanted.known.includes(c))
    if (fresh.length === wanted.want - wanted.known.length) read([...wanted.known, ...fresh])
  })
  // The reader is outside of React, and this is its message.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => onSeen(), [seen])

  /** One step back. By hand the last card is one key, so the first one stays. */
  const undo = cards.length || last ? () => {
    send({ do: 'undo' })
    setPage(!camera && cards.length === 2 && !play.move ? { at: 'keys', had: [cards[0]!] } : PLAY)
  } : undefined
  const barWith = (onUndo: (() => void) | undefined) => <Bar round={rounds.length + (result ? 0 : 1)} night={signed(stats(rounds).score)} onUndo={onUndo} onNight={() => go({ at: 'night' })} />
  const bar = barWith(undo)
  const onLost = { onDeng: (n: number) => send({ do: 'dealerDeng', deng: n }), onFolded: () => send({ do: 'folded' }) }

  const screen = (): { id: string; node: ReactNode } => {
    if (page.at === 'night') return { id: 'night', node: <Tonight state={state} send={send} close={() => go(PLAY)} openRules={() => go({ at: 'rules' })} /> }
    if (page.at === 'rules') return { id: 'rules', node: <Rules state={state} send={send} close={() => go({ at: 'night' })} /> }
    if (result) return { id: 'result', node: <Result bar={bar} joke={tell(resultJoke(last, rounds.length))} round={last} rules={rules} reader={camera} onNext={() => setMoment(false)} {...onLost} /> }

    const deal = last && <Deal round={last} rules={rules} {...onLost} />
    if (page.at === 'keys' || (step === 'read' && !camera)) {
      const { fix, had = [] } = page.at === 'keys' ? page : {}
      const start = fix !== undefined ? cards : cards.length ? [...cards, null] : [...had, null, null].slice(0, 2)
      const fresh = !cards.length
      const useCamera = reader && (() => {
        if (!camera || seen.at === 'off') reader.start()
        go(PLAY)
      })
      return { id: `pick/${rounds.length}-${fix ?? start.length}-${had.length}`, node:
        <Pick key={start.join()} bar={barWith} start={start} had={had.length} fix={fix} deaf={() => performance.now() - ended.current < DEAF} onHalf={setHalf}
          title={fix !== undefined ? <>ใบนี้<br />ไพ่อะไร</> : cards.length ? <>ใบที่ 3<br />ไพ่อะไร</> : 'ได้ไพ่อะไร'}
          note={reader && seen.at === 'refused' ? seen.why ? NO_CAMERA[seen.why] : 'เปิดกล้องไม่ได้' : fresh && last && <LastRound round={last} />}
          extra={fresh && last?.outcome === 'lose' && deal}
          onCards={got} onBack={page.at === 'keys' && (cards.length || camera) ? () => go(PLAY) : undo} onCamera={useCamera ?? undefined} /> }
    }

    if (page.at === 'suit' && camera)
      return { id: 'ask/suit', node: <SameSuit bar={barWith(() => go(PLAY))} reader={camera} cards={page.cards} onSame={(same) => got(same ? shareSuit(page.cards) : page.cards)} /> }
    const asked = wanted && seen.at === 'unsure' && newOnes(seen.cards, wanted.known).length === wanted.want - wanted.known.length - 1 ? seen : null
    if (camera && wanted && asked) {
      const held = [...wanted.known, ...newOnes(asked.cards, wanted.known)]
      return { id: 'ask', node: <Ask bar={bar} reader={camera} candidates={asked.candidates} held={held} onCard={(c: Card) => read([...held, c])}
        onOther={() => go({ at: 'keys', had: step === 'read' ? held : undefined })} /> }
    }
    if (step === 'read')
      return { id: 'camera', node: <Camera bar={bar} reader={camera!} seen={seen} onPick={() => go({ at: 'keys' })} onWake={() => reader!.start()}
        last={last && <><p className="tag"><LastRound round={last} /></p>{deal}</>} /> }

    const hand = evaluate(cards, rules)
    const joke = answerJoke(state, step)
    const mine = { bar, joke: joke && tell(joke), cards, hand, onFix: (fix: number) => go({ at: 'keys', fix }) }
    const onTell = (outcome: 'win' | 'tie' | 'lose') => send({ do: 'told', outcome })
    if (step === 'third') return { id: 'third', node: <Third {...mine} odds={oddsFor(cards, rules)} onTell={onTell} /> }
    if (step === 'pok') return { id: 'pok', node: <Pok {...mine} odds={oddsFor(cards, rules)} onTell={onTell} /> }

    const advice = adviceFor(cards, rules)!, by: ThirdBy = camera && { reader: camera, seen, onWake: () => camera.start() }
    const more = { rules, by, onPick: () => go({ at: 'keys' }), onQuit: () => send({ do: 'quit' }), onStay: () => send({ do: 'move', move: 'stay' }) }
    // By hand, going against "stay" leads straight to the keys: the red screen would only cost a tap.
    const draw = () => (camera ? send({ do: 'move', move: 'draw' }) : go({ at: 'keys' }))
    if (step === 'draw') return { id: 'draw', node: <Draw {...mine} {...more} advice={advice} showOdds={showAdvice} /> }
    if (step === 'stay') return { id: 'stay', node: <Stay {...mine} advice={advice} showOdds={showAdvice} onDraw={draw} onTell={onTell} /> }
    return { id: 'choose', node: <Choose {...mine} {...more} onDraw={draw} /> }
  }
  const { id, node } = screen()
  return <Stage id={id} still={still}>{node}</Stage>
}
