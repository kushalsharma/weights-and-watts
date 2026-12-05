export const BALL_R = 0.08;
export const HOLE_R = 0.14;
export const MAX_SHOT_SPEED = 9.5;
export const MAX_DRAG = 3.0;
export const PAR_TOTAL = 8;

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TerrainSample {
  h: number;
  gx: number;
  gz: number;
}

export type TerrainFn = (x: number, z: number) => TerrainSample;

export interface WindmillDef {
  x: number;
  y: number;
  z: number;
  speed: number; // rad/s around z axis
  phase: number;
  hubR: number;
  bladeLen: number; // radial length of each blade
  bladeW: number; // half width (tangential)
  bladeT: number; // half thickness (z)
  bladeCount: number;
}

export interface HoleDef {
  name: string;
  par: number;
  tee: [number, number]; // x, z
  cup: [number, number]; // x, z
  terrain: TerrainFn;
  walls: Rect[];
  water: Rect[];
  windmill?: WindmillDef;
}

const flat = (): TerrainSample => ({ h: 0, gx: 0, gz: 0 });
const flatTerrain: TerrainFn = () => flat();

// Hole 2: flat start -> ramp up 1.4m -> cliff drop -> green with a pond on the left.
const hole2Terrain: TerrainFn = (_x, z) => {
  if (z >= -2.5) return { h: 0, gx: 0, gz: 0 };
  if (z >= -5.5) {
    const t = (-2.5 - z) / 3;
    return { h: 1.4 * t, gx: 0, gz: -1.4 / 3 };
  }
  if (z >= -6.2) {
    return { h: (1.4 * (z + 6.2)) / 0.7, gx: 0, gz: 1.4 / 0.7 };
  }
  return { h: 0, gx: 0, gz: 0 };
};

const wall = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({
  minX,
  maxX,
  minZ,
  maxZ,
});

export const HOLES: HoleDef[] = [
  {
    name: 'The Warm-Up',
    par: 2,
    tee: [0, 0],
    cup: [0, -8.5],
    terrain: flatTerrain,
    walls: [
      wall(-1.75, -1.5, -10.95, 1.25),
      wall(1.5, 1.75, -10.95, 1.25),
      wall(-1.75, 1.75, 1.0, 1.25),
      wall(-1.75, 1.75, -10.95, -10.7),
    ],
    water: [],
  },
  {
    name: 'Over the Ramp',
    par: 3,
    tee: [0, 0],
    cup: [0.5, -9.8],
    terrain: hole2Terrain,
    walls: [
      wall(-2.25, -2.0, -13.45, 1.25),
      wall(2.0, 2.25, -13.45, 1.25),
      wall(-2.25, 2.25, 1.0, 1.25),
      wall(-2.25, 2.25, -13.45, -13.2),
    ],
    water: [wall(-2.0, -0.6, -12.4, -8.8)],
  },
  {
    name: 'Windmill Way',
    par: 3,
    tee: [0, 0],
    cup: [0, -10],
    terrain: flatTerrain,
    walls: [
      wall(-1.95, -1.7, -12.45, 1.25),
      wall(1.7, 1.95, -12.45, 1.25),
      wall(-1.95, 1.95, 1.0, 1.25),
      wall(-1.95, 1.95, -12.45, -12.2),
      wall(0.85, 1.7, -7.3, -5.7),
      wall(0.85, 1.7, -5.7, -5.45),
      wall(-1.7, -0.85, -7.3, -5.7),
      wall(-1.7, -0.85, -5.7, -5.45),
    ],
    water: [],
  },
];

export const HOLE3_WINDMILL: WindmillDef = {
  x: 0,
  y: 0.95,
  z: -6.5,
  speed: 1.2,
  phase: 0.35,
  hubR: 0.12,
  bladeLen: 0.72,
  bladeW: 0.1,
  bladeT: 0.1,
  bladeCount: 4,
};

HOLES[2].windmill = HOLE3_WINDMILL;

export function courseBounds(hole: HoleDef) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const w of hole.walls) {
    minX = Math.min(minX, w.minX);
    maxX = Math.max(maxX, w.maxX);
    minZ = Math.min(minZ, w.minZ);
    maxZ = Math.max(maxZ, w.maxZ);
  }
  return { minX, maxX, minZ, maxZ };
}