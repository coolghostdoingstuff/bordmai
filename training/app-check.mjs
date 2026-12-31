// Plays whole rounds in the built app with a made-up clip as camera, and measures. First: npm run build, rounds_clip.py runs/rounds.mjpeg
// node app-check.mjs runs/rounds.mjpeg <folder for pictures>
import assert from "node:assert/strict"; import crypto from "node:crypto"; import fs from "node:fs"; import http from "node:http"; import os from "node:os"; import path from "node:path"; import zlib from "node:zlib";
import { chromium } from "playwright-core";
const [clip, out] = process.argv.slice(2);
let root = path.resolve(import.meta.dirname, "../dist");
fs.mkdirSync(out, { recursive: true });

// dist/ as the real host gives it: compressed, and asked again with an ETag.
const types = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".webmanifest": "application/json" };
const files = new Map(), sent = [];
let down = false, stuck = false; // no connection; the big file never comes
export const server = http.createServer((q, r) => {
  const p = new URL(q.url, "http://x").pathname, f = path.join(root, p.endsWith("/") ? p + "index.html" : p);
  if (down) return q.socket.destroy();
  if (stuck && p.endsWith(".wasm")) return;
  if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
  if (!files.has(f)) {
    const raw = fs.readFileSync(f), type = types[path.extname(f)];
    files.set(f, { type, tag: `"${crypto.createHash("sha1").update(raw).digest("hex")}"`, body: type ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }) : raw });
  }
  const { type, tag, body } = files.get(f), head = { "content-type": type ?? "application/octet-stream", etag: tag, "cache-control": "public, max-age=0, must-revalidate", ...(type && { "content-encoding": "br" }) };
  const same = q.headers["if-none-match"] === tag;
  sent.push({ p, size: same ? 0 : body.length });
  r.writeHead(same ? 304 : 200, head).end(same ? undefined : body);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/`, mb = (l) => (l.reduce((n, s) => n + s.size, 0) / 1e6).toFixed(2);
const reader = () => sent.filter((s) => s.p.startsWith("/card-reader"));
for (const f of fs.readdirSync(root, { recursive: true })) if (/wasm$/.test(f)) await fetch(url + f); // compress it before anything is measured
sent.length = 0;

/** Which cameras are on, and how many pictures were read. */
const spy = () => {
  window.on = []; window.read = [];
  const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices), post = Worker.prototype.postMessage;
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await get(c); window.on.push(s); return s; };
  Worker.prototype.postMessage = function (...a) { window.read.push(performance.now()); return post.apply(this, a); };
  window.running = () => window.on.filter((s) => s.getTracks().some((t) => t.readyState === "live")).length;
  Object.defineProperty(document, "hidden", { get: () => !!window.away });
  window.hide = (yes) => { window.away = yes; document.dispatchEvent(new Event("visibilitychange")); };
};
async function open(film, { grant = true } = {}) {
  const b = await chromium.launch({ args: [`--use-fake-ui-for-media-stream${grant ? "" : "=deny"}`, "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${path.resolve(film)}`] });
  const c = await b.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: grant ? ["camera"] : [] });
  const p = await c.newPage(), asked = [];
  p.on("console", (m) => m.type() === "error" && !down && console.log("console:", m.text()));
  p.on("pageerror", (e) => console.log("error:", e.message));
  c.on("request", (r) => asked.push(r.url()));
  await p.addInitScript(spy);
  await p.goto(url);
  const last = ".layer:last-child ", at = (name, ms = 40000) => p.waitForSelector(`${last}.face.${name}`, { timeout: ms });
  const cards = () => p.evaluate(() => JSON.parse(localStorage["bordmai.1"]).play.cards.join(" "));
  const shot = (name) => p.screenshot({ path: `${out}/${name}.png` });
  return { b, c, p, asked, at, cards, shot, last, tap: (s) => p.locator(last + s).last().tap(), running: () => p.evaluate(() => running()) };
}

{ // Time to the first sure hand: the cards are there from the start.
  const { b, p, at } = await open(clip.replace(".mjpeg", "-hand.mjpeg"));
  await p.waitForTimeout(1500);
  assert.equal(reader().length, 0, "nothing of the reader before the tap");
  console.log("first visit, sent:", mb(sent), "MB");
  const time = () => p.evaluate(() => new Promise((ok) => {
    const t = performance.now(); new MutationObserver((_, o) => { if (document.querySelector(".face.draw")) { o.disconnect(); ok(Math.round(performance.now() - t)); } }).observe(document.body, { subtree: true, childList: true, attributes: true });
    document.querySelector(".rest button")?.click();
  }));
  console.log("tap to answer, first time:", await time(), "ms; reader sent:", mb(reader()), "MB");
  for (let i = 0; i < 100 && !(await p.evaluate(async () => { for (const n of await caches.keys()) if (n.startsWith("card-reader-") && (await (await caches.open(n)).keys()).length > 5) return true; })); i++) await p.waitForTimeout(100);
  console.log("kept for offline; reader sent in all:", mb(reader()), "MB, stored:", await p.evaluate(async () => { let n = 0; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).matchAll()) n += (await r.blob()).size; return (n / 1e6).toFixed(1); }), "MB with the app");
  await p.evaluate(() => { localStorage.removeItem("bordmai.1"); addEventListener("pagehide", () => localStorage.removeItem("bordmai.1")); });
  const n = reader().length, t = Date.now();
  await p.reload(); await at("draw");
  console.log("opening the app to answer, second time:", Date.now() - t, "ms; reader files asked from the host:", reader().length - n);
  await b.close();
}

