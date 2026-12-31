// The drawn cards. All drawn for this app, nothing from outside. Plain strings of SVG, put into the page by Card.tsx.
// sprite()        put once in the page: court figures J Q K, card back, patterns
// cardArt('8C')   a full card (index, pips or court figure); without a suit it has round pips
// smallArt('8C')  large index and one turned pip, for 40 to 90 px
// backArt()       the back of the card: a card still to come
// figureArt('K')  one half of the court figure, large (pok), and on the J Q K keys
import { isRed, rankOf, suitOf, type Held, type Suit } from './cards.ts'

const INK = '#211B38', RED = '#C41F32', BLUE = '#2447B0', YEL = '#F8BE38', PAPER = '#FFFAEE', SKIN = '#FFE0BA'

export const SUIT: Record<Suit, string> = {
  H: 'M50 92C40 76 8 56 8 31 8 17 18 8 30 8c9 0 16 5 20 15C54 13 61 8 70 8c12 0 22 9 22 23 0 25-32 45-42 61Z',
  D: 'M50 4C58 22 72 38 87 50 72 62 58 78 50 96 42 78 28 62 13 50 28 38 42 22 50 4Z',
  S: 'M50 5C61 28 91 43 91 65c0 13-10 21-20 21-7 0-12-3-16-8 1 8 5 14 11 18H34c6-4 10-10 11-18-4 5-9 8-16 8C19 86 9 78 9 65 9 43 39 28 50 5Z',
  C: 'M50 5a21 21 0 0 1 17 34 21 21 0 1 1-12 34c1 10 5 17 11 23H34c6-6 10-13 11-23a21 21 0 1 1-12-34A21 21 0 0 1 50 5Z',
}
const col = (s: Suit) => (isRed(s) ? RED : INK)
const at = (s: Suit, x: number, y: number, z: number, turn = false, fill = col(s)) => `<path d="${SUIT[s]}" fill="${fill}" transform="translate(${x} ${y})${turn ? ' rotate(180)' : ''} scale(${z / 100}) translate(-50 -50)"/>`

