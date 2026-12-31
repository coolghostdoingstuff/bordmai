// The live picture through many rounds of the built app: does it move all the time, how many videos play, does it come back when it stops.
// First: npm run build. node picture-check.mjs runs/rounds.mjpeg
import assert from "node:assert/strict"; import path from "node:path";
import { chromium } from "playwright-core";
process.env.ROOT = "../dist";
const { server } = await import("./serve.mjs");
const film = process.argv[2];
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/`;
let bad = 0;
const check = (what, ok, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", what, more); };

/** `strict` = a phone on which a video that begins to play stops the others of the same stream. */
const spy = (strict) => {
  const V = HTMLMediaElement.prototype, play = V.play, videos = new Set(), dead = new Set();
  window.streams = [];
  const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { if (window.taken) throw new DOMException("", "NotReadableError"); const s = await get(c); window.streams.push(s); return s; };
  V.play = function () {
    videos.add(this);
    if (window.refuse) { window.refuse--; this.pause(); return Promise.reject(new DOMException("", "NotAllowedError")); }
    if (dead.has(this.srcObject)) return new Promise(() => {});
    if (strict) for (const v of videos) if (v !== this && v.srcObject === this.srcObject) v.pause();
    return play.call(this);
  };
  window.playing = () => [...videos].filter((v) => v.srcObject && !v.paused).length;
  window.pauseAll = () => { for (const v of videos) v.pause(); };
  /** The running stream gives no picture any more, whatever is tried. */
  window.freeze = () => { dead.add(window.streams.at(-1)); for (const v of videos) { v.autoplay = false; v.pause(); } };

  // What the eye sees: the picture of the screen on top, made small. How long did it stand still?
  const eye = new OffscreenCanvas(24, 24).getContext("2d", { willReadFrequently: true });
  let before = "", since = 0, box = null;
  window.stillest = 0; window.most = 0; window.seen = 0;
  const look = () => {
    const now = performance.now(), pic = document.querySelector(".layer:not(.old) .pic"), v = pic?.querySelector("video, canvas");
    if (pic !== box) { box = pic; since = now; before = ""; }
    if (v && (v.videoWidth || v.width)) {
      eye.clearRect(0, 0, 24, 24);
      try { eye.drawImage(v, 0, 0, 24, 24); } catch { /* nothing there yet */ }
      const s = eye.getImageData(0, 0, 24, 24).data.join();
      if (s !== before) { before = s; since = now; window.seen++; }
      window.stillest = Math.max(window.stillest, now - since);
    }
    if (!document.querySelector(".old")) window.most = Math.max(window.most, window.playing());
    window.now = v ? now - since : -1;
    requestAnimationFrame(look);
  };
  addEventListener("DOMContentLoaded", look);
};

async function open({ clip, strict = false } = {}) {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...(clip ? [`--use-file-for-fake-video-capture=${path.resolve(clip)}`] : [])] });
  const c = await b.newContext({ viewport: { width: 402, height: 874 }, hasTouch: true, isMobile: true, permissions: ["camera"], serviceWorkers: "block" });
  const p = await c.newPage();
  p.on("pageerror", (e) => check("no error in the page", false, e.message));
  await p.addInitScript(spy, strict);
  await p.goto(url);
  const top = ".layer:not(.old) ", at = (name, ms = 40000) => p.waitForSelector(`${top}.face.${name}`, { timeout: ms });
  const tap = (s) => p.locator(top + s).last().tap(), key = (k) => p.locator(`${top}.keys .btn`, { hasText: new RegExp(`^${k}`) }).first().tap();
  const live = () => at("cam:not(.nap)");
  await at("nap"); await tap(".rest button"); await live(); await p.waitForTimeout(500);
  await p.evaluate(() => { stillest = most = seen = 0; });
  return { b, p, at, tap, key, live, told: () => p.evaluate(() => ({ stillest: Math.round(stillest), most, seen, playing: playing(), streams: streams.length })) };
}
/** Nothing for the reader to read: Chromium's own test picture. */
const byKeys = async (a, i) => {
  await a.tap(".btn.solid"); await a.at("pick"); await a.p.waitForTimeout(450);
  await a.key(i % 2 ? "9" : "2"); await a.key(i % 2 ? "K" : "A");
  if (i % 2) await a.at("pok");
  else { await a.at("draw"); await a.p.waitForSelector(".live .pic"); await a.p.waitForTimeout(700); await a.tap(".quiet button:first-child"); await a.at("pick"); await a.p.waitForTimeout(450); await a.key("4"); await a.at("third"); }
  await a.p.waitForTimeout(450);
};
const byCamera = async (a) => { const f = await a.p.waitForSelector(".layer:not(.old) .face:is(.stay,.third)", { timeout: 60000 }); assert.ok(f); await a.p.waitForTimeout(450); };

const only = process.env.ONLY;
const part = async (name, options, f) => {
  if (only && !name.includes(only)) return;
  const a = await open(options);
  try { await f(a); } catch (e) { check(name, false, String(e).split("\n").slice(0, 3).join(" ")); } finally { await a.b.close(); }
};

for (const [name, play, clip] of [["keys", byKeys], ["camera", byCamera, film]])
  for (const strict of [false, true])
    await part(`${name}, ${strict ? "strict" : "plain"}`, { clip, strict }, async (a) => {
      for (let i = 0; i < 5; i++) {
        await play(a, i); await a.tap(".won"); await a.at("res");
        if (i % 2) { await a.p.waitForTimeout(500); await a.tap(".face.res"); } // the next round by a tap, or by itself
        await a.live(); await a.p.waitForTimeout(500);
      }
      const t = await a.told(), what = `5 rounds by ${name}, ${strict ? "strict" : "plain"} phone:`;
      check(`${what} never two videos playing at rest`, t.most === 1, JSON.stringify(t));
      check(`${what} the picture never stood still for 1 s`, t.seen > 50 && t.stillest < 1000);
    });

const moving = (p) => p.waitForFunction(() => window.now >= 0 && window.now < 200 && playing() > 0, null, { timeout: 8000 });
await part("paused", {}, async ({ p, told }) => {
  await p.evaluate(() => pauseAll()); await p.waitForTimeout(300); const t = Date.now(); await moving(p);
  check("paused by the phone: plays again, same stream", (await told()).streams === 1, `${Date.now() - t} ms`);
});
await part("frozen", {}, async ({ p, told, at, live }) => {
  await p.evaluate(() => freeze()); await p.waitForTimeout(300); const t = Date.now(); await moving(p);
  const { streams } = await told();
  check("no picture from the stream: opened again once, on the same screen", streams === 2 && !!(await live()), `${Date.now() - t} ms, ${streams} streams`);
  check("the frozen stream is let go", await p.evaluate(() => streams.filter((s) => s.active).length === 1));
  await p.evaluate(() => freeze()); await at("pick", 8000);
  check("frozen again at once: the keys, the camera is let go", await p.evaluate(() => streams.every((s) => !s.active)));
});
await part("refused play", {}, async ({ p, tap, key, live, at, told }) => {
  await p.evaluate(() => { refuse = 1; }); // the next opening, after the keys
  await byKeys({ p, tap, key, at }, 1); await tap(".won"); await at("res"); await live(); await moving(p);
  check("play refused once: no way back to the keys, the picture comes", true, JSON.stringify(await told()));
});
await part("taken", {}, async ({ p, at }) => {
  await p.evaluate(() => { taken = true; freeze(); }); await at("pick", 8000);
  check("another app holds the camera: the keys", true);
});
server.close();
process.exitCode = bad ? 1 : 0;
