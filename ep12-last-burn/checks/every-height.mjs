// node every-height.mjs deepseek|qwen4 function.js ../records/expected.csv out.csv      Runs one physics function on its own, the way its game calls it, over every 0.1 m setting and many frame timings.
import { readFileSync, writeFileSync } from "node:fs";
const [,, key, file, expectedFile, out] = process.argv; const code = readFileSync(file, "utf8");
const expected = new Map(readFileSync(expectedFile, "utf8").trim().split(/\r?\n/).slice(1).map((l) => { const [h, v, t, o] = l.split(","); return [+(+h).toFixed(1), { v: +v, t: +t, o }]; }));
const exact = (h) => { const u = Math.sqrt(384 - 3.2 * h), v2 = 384 - 11.2 * h, s = Math.sqrt(v2 >= 0 ? v2 : -0.4 * v2); return { v: s, t: (u - 8) / 1.6 + (v2 >= 0 ? (u - s) / 4 : u / 4 + s / 1.6), o: s <= 2 ? "success" : "crash" }; };
const pages = ["Math", "Number", "Infinity", "NaN", "undefined", "isFinite", "isNaN", "Array", "Object", "console", "performance", "Date", "JSON"];
function game(h) {
  const calls = {}; const strange = new Set(); let G;
  const S = { state: "descent", alt: 100, v: 8, ign: h, engine: false, t: 0, touchV: 0, padLit: false, scorch: false };
  const sim = { alt: 100, vel: -8, time: 0, ignitionAlt: h, engineFiring: false, engineCut: false, landed: false, crashed: false, outcome: null, touchdownSpeed: 0, running: true, finished: false, ignitionTime: 0, phase: "descend", prevAttempt: null, ghostPath: [], shake: 0, shakeDecay: 0, dust: [], debris: [], sparks: [], explosion: [], padGlow: 0, engineFlame: 0, flameSeed: 0, lastImpactX: 0, lastImpactY: 0, impactTime: 0, settleTimer: 0, successTonePlayed: false, failTonePlayed: false };
  const f = (n) => (...a) => { calls[n] = (calls[n] || 0) + 1; };
  const have = key === "deepseek"
    ? { START_ALT: 100, START_VEL: -8, GRAV: 1.6, NET_ACC: 4, SUCCESS_SPEED: 2, sim, ...Object.fromEntries(["playIgnition", "startEngineLoop", "stopEngineLoop", "playSuccessTone", "playFailTone", "playImpact", "spawnDust", "spawnExplosion", "showOverlay", "updateHUD"].map((n) => [n, f(n)])) }
    : { S, shakeA: 0, lastGT: 0, curGhost: [], prevGhost: null, resultT: 0, resultShown: false, ...Object.fromEntries(["engineSndOn", "engineSndOff", "humStop", "successFX", "crashFX"].map((n) => [n, f(n)])) };
  const env = new Proxy(have, { has: (o, k) => typeof k === "string" && !pages.includes(k), get: (o, k) => { if (k === Symbol.unscopables) return undefined; if (!(k in o)) { strange.add(k); throw new ReferenceError(k + " is not defined"); } return o[k]; }, set: (o, k, v) => { if (!(k in o)) strange.add("sets " + k); o[k] = v; return true; } });
  const step = new Function("env", `with(env){ return (function(){ ${code}\n return ${key === "deepseek" ? "stepSim" : "physStep"}; })(); }`)(env);
  return { have, S, sim, calls, strange, step };
}
const rand = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
// Frame times as the page would see them. Both pages cap a frame at 0.05 s.
const cadences = { "30 fps": () => () => 1 / 30, "60 fps": () => () => 1 / 60, "144 fps": () => () => 1 / 144, "24 fps": () => () => 1 / 24, "uneven": () => { const r = rand(7); return () => 0.004 + r() * 0.046; }, "60 fps late start 0.011 s": () => { let n = 0; return () => (n++ ? 1 / 60 : 0.011); }, "60 fps late start 0.003 s": () => { let n = 0; return () => (n++ ? 1 / 60 : 0.003); } };
function play(h, next) {
  const g = game(h); let wall = 0, acc = 0, starts = 0, was = false, up = 0, top = 0, err = "";
  const firing = () => key === "deepseek" ? g.sim.engineFiring && !g.sim.engineCut : g.S.engine, over = () => key === "deepseek" ? g.sim.finished : g.S.state !== "descent";
  const look = () => { const on = firing(); if (on && !was) starts++; was = on; };
  try {
    while (!over() && wall < 60) {
      const dt = Math.min(0.05, next()); wall += dt;
      if (key === "deepseek") { let left = dt; while (left > 0) { const s = Math.min(0.02, left); g.step(s); look(); left -= s; if (over()) break; } }
      else { acc += dt; const hs = 1 / 240; while (acc >= hs) { acc -= hs; g.step(hs); look(); if (over()) { acc = 0; break; } } }
    }
  } catch (e) { err = String(e); }
  const r = key === "deepseek" ? { v: g.sim.touchdownSpeed, t: g.sim.time, o: g.sim.outcome === "success" ? "success" : "crash", sounds: g.calls.playIgnition || 0, end: (g.calls.playSuccessTone || 0) + "/" + (g.calls.playFailTone || 0) + "/" + (g.calls.showOverlay || 0) }
    : { v: g.S.touchV, t: g.S.t, o: g.S.state === "landed" ? "success" : "crash", sounds: g.calls.engineSndOn || 0, end: (g.calls.successFX || 0) + "/" + (g.calls.crashFX || 0) + "/" + (g.calls.humStop || 0), ghost: g.have.curGhost.length };
  return { ...r, over: over(), starts: Math.max(starts, r.sounds), wall, err, strange: [...g.strange] };
}
const rows = ["ignition_m,timing,ended,outcome,speed_mps,expected_mps,time_s,expected_s,ignitions,ok"]; const odd = new Set(); const heights = [...expected.keys()]; const extra = [33.928, 33.93, 33.95, 34.0357, 34.28, 34.285714, 34.29, 35.171, 35.18, 0.05, 99.95, 12.345, 34.567];
for (const [name, make] of Object.entries(cadences)) {
  let ok = 0, hung = 0, wrong = 0, speed = 0, time = 0, twice = 0, at = "", bad = [];
  for (const h of [...heights, ...extra]) {
    const want = expected.get(h) ?? exact(h), got = play(h, make()); got.strange.forEach((s) => odd.add(s)); if (got.err) odd.add(got.err);
    const dv = Math.abs(got.v - want.v), dt = Math.abs(got.t - want.t), fine = got.over && !got.err && got.o === want.o && dv <= 0.01 && dt <= 0.01 && got.starts <= 1;
    if (!got.over) hung++; else { if (got.o !== want.o) wrong++; if (dv > speed) { speed = dv; at = h; } time = Math.max(time, dt); } if (got.starts > 1) twice++; if (fine) ok++; else bad.push(h);
    rows.push([h, name, got.over, got.over ? got.o : "", got.over ? got.v.toFixed(6) : "", want.v.toFixed(6), got.t.toFixed(6), want.t.toFixed(6), got.starts, fine].join(","));
  }
  console.log(`${name.padEnd(28)} pass ${ok}/${heights.length + extra.length}  never ended ${hung}  wrong verdict ${wrong}  fired again ${twice}  worst speed error ${speed.toFixed(6)} (at ${at} m)  worst time error ${time.toFixed(6)}${bad.length ? "  failing: " + bad.slice(0, 8).join(", ") + (bad.length > 8 ? " …" : "") : ""}`);
}
for (const h of [34, 35]) console.log(h, Object.keys(cadences).map((c) => { const g = play(h, cadences[c]()); return g.over ? `${g.o} ${g.v.toFixed(4)} m/s ${g.t.toFixed(4)} s, sounds ${g.sounds}, end ${g.end}${"ghost" in g ? ", ghost " + g.ghost : ""}` : "never ended"; }).join(" | "));
console.log("expected 34, 35:", JSON.stringify(expected.get(34)), JSON.stringify(expected.get(35)), " names it used that the game does not have:", [...odd].join("; ") || "none"); if (out) writeFileSync(out, rows.join("\n") + "\n");
