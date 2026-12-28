// Tiny static server for local play: node tools/serve.mjs [port]
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { extname, join, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = join(fileURLToPath(import.meta.url), '../..'), port = +(process.argv[2] || 5173), extra = process.env.EXTRA_DIR;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
http.createServer(async (q, s) => {
  try { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const base = extra && p.startsWith('/__p/') ? extra : root, rel = base === root ? p : p.slice(4), f = normalize(join(base, rel)); if (!f.startsWith(base)) throw 0; const d = await readFile(f); s.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(d); } catch { s.writeHead(404); s.end('not found'); }
}).listen(port, () => console.log(`100 Days: http://localhost:${port}`));
