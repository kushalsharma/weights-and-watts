// Every sound is synthesised here, sample by sample. Runs in synth-worker.js.
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

// one-pole filters
function lowpass(x, sr, freq) {
  const out = new Float32Array(x.length);
  let y = 0;
  const f = typeof freq === 'function' ? freq : () => freq;
  let a = 0;
  for (let i = 0; i < x.length; i++) {
    if ((i & 31) === 0) a = 1 - Math.exp((-TAU * f(i / sr)) / sr);
    y += a * (x[i] - y);
    out[i] = y;
  }
  return out;
}
function highpass(x, sr, freq) {
  const low = lowpass(x, sr, freq);
  return x.map((v, i) => v - low[i]);
}
// resonant band-pass (state variable)
function bandpass(x, sr, freq, q) {
  const out = new Float32Array(x.length);
  let low = 0, band = 0;
  const f = typeof freq === 'function' ? freq : () => freq;
  let k = 0;
  for (let i = 0; i < x.length; i++) {
    if ((i & 31) === 0) k = 2 * Math.sin((Math.PI * Math.min(f(i / sr), sr / 6)) / sr);
    low += k * band;
    const high = x[i] - low - band / q;
    band += k * high;
    out[i] = band;
  }
  return out;
}
const noise = (n) => {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  return x;
};
function normalize(x, peak = 0.9) {
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}
function seamless(x, sr, fade = 0.6) {
  const f = Math.floor(fade * sr), n = x.length - f;
  const out = x.slice(0, n);
  for (let i = 0; i < f; i++) {
    const t = i / f;
    out[i] = x[i] * Math.sin((t * Math.PI) / 2) + x[n + i] * Math.cos((t * Math.PI) / 2);
  }
  return out;
}

