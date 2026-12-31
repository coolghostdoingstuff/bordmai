// The real camera: the card reader under public/card-reader/ (docs/camera.md) behind the interface of reader.ts.
// Pictures stay in this page: nothing is stored, nothing is sent.
import { rankOf, suitOf, type Card, type Held } from './cards.ts'
import type { Reader, ReaderState, Wanted, Why } from './reader.ts'

type Module = typeof import('../public/card-reader/reader.mjs')
type Said = Parameters<Parameters<Module['openCardCamera']>[1]['onState']>[0]
type Live = Extract<Said, { known: unknown }>
type Seen = Live['known'][number]

type Run = { camera?: ReturnType<Module['openCardCamera']> }

type Options = {
  /** Fetches the reader; called only when the camera is opened. */
  load: () => Promise<Pick<Module, 'openCardCamera'>>
  opensItself: boolean
  /** Not allowed the last time: start with the keys. */
  refused: boolean
  /** The camera has read its first picture, or was not allowed. */
  onOpened: (works: boolean) => void
}

/** Opening takes longer than this: on with the keys. The files still come, for the next try. */
export const SLOW = 15_000
/** A mean brightness of 0 to 255 below which nothing can be told, and the one from which it can again. Made-up hands are still read at 24. */
const DARK = 16, LIGHT = 22
/** As the card reader's own SURE. */
const SURE = 0.8

const nameOf = (c: { rank: string; suit: string }) => `${c.rank}${c.suit}` as Card
const question = ({ want, known }: Wanted) =>
  ({ expected: want - known.length, exclude: known.map((c: Held) => ({ rank: rankOf(c), suit: suitOf(c) })) })

/** At least so many ms between two pictures on the screen: about 30 a second. */
const PAINT = 30

/** What the reader says, in the words of the screens. `before` = the state until now. */
export function told(said: Live, before: ReaderState): ReaderState {
  if (said.kind === 'searching') return said.light < (before.at === 'searching' && before.dark ? LIGHT : DARK) ? { at: 'searching', dark: true } : said.small ? { at: 'searching', small: true } : { at: 'searching' }
  // Nothing changes under the finger until the answer is there or the cards are gone.
  if (before.at === 'unsure') return before
  if (said.kind === 'sure') return { at: 'sure', cards: said.cards.map(nameOf) }
  const open = said.kind === 'unsure' ? said.cards.filter((c) => c.candidates) : []
  const cards = said.cards.filter((c) => c.sure >= SURE && !open.includes(c)).map(nameOf)
  // More than one open card cannot be asked in one tap: the picture may still get better.
  return open.length === 1 ? { at: 'unsure', cards, candidates: open[0]!.candidates!.map(nameOf) } : { at: 'reading', cards }
}

export function cardCamera({ load, opensItself, refused, onOpened }: Options): Reader {
  let state: ReaderState = refused ? { at: 'refused', why: 'refused' } : navigator.mediaDevices ? { at: 'off' } : { at: 'refused', why: 'none' }, wanted: Wanted | null = null
  /** One start until its stop. What an older one still says is not heard. */
  let run: Run | null = null
  let slow: ReturnType<typeof setTimeout> | undefined, video: HTMLVideoElement | undefined
  const listeners = new Set<() => void>(), boxes = new Map<HTMLCanvasElement, SVGSVGElement>()

  const set = (next: ReaderState) => {
    if (JSON.stringify(next) !== JSON.stringify(state)) {
      state = next
      for (const changed of listeners) changed()
    }
    clearTimeout(slow)
    if (state.at === 'opening' && wanted) slow = setTimeout(() => end('failed'), SLOW)
  }
  /** Without a reason it only sleeps. */
  const end = (why?: Why) => {
    const camera = run?.camera
    run = null
    camera?.close()
    for (const picture of boxes.keys()) picture.width = 0 // empty, not the last picture
    mark()
    set(why ? { at: 'refused', why } : { at: 'off' })
  }

  // Only one video plays, from the start of the camera to its end. The boxes come and go with the screens and are painted from
  // it: a phone may stop a video when another one with the same stream begins, or when it is taken out of the page.
  let frame = 0, painted = 0
  const paint = () => {
    if (!video?.videoWidth || video.readyState < 2) return
    for (const picture of boxes.keys()) {
      if (picture.width !== video.videoWidth || picture.height !== video.videoHeight) Object.assign(picture, { width: video.videoWidth, height: video.videoHeight })
      picture.getContext('2d', { alpha: false })!.drawImage(video, 0, 0)
    }
  }
  const tick = (now: number) => {
    frame = run && boxes.size ? requestAnimationFrame(tick) : 0
    if (!frame || now - painted < PAINT) return
    painted = now
    paint()
  }

  /** The outlines of the cards in every box: white, yellow while being read. */
  const mark = (said?: Live) => {
    const w = video?.videoWidth ?? 0, h = video?.videoHeight ?? 0
    // Places are told in the upright 3:4 middle of the picture.
    const rw = Math.min(w, h * 0.75), rh = rw / 0.75
    const draw = (c: Seen, read: boolean) =>
      `<polygon class="${read ? '' : 'unread'}" points="${c.outline.map(([x, y]) => `${Math.round((w - rw) / 2 + x * rw)},${Math.round((h - rh) / 2 + y * rh)}`).join(' ')}"/>`
    const cards = said && 'cards' in said ? said.cards : []
    const marks = said ? [...said.known.map((c) => draw(c, true)), ...cards.map((c) => draw(c, c.sure >= SURE))].join('') : ''
    for (const svg of boxes.values()) {
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
      svg.innerHTML = marks
    }
  }

  const start = () => {
    if (run) return
    if (!navigator.mediaDevices) return set({ at: 'refused', why: 'none' }) // no https
    const me: Run = {}
    run = me
    frame ||= requestAnimationFrame(tick)
    if (!video) {
      // The one live picture. Safari wants it on the page.
      video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, className: 'reads' })
      document.body.append(video)
    }
    const source = video
    let first = true
    const hear = (said: Said) => {
      if (run !== me) return
      if (said.kind === 'closed') {
        if (said.why === 'refused') onOpened(false)
        return end(said.why === 'asked' ? undefined : said.why)
      }
      if (said.kind === 'opening') return set({ at: said.allowed ? 'opening' : 'asking' })
      if (first) onOpened(true)
      first = false
      mark(said)
      set(told(said, state))
    }
    set({ at: 'opening' })
    load().then(({ openCardCamera }) => {
      if (run !== me) return
      me.camera = openCardCamera(source, { expected: 2, onState: hear })
      me.camera.ask(wanted && question(wanted))
    }).catch(() => run === me && end('failed'))
  }

  return {
    opensItself,
    start,
    stop: () => end(),
    look: (next) => {
      wanted = next
      run?.camera?.ask(next && question(next))
      mark()
      set(['off', 'asking', 'opening', 'refused'].includes(state.at) ? state : { at: 'searching' })
    },
    state: () => state,
    subscribe: (changed) => {
      listeners.add(changed)
      return () => void listeners.delete(changed)
    },
    show: (box) => {
      const picture = Object.assign(document.createElement('canvas'), { width: 0 })
      const marks = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      marks.setAttribute('class', 'marks')
      marks.setAttribute('preserveAspectRatio', 'xMidYMid slice')
      boxes.set(picture, marks)
      box.append(picture, marks)
      paint() // at once, no dark box between two screens
      if (run) frame ||= requestAnimationFrame(tick)
      return () => {
        boxes.delete(picture)
        picture.remove()
        marks.remove()
      }
    },
  }
}
