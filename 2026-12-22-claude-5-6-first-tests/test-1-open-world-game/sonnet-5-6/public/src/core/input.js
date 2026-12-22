// Keyboard, mouse and pointer lock. `pressed` holds keys that went down since the last frame.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.wheel = 0;
    this.dragging = false;
    this.enabled = false;
    this.onLockChange = null;

    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    canvas.addEventListener('mousedown', () => {
      this.dragging = true;
      if (this.enabled && !this.locked) this.lock();
    });
    addEventListener('mouseup', () => { this.dragging = false; });
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || this.dragging) {
        // some browsers report one huge jump when the pointer is first captured
        if (Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) {
          this.mouseX += e.movementX;
          this.mouseY += e.movementY;
        }
      }
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => this.onLockChange?.(this.locked));
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  lock() {
    try {
      const p = this.canvas.requestPointerLock?.();
      p?.catch?.(() => {});
    } catch { /* pointer lock is optional; dragging also turns the camera */ }
  }

  unlock() {
    if (this.locked) document.exitPointerLock();
  }

  held(...codes) {
    return codes.some((c) => this.down.has(c));
  }

  hit(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  endFrame() {
    this.pressed.clear();
    this.mouseX = 0;
    this.mouseY = 0;
    this.wheel = 0;
  }
}