// ---- Court figures. One half is 120 x 116; the other half is the same, turned around (60 116).
// The cut runs from (0 124) to (120 108): the same slant as the screen.
const st = (w = 2.2) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`
const robe = (l: string, r: string, mid: string) => `
  <path d="M60 74 44 73C20 78 7 94 3 130H60Z" fill="${l}" ${st()}/>
  <path d="M60 74 76 73C100 78 113 94 117 130H60Z" fill="${r}" ${st()}/>
  <path d="M28 130C27 114 29 104 34 96M92 130C93 114 91 104 86 96" fill="none" ${st(1.8)}/>
  <path d="M51 84h18l5 46H46Z" fill="${mid}" ${st()}/>`
const collar = (fill: string, dots: string) => `<path d="M42 72h36l-4 16H46Z" fill="${INK}"/><path d="M41 72C44 86 76 86 79 72L89 78C86 103 34 103 31 78Z" fill="${fill}" ${st()}/>${dots}`
const face = (chin = 80) => `<path d="M53 66h14v13c-3 6-11 6-14 0Z" fill="${SKIN}" ${st(1.8)}/>
  <path d="M44 38h32v18C76 70 68 ${chin - 4} 60 ${chin - 4} 52 ${chin - 4} 44 70 44 56Z" fill="${SKIN}" ${st()}/>`
const eyes = `<path d="M47.5 49.5q4.5-3.6 9 0M63.5 49.5q4.5-3.6 9 0" fill="none" ${st(1.7)}/><circle cx="52.2" cy="51.6" r="1.9" fill="${INK}"/><circle cx="67.8" cy="51.6" r="1.9" fill="${INK}"/>
  <path d="M46.5 45q5-3.4 10-.6M63.5 44.4q5-2.8 10 .6" fill="none" ${st(1.5)}/><path d="M60 50.5v8.2q-1.6 1.4-3.2.6" fill="none" ${st(1.5)}/>`
const blush = `<circle cx="48.5" cy="59" r="3.2" fill="${RED}" opacity=".32"/><circle cx="71.5" cy="59" r="3.2" fill="${RED}" opacity=".32"/>`
const gems = (y: number, cs: string[]) => cs.map((c, i) => `<path d="M${46 + i * 7} ${y - 3} l3 3 -3 3 -3 -3Z" fill="${c}"/>`).join('')

const HALF: Record<string, string> = {
  K: `${robe('url(#p-dia)', 'url(#p-str)', YEL)}
    <path d="M60 90v40M55 98l5 5 5-5M54 108l6 5 6-5M53 118l7 5 7-5" fill="none" ${st(1.7)}/>
    <path d="M43 36C30 38 26 50 31 60 24 64 26 76 35 77c9 1 12-7 9-13ZM77 36c13 2 17 14 12 24 7 4 5 16-4 17-9 1-12-7-9-13Z" fill="${PAPER}" ${st()}/>
    <path d="M37 46c-4 5-3 10 1 14M33 66c0 5 4 7 8 4M83 46c4 5 3 10-1 14M87 66c0 5-4 7-8 4" fill="none" ${st(1.4)}/>
    ${collar(PAPER, [[39, 87], [49, 93], [71, 93], [81, 87]].map(([x, y = 0]) => `<path d="M${x} ${y - 3}l2 5h-4Z" fill="${INK}"/>`).join(''))}
    ${face()}${eyes}${blush}
    <path d="M44 57C42 78 50 92 60 97 70 92 78 78 76 57 73 64 67 63 60 62 53 63 47 64 44 57Z" fill="${PAPER}" ${st()}/>
    <path d="M60 60C55 57 49 59 46 66c6 2 11 1 14-3 3 4 8 5 14 3-3-7-9-9-14-6Z" fill="${PAPER}" ${st(1.8)}/>
    <path d="M55.5 68.5h9" ${st(2.4)}/><path d="M52 74c1 6 3 10 5 13M60 75v15M68 74c-1 6-3 10-5 13" fill="none" ${st(1.3)}/>
    <path d="M39 34 33 10 46 20 60 3 74 20 87 10 81 34Z" fill="${YEL}" ${st()}/><path d="M60 11l4 7-4 7-4-7Z" fill="${RED}" ${st(1.4)}/>
    <circle cx="33" cy="9" r="3.6" fill="${RED}" ${st(1.8)}/><circle cx="60" cy="4" r="3.6" fill="${BLUE}" ${st(1.8)}/><circle cx="87" cy="9" r="3.6" fill="${RED}" ${st(1.8)}/>
    <path d="M38 29q22-6 44 0v11q-22-6-44 0Z" fill="${BLUE}" ${st()}/>${gems(33.5, [YEL, PAPER, YEL, PAPER, YEL])}
    <path d="M102 16l5 8v62h-10V24Z" fill="${PAPER}" ${st()}/><path d="M102 24v58" ${st(1.3)}/><path d="M90 84h24v6H90Z" fill="${YEL}" ${st()}/>
    <path d="M94 92c0-5 16-5 16 1v8c0 6-15 6-16 0Z" fill="${SKIN}" ${st()}/><path d="M95 96h9M95 100h9" ${st(1.4)}/>`,
  Q: `<path d="M42 32C24 42 32 62 25 82c-2 8 8 12 16 8l38 0c8 4 18 0 16-8C88 62 96 42 78 32Z" fill="${INK}" ${st()}/>
    <path d="M36 48c-4 12 0 22-5 34M84 48c4 12 0 22 5 34M40 60c0 10 0 16-3 26M80 60c0 10 0 16 3 26" fill="none" stroke="${YEL}" stroke-width="1.3" stroke-linecap="round"/>
    ${robe('url(#p-str)', 'url(#p-dia)', PAPER)}
    <path d="M60 92v38" ${st(1.4)}/>${[98, 107, 116].map((y) => `<circle cx="60" cy="${y}" r="2.6" fill="${RED}" ${st(1.3)}/>`).join('')}
    ${collar(YEL, `<path d="M36 82C42 98 78 98 84 82" fill="none" ${st(1.4)}/>${[[42, 91], [51, 95], [60, 96.5], [69, 95], [78, 91]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${RED}"/>`).join('')}`)}
    ${face(82)}
    <path d="M43 58C42 44 48 41 60 40c12 1 18 4 17 18C79 46 78 36 60 35 42 36 41 46 43 58Z" fill="${INK}" ${st(1.4)}/>
    ${eyes}${blush}<path d="M56 65.2q2-2 4-.6 2-1.4 4 .6-4 4.6-8 0Z" fill="${RED}"/>
    <circle cx="43.4" cy="64" r="2.2" fill="${YEL}" ${st(1.4)}/><circle cx="76.6" cy="64" r="2.2" fill="${YEL}" ${st(1.4)}/>
    <path d="M42 30C36 22 38 13 44 13c4 0 6 3 7 7 1-7 4-12 9-12s8 5 9 12c1-4 3-7 7-7 6 0 8 9 2 17Z" fill="${YEL}" ${st()}/>
    ${at('H', 60, 19, 9, false, RED)}<circle cx="43" cy="11" r="2.8" fill="${BLUE}" ${st(1.6)}/><circle cx="60" cy="6" r="3" fill="${RED}" ${st(1.6)}/><circle cx="77" cy="11" r="2.8" fill="${BLUE}" ${st(1.6)}/>
    <path d="M41 27q19-5 38 0v7q-19-5-38 0Z" fill="${RED}" ${st()}/>
    <path d="M17 98C16 78 17 66 18 54" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/><path d="M17 82C8 80 5 73 5 67c8 1 12 7 12 15ZM17 74c7-1 11-6 12-12-7 0-11 5-12 12Z" fill="${BLUE}" ${st(1.7)}/>
    <path d="M18 56C5 52 4 38 9 30l5 6 4-9 4 9 6-6c4 8 3 22-10 26Z" fill="${RED}" ${st()}/><path d="M18 52c-4-5-4-10 0-15 4 5 4 10 0 15Z" fill="${YEL}" ${st(1.4)}/>
    <path d="M9 96c0-5 16-5 16 1v7c0 6-15 6-16 0Z" fill="${SKIN}" ${st()}/><path d="M10 100h9M10 104h8" ${st(1.4)}/>`,
  J: `${robe('url(#p-str)', 'url(#p-dia)', RED)}
    <path d="M60 92v38M53 96l14 8M67 96l-14 8M52 108l16 8M68 108l-16 8" ${st(1.6)}/>
    <path d="M43 34C30 40 28 58 31 74c1 6 14 6 15-1l1-12h26l1 12c1 7 14 7 15 1C92 58 90 40 77 34Z" fill="${YEL}" ${st()}/>
    <path d="M37 48c-2 8-2 16 0 25M83 48c2 8 2 16 0 25M42 50c-1 8-1 14 0 22M78 50c1 8 1 14 0 22" fill="none" ${st(1.3)}/>
    ${collar(PAPER, `<path d="M35 82C42 97 78 97 85 82" fill="none" ${st(1.4)}/><path d="M50 84l3 12M60 85v13M70 84l-3 12M42 80l-2 10M78 80l2 10" ${st(1.4)}/>`)}
    ${face(81)}<path d="M44 46C48 40 54 40 60 42c6-2 12-2 16 4V34H44Z" fill="${YEL}" ${st(1.8)}/>
    ${eyes}${blush}<path d="M55.5 66q4.5 3.4 9 0" fill="none" ${st(1.9)}/>
    <path d="M78 26C88 22 102 10 98 2 88 0 74 10 72 24Z" fill="${RED}" ${st()}/><path d="M76 24C82 16 89 9 95 5M82 12l1 6M87 8l1 6" fill="none" ${st(1.3)}/>
    <path d="M34 30C30 14 46 8 60 9c16 0 30 6 26 21Z" fill="${BLUE}" ${st()}/><path d="M44 27c-2-6 0-11 5-14M60 26V12M76 27c2-6 0-11-5-14" fill="none" ${st(1.3)}/>
    <path d="M33 27q27-7 54 0 3 5 0 9-27-7-54 0-3-4 0-9Z" fill="${RED}" ${st()}/><circle cx="76" cy="30" r="3.8" fill="${YEL}" ${st(1.6)}/>
    <path d="M16 118V34" ${st(6.4)}/><path d="M16 118V34" stroke="${YEL}" stroke-width="2.4"/><path d="M16 8C24 18 25 26 20 36h-8C7 26 8 18 16 8Z" fill="${PAPER}" ${st()}/><path d="M16 15v16" ${st(1.3)}/><path d="M9 36h14v5H9Z" fill="${RED}" ${st(1.8)}/>
    <path d="M8 92c0-5 16-5 16 1v8c0 6-15 6-16 0Z" fill="${SKIN}" ${st()}/><path d="M14 96h9M14 100h9" ${st(1.4)}/>`,
}