const SYNTH = {
  boom(sr) {
    const n = sr * 5, w = noise(n);
    const body = lowpass(lowpass(w, sr, (t) => 60 + 2600 * Math.exp(-t * 3.2)), sr, (t) => 90 + 3500 * Math.exp(-t * 2.5));
    const out = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += (TAU * (26 + 80 * Math.exp(-t * 2.4))) / sr;
      const sub = Math.sin(ph) * Math.exp(-t * 0.95);
      const crack = t < 0.09 ? w[i] * (1 - t / 0.09) : 0;
      const roll = 1 + 0.6 * Math.sin(t * 17) * Math.sin(t * 5.3);
      out[i] = Math.tanh((body[i] * 5.5 * Math.exp(-t * 0.9) * roll + sub * 1.1 + crack * 0.8) * 1.6) * Math.min(1, t * 400);
    }
    return normalize(out, 0.98);
  },
  crash(sr) {
    const n = Math.floor(sr * 1.6);
    const out = new Float32Array(n);
    const hits = 5 + Math.floor(Math.random() * 9);
    for (let h = 0; h < hits; h++) {
      const at = Math.floor((h === 0 ? 0 : Math.pow(Math.random(), 1.6) * 0.8) * sr);
      const dec = rnd(0.02, 0.14), amp = h === 0 ? 1 : rnd(0.15, 0.7);
      const len = Math.min(n - at, Math.floor(dec * 6 * sr));
      const burst = lowpass(noise(len), sr, rnd(500, 3800));
      const f1 = rnd(55, 190), f2 = rnd(210, 620);
      for (let i = 0; i < len; i++) {
        const t = i / sr, env = Math.exp(-t / dec);
        out[at + i] += amp * env * (burst[i] * 2.2 + 0.6 * Math.sin(TAU * f1 * t) + 0.25 * Math.sin(TAU * f2 * t) * Math.exp(-t / (dec * 0.4)));
      }
    }
    // trickle of grit
    for (let k = 0; k < 260; k++) {
      const at = Math.floor(Math.pow(Math.random(), 1.4) * (n - 200));
      const a = rnd(0.03, 0.22) * (1 - at / n);
      for (let i = 0; i < 120; i++) out[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / 25);
    }
    return normalize(out, 0.9);
  },
  glass(sr) {
    const n = Math.floor(sr * 1.3);
    const out = new Float32Array(n);
    const burst = highpass(noise(Math.floor(sr * 0.14)), sr, 3000);
    for (let i = 0; i < burst.length; i++) out[i] += burst[i] * Math.exp((-i / sr) * 35) * 0.9;
    for (let k = 0; k < 70; k++) {
      const at = Math.floor(Math.pow(Math.random(), 2) * 0.55 * sr);
      const f = rnd(2300, 9500), dec = rnd(0.012, 0.11), a = rnd(0.04, 0.3);
      const len = Math.min(n - at, Math.floor(dec * 6 * sr));
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        out[at + i] += a * Math.sin(TAU * f * t) * Math.exp(-t / dec) * Math.min(1, i / 20);
      }
    }
    return normalize(out, 0.75);
  },
  splash(sr) {
    const n = Math.floor(sr * 1.8);
    const a = bandpass(noise(n), sr, (t) => 1600 * Math.exp(-t * 1.6) + 350, 0.8);
    return normalize(a.map((v, i) => {
      const t = i / sr;
      return v * Math.min(1, t * 30) * Math.exp(-t * 2.4) * (1 + 0.5 * Math.sin(t * 70) * Math.random());
    }), 0.85);
  },
  hiss(sr) {
    const n = Math.floor(sr * 1.4);
    const a = highpass(noise(n), sr, 2500);
    return normalize(a.map((v, i) => v * Math.min(1, i / (sr * 0.02)) * Math.exp((-i / sr) * 3)), 0.6);
  },
  whistle(sr) {
    const T = 1.75, n = Math.floor(sr * T);
    const air = bandpass(noise(n), sr, (t) => 2600 * Math.pow(0.16, t / T) + 200, 3);
    let ph = 0;
    return normalize(air.map((v, i) => {
      const t = i / sr, k = t / T;
      ph += (TAU * (1500 * Math.pow(0.22, k))) / sr;
      return (v * 0.8 + Math.sin(ph) * 0.18 * (1 + 0.4 * Math.sin(t * 60))) * k * k * Math.min(1, (T - t) * 30);
    }), 0.8);
  },
  rumble(sr) {
    const n = sr * 7;
    const w = noise(n);
    const deep = lowpass(lowpass(w, sr, 70), sr, 110);
    const mid = bandpass(w, sr, 140, 1.4);
    const out = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += (TAU * (34 + 7 * Math.sin(t * 2.7))) / sr;
      const am = 0.75 + 0.25 * Math.sin(t * 11.3) * Math.sin(t * 3.1 + 1);
      out[i] = (deep[i] * 14 + mid[i] * 0.35 + Math.sin(ph) * 0.35) * am;
    }
    return seamless(normalize(out, 0.9), sr);
  },
  wind(sr) {
    const n = sr * 9;
    const w = noise(n);
    const a = bandpass(w, sr, (t) => 430 + 190 * Math.sin(t * 1.4) + 90 * Math.sin(t * 3.9), 4);
    const b = bandpass(w, sr, (t) => 900 + 320 * Math.sin(t * 0.9 + 2), 7);
    const c = lowpass(lowpass(w, sr, 220), sr, 300);
    const out = a.map((v, i) => v * 0.5 + b[i] * 0.16 + c[i] * 3.2 * (0.8 + 0.2 * Math.sin((i / sr) * 7)));
    return seamless(normalize(out, 0.85), sr, 1);
  },
  water(sr) {
    const n = sr * 7;
    const w = noise(n);
    const a = lowpass(w, sr, 900), b = highpass(lowpass(w, sr, 4200), sr, 1500);
    const out = a.map((v, i) => {
      const t = i / sr;
      return v * (1.6 + 0.4 * Math.sin(t * 2.1)) + b[i] * 0.5 * (0.7 + 0.3 * Math.sin(t * 5.7) * Math.sin(t * 1.3));
    });
    for (let k = 0; k < 260; k++) {
      const at = Math.floor(Math.random() * (n - sr * 0.1)), f = rnd(250, 900), am = rnd(0.02, 0.12);
      for (let i = 0; i < sr * 0.05; i++) out[at + i] += Math.sin(TAU * f * (1 + i / (sr * 0.08)) * (i / sr)) * am * Math.exp(-i / (sr * 0.012));
    }
    return seamless(normalize(out, 0.85), sr, 1);
  },
  fire(sr) {
    const n = sr * 6;
    const out = lowpass(noise(n), sr, 500).map((v) => v * 0.8);
    const hiss = highpass(noise(n), sr, 3000);
    for (let i = 0; i < n; i++) out[i] += hiss[i] * 0.04;
    for (let k = 0; k < 420; k++) {
      const at = Math.floor(Math.random() * (n - 800)), a = Math.pow(Math.random(), 3) * 1.4;
      const dec = rnd(8, 90);
      for (let i = 0; i < 700; i++) out[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / dec);
    }
    return seamless(normalize(out, 0.8), sr);
  },
  ambient(sr) {
    const n = sr * 16;
    const surf = lowpass(noise(n), sr, (t) => 500 + 900 * Math.pow(Math.max(0, Math.sin((t * TAU) / 7.5)), 2));
    const out = surf.map((v, i) => v * (0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(((i / sr) * TAU) / 7.5)), 2)));
    normalize(out, 0.5);
    // gulls: a nasal tone that swoops up and falls away
    for (const [start, pitch] of [[2.1, 1], [2.55, 0.96], [2.95, 0.92], [9.4, 1.18], [9.85, 1.14], [13.1, 0.9]]) {
      const len = Math.floor(0.34 * sr), at = Math.floor(start * sr);
      let ph = 0, mph = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len;
        const f = pitch * (1050 + 700 * Math.sin(Math.min(1, k * 2.4) * Math.PI * 0.5) - 420 * k * k);
        ph += (TAU * f) / sr;
        mph += (TAU * f * 0.5) / sr;
        out[at + i] += Math.sin(ph + 1.8 * Math.sin(mph)) * Math.sin(Math.PI * k) ** 0.7 * 0.09;
      }
    }
    return seamless(out, sr, 1.2);
  },
  blip(sr) {
    const n = Math.floor(sr * 0.09);
    return Float32Array.from({ length: n }, (_, i) => Math.sin((TAU * 880 * i) / sr) * Math.exp((-i / sr) * 55) * 0.5);
  },
  rebuild(sr) {
    const n = Math.floor(sr * 2.2);
    const out = new Float32Array(n);
    [262, 330, 392, 523, 659, 784].forEach((f, k) => {
      const at = Math.floor(k * 0.16 * sr);
      for (let i = 0; i < n - at; i++) {
        const t = i / sr;
        out[at + i] += (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2.01 * t)) * Math.exp(-t * 2.6) * Math.min(1, t * 80);
      }
    });
    return normalize(out, 0.5);
  },
};

export const VARIANTS = { boom: 2, crash: 6, glass: 4, splash: 3, hiss: 2, whistle: 1, blip: 1, rebuild: 1 };
export const LOOPS = ['rumble', 'wind', 'water', 'fire', 'ambient'];
export const synth = SYNTH;
