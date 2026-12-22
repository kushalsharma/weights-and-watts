// Tiny static server for the sandbox. No dependencies.
//   node server.mjs [--no-open] [--port 4173]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, join, normalize, sep, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('./public', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm', '.svg': 'image/svg+xml',
};
const args = process.argv.slice(2);
const flag = args.indexOf('--port');
let port = Number(flag >= 0 ? args[flag + 1] : process.env.PORT) || 4173;

const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ROOT + sep)) throw new Error('outside root');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  }
});

function onPath(name) {
  return (process.env.PATH || '').split(delimiter).some((d) => d && existsSync(join(d, name)));
}

function openBrowser(url) {
  const found = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'xdg-open'].find(onPath);
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : found;
  if (!opener) return console.log('Open that address in Chrome.');
  const child = spawn(opener, [url], { stdio: 'ignore', detached: true });
  child.on('error', () => console.log('Could not open a browser; open that address in Chrome.'));
  child.unref();
}

let tries = 0;
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && tries++ < 20) server.listen(++port, '127.0.0.1');
  else throw e;
});
server.on('listening', () => {
  const url = `http://localhost:${port}/`;
  console.log(`\n  Ruin Bay is running at ${url}\n  Ctrl+C to stop.\n`);
  if (!args.includes('--no-open')) openBrowser(url);
});
server.listen(port, '127.0.0.1');
