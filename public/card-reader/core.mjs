// From one camera frame to cards. Pure functions, also run by training/measure.mjs, so what is measured is what ships.
export const FRAME_W = 768, FRAME_H = 1024; // the frame both nets work on, upright 3:4
export const FIND_W = 384, FIND_H = 512;
export const READ_W = 48, READ_H = 80;
const FILL = 0.72; // part of the crop height a mark takes, same as training/train.py
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const SUITS = ["S", "H", "D", "C"];

/** RGBA frame to the finder's input: half size, channels first, 0..255. */
export function finderInput(rgba) {
  const n = FIND_W * FIND_H, out = new Float32Array(n * 3), row = FRAME_W * 4;
  for (let y = 0, k = 0; y < FIND_H; y++)
    for (let x = 0; x < FIND_W; x++, k++) {
      const i = y * 2 * row + x * 8;
      for (let c = 0; c < 3; c++) out[k + c * n] = (rgba[i + c] + rgba[i + 4 + c] + rgba[i + row + c] + rgba[i + row + 4 + c]) / 4;
    }
  return out;
}

/** Finder output (1, 14, h, w) to marks in frame pixels, best first. */
export function marksFrom(out, w = FIND_W / 4, h = FIND_H / 4, min = 0.3, most = 10) {
  const n = w * h, low = Math.log(min / (1 - min)), found = [];
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const v = out[i];
      if (v < low) continue;
      let top = true;
      for (let b = Math.max(0, y - 2); top && b <= Math.min(h - 1, y + 2); b++)
        for (let a = Math.max(0, x - 2); a <= Math.min(w - 1, x + 2); a++) if (out[b * w + a] > v) { top = false; break; }
      if (!top) continue;
      found.push({
        score: 1 / (1 + Math.exp(-v)),
        x: (x + 0.5 + out[i + n]) * 8, y: (y + 0.5 + out[i + 2 * n]) * 8,
        up: Math.atan2(out[i + 4 * n], out[i + 3 * n]), h: Math.exp(out[i + 5 * n]) * 64,
        outline: [6, 8, 10, 12].map((k) => [(x + 0.5) * 8 + out[i + k * n] * 128, (y + 0.5) * 8 + out[i + (k + 1) * n] * 128]),
      });
    }
  found.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const m of found) if (kept.length < most && kept.every((k) => Math.hypot(k.x - m.x, k.y - m.y) > 0.35 * k.h)) kept.push(m);
  return kept;
}

/** Upright crops of the marks, (n, 3, READ_H, READ_W). */
export function readerInput(rgba, marks) {
  const n = READ_W * READ_H, out = new Float32Array(marks.length * n * 3);
  marks.forEach((m, j) => {
    const step = m.h / (FILL * READ_H); // frame pixels per crop pixel
    const ux = Math.cos(m.up) * step, uy = Math.sin(m.up) * step, rx = -uy, ry = ux;
    const sub = step > 1 ? [-0.25, 0.25] : [0], share = 1 / sub.length ** 2;
    for (let y = 0, k = j * n * 3; y < READ_H; y++)
      for (let x = 0; x < READ_W; x++, k++)
        for (const sy of sub) for (const sx of sub) {
          const a = x + 0.5 + sx - READ_W / 2, b = READ_H / 2 - (y + 0.5 + sy);
          const px = Math.min(FRAME_W - 1.001, Math.max(0, m.x + a * rx + b * ux - 0.5));
          const py = Math.min(FRAME_H - 1.001, Math.max(0, m.y + a * ry + b * uy - 0.5));
          const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, i = (iy * FRAME_W + ix) * 4, d = FRAME_W * 4;
          for (let c = 0; c < 3; c++)
            out[k + c * n] += share * ((rgba[i + c] * (1 - fx) + rgba[i + 4 + c] * fx) * (1 - fy) + (rgba[i + d + c] * (1 - fx) + rgba[i + d + 4 + c] * fx) * fy);
        }
  });
  return out;
}

function softmax(v) {
  const top = Math.max(...v), e = v.map((a) => Math.exp(a - top)), sum = e.reduce((a, b) => a + b);
  return e.map((a) => a / sum);
}

