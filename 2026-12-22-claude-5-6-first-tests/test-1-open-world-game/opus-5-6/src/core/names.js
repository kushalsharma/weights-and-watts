import { RNG } from './rand.js';
const A = ['Al', 'Bran', 'Cor', 'Dun', 'El', 'Fen', 'Gal', 'Hal', 'Ith', 'Kel', 'Lor', 'Mar', 'Nor', 'Ost', 'Per', 'Quen', 'Rho', 'Sel', 'Tam', 'Ul', 'Ves', 'Wen', 'Yar', 'Zeph', 'Ash', 'Bel', 'Cal', 'Der', 'Es', 'Oro'];
const B = ['a', 'e', 'i', 'o', 'an', 'en', 'il', 'or', 'ar', 'eth', 'u', 'ia'];
const C = ['dor', 'mere', 'wyn', 'las', 'ven', 'thil', 'ra', 'nas', 'rin', 'moor', 'loch', 'vale', 'stead', 'wick', 'ford', 'holm', 'by', 'ton', 'ham', 'reach'];
const VEND = ['stead', 'wick', 'ford', 'holm', 'by', 'ton', 'ham', 'bridge', 'well', 'field', 'hearth', 'mill', 'gate', 'cross'];
const VPRE = ['Amber', 'Alder', 'Barley', 'Bram', 'Cinder', 'Copper', 'Dove', 'Ember', 'Fallow', 'Fern', 'Gold', 'Hazel', 'Heron', 'Honey', 'Kettle', 'Lamp', 'Larch', 'Marl', 'Milk', 'Moss', 'Otter', 'Pine', 'Quill', 'Reed', 'Rook', 'Salt', 'Sorrel', 'Thistle', 'Tinder', 'Willow', 'Wren'];
const REG = {
  meadow: [['Whispering', 'Golden', 'Rolling', 'Larksong', 'Gentle', 'Windward', 'Sunlit', 'Clover', 'Quiet'], ['Downs', 'Leas', 'Fields', 'Meads', 'Heath', 'Pastures']],
  forest: [['Mossy', 'Old', 'Hollow', 'Tangled', 'Green', 'Dreaming', 'Hushed', 'Deepleaf', 'Antler'], ['Wood', 'Weald', 'Forest', 'Thicket', 'Bower', 'Grove']],
  autumn: [['Russet', 'Copper', 'Ember', 'Smouldering', 'Amber', 'Fading', 'Saffron'], ['Wood', 'Weald', 'Holt', 'Boughs', 'Forest']],
  blossom: [['Petalfall', 'Blushing', 'Rosewater', 'Spring', 'Sighing', 'Silken'], ['Grove', 'Orchards', 'Vale', 'Gardens', 'Glade']],
  taiga: [['Northern', 'Resin', 'Wolfpine', 'Grey', 'Needle', 'Raven', 'Hoar'], ['Pines', 'Taiga', 'Forest', 'Reach', 'Marches']],
  snow: [['White', 'Silent', 'Frozen', 'Winter', 'Pale', 'Glass', 'Sleeping'], ['Waste', 'Peaks', 'Crown', 'Snows', 'Reach', 'Shoulders']],
  desert: [['Red', 'Burning', 'Singing', 'Thirsting', 'Gilded', 'Sunken', 'Bone'], ['Sands', 'Mesas', 'Desert', 'Dunes', 'Barrens', 'Expanse']],
  savanna: [['Tawny', 'Lion', 'Long', 'Drumming', 'Bright', 'Dusty'], ['Grass', 'Plains', 'Savanna', 'Flats', 'Range']],
  marsh: [['Drowned', 'Misty', 'Croaking', 'Lantern', 'Weeping', 'Sunken'], ['Fen', 'Marsh', 'Mire', 'Sloughs', 'Moss']],
  ocean: [['Mirror', 'Glass', 'Gull', 'Restless', 'Silver', 'Pilgrim'], ['Sea', 'Sound', 'Deep', 'Strait', 'Bay']],
};
const RUIN = ['Hall', 'Cloister', 'Temple', 'Court', 'Archive', 'Sepulchre', 'Baths', 'Forum', 'Library', 'Observatory'];
const FIRST = ['Ada', 'Bram', 'Cato', 'Dara', 'Edda', 'Finn', 'Greta', 'Hob', 'Ines', 'Joss', 'Kit', 'Lena', 'Milo', 'Nell', 'Odo', 'Pia', 'Quill', 'Rosa', 'Sten', 'Tove', 'Una', 'Vigo', 'Wilda', 'Yorick', 'Zora', 'Anselm', 'Brida', 'Corin', 'Elke', 'Fenn', 'Isolde', 'Marek'];
const JOB = ['the miller', 'the weaver', 'the shepherd', 'the smith', 'the ferryman', 'the baker', 'the potter', 'the beekeeper', 'the cooper', 'the tinker', 'the herbalist', 'the fisher', 'the carpenter', 'the teacher', 'the brewer', 'the tailor'];
const CON = ['Heron', 'Lamplighter', 'Broken Oar', 'Twin Foxes', 'Weaver', 'Stag', 'Ladder', 'Sleeping Giant', 'Kettle', 'Long Road', 'Swallow', 'Anchor', 'Thorn', 'Lost Shoe', 'Shepherd', 'Bell', 'Salmon', 'Open Hand', 'Crooked Key', 'Moth', 'Beehive', 'Wanderer', 'Loom', 'Hare', 'Candle', 'Oak', 'Needle', 'Tortoise', 'Harp', 'Plough', 'Raven', 'Sickle', 'Lantern', 'Otter', 'Crown of Reeds', 'Mountain Goat', 'Ferry', 'Quill', 'Hourglass', 'Dancing Bear'];

const word = (r) => r.pick(A) + (r.chance(0.6) ? r.pick(B) : '') + r.pick(C);
export const villageName = (seed) => { const r = new RNG(seed); return r.pick(VPRE) + r.pick(VEND); };
export const regionName = (seed, biome) => { const r = new RNG(seed); const [a, b] = REG[biome] || REG.meadow; return r.chance(0.3) ? `${r.pick(b)} of ${word(r)}` : `The ${r.pick(a)} ${r.pick(b)}`; };
export const ruinName = (seed) => { const r = new RNG(seed); return `${r.pick(RUIN)} of ${word(r)}`; };
export const properName = (seed) => word(new RNG(seed));
export const personName = (seed) => { const r = new RNG(seed); return `${r.pick(FIRST)} ${r.pick(JOB)}`; };
export function constellationName(i, seed) { const r = new RNG(seed); const c = r.shuffle(CON.slice()); return i < c.length ? `The ${c[i]}` : `The ${c[i % c.length]} of ${word(new RNG(seed + i * 77))}`; }
