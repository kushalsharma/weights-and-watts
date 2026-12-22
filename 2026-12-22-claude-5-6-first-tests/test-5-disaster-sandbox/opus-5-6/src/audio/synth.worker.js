import { Audio } from './audio.js';
const a = new Audio().synth(), t = []; for (const k in a.raw) for (const b of a.raw[k]) t.push(b.buffer); postMessage(a.raw, t);
