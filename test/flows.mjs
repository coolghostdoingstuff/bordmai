// The flows that only a browser can show, one line per check. By hand, after `npm run build`:
//   PLAYWRIGHT=<folder of a project that has playwright> node test/flows.mjs
import { createServer as serve } from 'node:http'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import captions from '../src/captions.json' with { type: 'json' }

const { chromium } = createRequire(`${resolve(process.env.PLAYWRIGHT ?? '.')}/`)('playwright')
const root = resolve(import.meta.dirname, '..'), shots = process.env.SHOTS
let release = 1, bad = 0
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/manifest+json' }
/** The built app; `release` makes a newer one of it. */
const built = serve((q, r) => {
  const file = q.url === '/' ? '/index.html' : q.url.split('?')[0]
  try {
    let body = readFileSync(`${root}/dist${file}`)
    if (file === '/sw.js') body = String(body).replace(/'bordmai-\w+/, `$&r${release}`)
    if (file === '/index.html') body = String(body).replace('<head>', `<head><meta name="release" content="${release}">`)
    r.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream' }).end(body)
  } catch { r.writeHead(404).end() }
})
await new Promise((done) => built.listen(0, '127.0.0.1', done))
const APP = `http://127.0.0.1:${built.address().port}/`
const dev = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 0 } })
await dev.listen()
const CAMERA = `http://127.0.0.1:${dev.httpServer.address().port}/?camera=manual`
const browser = await chromium.launch()

const check = (what, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) bad++
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : `\n       got ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`)
}
const TOP = '.layer:not(.old) '
/** Waits until the keys have been there for `ms`; timed in the page, because playwright looks only now and then. */
const keysFor = (a, ms) => a.p.evaluate(([where, wait]) => new Promise((done) => {
  const look = () => (document.querySelector(where) ? setTimeout(done, wait) : requestAnimationFrame(look))
  look()
}), [`${TOP}.keys`, ms])
const fake = (a, code) => a.p.evaluate((x) => { new Function(x)() }, code)