/** The page's own parts, once per page. */
export const sprite = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <pattern id="p-dia" width="13" height="16" patternUnits="userSpaceOnUse" patternTransform="translate(2 4)"><rect width="13" height="16" fill="${RED}"/><path d="M6.5 3l3.4 5-3.4 5-3.4-5Z" fill="${YEL}"/><path d="M0 0 6.5 8 0 16ZM13 0 6.5 8 13 16Z" fill="${INK}"/></pattern>
  <pattern id="p-str" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect width="12" height="12" fill="${BLUE}"/><path d="M0 0h3.4v12H0Z" fill="${PAPER}"/><path d="M6.8 0h1.6v12H6.8Z" fill="${YEL}"/></pattern>
  <pattern id="p-back" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="translate(50 70) rotate(45)"><rect width="12" height="12" fill="${BLUE}"/><path d="M0 0h12v12H0Z" fill="none" stroke="${PAPER}" stroke-width="1.5"/><rect x="4.2" y="4.2" width="3.6" height="3.6" fill="${YEL}"/></pattern>
  <clipPath id="c-half"><path d="M0-6H120V108L0 124Z"/></clipPath>
  <clipPath id="c-court"><rect x="26" y="13" width="48" height="114" rx="1.5"/></clipPath>
  <linearGradient id="g-paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFDF6"/><stop offset="1" stop-color="#F6EBD6"/></linearGradient>
  ${Object.entries(HALF).map(([r, d]) => `<symbol id="half-${r}" viewBox="0 0 120 124" overflow="visible"><g clip-path="url(#c-half)">${d}</g></symbol>
  <g id="court-${r}"><g clip-path="url(#c-half)">${d}</g><g transform="rotate(180 60 116)"><g clip-path="url(#c-half)">${d}</g></g><path d="M0 124L120 108" stroke="${INK}" stroke-width="5"/><path d="M0 124L120 108" stroke="${YEL}" stroke-width="1.8"/></g>`).join('')}
