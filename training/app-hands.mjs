// Random rounds of hands_clips.py through the built app: how many are right, wrong, asked, not read. ROOT=../dist node app-hands.mjs <folder> [pictures of the asking]
import fs from "node:fs";
import { chromium } from "playwright-core";
import { server } from "./serve.mjs";
const [dir, out] = process.argv.slice(2), rounds = JSON.parse(fs.readFileSync(`${dir}/rounds.json`)), sum = {};
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
for (const { file, cards, light } of rounds) {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${dir}/${file}`] });
  const c = await b.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ["camera"] }), p = await c.newPage();
  await p.goto(`http://127.0.0.1:${server.address().port}/`);
  const now = ".layer:last-child .face", played = () => p.evaluate(() => JSON.parse(localStorage["bordmai.1"]).play.cards);
  /** Waits for one of the screens; a question ends the round, the guesses are printed. */
  const read = async (screens, right) => {
    const wait = () => p.waitForSelector([...screens, "ask"].map((s) => `${now}.${s}`).join(), { timeout: 14000 }).then((e) => e.getAttribute("class"), () => "");
    const at = await wait();
    if (!at) return "not read";
    if (at.includes("ask")) {
      if (out) await p.screenshot({ path: `${out}/ask-${file}-${right.length}.png` });
      return `asked ${(await p.locator(`${now} .guess button`).evaluateAll((l) => l.map((e) => e.getAttribute("aria-label")))).join(", ")}`;
    }
    const got = await played();
    return got.length === right.length && got.every((x) => right.includes(x)) ? "right" : `WRONG ${got}`;
  };
  await p.tap(`${now} .rest button`);
  const two = await read(["draw", "stay", "pok"], cards.slice(0, 2));
  if (await p.locator(`${now}.stay`).count()) await p.tap(`${now} .dn .other`);
  const three = two === "right" ? await read(["third"], cards) : "";
  console.log(file, cards.join(" "), "light", light.join(" "), "|", two, "|", three);
  for (const [k, v] of [["two", two], ["third", three]]) if (v) sum[`${k}: ${v.split(" ")[0]}`] = (sum[`${k}: ${v.split(" ")[0]}`] ?? 0) + 1;
  await b.close();
}
console.log(sum);
server.close();
