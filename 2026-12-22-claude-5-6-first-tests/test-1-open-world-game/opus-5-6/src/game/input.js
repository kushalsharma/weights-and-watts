// Keyboard, mouse and gamepad, reduced to one input state per frame.
import { clamp } from '../core/rand.js';
export class Input {
  constructor(canvas, settings) {
    this.c = canvas; this.s = settings; this.keys = new Set(); this.hit = new Set(); this.dx = this.dy = this.wheel = 0; this.enabled = false; this.pad = false; this.on = {};
    const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT');
    addEventListener('keydown', (e) => { if (typing(e)) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat || e.metaKey) return; this.keys.add(e.code); this.hit.add(e.code); this.pad = false; if (this.on.key) this.on.key(e.code, e); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas || (this.drag && this.enabled)) { this.dx += clamp(e.movementX, -200, 200); this.dy += clamp(e.movementY, -200, 200); this.pad = false; } });
    canvas.addEventListener('mousedown', (e) => { if (!this.enabled) return; if (document.pointerLockElement !== canvas) { this.lock(); this.drag = true; } else if (e.button === 0) this.hit.add('Mouse0'); }); addEventListener('mouseup', () => { this.drag = false; });
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas && this.enabled && this.on.unlock) this.on.unlock(); });
    this.pb = [];
  }
  lock() { try { const p = this.c.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { const q = this.c.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch {} }); } catch {} }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  pressed(...k) { return k.some((c) => this.hit.has(c)); }
  down(...k) { return k.some((c) => this.keys.has(c)); }
  read(dt) {
    const s = this.s.sens * 0.0021, d = (...k) => this.down(...k), i = { mx: (d('KeyD', 'ArrowRight') ? 1 : 0) - (d('KeyA', 'ArrowLeft') ? 1 : 0), mz: (d('KeyW', 'ArrowUp') ? 1 : 0) - (d('KeyS', 'ArrowDown') ? 1 : 0), lx: this.dx * s, ly: this.dy * s * (this.s.invert ? -1 : 1), zoom: this.wheel, jump: this.pressed('Space'), jumpHeld: d('Space'), sprint: d('ShiftLeft', 'ShiftRight'), walk: this.walk, drop: this.pressed('KeyC', 'ControlLeft'), use: this.pressed('KeyE', 'KeyF', 'Mouse0') };
    if (this.pressed('CapsLock', 'KeyX')) this.walk = !this.walk;
    const l = Math.hypot(i.mx, i.mz); if (l > 1) { i.mx /= l; i.mz /= l; }
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected && g.mapping === 'standard') : null;
    if (gp) { const ax = (k) => { const v = gp.axes[k] || 0; return Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84; }, b = (k) => gp.buttons[k] && gp.buttons[k].pressed, e = (k) => b(k) && !this.pb[k]; if (ax(0) || ax(1) || ax(2) || ax(3) || gp.buttons.some((x) => x.pressed)) this.pad = true; if (ax(0) || ax(1)) { i.mx = ax(0); i.mz = -ax(1); } i.lx += ax(2) * Math.abs(ax(2)) * 2.9 * dt * this.s.sens; i.ly += ax(3) * Math.abs(ax(3)) * 2.1 * dt * this.s.sens * (this.s.invert ? -1 : 1); i.jump ||= e(0); i.jumpHeld ||= b(0); i.sprint ||= b(1) || b(7); i.drop ||= e(3); i.use ||= e(2); if (e(8)) this.on.key?.('KeyM'); if (e(9)) this.on.key?.('Escape'); if ((e(0) || e(1) || e(2)) && this.on.pad?.(e(0) || e(2), e(1))) i.jump = i.use = i.sprint = false; if (e(12)) i.zoom--; if (e(13)) i.zoom++; this.pb = gp.buttons.map((x) => x.pressed); }
    this.dx = this.dy = this.wheel = 0; return i;
  }
  flush() { this.hit.clear(); }
}
