// Everything worth remembering about a journey, kept in localStorage.
const KEY = 'starwake.journey.v1';
const SETTINGS_KEY = 'starwake.settings.v1';

export class GameState {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.pos = null;
    this.camYaw = 0;
    this.time = 8.0;
    this.day = 1;
    this.weather = 'fair';
    this.litBeacons = new Map(); // id -> {x, y, z, name}
    this.taken = new Set(); // shard ids
    this.opened = new Set(); // chest ids
    this.solved = new Set(); // stones and windruns
    this.found = new Map(); // poi id -> {x, z, name, type}
    this.marks = new Map(); // rumoured, not yet visited
    this.explored = new Set(); // 32 m map cells
    this.quests = {};
    this.shards = 0;
    this.herbs = { sunpetal: 0, glowcap: 0, moonreed: 0 };
    this.tonics = 1;
    this.pages = 0;
    this.waypoint = null;
    this.hints = new Set();
    this.stats = { walked: 0, glided: 0, highest: 0 };
  }

  toJSON() {
    return {
      seed: this.seed, pos: this.pos, camYaw: this.camYaw, time: this.time, day: this.day, weather: this.weather,
      litBeacons: [...this.litBeacons], taken: [...this.taken], opened: [...this.opened], solved: [...this.solved],
      found: [...this.found], marks: [...this.marks], explored: [...this.explored], quests: this.quests,
      shards: this.shards, herbs: this.herbs, tonics: this.tonics, pages: this.pages, waypoint: this.waypoint,
      hints: [...this.hints], stats: this.stats,
    };
  }

  static from(data) {
    const s = new GameState(data.seed);
    for (const k of ['pos', 'camYaw', 'time', 'day', 'weather', 'quests', 'shards', 'herbs', 'tonics', 'pages', 'waypoint', 'stats']) {
      if (data[k] !== undefined) s[k] = data[k];
    }
    for (const k of ['litBeacons', 'found', 'marks']) s[k] = new Map(data[k] || []);
    for (const k of ['taken', 'opened', 'solved', 'explored', 'hints']) s[k] = new Set(data[k] || []);
    return s;
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this));
    } catch (err) {
      console.warn('Could not save the journey:', err.message);
    }
  }

  static load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? GameState.from(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }
}

export const DEFAULT_SETTINGS = { quality: 'high', master: 0.8, music: 0.55, sfx: 0.85, sens: 1, invert: false, dayLength: 1200, fps: false };

export function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch { /* private browsing: settings just do not persist */ }
}
