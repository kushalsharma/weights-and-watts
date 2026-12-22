// Zero-dependency static server for Starwake. `npm start` runs this and opens the browser.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};
const wantOpen = !process.argv.includes('--no-open');
let port = Number(process.env.PORT) || 5173;
let tries = 0;

const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/') path = '/index.html';
    if (path === '/favicon.ico') { res.writeHead(204).end(); return; }
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT + sep)) { res.writeHead(403).end('Forbidden'); return; }
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && tries++ < 20) {
    port += 1;
    server.listen(port, '127.0.0.1');
  } else {
    console.error(err.message);
    process.exit(1);
  }
});

server.on('listening', () => {
  const url = `http://localhost:${port}/`;
  console.log(`\n  Starwake is running at  ${url}\n  Press Ctrl+C to stop.\n`);
  if (!wantOpen) return;
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    console.log('  (No display detected: open the address above in your browser.)\n');
    return;
  }
  const child = spawn(cmd, [url], { stdio: 'ignore', detached: true });
  child.on('error', () => console.log('  Open the address above in your browser.'));
  child.unref();
});

server.listen(port, '127.0.0.1');