{ // Two rounds, and everything that stops the camera.
  const { b, p, asked, at, cards, shot, tap, running } = await open(clip);
  await at("nap"); await shot("23");
  assert.equal(await running(), 0);
  await tap(".rest button"); await at("cam:not(.nap)"); await p.waitForTimeout(500); await shot("01");
  await at("draw");
  assert.equal(await cards(), "8S 2H"); await p.waitForTimeout(500); await shot("04");
  await at("third");
  assert.equal(await cards(), "8S 2H 5D"); await p.waitForTimeout(500); await shot("07");
  await tap(".won"); await at("res"); await shot("09");
  await at("cam"); await p.waitForTimeout(1500);
  assert.equal(await cards(), "", "the old hand still lies there and is not read again"); await shot("01b");
  await at("stay"); assert.equal(await cards(), "4C 2S"); await p.waitForTimeout(500); await shot("05");
  await tap(".lost"); await at("res"); await at("cam"); await p.waitForTimeout(500); await shot("15");
  console.log("two rounds right; pictures a second:", await p.evaluate(() => { const l = read.slice(-60); return (59000 / (l[59] - l[0])).toFixed(1); }));
  assert.equal(await running(), 1);
  await tap(".night"); await at("night"); assert.equal(await running(), 0, "tonight is open: the camera is off");
  await tap(".bar button:first-child"); await at("cam"); await p.waitForFunction(() => running() === 1);
  await p.evaluate(() => hide(true)); assert.equal(await running(), 0, "hidden: the camera is off");
  await p.waitForTimeout(1200); assert.equal(await running(), 0);
  await p.evaluate(() => hide(false)); await p.waitForFunction(() => running() === 1);
  await p.evaluate(() => { hide(true); hide(false); hide(true); }); await p.waitForTimeout(1500); assert.equal(await running(), 0, "hidden while it was opening");
  await p.evaluate(() => hide(false)); await at("draw"); console.log("off under a sheet and on a hidden page, back by itself: right");
  await tap(".quiet button:first-child"); await at("pick"); assert.equal(await running(), 0); await tap(".keys .btn:nth-child(9)"); await at("third");
  assert.equal(await cards(), "8S 2H 9?", "picked by hand"); await tap(".tie"); await at("res");
  down = true; await p.reload(); await at("cam"); await at("draw"); await at("third"); await tap(".won"); await at("res"); await at("stay"); assert.equal(await cards(), "4C 2S"); console.log("without a connection: two rounds more");
  assert.ok(asked.every((u) => u.startsWith(url) || u.startsWith("blob:")), "asks only its own host");
  assert.ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  await b.close(); down = false;
}

{ // Not allowed: the keys.
  const { b, at, tap, shot, p } = await open(clip, { grant: false });
  await at("nap"); await tap(".rest button"); await at("pick"); await p.waitForTimeout(500); await shot("18");
  await p.reload(); await at("pick", 3000); await tap(".keys .btn:nth-child(5)"); await tap(".keys .btn:nth-child(3)"); await p.waitForTimeout(800);
  assert.equal(await p.locator(".live canvas").count(), 0); console.log("refused: keys, also at the next opening"); await b.close();
}
{ // The big file does not come: the keys, by hand at once or by themselves.
  const { b, at, tap, running, p } = await open(clip);
  stuck = true;
  await at("nap"); await tap(".rest button"); const t = Date.now(); await at("pick"); console.log("files stuck: keys after", Date.now() - t, "ms"); assert.equal(await running(), 0);
  stuck = false; await b.close();
}

{ // A new version with another card reader, for someone who uses the camera.
  const { b, p, at, tap, running } = await open(clip), names = () => p.evaluate(() => caches.keys()), wait = async (f) => { for (const t = Date.now(); !(await p.evaluate(f)); await p.waitForTimeout(200)) assert.ok(Date.now() - t < 20000, String(f)); };
  await at("nap"); await tap(".rest button"); await at("draw");
  await wait(async () => { const n = (await caches.keys()).find((k) => k.startsWith("card-reader-")); return n && (await (await caches.open(n)).keys()).length > 5; });
  const old = root, reader = (await names()).find((n) => n.startsWith("card-reader-"));
  root = fs.mkdtempSync(`${os.tmpdir()}/bordmai-next-`);
  fs.cpSync(old, root, { recursive: true });
  fs.renameSync(`${root}/${reader}`, `${root}/card-reader-next`);
  for (const f of ["sw.js", ...fs.readdirSync(`${root}/assets`).filter((f) => f.endsWith(".js")).map((f) => `assets/${f}`)])
    fs.writeFileSync(`${root}/${f}`, fs.readFileSync(`${root}/${f}`, "utf8").replaceAll(reader, "card-reader-next").replace(/'bordmai-[0-9a-f]+'/, "'bordmai-next'"));
  fs.appendFileSync(`${root}/card-reader-next/reader.mjs`, "\nglobalThis.next = true;\n");
  await p.evaluate(() => { hide(true); hide(false); }); // back from the background: looks for a new version
  await wait(async () => { const l = await caches.keys(); return l.includes("bordmai-next") && l.filter((k) => k.startsWith("card-reader-")).join() === "card-reader-next"; });
  assert.equal(await p.evaluate(() => globalThis.next), undefined, "a hand is in play: still the old one, all of it");
  await at("third"); await tap(".won");
  for (const t = Date.now(); !(await p.evaluate(() => globalThis.next).catch(() => 0)); await p.waitForTimeout(200)) assert.ok(Date.now() - t < 20000, "opens again by itself, with the camera");
  assert.equal(await running(), 1);
  down = true; await p.reload(); await at("draw"); await at("third"); // without a connection, right after the update
  assert.equal(await p.evaluate(() => globalThis.next), true);
  console.log("update: after the hand the app opens again, new app with new reader and the camera on, also without a connection");
  down = false; await b.close(); fs.rmSync(root, { recursive: true }); root = old;
}
server.close();