const WELL = 0.9; // a mark read this well in one picture is not a misread one
const far = ([a, b], [c, d]) => Math.hypot((a - c) * FRAME_W, (b - d) * FRAME_H);
/** Both marks lie on one card: its outline seen from the other corner is the same one, turned half round. */
const onOneCard = (a, b) => a.outline.reduce((sum, p, i) => sum + far(p, b.outline[(i + 2) % 4]), 0) / 4 < 0.25 * far(a.outline[0], a.outline[1]);

/** Reader output to one entry per card; the two marks of one card become one, also when one of them was misread: the surer one counts. `p` = how sure in this frame, `top` = the four likeliest cards. */
export function cardsFrom(out, marks) {
  const all = new Map();
  marks.forEach((m, j) => {
    const v = Array.from(out.subarray(j * 18, j * 18 + 18)), r = softmax(v.slice(0, 14)), s = softmax(v.slice(14));
    if (r[13] > 0.5) return; // not a mark
    const top = RANKS.flatMap((rank, a) => SUITS.map((suit, b) => ({ rank, suit, p: r[a] * s[b] }))).sort((a, b) => b.p - a.p).slice(0, 4);
    const id = top[0].rank + top[0].suit, had = all.get(id) ?? [];
    all.set(id, [...had, { ...m, top }].sort((a, b) => b.top[0].p - a.top[0].p));
  });
  const cards = [...all.values()].map((l) => {
    const m = l[0], { rank, suit, p } = m.top[0];
    return { rank, suit, p, top: m.top, x: m.x / FRAME_W, y: m.y / FRAME_H, h: m.h / FRAME_H, outline: m.outline.map(([x, y]) => [x / FRAME_W, y / FRAME_H]) };
  });
  return cards.filter((c) => !cards.some((o) => o.p > c.p && c.p < WELL && (o.rank === c.rank || o.suit === c.suit) && onOneCard(c, o)));
}

export const KEEP = 8, NEED = 5, MIN_P = 0.6; // steady = read well in NEED of the last KEEP frames
export const SURE = 0.8; // every card of a sure hand is at least this sure
const MISREAD = 0.03; // so likely as a second guess, a known card may be the right one
const FAR = 0.7; // a card lower than this part of mine lies further away: somebody else's (docs/camera.md)
const UNSURE_MS = 1500, GONE = 6; // cards in view this long without a sure hand: ask; frames without any mark: the cards have left

const idOf = (c) => c.rank + c.suit;
const near = (a, b) => Math.hypot((a.x - b.x) * FRAME_W, (a.y - b.y) * FRAME_H) < 0.6 * a.h * FRAME_H;
const tall = (c) => far(c.outline[0], c.outline[3]);
const show = ({ rank, suit, sure, x, y, outline: o }) => ({ rank, suit, sure, x, y, outline: o });

/** Turns the cards of each frame into the state the app shows (reader.d.mts: State). */
export class Watch {
  /** `size` = how tall my cards were when they were last sure (the taller one), 0 = not known. */
  constructor(question, size = 0) { this.ask(question); this.left = false; this.size = size; this.past = []; }

  ask({ expected, exclude = [] }) {
    this.expected = expected;
    this.exclude = exclude;
    this.reset();
  }

  /**
   * The cards of one picture that are known already. One known by rank only ("?" or "*" as suit) stands for one card of
   * that rank, in every picture the same. A mark not read well that may be a known card is that card: while my two are
   * held up and nothing else, a misread corner of theirs would pass for the third one.
   */
  known(cards) {
    const isIt = (c, e) => c.rank === e.rank && (c.suit === e.suit || !SUITS.includes(e.suit));
    const whole = this.exclude.filter((e) => SUITS.includes(e.suit)), mine = cards.filter((c) => whole.some((e) => isIt(c, e)));
    const other = cards.filter((c) => !mine.includes(c)).sort((a, b) => (idOf(a) < idOf(b) ? -1 : 1));
    for (const e of this.exclude) {
      const i = whole.includes(e) ? -1 : other.findIndex((c) => isIt(c, e));
      if (i >= 0) mine.push(...other.splice(i, 1));
    }
    return [...mine, ...other.filter((c) => c.p < WELL && c.top.some((t) => t.p > MISREAD && idOf(t) !== idOf(c) && this.exclude.some((e) => isIt(t, e))))];
  }

  reset() { this.frames = []; this.since = null; this.done = null; this.empty = 0; }

