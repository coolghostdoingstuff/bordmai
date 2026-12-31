// Milliseconds from opening the camera to the first answered picture and to the first sure hand: node first-read.mjs <clip.mjpeg>
import { chromium } from "playwright-core";
import { server } from "./serve.mjs";
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${process.argv[2]}`] });
const p = await b.newPage();
await p.goto(`http://127.0.0.1:${server.address().port}/trial/`);
for (const what of ["first time", "again in the same visit"])
  console.log(what, await p.evaluate(async () => {
    const { openCardCamera } = await import("/card-reader/reader.mjs"), v = document.createElement("video"), t = performance.now(), out = {};
    return new Promise((ok) => { const c = openCardCamera(v, { expected: 2, onState(s) {
      if (s.pictureMs) out.picture ??= Math.round(performance.now() - t);
      if (s.kind === "sure") { out.sure = Math.round(performance.now() - t); c.close(); ok(out); }
    } }); });
  }));
await b.close();
server.close();