</defs></svg>`

// ---- Cards, 100 x 140
const SPOT: Record<string, number[][]> = (() => { const L = 36, M = 50, R = 64, two = (y: number): number[][] => [[L, y], [R, y]]
  return { A: [], 2: [[M, 26], [M, 114]], 3: [[M, 26], [M, 70], [M, 114]], 4: [...two(28), ...two(112)], 5: [...two(28), [M, 70], ...two(112)], 6: [...two(28), ...two(70), ...two(112)],
    7: [...two(28), [M, 49], ...two(70), ...two(112)], 8: [...two(28), [M, 49], ...two(70), [M, 91], ...two(112)], 9: [...two(24), ...two(54), [M, 70], ...two(86), ...two(116)], 10: [...two(24), [M, 39], ...two(54), ...two(86), [M, 101], ...two(116)] } })()
const digits = (r: string, x: number, y: number, size: number, fill: string, w: number) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${fill}"${r === '10' ? ` textLength="${w}" lengthAdjust="spacingAndGlyphs"` : ''}>${r}</text>`
const paper = `<rect x=".4" y=".4" width="99.2" height="139.2" rx="8.5" fill="url(#g-paper)"/><rect x=".6" y=".6" width="98.8" height="138.8" rx="8.3" fill="none" stroke="#5B3A2A" stroke-opacity=".38" stroke-width="1"/>`

const svg = (inside: string) => `<svg viewBox="0 0 100 140" aria-hidden="true">${paper}${inside}</svg>`

export function cardArt(c: Held) {
  const r = rankOf(c), s = suitOf(c), k = s === '?' || s === '*' ? null : s
  const color = k ? col(k) : INK
  const corner = `${digits(r, 14.5, 29, 32, color, 22)}${k ? at(k, 14.5, 42, 17) : ''}`
  const court = HALF[r] ? `<rect x="26" y="13" width="48" height="114" rx="1.5" fill="#FFF0CF"/><g clip-path="url(#c-court)"><g transform="translate(23.6 18.96) scale(.44)"><use href="#court-${r}"/></g></g><rect x="26" y="13" width="48" height="114" rx="1.5" fill="none" stroke="${BLUE}" stroke-width="1.1"/>` : ''
  // Without a suit the pips are plain medallions: they count, and no one takes them for a suit.
  const spot = (x: number, y: number, z: number, turn: boolean) => (k ? at(k, x, y, z, turn) : `<circle cx="${x}" cy="${y}" r="${z * 0.44}" fill="${BLUE}"/><circle cx="${x}" cy="${y}" r="${z * 0.27}" fill="none" stroke="${PAPER}" stroke-width="${z * 0.07}"/><circle cx="${x}" cy="${y}" r="${z * 0.12}" fill="${PAPER}"/>`)
  const middle = court ? '' : r === 'A' ? spot(50, 70, 46, false) : SPOT[r]!.map(([x, y]) => spot(x!, y!, 18, y! > 70)).join('')
  return svg(`${court}${middle}${corner}<g transform="rotate(180 50 70)">${corner}</g>`)
}
export function smallArt(c: Held) {
  const r = rankOf(c), s = suitOf(c), k = s === '?' || s === '*' ? null : s
  return svg(`<rect x="6" y="6" width="88" height="128" rx="4" fill="none" stroke="${k ? col(k) : INK}" stroke-opacity=".3" stroke-width="1.4"/>
  ${k ? `${digits(r, r === '10' ? 42 : 36, 66, 70, col(k), 62)}${at(k, 60, 98, 58)}` : digits(r, 50, 93, 74, INK, 66)}`)
}
export const backArt = () => svg(`<rect x="7" y="7" width="86" height="126" rx="4" fill="url(#p-back)" stroke="${BLUE}" stroke-width="1.6"/><path d="M50 46 68 70 50 94 32 70Z" fill="${PAPER}" stroke="${BLUE}" stroke-width="2"/>${at('H', 50, 63, 13, false, RED)}${at('S', 50, 78, 13, true, INK)}`)
export const figureArt = (r: string) => `<svg class="figure" viewBox="0 -6 120 122" aria-hidden="true"><use href="#half-${r}" width="120" height="124"/></svg>`