  /** How tall a card is, over the last pictures: one alone is off by a tenth. */
  high(card) {
    const l = this.past.flat().filter((c) => idOf(c) === idOf(card)).map(tall);
    return l.reduce((a, b) => a + b, 0) / l.length;
  }

  /** Every card seen lately, most votes first. `sure` = mean p, less when the same mark was also read as another card. */
  list() {
    const all = new Map();
    for (const f of this.frames)
      for (const c of f) {
        const e = all.get(idOf(c)) ?? { seen: 0, votes: 0, sum: 0 };
        all.set(idOf(c), { ...c, seen: e.seen + 1, votes: e.votes + (c.p >= MIN_P), sum: e.sum + c.p });
      }
    const l = [...all.values()];
    return l.map((c) => {
      const rival = l.reduce((n, o) => n + (o !== c && near(c, o) ? o.sum : 0), 0);
      const steady = c.votes >= NEED, sure = (c.sum / c.seen) * (c.sum / (c.sum + rival));
      return { ...c, steady, sure: steady ? sure : Math.min(sure, SURE - 0.01) };
    }).sort((a, b) => b.votes - a.votes || b.sure - a.sure);
  }

  /** Up to four cards the mark at this place may be, likeliest first. */
  candidates(card, hand) {
    const sum = new Map(), out = new Set([...this.exclude.map(idOf), ...hand.filter((c) => c !== card && c.sure >= SURE).map(idOf)]);
    for (const c of this.frames.flat()) if (near(card, c)) for (const t of c.top) if (!out.has(idOf(t))) sum.set(idOf(t), { rank: t.rank, suit: t.suit, p: (sum.get(idOf(t))?.p ?? 0) + t.p });
    return [...sum.values()].sort((a, b) => b.p - a.p).slice(0, 4).map(({ rank, suit }) => ({ rank, suit }));
  }

  frame(cards, now) {
    this.past.push(cards);
    if (this.past.length > KEEP) this.past.shift();
    // Mine as they are held now, when some are in view; else the tallest one, or my last hand.
    const known = this.known(cards), high = (c) => this.high(c), mine = Math.max(...known.length ? known.map(high) : [this.size, ...cards.map(high)]);
    const fresh = cards.filter((c) => !known.includes(c) && high(c) >= FAR * mine), seen = known.length + fresh.length;
    const extra = { known: known.map((c) => show({ ...c, sure: c.p })) }, small = cards.length > 0 && !seen;
    this.empty = seen ? 0 : this.empty + 1;
    if (this.empty >= GONE) {
      if (this.done) this.left = true;
      this.reset();
      this.empty = GONE;
      return { kind: "searching", left: this.left, small, ...extra };
    }
    if (fresh.length) { this.since ??= now; this.left = false; }
    this.frames.push(fresh);
    if (this.frames.length > KEEP) this.frames.shift();
    const l = this.list(), steady = l.filter((c) => c.steady), row = (h) => [...h].sort((a, b) => a.x - b.x), ms = now - (this.since ?? now);
    if (steady.length === this.expected && steady.every((c) => c.sure >= SURE)) {
      const same = this.done && steady.every((c) => this.done.cards.some((d) => idOf(d) === idOf(c)));
      if (!same) this.size = Math.max(...steady.map((c) => this.high(c)));
      this.done = { cards: steady, ms: same ? this.done.ms : ms };
    }
    if (this.done) {
      this.done.cards = this.done.cards.map((d) => { const c = l.find((e) => idOf(e) === idOf(d)); return c ? { ...c, sure: Math.max(c.sure, SURE) } : d; });
      return { kind: "sure", cards: row(this.done.cards).map(show), ms: this.done.ms, ...extra };
    }
    if (!l.length) { this.since = null; return { kind: "searching", left: this.left, small, ...extra }; }
    if (ms > UNSURE_MS && this.frames.length === KEEP) {
      const hand = steady.length === this.expected ? steady : l.filter((c) => c.votes > 1).slice(0, this.expected);
      if (hand.length === this.expected)
        return { kind: "unsure", cards: row(hand).map((c) => (c.sure >= SURE ? show(c) : { ...show(c), candidates: this.candidates(c, hand) })), ms, ...extra };
    }
    return { kind: "reading", cards: row(l.filter((c) => c.votes > 1).slice(0, this.expected)).map(show), ms, ...extra };
  }
}
