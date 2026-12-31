// Which step fails on cuts of a real photo, with the code that ships: python real.py cuts | node causes.mjs [folder with the nets]
// Every whole mark in every picture gets one cause; the hands themselves are judged by measure.mjs.
import fs from "node:fs";
import * as ort from "onnxruntime-web/wasm";
import * as C from "../public/card-reader/core.mjs";
ort.env.wasm.numThreads = 1;
const dir = process.argv[2] ?? new URL("../public/card-reader/", import.meta.url).pathname;
const [finder, reader] = await Promise.all(["finder", "reader"].map((n) => ort.InferenceSession.create(fs.readFileSync(`${dir}/${n}.onnx`))));
const SIZE = C.FRAME_W * C.FRAME_H * 3, rgba = new Uint8ClampedArray(C.FRAME_W * C.FRAME_H * 4).fill(255);
const CAUSES = ["read", "not found", "found askew", "taken for no mark", "rank wrong", "suit wrong", "right but unsure"];
const by = {}, wrong = {}, stray = {}, tall = [];
const count = (k, cause) => { (by[k] ??= Object.fromEntries(CAUSES.map((c) => [c, 0])))[cause]++; };

async function frame({ n, way, marks, held }, rgb) {
  for (let i = 0, j = 0; i < SIZE; i += 3, j += 4) { rgba[j] = rgb[i]; rgba[j + 1] = rgb[i + 1]; rgba[j + 2] = rgb[i + 2]; }
  const found = C.marksFrom((await finder.run({ x: new ort.Tensor("float32", C.finderInput(rgba), [1, 3, C.FIND_H, C.FIND_W]) })).y.data);
  const out = found.length ? (await reader.run({ x: new ort.Tensor("float32", C.readerInput(rgba, found), [found.length, 3, C.READ_H, C.READ_W]) })).y.data : [];
  const soft = (v) => { const t = Math.max(...v), e = v.map((a) => Math.exp(a - t)), s = e.reduce((a, b) => a + b); return e.map((a) => a / s); };
  const read = found.map((m, j) => {
    const r = soft(Array.from(out.slice(j * 18, j * 18 + 14))), s = soft(Array.from(out.slice(j * 18 + 14, j * 18 + 18)));
    const a = r.slice(0, 13).indexOf(Math.max(...r.slice(0, 13))), b = s.indexOf(Math.max(...s));
    return { none: r[13] > 0.5, rank: C.RANKS[a], suit: C.SUITS[b], p: r[a] * s[b] };
  });
  const used = new Set();
  for (const t of marks) {
    const j = found.map((m, i) => [Math.hypot(m.x - t.x, m.y - t.y), i]).filter(([d]) => d < 0.5 * t.h).sort((a, b) => a[0] - b[0])[0]?.[1];
    let cause = "not found";
    if (j !== undefined) {
      used.add(j);
      const m = found[j], c = read[j], turn = Math.abs(Math.atan2(Math.sin(m.up - t.up), Math.cos(m.up - t.up)));
      const askew = turn > 0.35 || Math.abs(Math.log(m.h / t.h)) > 0.3 || Math.hypot(m.x - t.x, m.y - t.y) > 0.2 * t.h;
      cause = c.none ? "taken for no mark" : c.rank !== t.card.slice(0, -1) ? "rank wrong" : c.suit !== t.card.slice(-1) ? "suit wrong" : c.p < C.MIN_P ? "right but unsure" : "read";
      if (["rank wrong", "suit wrong"].includes(cause)) { const k = `${t.card} as ${c.rank}${c.suit}${c.p >= C.MIN_P ? " (sure)" : ""}`; wrong[k] = (wrong[k] ?? 0) + 1; }
      if (cause !== "read" && askew) cause = "found askew";
    }
    count("all", cause); count(`way: ${way}`, cause); count(`${n} cards`, cause); count(held.includes(t.card) ? "held-out cards" : "other cards", cause); count(`  ${t.card}`, cause);
  }
  read.forEach((c, j) => { if (!used.has(j) && !c.none && c.p >= C.MIN_P) stray[c.rank + c.suit] = (stray[c.rank + c.suit] ?? 0) + 1; });
  const h = found.filter((_, j) => !read[j].none).map((m) => Math.hypot((m.outline[0][0] - m.outline[3][0]), (m.outline[0][1] - m.outline[3][1])));
  if (h.length > 1) tall.push(Math.min(...h) / Math.max(...h));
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
for (const [k, v] of Object.entries(by)) { const all = Object.values(v).reduce((a, b) => a + b); console.log(`${k.padEnd(16)} ${String(all).padStart(5)} marks: ${CAUSES.filter((c) => v[c]).map((c) => `${c} ${((100 * v[c]) / all).toFixed(1)}%`).join(", ")}`); }
const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} x${v}`).join(", ");
console.log(`misread: ${top(wrong)}\ncards read where there is no whole mark: ${top(stray)}\nlowest card under 0.7 of the tallest in ${((100 * tall.filter((t) => t < 0.7).length) / tall.length).toFixed(1)}% of pictures with 2 marks or more`);
