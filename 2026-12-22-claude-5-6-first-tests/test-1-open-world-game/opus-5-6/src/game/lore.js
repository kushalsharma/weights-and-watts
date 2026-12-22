// Words: the story told by relics and camp pages, what villagers say, and the names of finds.
import { RNG } from '../core/rand.js';
export const RELICS = [
  ['Lamplighter\'s Plate', 'Before there were roads there were towers, and on every tower somebody whose whole work was to keep one light burning. They said the stars learned to shine by watching.'],
  ['Cup of the First Watch', 'Two people drank from this at every dusk: the one going up and the one coming down. The rim is worn in two places.'],
  ['Key Without a Door', 'The wardens carried keys to the sky. It was a joke, we think. Every one we have found is worn smooth from use.'],
  ['Small Brass Bell', 'Rung once for clear weather, twice for storm, three times when a warden saw a star that nobody had named.'],
  ['Carved Traveller', 'A child made this. On the base, in careful letters: FOR WHEN YOU ARE FAR UP AND CANNOT SEE US.'],
  ['Ring of Seasons', 'Three circles that turn inside each other. Line them up and they show the sky of a night long ago. It does not match the one above you.'],
  ['Tally Plate', 'Four hundred nights of oil, counted in scratches. The last forty are so faint that the warden must have been saving even the scratching.'],
  ['Cup with a Seam', 'Broken once and mended with bronze. The mender wrote underneath: a thing that holds light is worth the trouble.'],
  ['Key of the Upper Stair', 'A note was folded into the bow: the oil boats have stopped coming. We have agreed to light every second tower.'],
  ['Cracked Bell', 'Rung so hard that it split. Nobody wrote down why. The date is the last on which the Heron was seen.'],
  ['Warden in Stone', 'The face has been touched so often that there is no face now. People came here to ask for patience.'],
  ['Empty Orrery', 'The arms are here, but the stars were unscrewed one by one and put away carefully in cloth. Somebody expected to need them again.'],
  ['Plate of Agreements', 'Every second tower, then every fourth. It was nobody\'s fault. Each decision was sensible, and at the end of them it was dark.'],
  ['The Last Cup', 'It still smells of lamp oil. The warden who left it also left the stair swept.'],
  ['Key Tied with Thread', 'The thread is red wool, the kind used for cloaks. There is a word stitched along it, too small to be decoration: RETURN.'],
  ['Bell for the Road', 'Light enough to carry. Whoever took over the watch was not meant to stay in one tower. They were meant to walk.'],
  ['Traveller in Bronze', 'A figure in a hooded cloak with a lantern at the hip. It is very old. You look at it for some time.'],
  ['Ring of the Open Sky', 'This one has no fixed marks at all. On the inside: there is no last star, so do not go looking for it. Go looking for the next.'],
];
export const relicLore = (n, seed) => {
  if (n < RELICS.length) return RELICS[n]; const r = new RNG(seed + n * 97), o = ['Plate', 'Cup', 'Key', 'Bell', 'Figure', 'Ring'][r.int(0, 5)], who = r.pick(['a warden', 'a ferry keeper', 'somebody\'s grandmother', 'an apprentice', 'the last cook of the hall', 'two sisters', 'a mapmaker', 'a singer']);
  return [`${r.pick(['Weathered', 'Dented', 'Bright', 'Buried', 'Patient', 'Much-loved', 'Forgotten'])} ${o}`, `It belonged to ${who}, who ${r.pick(['kept it through nine winters', 'traded a boat for it and never regretted it', 'left it here on purpose', 'polished it every evening', 'hid it from the rain and then forgot where'])}. ${r.pick(['Scratched on the back is a drawing of a star that you have already lit.', 'Holding it, you can almost hear a room full of people.', 'The date on it is a season, not a year: early apples.', 'There is wax in the grooves, from a candle held close to read by.', 'It is lighter than it looks, as though part of it were still somewhere else.'])}`];
};
export const PAGES = [
  ['Damp Page', 'If you can see it, you can climb it. Go easy when it rains, though. Wet stone eats your strength, and so does pride.'],
  ['Page Folded in Four', 'Jump, and jump again in the air, and the glider opens. Dive if you must hurry. Remember to leave some strength for the landing.'],
  ['Page with a Map Edge', 'The old towers see further than I do. From each one I could draw a whole day\'s walk. I have started climbing them just for the drawing.'],
  ['Page Smelling of Smoke', 'I asked in every village for news of the road. People always know of a place just over the hill. They are usually right about it.'],
  ['Pressed Flower Page', 'The standing stones answer if you strike them. First they sing, then you do. When I got it right my legs felt ten years younger.'],
  ['Page in the Rain', 'After rain, look away from the sun. I had forgotten that you can do that for free.'],
  ['Page Weighted with a Stone', 'There are gates that breathe. Stand on the disc, open the wing and let go of the idea that down is the only direction.'],
  ['Night Page', 'A star fell tonight, over past the ridge. It was still warm when I got there. They fade by morning, so go at once and pack later.'],
  ['Unsigned Page', 'I count the lights that I have put back. It is a small number. It was zero, once, so I try to be fair to it.'],
  ['Page with a Drawing', 'Slept in the crown of the great tree. The whole forest moves up there, like something breathing under a blanket.'],
  ['Last Page of the Notebook', 'I have run out of paper before running out of road, which is the right way round. Whoever reads this: the next ridge is worth it.'],
];
export const pageLore = (n) => PAGES[n % PAGES.length];
const TALK = {
  any: ['You have road dust on you up to the knees. Sit, if you like.', 'My grandmother knew forty constellations. I know the ones you put back.', 'When the towers were lit you could walk home from anywhere.', 'We leave the lanterns out for people like you.', 'I looked up last night and there was something to look at.', 'The well is good. Help yourself.', 'You came over the hills? On foot? Well, how else.', 'Somebody has to climb those towers. I am glad it is somebody with knees.'],
  night: ['You should see the sky from the lane, away from the lamps.', 'Late to be walking. Then again, that is when the stars fall.', 'The fireflies are out. That is good luck, or damp. One of the two.'],
  rain: ['Good for the barley. Less good for climbing.', 'Come under the eaves. The tower will still be there when it stops.', 'Rain like this always has a rainbow in its pocket.'],
  snow: ['Keep moving and keep dry, in that order.', 'Snow makes the whole valley hold its breath.', 'The goats like this weather. That tells you about goats.'],
  desert: ['Walk in the evening. The sand is kinder then.', 'The wind moves the dunes about. We have stopped taking it personally.'],
};
export function talkLine(r, wx, night, biome) { const p = [...TALK.any]; if (night > 0.4) p.push(...TALK.night, ...TALK.night); if (wx.rain > 0.2) p.push(...TALK.rain, ...TALK.rain); if (biome === 'snow' || biome === 'taiga') p.push(...TALK.snow); if (biome === 'desert') p.push(...TALK.desert); return r.pick(p); }
export const KIND = { village: 'Village', beacon: 'Beacon tower', songstones: 'Songstones', wind: 'Windgate', greattree: 'Great tree', ruin: 'Ruin', camp: 'Camp', arch: 'Old bones' };
const RUM = { village: 'There are good people in {n}, {d}. Tell them we said hello.', beacon: 'There is a dark tower {d}. {n}, it was called. Nobody has been up in my lifetime.', songstones: 'Do you sing? The stones {d} do. {n}.', wind: 'The air goes straight up at {n}, {d}. The swallows play there.', greattree: 'Go and see {n}, {d}. It was old when the towers were new.', ruin: 'My cousin found walls {d}. {n}. There is still something standing on the altar.', camp: 'Somebody keeps a fire going {d}. Nobody knows who.', arch: 'There are bones {d}, taller than a house. {n}. Do not ask me of what.' };
export const rumour = (f, dirText) => RUM[f.type].replace('{n}', f.name).replace('{d}', dirText);
export const COLOURS = [['Ember red', 0x9c4432, 0xe0ad4a], ['Heron blue', 0x33607f, 0xe6d3a0], ['Moss green', 0x54713a, 0xe0b45c], ['Plum', 0x71385f, 0xe8b9a0], ['Ochre', 0xc98a2c, 0x5a3626], ['Snowfall', 0xd9dee2, 0x5f7fa6], ['Night watch', 0x24304c, 0xc9d6ff], ['Rose hip', 0xc4566a, 0xf4dcae], ['Tidewater', 0x2c7f7a, 0xf0d9a4], ['Ash', 0x565a60, 0xe07b3f], ['Saffron', 0xe0a020, 0x7a2f25], ['Starlit', 0x3b2f73, 0xffd873]];
export const DEEDS = [[1, 'First light', 'The glider now carries you further.', 'glide'], [3, 'Keeper of three', 'Climbing costs less strength.', 'climb'], [6, 'Star-friend', 'Sprinting costs less strength.', 'sprint'], [10, 'Warden of the road', 'The northern lights return to clear nights.', 'aurora'], [15, 'Voice of the towers', 'The glider carries you further still.', 'glide2'], [21, 'The lamp that walks', 'More stars fall at night.', 'stars'], [30, 'Sky-mender', 'Your strength returns twice as fast.', 'regen'], [45, 'The open sky', 'There is no last star. Go looking for the next.', 'end']];
