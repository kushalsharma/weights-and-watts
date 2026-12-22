// Drives headless Chrome to draw frames and pipes them into ffmpeg. No npm packages.
//   node render.mjs                      -> explainer.mp4
//   node render.mjs --stills 1,4.5 DIR   -> PNG stills for checking
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SRC = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(SRC);
const BUILD = path.join(ROOT, 'build');
const TL = JSON.parse(fs.readFileSync(path.join(SRC, 'timeline.json')));
const FRAMES = Math.round(TL.duration * TL.fps);
const WORKERS = 6;
const args = process.argv.slice(2);
const stills = args[0] === '--stills' ? { list: args[1], dir: args[2] } : null;

const enc = {}, finished = {};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET') {
    const p = url.pathname.startsWith('/fonts/')
      ? path.join('/usr/share/fonts/truetype/lato', path.basename(url.pathname))
      : path.join(ROOT, path.normalize(url.pathname));
    fs.readFile(p, (e, d) => {
      if (e) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d);
    });
    return;
  }
  const bufs = [];
  req.on('data', c => bufs.push(c));
  req.on('end', () => {
    const body = Buffer.concat(bufs);
    const chunk = url.searchParams.get('chunk');
    if (url.pathname === '/log') { console.error('[page]', body.toString()); res.end(); process.exit(1); }
    else if (url.pathname === '/still') { fs.writeFileSync(path.join(stills.dir, `f${url.searchParams.get('f').padStart(4, '0')}.png`), body); res.end(); }
    else if (url.pathname === '/frame') {
      if (body.length !== 1920 * 1080 * 4) { console.error('bad frame size', body.length); process.exit(1); }
      const s = enc[chunk].proc.stdin;
      enc[chunk].count++;
      if (s.write(body)) res.end(); else s.once('drain', () => res.end());
    } else if (url.pathname === '/done') { res.end(); finished[chunk](); }
  });
});

function chrome(query) {
  fs.mkdirSync(BUILD, { recursive: true });
  const profile = fs.mkdtempSync(path.join(BUILD, 'chrome-'));
  const proc = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--force-color-profile=srgb', `--user-data-dir=${profile}`,
    `http://127.0.0.1:${server.address().port}/src/index.html?${query}`], { stdio: 'ignore', detached: true });
  return () => new Promise(r => {
    proc.once('exit', () => setTimeout(() => {
      try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* scratch files only */ }
      r();
    }, 500));
    try { process.kill(-proc.pid); } catch { proc.kill(); }
  });
}

function run(cmd, a) {
  const r = spawnSync(cmd, a, { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error(cmd + ' failed');
}

await new Promise(r => server.listen(0, '127.0.0.1', r));
const t0 = Date.now();

if (stills) {
  fs.mkdirSync(stills.dir, { recursive: true });
  const done = new Promise(r => (finished.stills = r));
  const stop = chrome(`stills=${stills.list}`);
  await done; await stop();
} else {
  const per = Math.ceil(FRAMES / WORKERS);
  const parts = [];
  await Promise.all(Array.from({ length: WORKERS }, async (_, k) => {
    const from = k * per, to = Math.min(FRAMES, from + per);
    const file = path.join(BUILD, `part${k}.mp4`);
    parts[k] = file;
    const proc = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-r', String(TL.fps), '-i', '-',
      '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-threads', '3', '-g', '60',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    enc[k] = { proc, count: 0 };
    const exited = new Promise(r => proc.once('exit', r));
    const done = new Promise(r => (finished[k] = r));
    const stop = chrome(`from=${from}&to=${to}&chunk=${k}`);
    await done; proc.stdin.end(); await exited; await stop();
    if (enc[k].count !== to - from) throw new Error(`chunk ${k}: ${enc[k].count} of ${to - from} frames`);
    console.log(`chunk ${k}: frames ${from}-${to - 1} done`);
  }));
  const list = path.join(BUILD, 'parts.txt');
  fs.writeFileSync(list, parts.map(p => `file '${p}'`).join('\n'));
  run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', path.join(BUILD, 'audio.wav'),
    '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2',
    '-t', String(TL.duration), '-movflags', '+faststart', path.join(ROOT, 'explainer.mp4')]);
  console.log('wrote explainer.mp4');
}
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
server.close();
process.exit(0);
