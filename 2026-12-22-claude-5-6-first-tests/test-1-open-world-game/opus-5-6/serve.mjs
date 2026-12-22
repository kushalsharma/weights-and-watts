// Zero-dependency static server. Run with `npm start` (or `node serve.mjs`).
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PUBLIC = ['index.html', 'style.css', 'src', 'vendor'];
let port = Number(process.env.PORT) || 5173;

const server = http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/') path = '/index.html';
    const rel = normalize(path).replace(/^[/\\]+/, '');
    if (!PUBLIC.includes(rel.split(sep)[0])) { res.writeHead(404).end(); return; }
    const file = join(ROOT, rel);
    const s = await stat(file);
    if (!s.isFile()) throw 0;
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Content-Length': s.size, 'Cache-Control': 'no-cache' });
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404).end('Not found'); }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && !process.env.PORT && port < 5200) { port++; server.listen(port, '127.0.0.1'); }
  else { console.error(e.message); process.exit(1); }
});
server.on('listening', () => {
  const url = `http://localhost:${port}`;
  console.log(`\n  The Unlit Sky is running at  ${url}\n  Press Ctrl+C to stop.\n`);
  if (process.env.NO_OPEN) return;
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch {}
});
server.listen(port, '127.0.0.1');
