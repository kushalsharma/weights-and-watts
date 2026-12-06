'use strict';

// Node-only tests for game.js (no external libraries). Run: node test.js

const assert = require('assert');
const P = require('./game.js');

let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok    -', name);
  } catch (err) {
    failed++;
    console.error('FAIL  -', name);
    console.error('      ', err.message);
  }
}

// Independent solvability oracle: exhaustive BFS over the state graph.
// Only feasible for small boards (2x2 / 3x3), which is exactly what we use
// it for — validating the parity rule that game.js applies to 4x4.
function bfsSolvable(board, size) {
  const target = P.createBoard(size).join(',');
  const start = board.join(',');
  if (start === target) return true;
  const seen = new Set([start]);
  let frontier = [start];
  while (frontier.length > 0) {
    const next = [];
    for (const state of frontier) {
      const cells = state.split(',').map(Number);
      const blank = cells.indexOf(0);
      for (const nb of P.neighbors(blank, size)) {
        cells[blank] = cells[nb];
        cells[nb] = 0;
        const key = cells.join(',');
        cells[nb] = cells[blank];
        cells[blank] = 0;
        if (key === target) return true;
        if (!seen.has(key)) {
          seen.add(key);
          next.push(key);
        }
      }
    }
    frontier = next;
  }
  return false;
}

// Deterministic RNG so failures are reproducible.
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

check('createBoard produces the solved board', () => {
  const b = P.createBoard(4);
  assert.deepStrictEqual(b, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0]);
  assert.ok(P.isSolved(b));
});

check('solved boards are solvable', () => {
  for (const size of [2, 3, 4]) {
    assert.ok(P.isSolvable(P.createBoard(size)), `solved ${size}x${size} should be solvable`);
  }
});

check('classic unsolvable 14-15 configuration is rejected', () => {
  // 1..13 in order, then 15, 14 swapped, blank last: the famous unsolvable case.
  const board = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0];
  assert.strictEqual(P.isSolvable(board), false);
});

check('isSolvable cross-checked against BFS on 2x2 shuffles', () => {
  const rng = mulberry32(1);
  for (let i = 0; i < 200; i++) {
    const board = P.shuffle(2, 30, rng);
    assert.ok(P.isValidBoard(board), 'shuffle must yield a valid board');
    assert.strictEqual(
      P.isSolvable(board),
      bfsSolvable(board, 2),
      `2x2 shuffle #${i}: parity rule disagrees with BFS`
    );
    assert.ok(P.isSolvable(board), `2x2 shuffle #${i} must be solvable`);
  }
});

check('isSolvable cross-checked against BFS on 3x3 shuffles', () => {
  const rng = mulberry32(2);
  for (let i = 0; i < 50; i++) {
    const board = P.shuffle(3, 60, rng);
    assert.ok(P.isValidBoard(board), 'shuffle must yield a valid board');
    assert.strictEqual(
      P.isSolvable(board),
      bfsSolvable(board, 3),
      `3x3 shuffle #${i}: parity rule disagrees with BFS`
    );
    assert.ok(P.isSolvable(board), `3x3 shuffle #${i} must be solvable`);
  }
});

check('parity rule itself agrees with BFS on arbitrary 3x3 boards', () => {
  // Random permutations (not shuffles) — half should be solvable.
  const rng = mulberry32(3);
  let solvableCount = 0;
  const trials = 40;
  for (let i = 0; i < trials; i++) {
    const board = P.createBoard(3);
    for (let j = board.length - 1; j > 0; j--) { // Fisher-Yates
      const k = Math.floor(rng() * (j + 1));
      [board[j], board[k]] = [board[k], board[j]];
    }
    assert.strictEqual(P.isSolvable(board), bfsSolvable(board, 3),
      `random 3x3 board #${i}: parity rule disagrees with BFS`);
    if (P.isSolvable(board)) solvableCount++;
  }
  // A uniform random permutation is solvable half the time; sanity-check the split.
  assert.ok(solvableCount > 5 && solvableCount < trials - 5,
    `expected a mix of solvable/unsolvable boards, got ${solvableCount}/${trials}`);
});

check('1000 four-by-four shuffles are all valid, unsolved, and solvable', () => {
  const rng = mulberry32(4);
  for (let i = 0; i < 1000; i++) {
    const board = P.shuffle(4, 200, rng);
    assert.ok(P.isValidBoard(board), `4x4 shuffle #${i} is not a valid board`);
    assert.ok(!P.isSolved(board), `4x4 shuffle #${i} came back already solved`);
    assert.ok(P.isSolvable(board), `4x4 shuffle #${i} is not solvable`);
  }
});

check('every single legal move preserves solvability', () => {
  const rng = mulberry32(5);
  // From solved: any legal walk stays solvable.
  const board = P.createBoard(4);
  let blank = board.indexOf(0);
  for (let i = 0; i < 100; i++) {
    const options = P.neighbors(blank, 4);
    const pick = options[Math.floor(rng() * options.length)];
    board[blank] = board[pick];
    board[pick] = 0;
    blank = pick;
    assert.ok(P.isSolvable(board), `board became unsolvable after a legal move (step ${i})`);
  }
  // From unsolvable: any legal walk stays unsolvable.
  const bad = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0];
  let b = bad.indexOf(0);
  for (let i = 0; i < 100; i++) {
    const options = P.neighbors(b, 4);
    const pick = options[Math.floor(rng() * options.length)];
    bad[b] = bad[pick];
    bad[pick] = 0;
    b = pick;
    assert.strictEqual(P.isSolvable(bad), false,
      `board became solvable after a legal move (step ${i})`);
  }
});

check('neighbors stays inside the grid', () => {
  for (const size of [2, 3, 4]) {
    for (let i = 0; i < size * size; i++) {
      for (const nb of P.neighbors(i, size)) {
        assert.ok(nb >= 0 && nb < size * size, `neighbor ${nb} out of range for index ${i}`);
        const r = Math.floor(i / size), c = i % size;
        const nr = Math.floor(nb / size), nc = nb % size;
        assert.strictEqual(Math.abs(r - nr) + Math.abs(c - nc), 1,
          `neighbor ${nb} of ${i} is not orthogonally adjacent`);
      }
    }
  }
});

check('invalid boards are rejected', () => {
  assert.strictEqual(P.isSolvable([1, 2, 3, 4]), false); // missing tiles
  assert.strictEqual(P.isSolvable([1, 1, 2, 0]), false); // duplicate tile
  assert.strictEqual(P.isSolvable([1, 2, 3, 5]), false); // no blank
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);