// Zero-dependency static server. SharedArrayBuffer (used to share physics state
// between the workers and the renderer) needs the two cross-origin headers below.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, process.env.SANDBOX_ROOT || 'dist');
const noOpen = process.argv.includes('--no-open') || process.env.NO_OPEN;
let port = Number(process.env.PORT) || 5180;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json', '.map': 'application/json', '.svg': 'image/svg+xml',
};

if (!existsSync(path.join(root, 'index.html')) && !process.env.SANDBOX_ROOT) {
  console.log('No build found, building first...');
  if (!existsSync(path.join(here, 'node_modules', 'esbuild'))) {
    await new Promise((ok, no) => spawn('npm', ['install'], { cwd: here, stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error('npm install failed')) : ok())));
  }
  await import('./build.mjs');
}

const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.normalize(path.join(root, p));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const s = await stat(file);
    if (!s.isFile()) throw new Error('not a file');
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Content-Length': s.size,
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cache-Control': 'no-cache',
    });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && !process.env.PORT && port < 5220) { port++; server.listen(port, '127.0.0.1'); } else { console.error(e.message); process.exit(1); }
});
server.on('listening', () => {
  const url = `http://localhost:${port}/`;
  console.log(`\n  Disaster Sandbox is running at ${url}\n  Press Ctrl+C to stop.\n`);
  if (!noOpen) {
    const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
    try { spawn(cmd, [url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* user can open the URL */ }
  }
});
server.listen(port, '127.0.0.1');
