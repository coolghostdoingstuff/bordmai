// Runs the two nets away from the page, so the camera picture never stutters. One worker is kept alive.
import * as ort from "./ort/ort.wasm.min.mjs";
import { FIND_H, FIND_W, READ_H, READ_W, cardsFrom, finderInput, marksFrom, readerInput } from "./core.mjs";

// The runtime reserves 4 GB of addresses for its memory, too much for a phone. It uses 29 MB (docs/camera.md).
const Memory = WebAssembly.Memory, MOST = 2048; // pages of 64 KB: 128 MB
WebAssembly.Memory = function (d) { return new Memory({ ...d, maximum: Math.min(d.maximum, MOST) }); };
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("./ort/", import.meta.url).href;
const load = (f) => ort.InferenceSession.create(new URL(f, import.meta.url).href, { executionProviders: ["wasm"] });
const ready = Promise.all([load("./finder.onnx"), load("./reader.onnx")]);
ready.then(() => postMessage({ ready: true }), (e) => postMessage({ failed: String(e) }));

onmessage = async ({ data: { id, pixels } }) => {
  try {
    const [finder, reader] = await ready;
    const f = await finder.run({ x: new ort.Tensor("float32", finderInput(pixels), [1, 3, FIND_H, FIND_W]) });
    const marks = marksFrom(f.y.data);
    if (!marks.length) return postMessage({ id, cards: [] });
    const r = await reader.run({ x: new ort.Tensor("float32", readerInput(pixels, marks), [marks.length, 3, READ_H, READ_W]) });
    postMessage({ id, cards: cardsFrom(r.y.data, marks) });
  } catch (e) {
    postMessage({ id, failed: String(e) });
  }
};
