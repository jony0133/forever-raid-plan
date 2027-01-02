// The page and its server on this computer: node tests/dev.mjs [plan.json]   (password "test", nothing is kept after closing)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import worker, { Plan } from '../server/worker.js';
const docs = fileURLToPath(new URL('../docs/', import.meta.url)), at = 8790, m = new Map(), seed = process.argv[2] && JSON.parse(fs.readFileSync(process.argv[2]));
if (seed) m.set('now', { v: 1, ...seed });
const rooms = {}, keep = m => new Plan({ storage: { get: async k => structuredClone(m.get(k)), put: async o => { for (const k in o) m.set(k, structuredClone(o[k])); }, delete: async k => m.delete(k) } });
const env = { SITES: `http://127.0.0.1:${at}`, ASSETS: { fetch: async () => new Response(fs.readFileSync(path.join(docs, 'index.html'))) }, PASSWORD: 'test', PLAN: { idFromName: n => n, get: n => ({ fetch: (u, i) => (rooms[n] ||= keep(n === 'main' ? m : new Map())).fetch(new Request(u, i)) }) } };
const type = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', otf: 'font/otf' };
const file = (q, r, next) => {
  const url = decodeURIComponent(q.url.split('?')[0]), f = path.join(docs, url === '/' ? 'index.html' : url);
  if (url.startsWith('/config.js')) { r.writeHead(200, { 'content-type': type.js }); return r.end(`window.SERVER='http://127.0.0.1:${at + 1}';window.OLD='http://127.0.0.1:${at}';`); }
  if (!f.startsWith(docs)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, b) => { if (e && next) return next(); r.writeHead(e ? 404 : 200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(e ? '' : b); });
};
http.createServer((q, r) => file(q, r)).listen(at, '127.0.0.1');
http.createServer((q, r) => q.method === 'GET' ? file(q, r, () => work(q, r)) : work(q, r)).listen(at + 1, '127.0.0.1', () => console.log(`http://127.0.0.1:${at}/`));
const work = async (q, r) => {
  const parts = []; for await (const c of q) parts.push(c);
  const a = await worker.fetch(new Request(`http://127.0.0.1:${at + 1}` + q.url, { method: q.method, headers: q.headers, body: parts.length ? Buffer.concat(parts) : undefined }), env);
  r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(Buffer.from(await a.arrayBuffer()));
};
