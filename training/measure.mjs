// Numbers on held-out made-up hands, with the code that ships (public/card-reader):
//   .venv/bin/python series.py 100 77 | node measure.mjs
// Each hand = 8 frames with a little shake and new blur and noise, shown to the reader for 3.2 seconds (4 times over, 10 frames a second).
import fs from "node:fs";
import * as ort from "onnxruntime-web/wasm";
import * as C from "../public/card-reader/core.mjs";
ort.env.wasm.numThreads = 1;
const dir = new URL("../public/card-reader/", import.meta.url).pathname;
const [finder, reader] = await Promise.all(["finder", "reader"].map((n) => ort.InferenceSession.create(fs.readFileSync(`${dir}${n}.onnx`))));

const SIZE = C.FRAME_W * C.FRAME_H * 3, rgba = new Uint8ClampedArray(C.FRAME_W * C.FRAME_H * 4).fill(255), id = (c) => c.rank + c.suit;
const sums = {}, misses = [];
let shots = [];
const sum = (k) => (sums[k] ??= { hands: 0, frames: 0, truth: 0, found: 0, read: 0, readWrong: 0, frameRight: 0, right: 0, wrong: 0, wrongCards: 0, unsure: 0, inFour: 0, none: 0, ms: [], off: [] });

async function frame({ n, cards: drawn, corners, frame }, rgb) {
  const truth = drawn.map((c) => c.toUpperCase());
  for (let i = 0, j = 0; i < SIZE; i += 3, j += 4) { rgba[j] = rgb[i]; rgba[j + 1] = rgb[i + 1]; rgba[j + 2] = rgb[i + 2]; }
  const f = await finder.run({ x: new ort.Tensor("float32", C.finderInput(rgba), [1, 3, C.FIND_H, C.FIND_W]) }), marks = C.marksFrom(f.y.data);
  let cards = [];
  if (marks.length) cards = C.cardsFrom((await reader.run({ x: new ort.Tensor("float32", C.readerInput(rgba, marks), [marks.length, 3, C.READ_H, C.READ_W]) })).y.data, marks);
  const s = sum(`${n} cards`), sure = cards.filter((c) => c.p >= C.MIN_P), ok = sure.filter((c) => truth.includes(id(c)));
  s.frames++; s.truth += n; s.found += ok.length; s.read += sure.length; s.readWrong += sure.length - ok.length;
  if (ok.length === n && sure.length === n) s.frameRight++;
  for (const c of ok) { // corner of the outline against the drawn card, turned either way, in card widths
    const t = corners[truth.indexOf(id(c))], w = Math.hypot(t[1][0] - t[0][0], t[1][1] - t[0][1]);
    const off = (turn) => c.outline.reduce((a, [x, y], i) => a + Math.hypot(x * C.FRAME_W - t[(i + turn) % 4][0], y * C.FRAME_H - t[(i + turn) % 4][1]), 0) / 4 / w;
    s.off.push(Math.min(off(0), off(2)));
  }
  if (!frame) shots = [];
  shots.push(cards);
  if (shots.length < 8) return;
  judge(s, truth, new C.Watch({ expected: n }), truth);
  if (n === 3) { // the third card: two are known, one is new
    const known = truth.slice(0, 2).map((t) => ({ rank: t.slice(0, -1), suit: t.slice(-1) }));
    judge(sum("third card"), truth.slice(2), new C.Watch({ expected: 1, exclude: known }), truth);
  }
}
function judge(s, want, watch, all) {
  s.hands++;
  let last, first;
  for (let i = 0; i < 32; i++) {
    last = watch.frame(shots[i % 8], i * 100);
    if (last.kind === "sure") first ??= last;
    if (first) break;
  }
  if (first) {
    const bad = first.cards.filter((c) => !want.includes(id(c)));
    s.ms.push(first.ms); s.wrongCards += bad.length;
    if (bad.length) { s.wrong++; misses.push(`${want.length} of ${all.join(" ")}: read ${first.cards.map((c) => id(c) + " " + c.sure.toFixed(2)).join(", ")}`); } else s.right++;
  } else if (last.kind === "unsure") {
    s.unsure++;
    const open = last.cards.filter((c) => c.candidates), left = want.filter((t) => !last.cards.some((c) => !c.candidates && id(c) === t));
    if (left.length <= open.length && left.every((t) => open.some((c) => c.candidates.some((k) => id(k) === t)))) s.inFour++;
  } else s.none++;
}

let left = Buffer.alloc(0), head = null, parts = [], have = 0;
for await (const chunk of process.stdin) {
  left = left.length ? Buffer.concat([left, chunk]) : chunk;
  while (left.length) {
    if (!head) { const i = left.indexOf(10); if (i < 0) break; head = JSON.parse(left.subarray(0, i)); left = left.subarray(i + 1); continue; }
    const take = left.subarray(0, SIZE - have); parts.push(take); have += take.length; left = left.subarray(take.length);
    if (have === SIZE) { await frame(head, Buffer.concat(parts)); head = null; parts = []; have = 0; }
  }
}
const pc = (a, b) => `${((100 * a) / (b || 1)).toFixed(1)}%`, mid = (l, p = 0.5) => [...l].sort((a, b) => a - b)[Math.floor(l.length * p)];
for (const [k, s] of Object.entries(sums)) {
  console.log(`${k}, ${s.hands} hands: fully right ${pc(s.right, s.hands)} | sure but wrong ${s.wrong} hands (${pc(s.wrongCards, s.hands * parseInt(k) || s.hands)} of cards) | unsure ${pc(s.unsure, s.hands)}, the right card among the four in ${s.inFour} of ${s.unsure} | not read ${pc(s.none, s.hands)}`);
  if (s.frames) console.log(`   one frame alone: cards right ${pc(s.found, s.truth)}, whole hand ${pc(s.frameRight, s.frames)}, wrong ${pc(s.readWrong, s.read)} | outline corners off by ${(100 * mid(s.off)).toFixed(0)}% of a card width, 95% within ${(100 * mid(s.off, 0.95)).toFixed(0)}%`);
}
console.log(misses.join("\n"));
