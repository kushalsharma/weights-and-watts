// Free camera: orbit, look, slide, fly. Input edits a goal; the view eases towards it.
import * as THREE from 'three';
import { clamp } from '../core/math.js';
const HOME = { p: [-92, 58, 158], yaw: -0.47, pitch: -0.33 };
export class FreeCam {
  constructor(cam, el, H, pick) {
    this.cam = cam; this.el = el; this.pickAt = pick; this.gnd = H; this.goal = { p: new THREE.Vector3(...HOME.p), yaw: HOME.yaw, pitch: HOME.pitch }; this.cur = { p: this.goal.p.clone(), yaw: HOME.yaw, pitch: HOME.pitch }; this.keys = new Set(); this.vel = new THREE.Vector3(); this.ptr = new Map(); this.mouse = { x: 0.5, y: 0.5, over: false }; this.clicks = []; this.t = 0;
    el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('pointerdown', (e) => this.down(e)); el.addEventListener('pointermove', (e) => this.move(e)); el.addEventListener('pointerup', (e) => this.up(e)); el.addEventListener('pointercancel', (e) => { this.ptr.delete(e.pointerId); this.drag = null; }); el.addEventListener('pointerleave', () => { this.mouse.over = false; }); el.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel(e); }, { passive: false }); addEventListener('blur', () => this.keys.clear());
  }
  home() { this.goal.p.set(...HOME.p); this.goal.yaw = HOME.yaw; this.goal.pitch = HOME.pitch; }
  set(p, yaw, pitch, snap) { this.goal.p.set(...p); this.goal.yaw = yaw; this.goal.pitch = pitch; if (snap) { this.cur.p.copy(this.goal.p); this.cur.yaw = yaw; this.cur.pitch = pitch; this.apply(0); } }
  fwd(yaw, pitch) { return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
  down(e) {
    this.el.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.mouse.over = e.pointerType === 'mouse'; this.track(e); if (this.ptr.size === 2) { this.drag = null; const [a, b] = [...this.ptr.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; }
    const mode = e.button === 2 ? 'look' : e.button === 1 || e.shiftKey ? 'pan' : 'orbit', c = this.pickAt(this.mouse.x, this.mouse.y) || this.goal.p.clone().addScaledVector(this.fwd(this.goal.yaw, this.goal.pitch), 120); this.drag = { mode, button: e.button, moved: 0, pivot: new THREE.Vector3(c.x, c.y, c.z) }; if (e.button === 1) e.preventDefault();
  }
  track(e) { const r = this.el.getBoundingClientRect(); this.mouse.x = (e.clientX - r.left) / r.width; this.mouse.y = (e.clientY - r.top) / r.height; }
  move(e) {
    this.track(e); if (e.pointerType === 'mouse') this.mouse.over = true; const q = this.ptr.get(e.pointerId); if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; const g = this.goal;
    if (this.ptr.size === 2 && this.pinch) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; g.p.addScaledVector(this.fwd(g.yaw, g.pitch), (d - this.pinch.d) * 0.35); this.pan(x - this.pinch.x, y - this.pinch.y, 120); this.pinch = { d, x, y }; return; }
    const D = this.drag; if (!D) return; D.moved += Math.abs(dx) + Math.abs(dy); if (D.moved < 5) return; this.el.classList.add('drag'); const k = 0.0042;
    if (D.mode === 'pan') this.pan(dx, dy, g.p.distanceTo(D.pivot)); else if (D.mode === 'look') { g.yaw += dx * k * 0.8; g.pitch = clamp(g.pitch + dy * k * 0.8, -1.5, 1.35); }
    else { const o = g.p.clone().sub(D.pivot), a = -dx * k; o.applyAxisAngle(new THREE.Vector3(0, 1, 0), a); g.yaw += a; const el = Math.asin(clamp(o.y / o.length(), -1, 1)), da = clamp(el + dy * k, 0.02, 1.5) - el, r = new THREE.Vector3(Math.cos(g.yaw), 0, -Math.sin(g.yaw)); if (o.length() > 1) { const flat = new THREE.Vector3(o.x, 0, o.z).normalize(), ax = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), flat).normalize(); o.applyAxisAngle(ax, -da); } void r; g.p.copy(D.pivot).add(o); g.pitch = clamp(g.pitch - da, -1.5, 1.35); }
  }
  pan(dx, dy, dist) { const g = this.goal, k = Math.max(15, dist) * 0.0011, f = this.fwd(g.yaw, 0), r = new THREE.Vector3(Math.cos(g.yaw), 0, -Math.sin(g.yaw)); g.p.addScaledVector(r, -dx * k); if (g.pitch < -0.7) g.p.addScaledVector(f, dy * k); else g.p.y += dy * k; }
  up(e) { this.ptr.delete(e.pointerId); this.el.classList.remove('drag'); const D = this.drag; this.pinch = null; this.drag = null; if (D && D.moved < 5 && D.button === 0 && !e.shiftKey) { this.track(e); this.onclick?.(this.mouse.x, this.mouse.y); } }
  wheel(e) { this.track(e); const h = this.pickAt(this.mouse.x, this.mouse.y), g = this.goal, d = Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100), dir = h ? new THREE.Vector3(h.x, h.y, h.z).sub(g.p) : this.fwd(g.yaw, g.pitch).multiplyScalar(160), l = dir.length(); dir.divideScalar(l || 1); g.p.addScaledVector(dir, d < 0 ? Math.min(l * 0.16, Math.max(0, l - 6)) * -d : -d * Math.max(6, l * 0.19)); }
  update(dt) {
    const k = this.keys, g = this.goal, c = this.cur, sp = (k.has('ShiftLeft') || k.has('ShiftRight') ? 3 : 1) * clamp(18 + g.p.y * 0.55, 18, 95), f = this.fwd(g.yaw, Math.abs(g.pitch) > 1.1 ? 0 : g.pitch), r = new THREE.Vector3(Math.cos(g.yaw), 0, -Math.sin(g.yaw)), w = new THREE.Vector3(), on = (a, b) => (k.has(a) || k.has(b) ? 1 : 0); w.addScaledVector(f, on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown')).addScaledVector(r, on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft')); w.y += on('KeyE', 'PageUp') - on('KeyQ', 'PageDown'); if (w.lengthSq() > 0) w.normalize().multiplyScalar(sp); this.vel.lerp(w, 1 - Math.exp(-dt * 7)); g.p.addScaledVector(this.vel, dt);
    g.p.x = clamp(g.p.x, -620, 620); g.p.z = clamp(g.p.z, -520, 760); const lo = Math.max(this.gnd(g.p.x, g.p.z), 0) + 1.7; g.p.y = clamp(g.p.y, lo, 520); const e = 1 - Math.exp(-dt * 13); c.p.lerp(g.p, e); c.yaw += (g.yaw - c.yaw) * e; c.pitch += (g.pitch - c.pitch) * e;
  }
  apply(shake, dt = 0) { const c = this.cur, m = this.cam; this.t += dt; const t = this.t, s = Math.min(1.6, shake), n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.73 + b * 2.1) * 0.4; m.position.copy(c.p); m.position.x += n(31, 1) * s * 0.42; m.position.y += n(37, 2) * s * 0.5; m.position.z += n(29, 4) * s * 0.42; m.rotation.order = 'YXZ'; m.rotation.set(c.pitch + n(33, 3) * s * 0.008, c.yaw + n(27, 5) * s * 0.008, n(23, 6) * s * 0.011); m.updateMatrixWorld(); }
}
