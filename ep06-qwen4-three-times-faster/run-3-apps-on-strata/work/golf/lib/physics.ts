import type { HoleDef, Wall, Windmill } from "./courses";

export const BALL_R = 0.12;
export const MAX_SHOT_SPEED = 13;
export const MAX_DRAG = 4.5;

const G = 9.8;
const RESTITUTION = 0.62;
const ROLL_FRICTION = 1.9; // m/s^2, Coulomb-style rolling resistance
const LINEAR_DRAG = 0.42; // proportional damping
const SLOPE_FACTOR = 0.55; // how strongly slopes pull the ball
const CUP_RADIUS = 0.26;
const CUP_MAX_SPEED = 5.0;

export type Phase = "aim" | "rolling" | "sunk" | "card" | "final";

export type BallState = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
};

export type StepResult = {
  sunk: boolean;
  splashed: boolean;
  stopped: boolean;
};

export function makeBall(x: number, z: number, hole: HoleDef): BallState {
  return {
    x,
    y: hole.heightAt(x, z) + BALL_R,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
  };
}

export function resetBall(s: BallState, x: number, z: number, hole: HoleDef) {
  s.x = x;
  s.z = z;
  s.y = hole.heightAt(x, z) + BALL_R;
  s.vx = 0;
  s.vy = 0;
  s.vz = 0;
  s.grounded = true;
}

/** Apply a shot: horizontal direction plus a small power-scaled hop. */
export function shoot(s: BallState, dirX: number, dirZ: number, speed: number) {
  const len = Math.hypot(dirX, dirZ) || 1;
  s.vx = (dirX / len) * speed;
  s.vz = (dirZ / len) * speed;
  s.vy = Math.min(speed * 0.25, 2.6);
  s.grounded = false;
}

function collideWall(s: BallState, w: Wall) {
  const bottom = w.bottom ?? -2;
  if (s.y + BALL_R < bottom || s.y - BALL_R > w.top) return;
  const ex1 = w.x1 - BALL_R;
  const ex2 = w.x2 + BALL_R;
  const ez1 = w.z1 - BALL_R;
  const ez2 = w.z2 + BALL_R;
  if (s.x <= ex1 || s.x >= ex2 || s.z <= ez1 || s.z >= ez2) return;

  const px1 = s.x - ex1;
  const px2 = ex2 - s.x;
  const pz1 = s.z - ez1;
  const pz2 = ez2 - s.z;
  const min = Math.min(px1, px2, pz1, pz2);
  if (min === px1) {
    s.x = ex1;
    if (s.vx > 0) s.vx = -s.vx * RESTITUTION;
  } else if (min === px2) {
    s.x = ex2;
    if (s.vx < 0) s.vx = -s.vx * RESTITUTION;
  } else if (min === pz1) {
    s.z = ez1;
    if (s.vz > 0) s.vz = -s.vz * RESTITUTION;
  } else {
    s.z = ez2;
    if (s.vz < 0) s.vz = -s.vz * RESTITUTION;
  }
}

/**
 * The blade is a thin slab (thin along z) sweeping the xy-plane around the
 * hub. If the ball is inside the slab and overlapping the blade rectangle in
 * xy, it gets bounced back along z and swatted by the blade's tangential
 * velocity.
 */
function collideBlade(s: BallState, wm: Windmill, angle: number) {
  const slab = 0.07 + BALL_R;
  if (Math.abs(s.z - wm.z) > slab) return;

  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const rx = s.x - wm.x;
  const ry = s.y - wm.y;
  let t = rx * dx + ry * dy;
  t = Math.max(-wm.len, Math.min(wm.len, t));
  const cx = wm.x + dx * t;
  const cy = wm.y + dy * t;
  const d = Math.hypot(s.x - cx, s.y - cy);
  if (d > 0.16 + BALL_R) return;

  const side = s.z >= wm.z ? 1 : -1;
  s.z = wm.z + side * (slab + 0.001);
  if (side * s.vz < 0) s.vz = -s.vz * 0.55;

  // blade tangential velocity at the contact point (rotation about z)
  const crx = cx - wm.x;
  const cry = cy - wm.y;
  s.vx += -wm.omega * cry * 0.9;
  s.vy += wm.omega * crx * 0.5;
  if (s.vy > 3) s.vy = 3;
  s.grounded = false;
}

export function step(
  hole: HoleDef,
  s: BallState,
  dt: number,
  windmillAngle: number
): StepResult {
  const res: StepResult = { sunk: false, splashed: false, stopped: false };

  for (const w of hole.walls) collideWall(s, w);
  if (hole.windmill) collideBlade(s, hole.windmill, windmillAngle);

  if (s.grounded) {
    // slope acceleration (numeric gradient of the height field)
    const e = 0.15;
    const dhdx =
      (hole.heightAt(s.x + e, s.z) - hole.heightAt(s.x - e, s.z)) / (2 * e);
    const dhdz =
      (hole.heightAt(s.x, s.z + e) - hole.heightAt(s.x, s.z - e)) / (2 * e);
    s.vx -= G * dhdx * SLOPE_FACTOR * dt;
    s.vz -= G * dhdz * SLOPE_FACTOR * dt;

    // friction
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 0) {
      const drop = Math.min(sp, (ROLL_FRICTION + LINEAR_DRAG * sp) * dt);
      const f = (sp - drop) / sp;
      s.vx *= f;
      s.vz *= f;
    }

    // cup interaction
    const cdx = hole.cup[0] - s.x;
    const cdz = hole.cup[1] - s.z;
    const cd = Math.hypot(cdx, cdz);
    const speed = Math.hypot(s.vx, s.vz);
    if (cd < CUP_RADIUS && speed < CUP_MAX_SPEED) {
      res.sunk = true;
      return res;
    }
    if (cd < 0.55 && speed < 3 && cd > 0.001) {
      // gentle pull so near-misses drop
      s.vx += (cdx / cd) * 5 * dt;
      s.vz += (cdz / cd) * 5 * dt;
    }

    if (speed < 0.06) {
      s.vx = 0;
      s.vz = 0;
      res.stopped = true;
    }
  } else {
    s.vy -= G * dt;
  }

  // integrate
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.y += s.vy * dt;

  // ground contact (after moving, so a shot's hop is never cancelled at launch)
  const groundY = hole.heightAt(s.x, s.z) + BALL_R;
  if (s.y <= groundY) {
    s.y = groundY;
    if (!s.grounded) {
      if (s.vy < -1.5) {
        s.vy = -s.vy * 0.35; // bounce
        s.grounded = false;
      } else {
        s.vy = 0;
        s.grounded = true;
        s.vx *= 0.85;
        s.vz *= 0.85;
      }
    } else {
      s.vy = 0;
    }
  } else if (s.grounded) {
    // rolled off an edge (e.g. into the water pit)
    s.grounded = false;
  }

  for (const wz of hole.waters) {
    if (
      s.x > wz.x1 &&
      s.x < wz.x2 &&
      s.z > wz.z1 &&
      s.z < wz.z2 &&
      s.y - BALL_R <= wz.surface + 0.04
    ) {
      res.splashed = true;
      return res;
    }
  }

  return res;
}