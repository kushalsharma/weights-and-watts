// On-screen interface: compass, tallies, stamina wheel, prompts, banners and dialogue.
import { wrapAngle, saturate } from '../core/math.js';
import { drawIcon } from './map.js';
import { STARS_PER, constellationFor } from '../game/constellations.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(sound) {
    this.sound = sound;
    this.root = $('hud');
    this.compass = $('compass').getContext('2d');
    this.stam = $('stamina');
    this.stamCtx = this.stam.getContext('2d');
    this.promptEl = $('prompt');
    this.promptText = this.promptEl.querySelector('span');
    this.bannerEl = $('banner');
    this.hintEl = $('hint');
    this.dialogEl = $('dialog');
    this.dialogName = this.dialogEl.querySelector('h4');
    this.dialogText = this.dialogEl.querySelector('p');
    this.bannerQueue = [];
    this.bannerTime = 0;
    this.hintTime = 0;
    this.dialog = null;
    this.stamShown = 0;
    this.lastPrompt = null;
  }

  show(on) {
    this.root.classList.toggle('hidden', !on);
  }

  toast(text) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text;
    const box = $('toasts');
    box.appendChild(d);
    while (box.children.length > 5) box.firstChild.remove();
    setTimeout(() => d.remove(), 5600);
  }

  banner(kind, title, sub = '', seconds = 4.5) {
    this.bannerQueue.push({ kind, title, sub, seconds });
  }

  hint(text, seconds = 7) {
    this.hintEl.textContent = text;
    this.hintEl.classList.add('show');
    this.hintTime = seconds;
  }

  prompt(label) {
    if (label === this.lastPrompt) return;
    this.lastPrompt = label;
    this.promptEl.classList.toggle('hidden', !label);
    if (label) this.promptText.textContent = label;
  }

  say(name, lines, done) {
    this.dialog = { name, lines, i: 0, chars: 0, done };
    this.dialogName.textContent = name;
    this.dialogText.textContent = '';
    this.dialogEl.classList.remove('hidden');
  }

  // Advances the conversation; returns false when there was none.
  advance() {
    const d = this.dialog;
    if (!d) return false;
    if (d.chars < d.lines[d.i].length) d.chars = d.lines[d.i].length;
    else if (++d.i >= d.lines.length) this.closeDialog(true);
    else {
      d.chars = 0;
      this.sound.talk();
    }
    return true;
  }

  closeDialog(finished) {
    const d = this.dialog;
    this.dialog = null;
    this.dialogEl.classList.add('hidden');
    if (finished) d?.done?.();
  }

  tally(state, stats) {
    const lit = state.litBeacons.size;
    $('t-stars').textContent = lit;
    const c = constellationFor(Math.floor(lit / STARS_PER));
    $('t-const').textContent = `${c.name} ${lit % STARS_PER}/${STARS_PER}`;
    $('t-shards').textContent = state.shards;
    $('t-vessel').textContent = stats.vesselFull ? 'stamina at its peak' : `${state.shards % stats.perVessel}/${stats.perVessel} to more stamina`;
    const h = state.herbs;
    $('t-herbs').textContent = h.sunpetal + h.glowcap + h.moonreed ? `sunpetal ${h.sunpetal} · glowcap ${h.glowcap} · moonreed ${h.moonreed}` : '';
    $('t-tonics').textContent = state.tonics ? `tonics ${state.tonics}  (T)` : '';
    const errands = Object.values(state.quests).filter((q) => q.stage === 1).slice(-3);
    $('t-errand').replaceChildren(...errands.map((q) => {
      const d = document.createElement('div');
      const ready = q.type === 'herbs' ? h[q.herb] >= q.need : q.type === 'beacon' ? state.litBeacons.has(q.target.id) : state.opened.has(`${q.target.id}:c0`);
      d.className = ready ? 'ready' : '';
      d.textContent = ready ? `Return to ${q.giver} in ${q.village}` : q.title;
      return d;
    }));
  }

  clock(state, hour, weatherLabel, place) {
    const h = Math.floor(hour), m = Math.floor((hour % 1) * 6) * 10;
    const el = $('clock');
    el.innerHTML = '';
    const b = document.createElement('b');
    b.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    el.append(b, document.createElement('br'), `Day ${state.day} · ${weatherLabel}`, document.createElement('br'), place);
  }

  drawCompass(heading, player, markers, extra) {
    const g = this.compass;
    const W = 640, H = 54;
    g.clearRect(0, 0, W, H);
    const span = Math.PI * 1.1;
    const fade = (x) => saturate((W / 2 - Math.abs(x - W / 2)) / 90);
    const put = (bearing) => W / 2 + (wrapAngle(bearing - heading) / span) * W;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let deg = 0; deg < 360; deg += 15) {
      const x = put((deg * Math.PI) / 180);
      if (x < 0 || x > W) continue;
      g.globalAlpha = fade(x);
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
      if (label) {
        g.font = `${deg % 90 ? 13 : 19}px Georgia, serif`;
        g.fillStyle = deg === 0 ? '#f0c96a' : '#f4ecd8';
        g.shadowColor = '#000';
        g.shadowBlur = 4;
        g.fillText(label, x, 17);
      } else {
        g.fillStyle = 'rgba(244,236,216,0.6)';
        g.fillRect(x - 0.5, 13, 1, 8);
      }
    }
    g.shadowBlur = 0;
    const bearingTo = (p) => Math.atan2(p.x - player.x, -(p.z - player.z));
    const items = [];
    for (const m of markers) {
      const d = Math.hypot(m.x - player.x, m.z - player.z);
      if (d < (m.type === 'beacon' ? 1400 : 650) && d > 25) items.push({ ...m, d });
    }
    items.sort((a, b) => b.d - a.d);
    for (const m of items) {
      const x = put(bearingTo(m));
      if (x < 0 || x > W) continue;
      g.globalAlpha = fade(x) * (m.rumour ? 0.6 : 1) * (1 - saturate(m.d / 2000) * 0.5);
      drawIcon(g, m.type, x, 38, 5.5, m.lit);
    }
    for (const e of extra) {
      const x = put(bearingTo(e));
      if (x < 0 || x > W) continue;
      g.globalAlpha = fade(x);
      if (e.kind === 'waypoint') {
        g.fillStyle = '#ff6b5a';
        g.beginPath();
        g.arc(x, 38, 5, 0, 7);
        g.fill();
        g.font = '12px Georgia, serif';
        g.fillStyle = '#f4ecd8';
        g.fillText(`${Math.round(Math.hypot(e.x - player.x, e.z - player.z))} m`, x, 50);
      } else {
        g.fillStyle = e.kind === 'fall' ? '#a8d8ff' : '#ffe08a';
        g.beginPath();
        g.moveTo(x, 30); g.lineTo(x + 5, 38); g.lineTo(x, 46); g.lineTo(x - 5, 38);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = '#f0c96a';
    g.beginPath();
    g.moveTo(W / 2 - 5, 0); g.lineTo(W / 2 + 5, 0); g.lineTo(W / 2, 6);
    g.fill();
  }

  stamina(dt, value, max, exhausted, time) {
    const full = value >= max - 0.5;
    this.stamShown = full ? this.stamShown - dt : 1.2;
    this.stam.style.opacity = this.stamShown > 0 ? 1 : 0;
    if (this.stamShown <= -0.5) return;
    const g = this.stamCtx;
    g.clearRect(0, 0, 120, 120);
    const color = exhausted ? (Math.sin(time * 10) > 0 ? '#ff5a4a' : '#c8382c') : value / max < 0.25 ? '#ffb23c' : '#8ee05a';
    const ring = (r, frac, fill, width) => {
      g.lineWidth = width;
      g.strokeStyle = 'rgba(8,14,12,0.6)';
      g.beginPath();
      g.arc(60, 60, r, 0, Math.PI * 2);
      g.stroke();
      if (fill <= 0) return;
      g.strokeStyle = color;
      g.lineCap = 'butt';
      g.beginPath();
      g.arc(60, 60, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * saturate(fill) * frac);
      g.stroke();
    };
    ring(32, 1, value / 100, 14);
    // further vessels add arcs around the outside
    let extra = max - 100, left = value - 100;
    let r = 48;
    while (extra > 0) {
      const cap = Math.min(100, extra);
      ring(r, 1, Math.max(0, Math.min(cap, left)) / 100, 8);
      extra -= 100;
      left -= 100;
      r += 10;
    }
  }

  trial(info) {
    const el = $('trial');
    el.classList.toggle('hidden', !info);
    if (info) el.textContent = `Ring ${info.next + 1} of ${info.total} · ${Math.ceil(info.time)}s`;
  }

  fps(text) {
    const el = $('fps');
    el.classList.toggle('hidden', !text);
    if (text) el.textContent = text;
  }

  update(dt) {
    if (this.dialog) {
      const d = this.dialog;
      const line = d.lines[d.i];
      if (d.chars < line.length) d.chars = Math.min(line.length, d.chars + dt * 70);
      this.dialogText.textContent = line.slice(0, Math.floor(d.chars));
    }
    if (this.hintTime > 0) {
      this.hintTime -= dt;
      if (this.hintTime <= 0) this.hintEl.classList.remove('show');
    }
    if (this.bannerTime > 0) {
      this.bannerTime -= dt;
      if (this.bannerTime <= 0.8) this.bannerEl.classList.remove('show');
    } else if (this.bannerQueue.length) {
      const b = this.bannerQueue.shift();
      this.bannerEl.querySelector('small').textContent = b.kind;
      this.bannerEl.querySelector('h2').textContent = b.title;
      this.bannerEl.querySelector('p').textContent = b.sub;
      this.bannerEl.classList.add('show');
      this.bannerTime = b.seconds + 0.8;
    }
  }
}
