// The journal: constellations, found pages, errands and places.
import { STARS_PER, BOONS, constellationFor } from '../game/constellations.js';
import { pageFor } from '../game/lore.js';

const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

function starCard(index, lit) {
  const def = constellationFor(index);
  const card = el('div', undefined, 'sky-card');
  const c = el('canvas');
  c.width = 360;
  c.height = 240;
  const g = c.getContext('2d');
  const at = ([x, y]) => [180 + x * 140, 120 - y * 120];
  g.lineWidth = 2;
  for (const [a, b] of def.edges) {
    g.strokeStyle = a < lit && b < lit ? 'rgba(150,175,255,0.8)' : 'rgba(150,175,255,0.14)';
    g.beginPath();
    g.moveTo(...at(def.stars[a]));
    g.lineTo(...at(def.stars[b]));
    g.stroke();
  }
  def.stars.forEach((s, i) => {
    const [x, y] = at(s);
    const on = i < lit;
    const glow = g.createRadialGradient(x, y, 0, x, y, on ? 22 : 7);
    glow.addColorStop(0, on ? 'rgba(255,240,190,1)' : 'rgba(160,170,200,0.55)');
    glow.addColorStop(0.3, on ? 'rgba(255,210,110,0.6)' : 'rgba(160,170,200,0.25)');
    glow.addColorStop(1, 'rgba(255,200,100,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(x, y, on ? 22 : 7, 0, 7);
    g.fill();
  });
  card.append(c, el('div', def.name), el('small', lit >= STARS_PER ? `Boon: ${BOONS[def.boon]}` : `${lit} of ${STARS_PER} stars · promises: ${BOONS[def.boon]}`));
  return card;
}

export class Journal {
  constructor(state) {
    this.state = state;
    this.root = document.getElementById('journal');
    this.body = document.getElementById('journal-body');
    this.tab = 'sky';
    this.root.querySelectorAll('button[data-tab]').forEach((b) => {
      b.onclick = () => this.select(b.dataset.tab);
    });
  }

  select(tab) {
    this.tab = tab;
    this.root.querySelectorAll('button[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    this.render();
  }

  show() {
    this.root.classList.remove('hidden');
    this.render();
  }

  hide() {
    this.root.classList.add('hidden');
  }

  render() {
    const s = this.state;
    const out = [];
    if (this.tab === 'sky') {
      const lit = s.litBeacons.size;
      out.push(el('p', lit ? `You have hung ${lit} star${lit === 1 ? '' : 's'} back in the sky. Look up after dark.` : 'The sky is empty. Find a beacon tower, climb it and light it.', 'muted'));
      const grid = el('div', undefined, 'sky-grid');
      const groups = Math.floor(lit / STARS_PER) + 1;
      for (let i = groups - 1; i >= 0; i--) grid.append(starCard(i, Math.min(STARS_PER, lit - i * STARS_PER)));
      out.push(grid);
    } else if (this.tab === 'pages') {
      if (!s.pages) out.push(el('p', 'No pages yet. Old chests in ruins keep them.', 'muted'));
      for (let i = s.pages - 1; i >= 0; i--) {
        const p = pageFor(i);
        out.push(el('h4', `${i + 1}. ${p.title}`), el('p', p.text));
      }
    } else if (this.tab === 'errands') {
      const list = Object.values(s.quests);
      if (!list.length) out.push(el('p', 'Nobody has asked anything of you yet. Villagers often do.', 'muted'));
      for (const q of list.filter((q) => q.stage === 1).concat(list.filter((q) => q.stage === 2))) {
        out.push(el('h4', `${q.stage === 2 ? '✓ ' : ''}${q.title}`));
        let detail = `For ${q.giver} of ${q.village}.`;
        if (q.stage === 1 && q.type === 'herbs') detail += ` You carry ${s.herbs[q.herb]} of ${q.need}.`;
        out.push(el('p', detail, q.stage === 2 ? 'muted' : ''));
      }
    } else {
      const names = { village: 'Villages', beacon: 'Beacons', ruin: 'Ruins', sunken: 'Drowned places', stones: 'Singing stones', trial: 'Windruns', camp: 'Camps', statue: 'Lamplighters' };
      out.push(el('p', `${s.found.size} places found · ${s.opened.size} chests opened · ${(s.stats.walked / 1000).toFixed(1)} km travelled · ${(s.stats.glided / 1000).toFixed(1)} km by sail · highest point ${Math.round(s.stats.highest)} m`, 'muted'));
      for (const [type, label] of Object.entries(names)) {
        const found = [...s.found.entries()].filter(([, p]) => p.type === type);
        if (!found.length) continue;
        out.push(el('h4', `${label} (${found.length})`));
        out.push(el('p', found.map(([id, p]) => p.name + (s.litBeacons.has(id) ? ' ✦' : s.solved.has(`${id}:s`) || s.solved.has(`${id}:t`) || s.opened.has(`${id}:c0`) ? ' ✓' : '')).join(' · ')));
      }
    }
    this.body.replaceChildren(...out);
  }
}
