// Things the traveller can press E on.
export class Interactions {
  constructor() {
    this.items = new Set();
  }

  // item: { x, y, z, radius, label: () => string | null, action: () => void }
  add(item) {
    this.items.add(item);
    return item;
  }

  remove(item) {
    this.items.delete(item);
  }

  // Closest usable item, favouring what the traveller is facing.
  nearest(pos, facing) {
    let best = null, bestScore = Infinity, bestLabel = null;
    for (const it of this.items) {
      const dx = it.x - pos.x, dz = it.z - pos.z, dy = it.y - (pos.y + 1);
      const d = Math.hypot(dx, dz);
      if (d > it.radius || Math.abs(dy) > (it.height || 2.6)) continue;
      const front = d > 0.1 ? (dx * Math.sin(facing) + dz * Math.cos(facing)) / d : 1;
      const score = d - front * 0.9 - (it.priority || 0);
      if (score >= bestScore) continue;
      const label = it.label();
      if (!label) continue;
      best = it; bestScore = score; bestLabel = label;
    }
    return best ? { item: best, label: bestLabel } : null;
  }
}
