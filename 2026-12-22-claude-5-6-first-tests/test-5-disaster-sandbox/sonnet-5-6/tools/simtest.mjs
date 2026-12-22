// Headless check of the simulation: node tools/simtest.mjs
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { generateCity } from '../public/js/city.js';
import { packCity } from '../public/js/pack.js';
import { createSim } from '../public/js/simcore.js';
import { OFF_PIECES, PSTRIDE } from '../public/js/layout.js';

const wasm = readFileSync(new URL('../public/sim.wasm', import.meta.url));
const city = generateCity();
const data = packCity(city);
console.log(`city: ${data.n} pieces, ${data.buildings} structures`);
const sim = await createSim(wasm);

function moved() {
  let gone = 0, shifted = 0, bad = 0;
  city.pieces.forEach((p, i) => {
    const o = OFF_PIECES + i * PSTRIDE;
    const x = sim.out[o], y = sim.out[o + 1], z = sim.out[o + 2];
    if (!Number.isFinite(x + y + z + sim.out[o + 4] + sim.out[o + 7])) bad++;
    else if (y < -900) gone++;
    else if (Math.hypot(x - p.x, y - p.y, z - p.z) > 0.6) shifted++;
  });
  return { gone, shifted, bad };
}

function run(label, seconds, cmd, dt = 1 / 60) {
  if (cmd) sim.command(cmd);
  const times = [];
  let peakAwake = 0, peakContacts = 0, peakBurn = 0;
  for (let t = 0; t < seconds; t += dt) {
    const t0 = performance.now();
    sim.step(dt);
    times.push(performance.now() - t0);
    peakAwake = Math.max(peakAwake, sim.out[1]);
    peakContacts = Math.max(peakContacts, sim.out[8]);
    peakBurn = Math.max(peakBurn, sim.out[4]);
  }
  times.sort((a, b) => a - b);
  const m = moved();
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  console.log(`${label.padEnd(26)} avg ${avg.toFixed(2)}ms p95 ${times[(times.length * 0.95) | 0].toFixed(2)}ms max ${times.at(-1).toFixed(1)}ms | awake ${peakAwake}→${sim.out[1]} contacts ${peakContacts} fire ${peakBurn}→${sim.out[4]} | moved ${m.shifted} gone ${m.gone} NaN ${m.bad} water ${sim.out[6]}`);
}

const only = process.argv[2];
const scenarios = {
  rest: () => run('rest (must not move)', 5),
  meteor: () => {
    run('meteor downtown', 6, { kind: 'meteor', x: 10, y: 0, z: -40, power: 1 });
    run('  ...settling', 10);
  },
  quake: () => {
    run('earthquake', 16, { kind: 'quake', x: 0, z: -30, power: 1 });
    run('  ...settling', 6);
  },
  tornado: () => run('tornado', 30, { kind: 'tornado', x: -40, z: -30, power: 1 }),
  tsunami: () => {
    run('tsunami', 14, { kind: 'tsunami', x: 0, z: 60, power: 1 });
    run('  ...draining', 16);
  },
};
for (const [name, fn] of Object.entries(scenarios)) {
  if (only && only !== name) continue;
  sim.init(data);
  fn();
}
