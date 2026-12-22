// Villagers' errands and rumours. Everything is derived from the village seed, so it stays put.
import { rngAt, pick } from '../core/math.js';

export const HERBS = { sunpetal: 'sunpetal', glowcap: 'glowcap', moonreed: 'moonreed' };

export function direction(from, to) {
  const a = Math.atan2(to.x - from.x, -(to.z - from.z));
  const names = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  return names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

export function distanceWords(d) {
  if (d < 280) return 'a short walk';
  if (d < 650) return 'a good stretch';
  return 'a long way';
}

function nearestPoi(world, from, test, radius = 1300) {
  let best = null, bd = Infinity;
  for (const p of world.poisAround(from.x, from.z, radius)) {
    if (p.id === from.id || !test(p)) continue;
    const d = Math.hypot(p.x - from.x, p.z - from.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

const where = (from, p) => `${distanceWords(Math.hypot(p.x - from.x, p.z - from.z))} to the ${direction(from, p)}`;

const CHATTER = {
  day: ['Fine day for walking. Mind the cliffs; they look friendlier than they are.', 'My gran swore the sky used to be full. Full of what, I asked. She just pointed.', 'If you climb high enough you can ride that sail of yours half across the valley.', 'Smoke goes up, and so will you, if you open your sail over a good fire.'],
  night: ['Dark out, isn\'t it? Darker than it ought to be, the old folk say.', 'Watch for falling stars. They leave pieces behind, and the pieces don\'t last past dawn.', 'Pull up a log. The fire\'s free.'],
  rain: ['Come in under the eaves, you\'re soaked!', 'Good for the leeks, this. Bad for climbing.'],
};

/**
 * Returns { lines: string[], done?: () => void } for a conversation with villager `v`.
 * `ctx` gives access to the world, save state and reward helpers.
 */
export function converse(v, ctx) {
  const { world, state } = ctx;
  const poi = v.poi;
  const id = `${poi.id}:v${v.index}`;
  const rng = rngAt(poi.seed, 1200 + v.index);
  const quest = state.quests[id];
  const hello = `I'm ${v.name}, ${v.role} ${poi.type === 'camp' ? 'on the road' : `of ${poi.name}`}.`;

  const rumour = () => {
    const p = nearestPoi(world, poi, (q) => !state.found.has(q.id) && !state.marks.has(q.id));
    if (!p) return null;
    const what = {
      village: `there's a village called ${p.name}`,
      ruin: `the old folk call a heap of stones ${p.name}. There's usually something left in such places`,
      sunken: `you can see columns poking out of the water. ${p.name}, they call it. You'd have to dive`,
      beacon: `the ${p.name} stands dark. Somebody ought to climb it`,
      stones: `I heard humming from the ${p.name}`,
      camp: `travellers keep a fire at ${p.name}`,
      trial: `there's a wind that never stops at the ${p.name}. Good place to try your sail`,
      statue: `${p.name} still holds a light. The inscription might help you`,
    }[p.type];
    return {
      lines: [`${hello} Heard anything interesting? Well...`, `${where(poi, p)[0].toUpperCase()}${where(poi, p).slice(1)}, ${what}. Here, I'll mark your map.`],
      done: () => ctx.mark(p),
    };
  };
  const chatter = () => {
    const pool = ctx.raining ? CHATTER.rain : ctx.night ? CHATTER.night : CHATTER.day;
    return { lines: [hello, pick(Math.random, pool)] };
  };

  // which kind of villager is this?
  const role = poi.type === 'camp' ? pick(rng, ['rumour', 'herbs']) : ['herbs', 'rumour', rng() < 0.5 ? 'keepsake' : 'beacon', 'rumour', 'herbs'][v.index % 5];

  if (role === 'rumour') return rumour() || chatter();

  if (role === 'herbs') {
    const herb = pick(rng, Object.keys(HERBS));
    const need = 3 + Math.floor(rng() * 3);
    const hint = {
      sunpetal: 'the yellow blooms out in open grass', glowcap: 'the pale mushrooms under the trees; they shine after dark', moonreed: 'the silver reeds at the water\'s edge',
    }[herb];
    if (!quest) {
      return {
        lines: [hello, `Could you spare an errand? I need ${need} ${herb}: ${hint}.`, 'I kept a star shard from the last fall. It\'s yours if you bring them.'],
        done: () => ctx.accept(id, { type: 'herbs', herb, need, village: poi.name, giver: v.name, title: `${need} ${herb} for ${v.name}` }),
      };
    }
    if (quest.stage === 1) {
      const have = state.herbs[herb];
      if (have >= need) {
        return {
          lines: [`Oh, you found them! That's all ${need}.`, 'Here, as promised. And take a tonic for your trouble.'],
          done: () => { state.herbs[herb] -= need; ctx.complete(id, { shards: 2, tonics: 1 }); },
        };
      }
      return { lines: [`Still short, I think. ${have} of ${need} ${herb}. Look for ${hint}.`] };
    }
    return { lines: ['Those herbs are steeping nicely. Thank you again.'] };
  }

  if (role === 'keepsake') {
    let target = quest ? quest.target : null;
    if (!quest) {
      const p = nearestPoi(world, poi, (q) => q.type === 'ruin');
      if (!p) return rumour() || chatter();
      target = { id: p.id, x: p.x, z: p.z, name: p.name, type: p.type };
    }
    const found = state.opened.has(`${target.id}:c0`);
    if (!quest) {
      return {
        lines: [hello, `My family left a music box behind when we fled ${target.name}, ${where(poi, target)}.`, 'If you open the old chest there, would you come and tell me what you found?'],
        done: () => { ctx.accept(id, { type: 'keepsake', target, village: poi.name, giver: v.name, title: `${v.name}'s keepsake in ${target.name}` }); ctx.mark(target); },
      };
    }
    if (quest.stage === 1) {
      if (found) {
        return {
          lines: ['You opened it? ...It still plays. I haven\'t heard that tune since I was small.', 'Take these. I was saving them for something that mattered.'],
          done: () => ctx.complete(id, { shards: 3 }),
        };
      }
      return { lines: [`${target.name} is ${where(poi, target)}. Mind the loose stones.`] };
    }
    return { lines: ['I wind it every evening now.'] };
  }

  // beacon errand
  let target = quest ? quest.target : null;
  if (!quest) {
    const p = nearestPoi(world, poi, (q) => q.type === 'beacon' && !state.litBeacons.has(q.id));
    if (!p) return rumour() || chatter();
    target = { id: p.id, x: p.x, z: p.z, name: p.name, type: p.type };
  }
  const lit = state.litBeacons.has(target.id);
  if (!quest) {
    return {
      lines: [hello, `You see that tower ${where(poi, target)}? The ${target.name}.`, lit ? 'It\'s burning! Was that you?' : 'My mother used to say our luck went out with it. Climb it and light it, would you?'],
      done: () => { ctx.accept(id, { type: 'beacon', target, village: poi.name, giver: v.name, title: `Light the ${target.name}` }); ctx.mark(target); },
    };
  }
  if (quest.stage === 1) {
    if (lit) {
      return {
        lines: ['I saw it catch! The whole square came out to look.', 'We pooled what we had for you.'],
        done: () => ctx.complete(id, { shards: 2, tonics: 2 }),
      };
    }
    return { lines: [`The ${target.name} is still dark. It's ${where(poi, target)}.`] };
  }
  return { lines: ['I leave my shutters open now, to see it.'] };
}
