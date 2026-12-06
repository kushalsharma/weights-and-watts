export type Wall = {
  x1: number;
  x2: number;
  z1: number;
  z2: number;
  top: number;
  /** Optional floor of the obstacle; the ball only collides below `top`. */
  bottom?: number;
  /** True when a dedicated component renders this collider's visuals. */
  hide?: boolean;
};

export type WaterZone = {
  x1: number;
  x2: number;
  z1: number;
  z2: number;
  surface: number;
};

/** Rendered as a box whose top surface sits at height `h`. */
export type Patch = {
  x1: number;
  x2: number;
  z1: number;
  z2: number;
  h: number;
  color?: string;
};

export type Windmill = {
  x: number;
  y: number;
  z: number;
  omega: number;
  len: number;
};

export type HoleDef = {
  name: string;
  par: number;
  tee: [number, number];
  cup: [number, number];
  /** Surface height of the course at (x, z). */
  heightAt: (x: number, z: number) => number;
  walls: Wall[];
  waters: WaterZone[];
  patches: Patch[];
  /** Wedge ramp mesh: rises linearly from z2 (height h2) down to z1 (height h1). */
  ramp?: { z1: number; z2: number; h1: number; h2: number; halfWidth: number };
  windmill?: Windmill;
};

export const GROUND_Y = -0.78;

function sideWalls(xHalf: number, z1: number, z2: number, top: number): Wall[] {
  return [
    { x1: -(xHalf + 0.3), x2: -xHalf, z1, z2, top },
    { x1: xHalf, x2: xHalf + 0.3, z1, z2, top },
  ];
}

export const HOLES: HoleDef[] = [
  {
    // Hole 1 — straight warm-up
    name: "The Warm-Up",
    par: 2,
    tee: [0, 8],
    cup: [0, -7],
    heightAt: () => 0,
    walls: [
      ...sideWalls(1.6, -8.8, 9.8, 1.0),
      { x1: -1.9, x2: 1.9, z1: 9.5, z2: 9.8, top: 1.0 },
      { x1: -1.9, x2: 1.9, z1: -8.8, z2: -8.5, top: 1.0 },
    ],
    waters: [],
    patches: [{ x1: -1.6, x2: 1.6, z1: -8.5, z2: 9.5, h: 0, color: "#4caf50" }],
  },
  {
    // Hole 2 — carry the water, then ride the ramp up to a raised green
    name: "Ramp Run",
    par: 3,
    tee: [0, 5.5],
    cup: [0, -7],
    heightAt: (_x: number, z: number) => {
      if (z >= 3) return 0;
      if (z >= 1) return -0.7; // water pit
      if (z >= -2) return 0.5 * (1 - z); // ramp: 0 at z=1 up to 1.5 at z=-2
      return 1.5; // raised green
    },
    walls: [
      ...sideWalls(1.6, -8.8, 7.8, 2.9),
      { x1: -1.9, x2: 1.9, z1: 7.5, z2: 7.8, top: 1.0 },
      { x1: -1.9, x2: 1.9, z1: -8.8, z2: -8.5, top: 2.9 },
    ],
    waters: [{ x1: -1.6, x2: 1.6, z1: 1, z2: 3, surface: -0.25 }],
    patches: [
      { x1: -1.6, x2: 1.6, z1: 3, z2: 7.5, h: 0, color: "#4caf50" },
      { x1: -1.6, x2: 1.6, z1: 1, z2: 3, h: -0.7, color: "#4e342e" },
      { x1: -1.6, x2: 1.6, z1: -8.5, z2: -2, h: 1.5, color: "#43a047" },
    ],
    ramp: { z1: 1, z2: -2, h1: 0, h2: 1.5, halfWidth: 1.6 },
  },
  {
    // Hole 3 — time the spinning windmill blade
    name: "Windmill Way",
    par: 3,
    tee: [0, 8.5],
    cup: [0, -6],
    heightAt: () => 0,
    walls: [
      ...sideWalls(1.6, -7.3, 10.3, 1.2),
      { x1: -1.9, x2: 1.9, z1: 10, z2: 10.3, top: 1.2 },
      { x1: -1.9, x2: 1.9, z1: -7.3, z2: -7, top: 1.2 },
      // windmill house: two pillars plus a lintel above the gate
      // (rendered by WindmillHouse, so hidden from the generic wall renderer)
      { x1: -1.9, x2: -1.1, z1: -0.5, z2: 0.5, top: 2.9, bottom: -0.1, hide: true },
      { x1: 1.1, x2: 1.9, z1: -0.5, z2: 0.5, top: 2.9, bottom: -0.1, hide: true },
      { x1: -1.9, x2: 1.9, z1: -0.5, z2: 0.5, top: 2.9, bottom: 1.9, hide: true },
    ],
    waters: [],
    patches: [{ x1: -1.6, x2: 1.6, z1: -7, z2: 10, h: 0, color: "#4caf50" }],
    windmill: { x: 0, y: 0.65, z: 0, omega: 2.3, len: 0.95 },
  },
];