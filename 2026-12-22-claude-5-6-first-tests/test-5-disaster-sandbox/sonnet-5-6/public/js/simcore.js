// Thin wrapper over the WebAssembly simulation. Used by the worker and by the headless tests.
import { NCELL, MAXBUILD, OUT_SIZE } from './layout.js';

export async function createSim(wasmBytes) {
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const ex = instance.exports;
  const view = (ptr, len) => new Float32Array(ex.memory.buffer, ptr, len);
  if (ex.sim_out_size() !== OUT_SIZE) throw new Error(`sim/JS layout mismatch: ${ex.sim_out_size()} != ${OUT_SIZE}`);
  return {
    ex,
    out: view(ex.sim_output(), OUT_SIZE),
    init(data) {
      view(ex.sim_input(), data.input.length).set(data.input);
      view(ex.sim_terrain(), NCELL).set(data.terrain);
      const r = view(ex.sim_resonance(), MAXBUILD);
      r.fill(1);
      r.set(data.resonance.subarray(0, MAXBUILD));
      ex.sim_init(data.n, data.buildings);
      ex.sim_publish();
    },
    command(c) {
      if (c.kind === 'meteor') ex.sim_meteor(c.x, c.y, c.z, c.power);
      else if (c.kind === 'quake') ex.sim_quake(c.x, c.z, c.power);
      else if (c.kind === 'tornado') ex.sim_tornado(c.x, c.z, c.power);
      else if (c.kind === 'tsunami') ex.sim_tsunami(c.x, c.z, c.power);
    },
    step(dt) {
      ex.sim_step(dt);
    },
  };
}
