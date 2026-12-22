// Shared ids for vegetation, used by the placing worker and the renderer.
export const TREE = { oakA: 0, oakB: 1, birchA: 2, birchB: 3, pineA: 4, pineB: 5, cherry: 6, maple: 7, acacia: 8, palm: 9, willow: 10, dead: 11, cactus: 12 };
export const TREE_NAMES = Object.keys(TREE);
//  trunk radius at scale 1 (for collision) and rough height
export const TREE_TRUNK = [0.42, 0.5, 0.2, 0.18, 0.32, 0.36, 0.36, 0.38, 0.3, 0.2, 0.45, 0.3, 0.32];
export const TREE_H = [11, 12.5, 11, 9.5, 14.5, 17, 8, 11, 7.5, 9, 10, 7, 4.5];
export const ROCK0 = 20;             // tree list ids >= ROCK0 are boulders, 4 shapes
export const SC = { bush: 0, fern: 1, daisy: 2, poppy: 3, bell: 4, reed: 5, mushroom: 6, pebble: 7, shrub: 8 };
export const TILE = 128, STILE = 64;
