const S = (b, o = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${o}>${b}</svg>`;
const ICON = {
  meteor: S('<circle cx="8.6" cy="15.4" r="4.6" fill="currentColor" fill-opacity=".25"/><path d="M11 9.6 19.5 3M13.6 12.6 21 7.4M7.4 8.6l4.4-4.4"/><path d="M7.3 14.2h.01M9.6 16.8h.01"/>'),
  quake: S('<path d="M3 20h7l1.6-3-1.8-3 2.4-3-1-2.6M21 20h-6l1-3.2-1.8-2.6 1.6-2.4"/><path d="M4.5 16.6V8.2h4.4v4.4M19.6 16.6V5.4h-5v3" fill="none"/>'),
  tornado: S('<path d="M4 4.5h16M5.6 8h12.2M8 11.5h9.4M9.6 15h5.6M11.4 18.3h3M12.4 21h.6"/>'),
  tsunami: S('<path d="M2.5 19.5c3.6 0 5.2-2.6 5.8-6.2C9.200 8 12.400 4.500 17 4.500c2.500 0 4.300 1.300 4.500 3-1.600-.9-3.600-.6-4.500.9-1.300 2.200.2 5.300 4.500 5.900"/><path d="M2.500 19.500h19M12.500 15.800c1 1.200 2.500 1.700 4 1.700"/>'),
  slow: S('<path d="M12 3a9 9 0 1 1-8.300 5.600M12 7.500V12l3.200 2.200M3 3.800l.7 4.800 4.700-.8"/>'), rebuild: S('<path d="M4 20V10l5-4 5 4v10M14 20v-7h6v7M3 20h18M8 13h2M8 16.500h2"/>'), help: S('<rect x="2.500" y="6" width="19" height="12" rx="2.500"/><path d="M6 10h.01M9.500 10h.01M13 10h.01M16.500 10h.01M7.500 14.200h9"/>'),
  on: S('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.500a8 8 0 0 1 0 11"/>'), off: S('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>'),
  day: S('<circle cx="12" cy="12" r="4"/><path d="M12 3v1.800M12 19.200V21M3 12h1.800M19.200 12H21M5.600 5.600l1.300 1.300M17.100 17.100l1.300 1.300M18.400 5.600l-1.300 1.300M6.900 17.100l-1.300 1.300"/>'), sunset: S('<path d="M3 18h18M7 14.500a5 5 0 0 1 10 0M12 5v2.500M5 8.500l1.600 1.600M19 8.500l-1.600 1.600M6.500 21h11"/>'), night: S('<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>'),
};
export const TOOLS = [
  { id: 'meteor', name: 'Meteor', c: '#ff7a3c', hint: 'Click where the meteor should land' }, { id: 'quake', name: 'Earthquake', c: '#e6b34d', hint: 'Click to set the epicentre' },
  { id: 'tornado', name: 'Tornado', c: '#a9c0d2', hint: 'Click where the tornado should touch down' }, { id: 'tsunami', name: 'Tsunami', c: '#43bce0', hint: 'Click the place the wave should sweep through' },
];
const $ = (id) => document.getElementById(id);
export class UI {
  constructor(on) {
    this.on = on; this.tool = 0; const box = document.querySelector('.tools'); this.btns = TOOLS.map((t, i) => { const b = document.createElement('button'); b.className = 'tool'; b.style.setProperty('--c', t.c); b.setAttribute('role', 'radio'); b.innerHTML = `${ICON[t.id]}<span>${t.name}</span><kbd>${i + 1}</kbd>`; b.onclick = () => this.pick(i); box.append(b); return b; });
    $('slow').innerHTML = ICON.slow; $('slow').setAttribute('aria-label', 'Slow motion'); $('rebuild').innerHTML = ICON.rebuild + '<span>Rebuild</span>'; $('help').innerHTML = ICON.help; $('help').setAttribute('aria-label', 'Show controls'); $('sound').setAttribute('aria-label', 'Sound'); $('tod').setAttribute('aria-label', 'Time of day');
    $('slow').onclick = () => on.slow(); $('rebuild').onclick = () => on.rebuild(); $('sound').onclick = () => on.sound(); $('tod').onclick = () => on.tod(); $('help').onclick = () => this.help(); $('speed').oninput = (e) => on.speed(this.fromSlider(+e.target.value)); $('power').oninput = (e) => on.power(+e.target.value);
    for (const b of document.querySelectorAll('#dock button, #dock input')) b.addEventListener('pointerup', () => setTimeout(() => $('view').focus(), 0));
  }
  fromSlider(v) { return 0.05 * Math.pow(20, v); } toSlider(s) { return Math.log(s / 0.05) / Math.log(20); }
  pick(i) { this.tool = i; this.btns.forEach((b, k) => { b.setAttribute('aria-checked', k === i); b.tabIndex = k === i ? 0 : -1; }); this.hint(TOOLS[i].hint); this.on.pick(i); }
  hint(t, ms = 5200) { const h = $('hint'); h.textContent = t; h.classList.remove('gone'); clearTimeout(this.ht); this.ht = setTimeout(() => h.classList.add('gone'), ms); }
  setSpeed(s, slow, paused) { $('speed').value = this.toSlider(s); $('speed-l').textContent = paused ? 'Paused' : `Speed ${s >= 0.995 ? '1' : s.toFixed(2)}×`; $('slow').setAttribute('aria-pressed', slow); }
  setPower(p) { $('power').value = p; } setSound(v) { $('sound').innerHTML = v ? ICON.on : ICON.off; } setTod(t) { $('tod').innerHTML = ICON[t]; }
  help(v) { const k = $('keys'); k.hidden = v !== undefined ? !v : !k.hidden; $('help').setAttribute('aria-pressed', !k.hidden); } hide() { $('ui').classList.toggle('off'); }
  stats(t) { $('stats').textContent = t; } toggleStats() { $('stats').hidden = !$('stats').hidden; return !$('stats').hidden; }
  progress(f, msg) { $('load-bar').style.width = `${Math.round(f * 100)}%`; if (msg) $('load-msg').textContent = msg; }
  ready() { $('ui').hidden = false; $('load').classList.add('done'); setTimeout(() => $('load').remove(), 900); $('view').focus(); }
  fail(msg) { $('load-msg').textContent = msg; $('load-bar').style.width = '0'; }
}
