// Constants shared with the simulation (native/state.h). Keep the two in step.
export const GRID = 256;
export const NCELL = GRID * GRID;
export const CELL = 1.6;
export const WX0 = -204.8;
export const WZ0 = -174.8;
export const WSIZE = GRID * CELL;
export const SEA = -1.5;

export const MAXP = 24000;
export const MAXEV = 1024;
export const MAXBURNOUT = 1024;
export const HDR = 128;
export const PSTRIDE = 8;
export const OFF_PIECES = HDR;
export const OFF_EVENTS = OFF_PIECES + MAXP * PSTRIDE;
export const OFF_BURN = OFF_EVENTS + MAXEV * 8;
export const OFF_WATER = OFF_BURN + MAXBURNOUT * 4;
export const OFF_TERRAIN = OFF_WATER + NCELL * 4;
export const OUT_SIZE = OFF_TERRAIN + NCELL;
export const IN_STRIDE = 16;
export const MAXBUILD = 1200;

export const MAT = {
  CONCRETE: 0, BRICK: 1, GLASS: 2, PLASTER: 3, SLAB: 4, COLUMN: 5, ROOFTILE: 6, METAL: 7,
  WOOD: 8, FOLIAGE: 9, CAR: 10, CONTAINER: 11, BOAT: 12, POLE: 13, STONE: 14, ROOFTOP: 15,
  TANK: 16, SHOPGLASS: 17,
};
// Which mesh draws a piece. The physics shape is always its box.
export const KIND = { BOX: 0, CAR: 1, TRUNK: 2, CROWN: 3, BOAT: 4, CYL: 5, CONE: 6, PALM: 7, LAMP: 8 };
export const FLAG = { ANCHOR: 1, FREE: 2, VSUPPORT: 4, WALL: 8 };
// Exterior face bits.
export const FACE = { PX: 1, NX: 2, PY: 4, NY: 8, PZ: 16, NZ: 32, ALL: 63, SIDES: 51 };
export const EV = { DETACH: 1, IMPACT: 2, GLASS: 3, IGNITE: 4, SPLASH: 5, STEAM: 6, METEOR: 7, TANK: 8, COLLAPSE: 9 };
