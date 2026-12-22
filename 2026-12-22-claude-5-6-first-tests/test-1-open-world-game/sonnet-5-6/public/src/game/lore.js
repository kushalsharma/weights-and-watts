// The story of why the sky went dark, found page by page in old chests.
import { rngAt, pick } from '../core/math.js';

export const PAGES = [
  ['A Ledger of Lamps', 'First of Frostwane. Forty-one beacons lit between here and the river. Forty-one stars answering. The ledger is simple: if the fire is kept, the light stays. — Ysolde, apprentice'],
  ['What the Old One Said', 'My teacher says a star is not a thing that shines. It is a thing that is shone upon. We climb, we kindle, and something overhead remembers its own name.'],
  ['A Child\'s Drawing', 'A tower, very tall and very crooked. A person on top holding a spark. Above them, five dots joined by lines, and in careful letters: THE HERON.'],
  ['Letter from the Village', 'Keeper, you need not climb on our account this winter. We have good lanterns now, and windows, and nobody looks up much. Save your knees. With affection.'],
  ['The Ledger, Later', 'Thirty beacons. My teacher\'s hands shake too badly for the flint. I take both rounds. It is three nights\' walking and the sail is torn.'],
  ['On the Sail', 'Notes for whoever inherits it: lean into the wind, do not fight it. Where smoke rises, so can you. Where the stones ring a hollow, the air runs upward all year.'],
  ['A Quarrel, Written Down', 'He said the stars were always going to go out, that all fires do. I said that is an argument for kindling, not against it. He did not come back up the stair.'],
  ['The Ledger, Thinner', 'Seventeen. I watched the Stag lose its left antler on a clear night and nobody in the square so much as raised their chin.'],
  ['Recipe for a Climbing Tonic', 'Three of whatever grows nearest: sunpetal for the legs, glowcap for the eyes, moonreed for the breath. Steep over a traveller\'s fire. Tastes of pond.'],
  ['The Singing Stones', 'We taught the stones our songs so that the order of things would not be lost with us. Listen first. Stones are patient, but they will not be hurried.'],
  ['Unsent', 'I have been angry at them for forgetting. I find I cannot keep it up. They forgot because the light was so reliable. That was the point of us. That was the work.'],
  ['The Ledger, Nearly Empty', 'Four beacons. The sky is mostly the colour of a shut eye. In Hollowmere a girl asked me what the tales meant by "constellation".'],
  ['Instructions', 'To the next one. You will not be asked. Nobody will know to ask. Climb anyway. The first star is the hardest to believe in.'],
  ['A Pressed Flower', 'Between the pages, a sunpetal, brown as tea. Beside it: "From the meadow below the last tower. For luck, which I have never once relied upon."'],
  ['Last Entry', 'One beacon. I have the oil for one more night and the legs for perhaps less. I will leave the sail where it can be found.'],
  ['Found in a Different Hand', 'She did not come down. In the morning the last star was still there, stubborn and small, long after her fire should have died. We do not know how.'],
  ['The Village Remembers', 'We have started a custom. Children are walked to the old towers and told: a person used to go up there, every night, for us. Some of them look up.'],
  ['For You', 'If you are reading this, you have been climbing. Good. The sky is not finished. It was never meant to be finished. That is why there is always another hill.'],
];

const OPEN = ['A weathered scrap', 'A keeper\'s margin note', 'A song fragment', 'A traveller\'s postcard', 'A stone rubbing'];
const WHERE = ['beyond the reed marsh', 'under a red cliff', 'where the blossom falls', 'on the snow road', 'by a drowned gate', 'past the last pinewood'];
const WHAT = ['another tower waits, cold and patient', 'the wind remembers every keeper who leaned on it', 'a star once stood so low you could read by it', 'someone left a fire banked for the next to come', 'the stones still argue about which note comes first'];
const SIGN = ['Keep walking.', 'Look up tonight.', 'Mind your footing.', 'It was worth it.', 'Bring a friend, next time.'];

export function pageFor(index) {
  if (index < PAGES.length) return { title: PAGES[index][0], text: PAGES[index][1] };
  const rng = rngAt(4242, index);
  return { title: `Echo ${index - PAGES.length + 1}: ${pick(rng, OPEN)}`, text: `It says that ${pick(rng, WHERE)}, ${pick(rng, WHAT)}. ${pick(rng, SIGN)}` };
}

export const INSCRIPTIONS = [
  '"We climbed so you could find your way."',
  '"No fire is too small to be seen from somewhere."',
  '"The sail is for going down. The hands are for going up."',
  '"Rest at the fire. The night is long and you are not."',
  '"Each light you keep, keeps another."',
  '"Lost things wait where the old roofs fell."',
];
