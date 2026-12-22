// World scale and shared-memory layout, used by the main thread and both workers.
export const DOM = 384;            // simulated square, metres
export const HALF = DOM / 2;
export const HN = 385;             // terrain samples per side (1 m)
export const WN = 256;             // water cells per side
export const WCELL = DOM / WN;     // 1.5 m
export const STEP = 1 / 60;        // physics step, seconds
export const GRAV = 9.81;

export const SHARD_ROW = 256;      // shards per texture row (2 texels each)
export const MAX_FIRES = 220;

export const KIND = {
  FOUNDATION: 0, COLUMN: 1, SLAB: 2, WALL: 3, ROOF: 4, ROOFPROP: 5, CAR: 6, TREE: 7, BOAT: 8, LAMP: 9, TANK: 10, PROP: 11, WHEEL: 12,
};
export const MAT = {
  PLASTER: 0, BRICK: 1, GLASS: 2, FRACTURE: 3, TILE: 4, METAL: 5, WOOD: 6, GRAVEL: 7, DARK: 8, LAMP: 9, LEAF: 10, PAINT: 11, INTERIOR: 12, REBAR: 13, FABRIC: 14, STONE: 15, HEADLIGHT: 16,
};
// Density relative to water, drives floating, wind lift and drag.
export const RHO = { concrete: 2.3, brick: 1.9, glass: 2.4, wood: 0.55, metal: 1.1, car: 0.72, tree: 0.6, boat: 0.26 };

export const EV = { DUST: 1, IMPACT: 2, GLASS: 3, COLLAPSE: 4, SPLASH: 5, CHUNKS: 6, EXPLODE: 7, STEAM: 8, SPARK: 9 };
export const EV_STRIDE = 10;       // type, x, y, z, mag, mat/colour, vx, vy, vz, extra

export const DISASTERS = ['meteor', 'quake', 'tornado', 'tsunami'];

// Triple-buffered state: one writer (worker), one reader (main thread).
export const SLOTS = 3;
export class Ring {
  constructor(sab, floats) {
    this.floats = floats;
    this.sab = sab || new SharedArrayBuffer(64 + SLOTS * (floats * 4));
    this.ctl = new Int32Array(this.sab, 0, 8);       // 0 latest slot, 1 slot being read, 2 sequence
    this.time = new Float64Array(this.sab, 32, 4);   // sim time of each slot
    this.slots = [];
    for (let i = 0; i < SLOTS; i++) this.slots.push(new Float32Array(this.sab, 64 + i * floats * 4, floats));
    if (!sab) { this.ctl[0] = 0; this.ctl[1] = -1; }
  }
  beginWrite() {
    const latest = Atomics.load(this.ctl, 0), reading = Atomics.load(this.ctl, 1);
    for (let i = 0; i < SLOTS; i++) if (i !== latest && i !== reading) { this.w = i; return this.slots[i]; }
    this.w = (latest + 1) % SLOTS; return this.slots[this.w];
  }
  endWrite(t) { this.time[this.w] = t; Atomics.store(this.ctl, 0, this.w); Atomics.add(this.ctl, 2, 1); }
  seq() { return Atomics.load(this.ctl, 2); }
  latest() { return this.slots[Atomics.load(this.ctl, 0)]; }
  latestTime() { return this.time[Atomics.load(this.ctl, 0)]; }
  // Copies the newest state into dst and returns its time.
  read(dst) {
    let s = Atomics.load(this.ctl, 0); Atomics.store(this.ctl, 1, s);
    const again = Atomics.load(this.ctl, 0); if (again !== s) { s = again; Atomics.store(this.ctl, 1, s); }
    dst.set(this.slots[s]); const t = this.time[s]; Atomics.store(this.ctl, 1, -1); return t;
  }
}
