// Third-person orbit camera that stays out of hills and walls.
import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/math.js';
import { topAt } from '../world/colliders.js';

export class FollowCamera {
  constructor(camera, world, colliders) {
    this.camera = camera;
    this.world = world;
    this.colliders = colliders;
    this.yaw = 0;
    this.pitch = 0.26;
    this.distance = 5.6;
    this.current = 5.6;
    this.target = new THREE.Vector3();
    this.sensitivity = 1;
    this.invertY = false;
    this.snap = true;
    this.idle = 0;
    this.shake = 0;
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0024 * this.sensitivity;
    this.pitch = clamp(this.pitch + dy * 0.0021 * this.sensitivity * (this.invertY ? -1 : 1), -1.15, 1.38);
    if (dx || dy) this.idle = 0;
  }

  zoom(steps) {
    this.distance = clamp(this.distance * (1 + steps * 0.12), 2.4, 14);
  }

  blocked(x, y, z, under) {
    const ground = this.world.groundHeight(x, z);
    if (y < ground + 0.3) return true;
    if (!under && y < 0.3 && ground < 0) return true;
    for (const k of this.colliders.query(x, z, 1)) {
      if (k.r !== undefined && k.r < 0.6) continue; // thin poles and trunks may pass in front
      const top = topAt(k, x, z, 0.2);
      if (top !== null && y < top + 0.2 && y > k.y0 - 0.2) return true;
    }
    return false;
  }

  update(dt, player, time) {
    this.idle += dt;
    const p = player.pos;
    const under = player.state === 'dive';
    const tx = p.x, ty = p.y + (player.state === 'swim' ? 1.75 : 1.45), tz = p.z;
    if (this.snap) {
      this.target.set(tx, ty, tz);
      this.current = this.distance;
      this.snap = false;
    } else {
      this.target.x = damp(this.target.x, tx, 22, dt);
      this.target.z = damp(this.target.z, tz, 22, dt);
      this.target.y = damp(this.target.y, ty, 11, dt);
    }
    // ease round behind the sail when the player is not steering the view
    if (player.state === 'glide' && this.idle > 1.2) this.yaw = dampAngle(this.yaw, player.yaw, 1.1, dt);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = -Math.sin(this.yaw) * cp, dy = sp, dz = -Math.cos(this.yaw) * cp;
    const want = this.distance * (player.state === 'glide' ? 1.3 : 1);
    let free = want;
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      const d = (i / steps) * want;
      if (this.blocked(this.target.x + dx * d, this.target.y + dy * d, this.target.z + dz * d, under)) {
        free = Math.max(0.7, ((i - 1) / steps) * want);
        break;
      }
    }
    this.current = damp(this.current, free, free < this.current ? 30 : 4, dt);
    const c = this.camera;
    c.position.set(this.target.x + dx * this.current, this.target.y + dy * this.current, this.target.z + dz * this.current);
    // never let the lens end up inside the hill, or straddling the water line
    const g = this.world.groundHeight(c.position.x, c.position.z) + 0.35;
    if (c.position.y < g) c.position.y = g;
    if (!under && c.position.y < 0.28) c.position.y = 0.28;
    if (under && c.position.y > -0.25) c.position.y = -0.25;
    c.lookAt(this.target.x, this.target.y + 0.12, this.target.z);
    if (this.shake > 0.001) {
      c.position.x += Math.sin(time * 57) * this.shake * 0.12;
      c.position.y += Math.sin(time * 71) * this.shake * 0.12;
      this.shake = damp(this.shake, 0, 6, dt);
    }
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const fov = 60 + clamp((speed - 6.5) * 2.2, 0, 11) + (player.state === 'glide' ? 4 : 0);
    if (Math.abs(c.fov - fov) > 0.05) {
      c.fov = damp(c.fov, fov, 5, dt);
      c.updateProjectionMatrix();
    }
  }
}
