// public/ (or ROOT, such as ../dist) on this Mac only: node training/serve.mjs [port]  ->  http://127.0.0.1:3300/trial
import fs from "node:fs"; import http from "node:http"; import path from "node:path";
const root = path.resolve(import.meta.dirname, process.env.ROOT ?? "../public");
const types = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".wasm": "application/wasm" };
export const server = http.createServer((q, r) => {
  let f = path.join(root, path.normalize(new URL(q.url, "http://x").pathname));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!f.startsWith(root) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream");
  fs.createReadStream(f).pipe(r);
});
if (process.argv[1] === import.meta.filename) server.listen(Number(process.argv[2] ?? 3300), "127.0.0.1", () => console.log("http://127.0.0.1:" + server.address().port + "/trial"));
