// A generative score: slow phrases with rests between them, shaped by time, weather and place.
import { pick } from '../core/math.js';

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// chords as MIDI notes; melodies are drawn from the matching scale
const MOODS = {
  day: {
    bpm: 72, scale: [74, 76, 78, 81, 83, 86, 88, 90],
    chords: [[50, 57, 61, 64, 66], [55, 59, 62, 66, 69], [47, 54, 57, 62, 64], [45, 52, 57, 59, 64]],
  },
  night: {
    bpm: 56, scale: [71, 74, 76, 78, 81, 83, 86],
    chords: [[47, 54, 57, 61, 62], [43, 50, 54, 57, 59], [40, 47, 50, 54, 55], [42, 49, 52, 54, 57]],
  },
  village: {
    bpm: 86, scale: [69, 71, 74, 76, 78, 81, 83],
    chords: [[50, 54, 57, 62], [45, 52, 57, 61], [47, 54, 59, 62], [43, 50, 55, 59]],
  },
  rain: {
    bpm: 60, scale: [72, 74, 76, 79, 81, 84],
    chords: [[45, 52, 55, 60, 64], [41, 48, 52, 57, 60], [48, 52, 55, 59, 62], [43, 50, 55, 57, 62]],
  },
};

export class Music {
  constructor(sound) {
    this.sound = sound;
    this.next = 0;
    this.bar = 0;
    this.phrases = 2;
    this.mood = 'day';
    this.motif = [];
  }

  pad(notes, at, len) {
    for (const n of notes) {
      for (const detune of [-1, 1]) {
        this.sound.tone({
          freq: midi(n) * (1 + detune * 0.0028), type: 'triangle', at, attack: len * 0.34, hold: len * 0.3, decay: len * 0.62,
          gain: 0.02, lowpass: 1500, reverb: 0.5, pan: detune * 0.35, bus: this.sound.musicBus,
        });
      }
    }
  }

  pluck(n, at, gain = 0.07, pan = 0) {
    const s = this.sound;
    s.tone({ freq: midi(n), type: 'triangle', at, attack: 0.006, decay: 1.5, gain, pan, reverb: 0.55, bus: s.musicBus });
    s.tone({ freq: midi(n) * 2.001, at, attack: 0.004, decay: 0.5, gain: gain * 0.28, pan, reverb: 0.4, bus: s.musicBus });
  }

  flute(n, at, len) {
    const s = this.sound;
    s.tone({ freq: midi(n), at, attack: 0.14, hold: len * 0.5, decay: len * 0.7, gain: 0.05, vibrato: midi(n) * 0.006, reverb: 0.7, bus: s.musicBus });
    s.tone({ freq: midi(n) * 2, at, attack: 0.2, hold: len * 0.3, decay: len * 0.5, gain: 0.007, reverb: 0.6, bus: s.musicBus });
  }

  newMotif(scale) {
    let i = 2 + Math.floor(Math.random() * 3);
    this.motif = [];
    let beat = 0;
    while (beat < 4) {
      const len = pick(Math.random, [0.5, 1, 1, 1.5, 2]);
      i = Math.max(0, Math.min(scale.length - 1, i + pick(Math.random, [-2, -1, -1, 1, 1, 2, 3])));
      if (Math.random() < 0.78) this.motif.push({ beat, i, len: Math.min(len, 4 - beat) });
      beat += len;
    }
  }

  update(env) {
    const now = this.sound.ctx.currentTime;
    if (this.sound.volumes.music <= 0.001) return;
    if (this.next < now - 1) this.next = now + 1.5;
    if (this.next > now + 0.4) return;
    const at = this.next - now;

    if (this.bar === 0) {
      this.mood = env.village ? 'village' : env.rain > 0.35 ? 'rain' : env.night > 0.5 ? 'night' : 'day';
      this.newMotif(MOODS[this.mood].scale);
    }
    const mood = MOODS[this.mood];
    const beat = 60 / mood.bpm;
    const barLen = beat * 4;
    const chord = mood.chords[this.bar % 4];

    this.pad(chord.slice(1), at, barLen);
    this.sound.tone({ freq: midi(chord[0]), at, attack: 0.3, hold: barLen * 0.4, decay: barLen * 0.6, gain: 0.06, bus: this.sound.musicBus });

    // harp figure
    const busy = env.gliding ? 8 : this.mood === 'village' ? 8 : this.mood === 'night' ? 2 : 4;
    const order = [0, 2, 1, 3, 2, 3, 1, 2];
    const upper = chord.slice(1);
    for (let k = 0; k < busy; k++) {
      if (!env.gliding && Math.random() < 0.22) continue;
      const n = upper[order[k % 8] % upper.length] + (env.gliding || k % 3 === 2 ? 24 : 12);
      this.pluck(n, at + (k * barLen) / busy + Math.random() * 0.012, env.gliding ? 0.045 : 0.03, ((k % 4) - 1.5) * 0.25);
    }
    // melody states its motif, answers it, then rests
    const phase = this.bar % 4;
    if (this.phrases > 0 && phase !== 3) {
      for (const m of this.motif) {
        const shift = phase === 2 ? -1 : 0;
        const n = mood.scale[Math.max(0, Math.min(mood.scale.length - 1, m.i + shift))];
        if (this.mood === 'village' || this.mood === 'night') this.flute(n, at + m.beat * beat, m.len * beat);
        else this.pluck(n, at + m.beat * beat, 0.075);
      }
    }

    this.bar++;
    this.next += barLen;
    if (this.bar >= 8) {
      this.bar = 0;
      this.phrases++;
      // let the landscape breathe between pieces
      this.next += env.village ? 4 : env.gliding ? 1 : 14 + Math.random() * 26;
    }
  }
}
