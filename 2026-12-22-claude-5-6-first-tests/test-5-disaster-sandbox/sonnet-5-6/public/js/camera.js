// Free camera: orbit, pan, look around, fly with WASD, zoom toward the cursor, plus shake.
import * as THREE from '../vendor/three.module.js';
import { terrainHeight } from './city.js';
import { SEA } from './layout.js';

const HOME = { pos: [104, 82, 168], target: [-4, 2, -8] };

export class FreeCamera {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.yaw = this.gyaw = 0;
    this.pitch = this.gpitch = 0;
    this.keys = new Set();
    this.trauma = 0;
    this.cinematic = false;
    this.pivot = new THREE.Vector3();
    this.reset(true);
  }

  look(from, at, snap) {
    this.goal.set(...from);
    const d = new THREE.Vector3(...at).sub(this.goal).normalize();
    this.gyaw = Math.atan2(-d.x, -d.z);
    this.gpitch = Math.asin(d.y);
    if (snap) {
      this.pos.copy(this.goal);
      this.yaw = this.gyaw;
      this.pitch = this.gpitch;
    }
  }
  reset(snap = false) {
    this.cinematic = false;
    this.look(HOME.pos, HOME.target, snap);
  }

  forward(yaw = this.gyaw, pitch = this.gpitch) {
    return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }
  right() {
    return new THREE.Vector3(Math.cos(this.gyaw), 0, -Math.sin(this.gyaw));
  }

  startOrbit() {
    const f = this.forward();
    let t = f.y < -0.05 ? this.goal.y / -f.y : 150;
    t = Math.min(Math.max(t, 20), 420);
    this.pivot.copy(this.goal).addScaledVector(f, t);
  }
  orbit(dx, dy) {
    this.cinematic = false;
    const offset = this.goal.clone().sub(this.pivot);
    const r = offset.length();
    let yaw = Math.atan2(offset.x, offset.z) - dx * 0.005;
    let el = Math.asin(THREE.MathUtils.clamp(offset.y / r, -1, 1)) + dy * 0.005;
    el = THREE.MathUtils.clamp(el, 0.04, 1.5);
    offset.set(Math.sin(yaw) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(yaw) * Math.cos(el) * r);
    this.goal.copy(this.pivot).add(offset);
    const d = offset.negate().normalize();
    this.gyaw = Math.atan2(-d.x, -d.z);
    this.gpitch = Math.asin(d.y);
    // keep yaw continuous so smoothing takes the short way round
    while (this.gyaw - this.yaw > Math.PI) this.yaw += Math.PI * 2;
    while (this.gyaw - this.yaw < -Math.PI) this.yaw -= Math.PI * 2;
  }
  turn(dx, dy) {
    this.cinematic = false;
    this.gyaw -= dx * 0.0035;
    this.gpitch = THREE.MathUtils.clamp(this.gpitch - dy * 0.0035, -1.52, 1.52);
  }
  pan(dx, dy) {
    this.cinematic = false;
    const k = Math.max(this.goal.y, 12) * 0.0016;
    const fwd = this.forward(this.gyaw, 0);
    this.goal.addScaledVector(this.right(), -dx * k).addScaledVector(fwd, dy * k);
  }
  zoom(amount, point) {
    this.cinematic = false;
    const to = point ? point.clone().sub(this.goal) : this.forward().multiplyScalar(80);
    const dist = to.length();
    const step = 1 - Math.pow(0.86, Math.abs(amount));
    if (amount > 0) this.goal.addScaledVector(to.normalize(), Math.max(0, Math.min(dist - 8, dist * step)));
    else this.goal.addScaledVector(to.normalize(), -Math.max(dist, 30) * step);
  }

  shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt, time) {
    if (this.cinematic) {
      const a = Math.atan2(this.goal.x, this.goal.z + 10) + dt * 0.055;
      const r = 215;
      this.look([Math.sin(a) * r, 78 + Math.sin(a * 2) * 18, Math.cos(a) * r - 10], [0, 8, -20], false);
      while (this.gyaw - this.yaw > Math.PI) this.yaw += Math.PI * 2;
      while (this.gyaw - this.yaw < -Math.PI) this.yaw -= Math.PI * 2;
    }
    const k = this.keys;
    const mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const mz = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const my = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    if (mx || my || mz) {
      this.cinematic = false;
      const speed = (k.has('ShiftLeft') || k.has('ShiftRight') ? 150 : 55) * dt;
      this.goal.addScaledVector(this.forward(), mz * speed).addScaledVector(this.right(), mx * speed);
      this.goal.y += my * speed;
    }
    this.goal.x = THREE.MathUtils.clamp(this.goal.x, -600, 600);
    this.goal.z = THREE.MathUtils.clamp(this.goal.z, -500, 600);
    const floor = Math.max(terrainHeight(this.goal.x, this.goal.z), SEA) + 1.8;
    this.goal.y = THREE.MathUtils.clamp(this.goal.y, floor, 600);

    const s = 1 - Math.exp(-dt * 14);
    this.pos.lerp(this.goal, s);
    this.yaw += (this.gyaw - this.yaw) * s;
    this.pitch += (this.gpitch - this.pitch) * s;

    const c = this.camera;
    c.position.copy(this.pos);
    let ry = this.yaw, rx = this.pitch, rz = 0;
    if (this.trauma > 0) {
      const a = this.trauma * this.trauma;
      const n = (f, p) => Math.sin(time * f + p) * 0.6 + Math.sin(time * f * 2.3 + p * 3) * 0.4;
      c.position.x += n(31, 1) * a * 1.6;
      c.position.y += n(37, 2) * a * 1.3;
      c.position.z += n(29, 3) * a * 1.6;
      ry += n(23, 4) * a * 0.018;
      rx += n(27, 5) * a * 0.015;
      rz = n(19, 6) * a * 0.022;
      this.trauma = Math.max(0, this.trauma - dt * 0.85);
    }
    c.rotation.set(rx, ry, rz, 'YXZ');
  }
}
