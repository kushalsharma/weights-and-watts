import * as THREE from 'three';
import { BALL_R, type Rect, type WindmillDef } from './course';

export const GRAVITY = 9.8;
export const ROLL_K = 0.9; // velocity-proportional drag (1/s)
export const ROLL_C = 0.9; // constant rolling resistance (m/s^2)
export const WALL_RESTITUTION = 0.72;
export const BLADE_RESTITUTION = 0.55;

export interface BallState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Circle (ball, XZ plane) vs axis-aligned wall rectangles: push out + reflect. */
export function collideWalls(ball: BallState, walls: Rect[]): void {
  for (const rect of walls) {
    const cx = clamp(ball.pos.x, rect.minX, rect.maxX);
    const cz = clamp(ball.pos.z, rect.minZ, rect.maxZ);
    const dx = ball.pos.x - cx;
    const dz = ball.pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= BALL_R * BALL_R) continue;

    let nx: number;
    let nz: number;
    let pen: number;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2);
      nx = dx / d;
      nz = dz / d;
      pen = BALL_R - d;
    } else {
      // Center inside the rect: exit through the nearest side.
      const eL = ball.pos.x - (rect.minX - BALL_R);
      const eR = rect.maxX + BALL_R - ball.pos.x;
      const eB = ball.pos.z - (rect.minZ - BALL_R);
      const eT = rect.maxZ + BALL_R - ball.pos.z;
      const m = Math.min(eL, eR, eB, eT);
      if (m === eL) {
        ball.pos.x = rect.minX - BALL_R;
        nx = -1;
        nz = 0;
      } else if (m === eR) {
        ball.pos.x = rect.maxX + BALL_R;
        nx = 1;
        nz = 0;
      } else if (m === eB) {
        ball.pos.z = rect.minZ - BALL_R;
        nx = 0;
        nz = -1;
      } else {
        ball.pos.z = rect.maxZ + BALL_R;
        nx = 0;
        nz = 1;
      }
      pen = m;
    }

    ball.pos.x += nx * pen;
    ball.pos.z += nz * pen;
    const vn = ball.vel.x * nx + ball.vel.z * nz;
    if (vn < 0) {
      ball.vel.x -= (1 + WALL_RESTITUTION) * vn * nx;
      ball.vel.z -= (1 + WALL_RESTITUTION) * vn * nz;
    }
  }
}

/**
 * Sphere vs the windmill's rotating blades (each blade is an OBB in a vertical
 * plane, spinning around the z axis through the hub). Reflects the ball's
 * velocity relative to the blade surface velocity at the contact point.
 */
export function collideWindmill(ball: BallState, wm: WindmillDef, time: number): boolean {
  let hit = false;
  const baseAngle = wm.speed * time + wm.phase;
  for (let i = 0; i < wm.bladeCount; i++) {
    const a = baseAngle + (i * 2 * Math.PI) / wm.bladeCount;
    const ca = Math.cos(a);
    const sa = Math.sin(a);

    const qx = ball.pos.x - wm.x;
    const qy = ball.pos.y - wm.y;
    const qz = ball.pos.z - wm.z;

    // Blade-local frame: u=(ca,sa,0) radial, t=(-sa,ca,0) tangential, z depth.
    const lx = qx * ca + qy * sa;
    const ly = -qx * sa + qy * ca;
    const lz = qz;

    const r0 = wm.hubR;
    const r1 = wm.hubR + wm.bladeLen;
    const cx = clamp(lx, r0, r1);
    const cy = clamp(ly, -wm.bladeW, wm.bladeW);
    const cz = clamp(lz, -wm.bladeT, wm.bladeT);

    const dx = lx - cx;
    const dy = ly - cy;
    const dz = lz - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= BALL_R * BALL_R) continue;

    let nx: number;
    let ny: number;
    let nz: number;
    const d = Math.sqrt(d2);
    if (d > 1e-6) {
      nx = dx / d;
      ny = dy / d;
      nz = dz / d;
    } else {
      nx = ca;
      ny = sa;
      nz = 0;
    }
    // Back to world space.
    const wnx = nx * ca - ny * sa;
    const wny = nx * sa + ny * ca;
    const wnz = nz;

    const pen = BALL_R - d;
    ball.pos.x += wnx * pen;
    ball.pos.z += wnz * pen;

    // Blade surface velocity at the contact point (omega x rho).
    const rhoX = ball.pos.x - wnx * BALL_R - wm.x;
    const rhoY = ball.pos.y - wny * BALL_R - wm.y;
    const bvx = -wm.speed * rhoY;
    const bvy = wm.speed * rhoX;

    const rvn = (ball.vel.x - bvx) * wnx + (0 - bvy) * wny + ball.vel.z * wnz;
    if (rvn < 0) {
      const j = -(1 + BLADE_RESTITUTION) * rvn;
      ball.vel.x += j * wnx;
      ball.vel.z += j * wnz;
    }
    hit = true;
  }
  return hit;
}

export function inWater(pos: THREE.Vector3, water: Rect[]): boolean {
  return water.some((w) => pos.x > w.minX && pos.x < w.maxX && pos.z > w.minZ && pos.z < w.maxZ);
}