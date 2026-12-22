// A small priority queue over a set of module workers. Lower priority value runs first.
export class WorkerPool {
  constructor(seed, count = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2))) {
    this.queue = [];
    this.nextId = 1;
    this.running = new Map();
    this.workers = [];
    this.idle = [];
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.postMessage({ type: 'init', data: { seed } });
      w.onmessage = (e) => this.finish(w, e.data);
      w.onerror = (e) => console.error('worker error', e.message || e);
      this.workers.push(w);
      // two jobs in flight per worker keeps them from starving between frames
      this.idle.push(w, w);
    }
  }

  // Returns a handle that can be cancelled while still queued.
  run(type, data, priority, done) {
    const job = { id: this.nextId++, type, data, priority, done, cancelled: false };
    this.queue.push(job);
    this.dirty = true;
    return job;
  }

  pump() {
    if (!this.idle.length || !this.queue.length) return;
    if (this.dirty) {
      this.queue.sort((a, b) => b.priority - a.priority);
      this.dirty = false;
    }
    while (this.idle.length && this.queue.length) {
      const job = this.queue.pop();
      if (job.cancelled) continue;
      const w = this.idle.pop();
      this.running.set(job.id, job);
      w.postMessage({ id: job.id, type: job.type, data: job.data });
    }
  }

  finish(worker, msg) {
    const job = this.running.get(msg.id);
    this.running.delete(msg.id);
    this.idle.push(worker);
    if (job) {
      if (msg.error) console.error(msg.error);
      else if (!job.cancelled) job.done(msg.result);
    }
    this.pump();
  }

  get pending() {
    return this.queue.length + this.running.size;
  }

  dispose() {
    this.workers.forEach((w) => w.terminate());
    this.queue = [];
    this.running.clear();
  }
}
