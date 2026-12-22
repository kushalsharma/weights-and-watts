// Priority job pool over the world workers.
export class Pool {
  constructor(seed) {
    const n = Math.max(2, Math.min(9, (navigator.hardwareConcurrency || 4) - 2));
    this.queue = []; this.cb = new Map(); this.next = 1; this.done = 0;
    this.workers = [];
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.load = 0; w.onmessage = (e) => this.finish(w, e.data); w.onerror = (e) => console.error('worker', e.message, e.filename, e.lineno);
      w.postMessage({ id: 0, type: 'init', args: { seed } }); w.load = 1; this.workers.push(w);
    }
  }
  /** pri: lower runs sooner. Returns a handle; set handle.dead = true to drop it before it starts. */
  run(type, args, pri, fn) { const h = { type, args, pri, fn, dead: false }; this.queue.push(h); this.dirty = true; return h; }
  finish(w, m) {
    w.load--; if (!m.id) { this.pump(); return; }
    const h = this.cb.get(m.id); this.cb.delete(m.id); this.done++;
    if (m.err) console.error('job', h.type, m.err); else if (!h.dead) h.fn(m.res);
    this.pump();
  }
  pump() {
    if (!this.queue.length) return;
    if (this.dirty) { this.queue.sort((a, b) => b.pri - a.pri); this.dirty = false; }
    for (let r = 0; r < 2; r++) for (const w of this.workers) {
      if (w.load > r) continue;
      let h; do h = this.queue.pop(); while (h && h.dead); if (!h) return;
      const id = this.next++; this.cb.set(id, h); w.load++; w.postMessage({ id, type: h.type, args: h.args });
    }
  }
  get pending() { return this.queue.length + this.cb.size; }
}
