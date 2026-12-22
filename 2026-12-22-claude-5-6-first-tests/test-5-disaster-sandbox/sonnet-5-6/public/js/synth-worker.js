// Generates all the sound buffers off the main thread while the page loads.
import { synth, VARIANTS, LOOPS } from './synth.js';

const SR = 48000;
const jobs = [
  ...Object.entries(VARIANTS).flatMap(([name, n]) => Array(n).fill(name)),
  ...LOOPS,
];
// short sounds first: they are the ones a first click needs
const order = ['blip', 'whistle', 'boom', 'crash', 'glass', 'splash', 'hiss'];
const rank = (name) => (order.indexOf(name) + 1 || order.length + 1);
jobs.sort((a, b) => rank(a) - rank(b));
for (const name of jobs) {
  const data = synth[name](SR);
  postMessage({ name, data, sampleRate: SR, loop: LOOPS.includes(name) }, [data.buffer]);
}
