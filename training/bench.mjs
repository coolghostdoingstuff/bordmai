// Speed of the nets in a real browser: node bench.mjs <folder with .onnx>
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { chromium } from "playwright-core";
const dir = path.resolve(process.argv[2]), ort = path.resolve("node_modules/onnxruntime-web/dist");
const types = { ".mjs": "text/javascript", ".wasm": "application/wasm", ".html": "text/html" };
const page0 = `<script type=module>
import * as ort from "/ort/ort.wasm.min.mjs"; ort.env.wasm.numThreads=1; ort.env.wasm.wasmPaths="/ort/";
window.run=async(name,dims,n)=>{const s=await ort.InferenceSession.create("/m/"+name,{executionProviders:["wasm"]});
const x=new Float32Array(dims.reduce((a,b)=>a*b)).map(()=>Math.random()*255);const t=[];
for(let i=0;i<n;i++){const a=performance.now();await s.run({x:new ort.Tensor("float32",x,dims)});t.push(performance.now()-a)}
t.sort((a,b)=>a-b);return {min:t[0],median:t[n>>1],p90:t[Math.floor(n*.9)]}};window.ready=1</script>`;
const srv = http.createServer((q, r) => {
  const u = q.url;
  if (u === "/") return r.setHeader("content-type", "text/html"), r.end(page0);
  const f = u.startsWith("/ort/") ? path.join(ort, u.slice(5)) : path.join(dir, u.slice(3));
  if (!fs.existsSync(f)) return r.writeHead(404), r.end();
  r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); fs.createReadStream(f).pipe(r);
}).listen(0, "127.0.0.1", async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction("window.ready");
  for (const [n, d] of [["finder.onnx", [1, 3, 512, 384]], ["finder-240.onnx", [1, 3, 320, 240]], ["finder-336.onnx", [1, 3, 448, 336]], ["finder-384.onnx", [1, 3, 512, 384]], ["finder-240-w1.5.onnx", [1, 3, 320, 240]], ["reader.onnx", [6, 3, 80, 48]]])
    if (fs.existsSync(path.join(dir, n))) console.log(n, JSON.stringify(await p.evaluate(([n, d]) => window.run(n, d, 40), [n, d]), (k, v) => typeof v === "number" ? +v.toFixed(1) : v));
  await b.close(); srv.close();
});
