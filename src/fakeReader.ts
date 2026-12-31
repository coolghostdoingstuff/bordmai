// A reader without a camera, for `npm run dev` and for checks of the screens. Never in the built app.
// /?camera=fake     deals by itself: two cards, a third one when it is wanted, and the cards go after the result
// /?camera=manual   does only what the console tells it: fake.see('7H', '8C'), fake.clear(), fake.set({ at: 'refused' })
import { cardArt } from './art.ts'
import { DECK, type Card } from './cards.ts'
import { newOnes, type Reader, type ReaderState, type Wanted } from './reader.ts'

export type FakeReader = Reader & {
  /** The camera sees these cards: reading for a moment, then sure, if they are as many as wanted. */
  see(...cards: Card[]): void
  /** The cards leave the picture. */
  clear(): void
  /** Any state at once. */
  set(state: ReaderState): void
}

/** How long two cards are read. */
const READ = 700

export function fakeReader(deals: boolean): FakeReader {
  let state: ReaderState = { at: 'off' }, wanted: Wanted | null = null, picture: Card[] = [], timers: ReturnType<typeof setTimeout>[] = []
  const listeners = new Set<() => void>(), boxes = new Set<HTMLElement>()
  const after = (ms: number, then: () => void) => void timers.push(setTimeout(then, ms))
  const stopTimers = () => {
    for (const t of timers) clearTimeout(t)
    timers = []
  }
  const paint = () => {
    for (const box of boxes) box.innerHTML = scene(picture, state.at === 'unsure', box.clientWidth < 140 ? (picture.length ? '40 250 300 420' : '85 220 330 462') : box.clientHeight < 360 ? '0 -385 402 874' : '0 0 402 874')
  }
  const set = (next: ReaderState) => {
    state = next
    paint()
    for (const changed of listeners) changed()
  }
  const read = () => {
    if (!wanted) return
    const cards = newOnes(picture, wanted.known), missing = wanted.want - wanted.known.length
    if (!cards.length) return set({ at: 'searching' })
    set({ at: 'reading', cards: cards.slice(0, missing - 1) })
    if (cards.length === missing) after(READ, () => set({ at: 'sure', cards }))
  }
  const see = (...cards: Card[]) => {
    stopTimers()
    picture = cards
    read()
  }
  const deal = () => {
    if (!deals || !wanted) return
    const free = DECK.filter((c) => !picture.includes(c) && newOnes([c], wanted!.known).length)
    const card = () => free.splice(Math.floor(Math.random() * free.length), 1)[0]!
    if (wanted.want === 3) after(2600, () => see(...picture.slice(0, 2), card()))
    else after(900, () => { see(); after(1600, () => see(card(), card())) })
  }
  const begin = () => {
    stopTimers()
    set({ at: 'searching' })
    read()
    deal()
  }
  return {
    start: () => {
      set({ at: 'opening' })
      after(300, begin)
    },
    stop: () => {
      stopTimers()
      set({ at: 'off' })
    },
    look: (next) => {
      wanted = next
      if (['off', 'asking', 'opening', 'refused'].includes(state.at)) return
      stopTimers()
      if (next) begin()
    },
    state: () => state,
    subscribe: (changed) => {
      listeners.add(changed)
      return () => void listeners.delete(changed)
    },
    show: (box) => {
      boxes.add(box)
      paint()
      return () => {
        boxes.delete(box)
        box.innerHTML = ''
      }
    },
    see,
    set,
    clear: () => see(),
  }
}

/** Where the three cards are held: turn, x, y. */
const HELD: [number, number, number][] = [[-13, 64, 330], [8, 150, 318], [24, 232, 352]]
let uid = 0
/** The pretend picture: a floor at home in lamp light, a hand with cards. */
function scene(cards: Card[], glare: boolean, view: string) {
  const i = `s${++uid}`
  const hand = cards.length ? `
    <g filter="url(#${i}b1)">
      <path d="M120 900 C96 800 92 700 128 640 C170 590 300 590 330 650 C360 720 342 820 350 900Z" fill="#8A5237"/>
      ${([[318, 560, 30], [330, 604, 24], [326, 648, 18]] as [number, number, number][]).map(([x, y, a]) => `<rect x="${x - 60}" y="${y - 20}" width="92" height="42" rx="21" transform="rotate(${-a} ${x} ${y})" fill="#B87650"/>`).join('')}
    </g>
    ${cards.map((c, n) => `<g transform="translate(${HELD[n]![1]} ${HELD[n]![2]}) rotate(${HELD[n]![0]} 100 280)">${`<rect x="4" y="8" width="200" height="280" rx="17" fill="#0005" filter="url(#${i}b1)"/>`}${`${cardArt(c).replace('<svg ', '<svg width="200" height="280" ')}`}<rect width="200" height="280" rx="17" fill="url(#${i}lit)"/></g>`).join('')}
    <g filter="url(#${i}b0)">
      <path d="M70 900 C60 820 84 742 128 690 C150 662 168 628 184 606 C198 586 226 590 230 616 C234 646 206 690 196 730 C188 770 206 830 204 900Z" fill="url(#${i}skin)"/>
      <path d="M192 612 C202 598 220 602 222 618 C222 630 212 644 204 648 C194 642 186 626 192 612Z" fill="#F0C3A2" opacity=".75"/>
      <path d="M150 716 C162 712 176 716 186 726" stroke="#7C452C" stroke-width="2.5" fill="none" opacity=".5"/>
    ${glare ? `<ellipse cx="196" cy="356" rx="60" ry="44" fill="#FFF6E0" opacity=".97" transform="rotate(24 196 356)" filter="url(#${i}b1)"/>` : ''}</g>` : ''
  return `<svg viewBox="${view}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <filter id="${i}b2" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="16"/></filter>
    <filter id="${i}b1" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="${i}b0"><feGaussianBlur stdDeviation="1"/></filter>
    <radialGradient id="${i}g" cx=".2" cy=".08" r="1.05"><stop offset="0" stop-color="#E9B26A"/><stop offset=".32" stop-color="#A66B3A"/><stop offset=".75" stop-color="#5A3626"/><stop offset="1" stop-color="#33201B"/></radialGradient>
    <linearGradient id="${i}skin" x1="0" x2="1"><stop offset="0" stop-color="#9A5F40"/><stop offset=".6" stop-color="#D69A72"/><stop offset="1" stop-color="#B9774F"/></linearGradient>
    <linearGradient id="${i}lit" x1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD9A0" stop-opacity=".28"/><stop offset="1" stop-color="#5A2E12" stop-opacity=".26"/></linearGradient>
  </defs>
  <rect x="-300" y="-100" width="1000" height="1100" fill="url(#${i}g)"/>
  <g filter="url(#${i}b2)">
    <circle cx="70" cy="70" r="74" fill="#FFE2A8"/><rect x="190" y="30" width="260" height="190" rx="40" fill="#6E4A4A"/>
    <rect x="215" y="-20" width="90" height="120" rx="40" fill="#8E5C4B"/><circle cx="330" cy="70" r="46" fill="#B57B57"/>
    <ellipse cx="60" cy="300" rx="90" ry="60" fill="#C08348"/><rect x="250" y="270" width="80" height="56" rx="8" fill="#E8D4B4" transform="rotate(14 290 300)"/>
    <rect x="296" y="330" width="80" height="56" rx="8" fill="#DCC6A4" transform="rotate(-18 330 350)"/><ellipse cx="380" cy="560" rx="80" ry="120" fill="#43504E"/>
  </g>${hand}</svg>`
}