for (const [width, height] of [[402, 740], [360, 640]]) {
  console.log(`--- ${width} x ${height}`)
  const open = async (url = APP, more = {}) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, serviceWorkers: 'block', ...more })
    // These flows are by hand: as if the camera had been refused, the built app opens with the keys.
    await context.addInitScript(() => localStorage.setItem('bordmai.camera', 'no'))
    const p = await context.newPage()
    p.on('pageerror', (e) => check('no error in the page', e.message, ''))
    if (more.clock) await p.clock.install()
    await p.goto(url)
    await p.waitForSelector('.half')
    const at = (s, text) => p.evaluate(([where, label]) => {
      const e = [...document.querySelectorAll(where)].find((x) => label === undefined || [...x.childNodes].some((n) => n.nodeType === 3 && n.data === label))
      if (!e) throw new Error(`no ${where} ${label ?? ''} on: ${document.querySelector('.layer:not(.old)').innerText.replace(/\s+/g, ' ')}`)
      const r = e.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2]
    }, [TOP + s, text])
    const tap = async (a, wait = 450) => { await p.touchscreen.tap(...a); await p.waitForTimeout(wait) }
    return {
      p, at, tap, context,
      key: async (rank, wait) => tap(await at('.keys .btn', rank), wait),
      hit: async (s, wait) => tap(await at(s), wait),
      state: () => p.evaluate(() => {
        const s = JSON.parse(localStorage['bordmai.1'])
        return [s.rounds.map((r) => r.outcome + r.score).join(), s.play.cards.join(' ')]
      }),
      slots: () => p.evaluate((t) => [...document.querySelectorAll(`${t}.slots .card[aria-label]`)].length, TOP),
      picking: () => p.evaluate((t) => !!document.querySelector(`${t}.keys`), TOP),
      shot: (name) => shots && p.screenshot({ path: `${shots}/${width}-${name}.png` }),
    }
  }

  { // Back twice on a new hand keeps the last round.
    const a = await open(), back = '.bar button'
    await a.key('9'); await a.key('7'); await a.hit('.trio .won'); await a.p.waitForTimeout(2500)
    await a.key('5'); await a.key('2')
    await a.hit(back)
    check('back once: the first card stays', [await a.slots(), await a.state()], [1, ['win1', '']])
    await a.hit(back)
    check('back twice: empty slots, the round stays', [await a.slots(), await a.picking(), await a.state()], [0, true, ['win1', '']])
    await a.hit(back)
    check('back three times: into the last round', await a.state(), ['', '9? 7?'])
    await a.context.close()
  }
  for (const gap of [90, 300]) { // The last card tapped twice.
    const a = await open()
    await a.key('9')
    const k = await a.at('.keys .btn', 'K')
    await a.tap(k, gap); await a.tap(k)
    check(`9 K K, ${gap} ms: no round saved`, await a.state(), ['', '9? K?'])
    await a.context.close()
    const b = await open()
    await b.key('2'); await b.key('A'); await b.hit('.live')
    await b.tap(k, gap); await b.tap(k)
    check(`2 A, K K, ${gap} ms: no round saved`, await b.state(), ['', '2? A? K?'])
    await b.context.close()
  }
  for (const late of [30, 250]) { // The dealer's multiple, tapped just after the change.
    const a = await open()
    await a.key('9'); await a.key('7'); await a.hit('.trio .lost', 400)
    const three = await a.at('.deal .btn', '3')
    await keysFor(a, late)
    await a.tap(three)
    const key = await a.p.evaluate((t) => document.querySelectorAll(`${t}.slots .card[aria-label]`).length, TOP)
    check(`multiple tapped ${late} ms late: no card`, key, 0)
    await a.context.close()
  }
  for (const gap of [60, 100, 150, 250]) { // Six rounds as fast as a finger goes: every tap counts.
    const a = await open(), won = []
    for (let n = 0; n < 6; n++) {
      await a.key('9', gap); await a.key(n % 2 ? '9' : '7', gap)
      await a.hit('.trio .won', gap)
      await a.hit('.tag', gap)
      won.push((await a.state())[0].split(',').length)
    }
    check(`fast player, a tap every ${gap} ms and more`, won, [1, 2, 3, 4, 5, 6])
    const back = await a.at('.bar button')
    await a.tap(back, gap); await a.tap(back, gap); await a.tap(back)
    check(`back three times, every ${gap} ms`, await a.state(), [Array(5).fill('win').map((w, n) => w + (n % 2 ? 2 : 1)).join(), ''])
    await a.context.close()
  }
  { // How long the keys are deaf after the change by itself.
    const heard = []
    for (const wait of [300, 420, 560, 650]) {
      const a = await open()
      await a.key('9'); await a.key('7'); await a.hit('.trio .won', 300)
      await keysFor(a, wait)
      await a.key('5')
      heard.push(await a.slots())
      await a.context.close()
    }
    check('keys at 300, 420, 560, 650 ms after the change', heard, [0, 0, 1, 1])
  }
  { // Tonight with a best hand of three cards.
    const a = await open()
    await a.key('2'); await a.key('A'); await a.hit('.live'); await a.key('4'); await a.hit('.trio .won'); await a.p.waitForTimeout(2100)
    await a.hit('.bar .night', 700)
    await a.shot('night')
    const [lines, space] = await a.p.evaluate((t) => {
      const name = document.querySelector(`${t}.best b`), range = document.createRange()
      range.selectNodeContents(document.querySelector(`${t}.best p`))
      return [Math.round(name.offsetHeight / parseFloat(getComputedStyle(name).lineHeight)), document.querySelector(`${t}.best .card`).getBoundingClientRect().left - range.getBoundingClientRect().right]
    }, TOP)
    check('best hand of three: one line, clear of the cards', [lines, space >= 6], [1, true])
    await a.context.close()
  }
  { // The teasing line: the same after a reload, a step back and a sleep of the camera; never over the answer or a button.
    const text = (a) => a.p.evaluate((t) => document.querySelector(`${t}.joke`)?.textContent ?? null, TOP)
    /** With every text of its kind: inside the card, one line, no button, chance or points under it; in the page after the answer. */
    const lies = (a) => a.p.evaluate(([t, kinds]) => {
      const span = document.querySelector(`${t}.joke span`), face = document.querySelector(`${t}.face`).getBoundingClientRect(), own = span.textContent
      const wrong = [], { rotate, lineHeight, fontSize } = getComputedStyle(span), turn = (parseFloat(rotate) * Math.PI) / 180
      for (const words of kinds.find((l) => l.includes(own))) {
        span.textContent = words
        const r = span.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, w = span.offsetWidth / 2, h = span.offsetHeight / 2
        if (r.left < face.left || r.right > face.right || span.offsetHeight > 1.6 * parseFloat(lineHeight) || parseFloat(fontSize) < 22) wrong.push(words)
        for (const e of document.querySelectorAll(`${t}:is(.btn, .odds b, .ten strong, .idx b)`)) {
          const q = e.getBoundingClientRect()
          // Points of the strip's edge, turned as it is, less 3 px for round corners.
          for (let i = -1; i <= 1; i += 0.1) for (const v of [3 - h, h - 3]) {
            const px = x + i * w * Math.cos(turn) - v * Math.sin(turn), py = y + i * w * Math.sin(turn) + v * Math.cos(turn)
            const top = e.matches('b, strong') ? q.top + q.height * 0.2 : q.top, end = e.matches('b, strong') ? q.bottom - q.height * 0.2 : q.bottom
            if (px > q.left && px < q.right && py > top && py < end) { wrong.push(`${words} over ${e.className || e.tagName}`); break }
          }
        }
      }
      span.textContent = own
      const word = document.querySelector(`${t}:is(.word, .pokw, .ten strong)`)
      if (!(word.compareDocumentPosition(span) & Node.DOCUMENT_POSITION_FOLLOWING)) wrong.push('read before the answer')
      return [...new Set(wrong)]
    }, [TOP, Object.values(captions)])
    const a = await open(), said = []
    const looks = async (name) => { said.push(await text(a)); check(`${name}: caption in its place`, [!!said.at(-1), await lies(a)], [true, []]) }
    await a.key('8'); await a.key('2'); await looks('draw')
    await a.p.reload(); await a.p.waitForSelector('.joke span')
    check('draw: the same caption after a reload', await text(a), said[0])
    await a.hit('.live'); await a.key('5'); await looks('card 3')
    await a.hit('.bar button')
    if (await a.picking()) await a.hit('.bar button')
    check('one step back: the caption of before', await text(a), said[0])
    await a.hit('.live'); await a.key('5')
    check('card 3 again: the caption of before', await text(a), said[1])
    await a.hit('.trio .lost', 400); await looks('lost')
    await a.p.waitForTimeout(2100)
    await a.key('9'); await a.key('8'); await looks('stay')
    await a.hit('.trio .won', 400); await looks('won'); await a.p.waitForTimeout(2100)
    await a.key('10'); await a.key('7'); await looks('stay again')
    check('two rounds: another caption', said.at(-1) === said.at(-3), false)
    await a.hit('.trio .tie', 400); await looks('tie'); await a.p.waitForTimeout(2100)
    await a.key('K'); await a.key('9'); await looks('pok')
    await a.context.close()
    const b = await open(CAMERA, { reducedMotion: 'reduce' })
    await b.p.waitForTimeout(600)
    await fake(b, "fake.see('8S', '2H')"); await b.p.waitForSelector('.joke span')
    const moving = await b.p.evaluate(() => document.querySelector('.joke span').getAnimations().length), before = await text(b)
    await fake(b, 'fake.stop()'); await b.p.waitForTimeout(200); await b.hit('.live'); await b.p.waitForTimeout(400)
    check('reduced motion: still; the camera slept: the same caption', [moving, await text(b)], [0, before])
    await b.context.close()
  }

  // With the pretend camera.
  { // Two tapped as one suit, the third read.
    const a = await open(CAMERA)
    await a.p.waitForTimeout(600)
    await a.hit('.solid'); await a.key('3'); await a.hit('.same'); await a.key('K', 700)
    await fake(a, "fake.see('3H', 'KH', '9H')")
    await a.p.waitForTimeout(1200)
    await a.shot('suit')
    const asked = await a.p.evaluate((t) => document.querySelectorAll(`${t}.yesno button`).length, TOP)
    if (asked) await a.hit('.yesno button')
    check('3 K of one suit and a 9 read: asked, yes = one suit', [asked, (await a.state())[1]], [2, '3H KH 9H'])
    await a.context.close()
  }
  { // The question for permission only while it is asked.
    const a = await open(CAMERA)
    const title = () => a.p.evaluate((t) => document.querySelector(`${t}h1`).textContent, TOP)
    await fake(a, "fake.set({ at: 'asking' })")
    const asking = await title()
    await fake(a, 'fake.stop(); fake.start()')
    await a.p.waitForTimeout(100)
    await a.shot('opening')
    check('opening the camera does not ask for permission', (await title()) !== asking, true)
    await a.context.close()
  }
  { // An answer on the screen for two minutes, the reader still sure.
    const a = await open(CAMERA, { clock: true })
    await a.p.clock.runFor(600)
    await fake(a, "fake.see('9H', 'KS')")
    await a.p.clock.runFor(1500)
    const before = await a.p.evaluate(() => window.fake.state().at)
    await a.p.clock.runFor(121_000)
    check('sure, then asleep after two minutes', [before, await a.p.evaluate(() => window.fake.state().at)], ['sure', 'off'])
    await a.context.close()
  }
  { // A new version while the app stays open.
    release = 1
    const a = await open(APP, { serviceWorkers: 'allow' })
    await a.p.evaluate(() => navigator.serviceWorker.ready)
    await a.p.waitForTimeout(300)
    const now = () => a.p.evaluate(() => document.querySelector('meta[name=release]').content)
    const back = async () => { await a.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await a.p.waitForTimeout(1500) }
    const first = await now()
    release = 2
    await back()
    check('back from the background: the new version', [first, await now()], ['1', '2'])
    await a.key('9')
    release = 3
    await back()
    const half = [await now(), await a.slots()]
    await a.key('7'); await a.p.waitForTimeout(300)
    const hand = await now()
    await a.hit('.trio .won'); await a.p.waitForTimeout(2500)
    check('not with one card tapped or a hand in play, but after it', [half, hand, await now(), await a.state()], [['2', 1], '2', '3', ['win1', '']])
    await a.context.close()
  }
}
await browser.close()
await dev.close()
built.close()
console.log(bad ? `${bad} failed` : 'all well')
process.exit(bad ? 1 : 0)
