// node play.mjs deepseek|qwen4 ../games/a-game.html out.mp4 34 [35 ...]     Plays a game in its own network-blocked Chrome at 1920x1080, in real time, with real mouse and keys, filming it at 60 pictures a second.
// "-" for out.mp4 plays without filming. Prints what the screen showed, picture by picture facts and any browser error.
import { spawn } from "node:child_process"; import { mkdtempSync, rmSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [,, key, game, out, ...heights] = process.argv; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const port = 9400 + Math.floor(Math.random() * 400);
const dir = mkdtempSync(new URL("./play-", import.meta.url).pathname);
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", `--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, "--window-size=1920,1167", "--force-device-scale-factor=1", "--hide-scrollbars", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "about:blank"], { stdio: "ignore" });
let t; for (let i = 0; i < 60 && !t; i++) { await sleep(250); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let id = 0; const wait = new Map(), errors = [], outside = []; let last = null, frames = 0;
const call = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m.result ?? m.error); wait.delete(m.id); return; }
  if (m.method === "Page.screencastFrame") { last = Buffer.from(m.params.data, "base64"); frames++; call("Page.screencastFrameAck", { sessionId: m.params.sessionId }); }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description?.split("\n")[0] ?? m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console: " + m.params.args.map((a) => a.value ?? a.description).join(" "));
  if (m.method === "Network.requestWillBeSent" && !/^(file|data|blob|about):/.test(m.params.request.url)) outside.push(m.params.request.url); };
const js = async (expression) => { const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "page error"); return r.result.value; };
const click = async (sel, n = 1) => { const p = await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return {x,y,hit:t===e||e.contains(t)}})()`); if (!p.hit) return false;
  await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y }); await sleep(250); for (let c = 1; c <= n; c++) for (const type of ["mousePressed", "mouseReleased"]) await call("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", clickCount: c }); return true; };
const P = key === "deepseek" ? { alt: "#altVal", v: "#vsVal", eng: "#engVal", time: "#timeVal", ign: "#ignNum", title: "#ovTitle", rs: "#ovTouch", ri: "#ovIgn", open: "document.querySelector('#overlay').classList.contains('show')", fire: "FIRING" }
  : { alt: "#hAlt", v: "#hVel", eng: "#hEng", time: "#hTime", ign: "#ignNum", title: "#resTitle", rs: "#rSpd", ri: "#rIgn", open: "document.querySelector('#result').classList.contains('open')", fire: "BURNING" };
await call("Page.enable"); await call("Runtime.enable"); await call("Network.enable"); 
// FRAMES=2 gives the page every 2nd picture (30 a second), 3 every 3rd (20), uneven a changing 1 to 4. The page's own code is untouched; only how often the browser calls it changes.
if (process.env.FRAMES) await call("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{const raf=window.requestAnimationFrame.bind(window),m=${JSON.stringify(process.env.FRAMES)};let k=0;const pat=[1,3,2,4,1,2,4,3];window.requestAnimationFrame=(f)=>{let left=m==="uneven"?pat[k++%8]:+m;const go=(t)=>--left<=0?f(t):raf(go);return raf(go);};})()` });
await call("Page.navigate", { url: pathToFileURL(game).href }); await sleep(1500);
const win = await call("Browser.getWindowForTarget"), short = 1080 - await js("innerHeight"); if (short) { await call("Browser.setWindowBounds", { windowId: win.windowId, bounds: { height: win.bounds.height + short } }); await sleep(700); }
console.log("page", await js("innerWidth+'x'+innerHeight"));
// A watcher that only reads the screen, once a frame.
await js(`window.__w=[];(function w(){const q=(s)=>document.querySelector(s).textContent.trim();window.__w.push([performance.now(),parseFloat(q(${JSON.stringify(P.alt)})),parseFloat(q(${JSON.stringify(P.v)})),q(${JSON.stringify(P.eng)}),parseFloat(q(${JSON.stringify(P.time)})),${P.open}]);requestAnimationFrame(w)})()`);
let ff, tick, sent = 0, t0 = 0;
if (out !== "-") { await call("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  ff = spawn("ffmpeg", ["-v", "error", "-n", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", "60", "-i", "-", "-c:v", "h264_videotoolbox", "-b:v", "24M", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  tick = setInterval(() => { if (!last) return; t0 ||= Date.now(); const due = Math.floor((Date.now() - t0) * 60 / 1000) + 1; while (sent < due) { ff.stdin.write(last); sent++; } }, 8); }
const results = [];
for (const h of heights) {
  if (await js(P.open)) { await click("#retryBtn"); await sleep(900); }
  await js("window.__w.length=0");
  const typed = await click("#ignNum", 3); await call("Input.insertText", { text: h }); await sleep(300); for (const type of ["rawKeyDown", "keyUp"]) await call("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 }); await sleep(900);
  const set = [await js(`document.querySelector('${P.ign}').value`), await js("document.querySelector('input[type=range]').value")]; const launched = await click("#launchBtn"); await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1910, y: 1070 });
  let done = false; const began = Date.now(); while (Date.now() - began < 30000) { await sleep(100); if (await js(P.open)) { done = true; break; } } await sleep(done ? 2800 : 0);
  const w = await js("window.__w"); let burns = 0, was = false, low = 1e9, stop = null, hover = 0, cut = null; const run = w.filter((x) => x[4] > 0);
  for (let i = 0; i < run.length; i++) { const on = run[i][3] === P.fire; if (on && !was) burns++; if (was && !on && cut === null) cut = { alt: run[i][1], v: run[i][2], time: run[i][4] }; was = on; }
  for (let i = 1; i < run.length; i++) if (!run[i][5] && run[i][1] > 0 && run[i][1] === run[i - 1][1]) hover = Math.max(hover, run[i][0] - run.findLast((x, j) => j < i && x[1] !== run[i][1])?.[0] || 0);
  const gaps = run.slice(1).map((x, i) => x[0] - run[i][0]); const shown = done ? { title: await js(`document.querySelector('${P.title}').textContent`), speed: await js(`document.querySelector('${P.rs}').textContent`), ignition: await js(`document.querySelector('${P.ri}').textContent`) } : null;
  const retry = done ? await click("#retryBtn") : await click("#retryBtn"); await sleep(1300);
  const after = await js(`({value:document.querySelector('${P.ign}').value,visible:!!document.querySelector('${P.ign}').offsetParent,closed:!(${P.open}),alt:document.querySelector('${P.alt}').textContent})`);
  const r = { h, typed, set, launched, finished: done, shown, hud: run.at(-1)?.slice(1, 5), burns, cut, longestStill_ms: Math.round(hover), frame_ms: +(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(2), retryClicked: retry, after }; results.push(r); console.log(JSON.stringify(r));
  if (!done) { await call("Page.reload"); await sleep(1500); await js(`window.__w=[];(function w(){const q=(s)=>document.querySelector(s).textContent.trim();window.__w.push([performance.now(),parseFloat(q(${JSON.stringify(P.alt)})),parseFloat(q(${JSON.stringify(P.v)})),q(${JSON.stringify(P.eng)}),parseFloat(q(${JSON.stringify(P.time)})),${P.open}]);requestAnimationFrame(w)})()`); }
}
console.log("browser errors:", errors.length ? [...new Set(errors)] : "none", "| tried to reach the network:", outside.length ? outside : "never");
if (ff) { clearInterval(tick); ff.stdin.end(); await new Promise((r) => ff.on("close", r)); console.log(`film: ${sent} pictures written, ${frames} from Chrome`); }
ws.close(); chrome.kill(); await new Promise((r) => chrome.on("exit", r)); await sleep(300); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exit(0);
