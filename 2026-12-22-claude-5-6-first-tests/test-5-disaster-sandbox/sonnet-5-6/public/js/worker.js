// Runs the simulation off the main thread. The main thread owns one frame buffer that ping-pongs.
import { createSim } from './simcore.js';
import { HDR, PSTRIDE, OFF_PIECES, OFF_EVENTS, OFF_BURN, OFF_WATER, OFF_TERRAIN, NCELL } from './layout.js';

let sim = null;
let sentTerrain = -1;

function publish(buffer, type, ms) {
  const out = sim.out;
  const n = out[0], nEvents = out[3], nBurn = out[4], water = out[6], terrain = out[5];
  const dst = new Float32Array(buffer);
  dst.set(out.subarray(0, OFF_PIECES + n * PSTRIDE));
  if (nEvents) dst.set(out.subarray(OFF_EVENTS, OFF_EVENTS + nEvents * 8), OFF_EVENTS);
  if (nBurn) dst.set(out.subarray(OFF_BURN, OFF_BURN + nBurn * 4), OFF_BURN);
  if (water) dst.set(out.subarray(OFF_WATER, OFF_WATER + NCELL * 4), OFF_WATER);
  const terrainChanged = terrain !== sentTerrain;
  if (terrainChanged) {
    dst.set(out.subarray(OFF_TERRAIN, OFF_TERRAIN + NCELL), OFF_TERRAIN);
    sentTerrain = terrain;
  }
  self.postMessage({ type, buffer, ms, terrainChanged }, [buffer]);
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      if (!sim) {
        const res = await fetch(new URL('../sim.wasm', import.meta.url));
        if (!res.ok) throw new Error('sim.wasm missing');
        sim = await createSim(await res.arrayBuffer());
      }
      sim.init(m.data);
      publish(m.buffer, 'ready', 0);
    } else if (m.type === 'step') {
      const t0 = performance.now();
      for (const c of m.commands) sim.command(c);
      sim.step(m.dt);
      publish(m.buffer, 'frame', performance.now() - t0);
    }
  } catch (err) {
    self.postMessage({ type: 'error', message: String((err && err.stack) || err) });
  }
};
