// The sky's constellations. Five relit stars complete one and grant its boon.
import { rngAt, pick } from '../core/math.js';

export const STARS_PER = 5;

const DEFS = [
  { name: 'The Heron', boon: 'glide', stars: [[-1, -0.2], [-0.35, 0.15], [0.15, 0.75], [0.3, -0.05], [1, -0.55]], edges: [[0, 1], [1, 2], [1, 3], [3, 4]] },
  { name: 'The Stag', boon: 'sprint', stars: [[-0.8, 0.8], [-0.25, 0.25], [0.1, -0.4], [0.45, 0.3], [1, 0.75]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [1, 3]] },
  { name: 'The Tortoise', boon: 'swim', stars: [[-0.9, -0.1], [-0.2, 0.55], [0.55, 0.4], [0.4, -0.45], [1, -0.1]], edges: [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4]] },
  { name: 'The Lynx', boon: 'climb', stars: [[-0.85, 0.6], [-0.4, 0.05], [0.25, 0.15], [0.55, -0.55], [0.95, 0.55]], edges: [[0, 1], [1, 2], [2, 3], [2, 4]] },
  { name: 'The Moth', boon: 'sense', stars: [[0, 0], [-0.95, 0.55], [-0.65, -0.55], [0.95, 0.5], [0.6, -0.6]], edges: [[0, 1], [1, 2], [2, 0], [0, 3], [3, 4], [4, 0]] },
  { name: 'The Swift', boon: 'updraft', stars: [[-1, 0.35], [-0.4, 0.05], [0.05, -0.05], [0.5, 0.25], [1, 0.75]], edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
];

export const BOONS = {
  glide: 'the sail sinks more slowly',
  sprint: 'sprinting tires you less',
  swim: 'swimming and diving tire you less',
  climb: 'you climb faster',
  sense: 'nearby star shards appear on your compass',
  updraft: 'the sail flies faster',
};

const NAMES = ['Lantern', 'Ferryman', 'Loom', 'Well', 'Plough', 'Otter', 'Key', 'Kite', 'Sleeper', 'Gardener', 'Bell', 'Wren', 'Compass', 'Hearth'];
const EPITHET = ['', ' of Dusk', ' Returned', ' of the North', ' Reborn', ' of Rain', ' Unbroken'];

export function constellationFor(index) {
  if (index < DEFS.length) return DEFS[index];
  const rng = rngAt(9001, index);
  const stars = [];
  for (let i = 0; i < STARS_PER; i++) stars.push([-1 + i * 0.5 + (rng() - 0.5) * 0.35, (rng() - 0.5) * 1.4]);
  const edges = [[0, 1], [1, 2], [2, 3], [3, 4]];
  if (rng() < 0.6) edges.push([1, 3]);
  const boons = Object.keys(BOONS);
  return { name: `The ${pick(rng, NAMES)}${pick(rng, EPITHET)}`, boon: boons[index % boons.length], stars, edges };
}
