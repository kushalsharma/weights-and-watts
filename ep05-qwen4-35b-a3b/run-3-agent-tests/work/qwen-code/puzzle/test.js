'use strict';

/* Node test for the sliding-tiles puzzle. No libraries — only built-ins.
 * Run with: node test.js */

const assert = require('assert');
const {
  createSolved,
  isSolved,
  isSolvable,
  countInversions,
  shuffle,
  canMove,
  move
} = require('./game.js');

let failures = 0;

function test(name, fn) {
  try {
    fn();
    console.log('  ok   ' + name);
  } catch (err) {
    failures++;
    console.error('  FAIL ' + name);
    console.error('       ' + (err && err.message ? err.message : err));
  }
}

/** Deterministic PRNG (mulberry32) so failures are reproducible. */
function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plain Fisher-Yates permutation, solvability ignored (for cross-checks). */
function randomPermutation(size, rng) {
  const tiles = createSolved(size);
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles;
}

/** Brute-force the set of boards reachable from the solved state (BFS). */
function bfsReachable(size) {
  const start = createSolved(size).join('');
  const seen = new Set([start]);
  const queue = [start];
  const deltas = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let head = 0; head < queue.length; head++) {
    const tiles = queue[head].split('').map(Number);
    const blank = tiles.indexOf(0);
    const r = Math.floor(blank / size), c = blank % size;
    for (const [dr, dc] of deltas) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const np = nr * size + nc;
      const next = tiles.slice();
      [next[blank], next[np]] = [next[np], next[blank]];
      const key = next.join('');
      if (!seen.has(key)) {
        seen.add(key);
        queue.push(key);
      }
    }
  }
  return seen;
}

console.log('sliding-tiles puzzle tests');

test('solved boards are solvable and detected as solved', () => {
  for (const size of [3, 4, 5]) {
    const solved = createSolved(size);
    assert.ok(isSolved(solved), 'solved ' + size + 'x' + size + ' not detected');
    assert.ok(isSolvable(solved, size), 'solved ' + size + 'x' + size + ' reported unsolvable');
  }
});

test('every shuffle is a valid, solvable, non-solved board (1000 per size)', () => {
  const expected = (size) => Array.from({ length: size * size }, (_, k) => k);
  for (const size of [3, 4, 5]) {
    for (let i = 0; i < 1000; i++) {
      const tiles = shuffle(size);
      assert.strictEqual(tiles.length, size * size, 'wrong board length');
      assert.deepStrictEqual(
        [...tiles].sort((a, b) => a - b),
        expected(size),
        'board is not a permutation of 0..' + (size * size - 1)
      );
      assert.ok(
        isSolvable(tiles, size),
        'unsolvable shuffle #' + i + ' at size ' + size + ': ' + tiles.join(',')
      );
      assert.ok(!isSolved(tiles), 'shuffle produced the solved board');
    }
  }
});

test('shuffle is deterministic for a seeded rng and still solvable', () => {
  const a = shuffle(4, mulberry32(42));
  const b = shuffle(4, mulberry32(42));
  assert.deepStrictEqual(a, b, 'same seed produced different boards');
  assert.ok(isSolvable(a, 4), 'seeded shuffle is unsolvable');
});

test('swapping two non-blank tiles flips solvability', () => {
  const rng = mulberry32(7);
  for (const size of [3, 4, 5]) {
    for (let i = 0; i < 200; i++) {
      const tiles = shuffle(size, rng);
      assert.ok(isSolvable(tiles, size), 'precondition: shuffle should be solvable');
      const flipped = tiles.slice();
      const a = flipped.findIndex((t) => t !== 0);
      const b = flipped.findIndex((t, idx) => t !== 0 && idx !== a);
      [flipped[a], flipped[b]] = [flipped[b], flipped[a]];
      assert.ok(
        !isSolvable(flipped, size),
        'board flipped by one transposition still reported solvable'
      );
      assert.notStrictEqual(
        countInversions(flipped) % 2,
        countInversions(tiles) % 2,
        'transposition did not flip inversion parity'
      );
    }
  }
});

test('isSolvable agrees with brute-force BFS reachability on 3x3', () => {
  const reachable = bfsReachable(3);
  // Exactly half of the 9! = 362880 permutations are reachable.
  assert.strictEqual(reachable.size, 181440, 'unexpected reachable-state count');

  // Every shuffle must be in the reachable set.
  for (let i = 0; i < 300; i++) {
    assert.ok(
      reachable.has(shuffle(3).join('')),
      'shuffle not reachable from the solved state'
    );
  }

  // The rule must also match BFS on arbitrary (possibly unsolvable) permutations.
  const rng = mulberry32(1234);
  for (let i = 0; i < 500; i++) {
    const tiles = randomPermutation(3, rng);
    assert.strictEqual(
      isSolvable(tiles, 3),
      reachable.has(tiles.join('')),
      'rule/BFS disagreement on ' + tiles.join(',')
    );
  }
});

test('move logic only allows orthogonal slides and preserves tiles', () => {
  const size = 3;
  const solved = createSolved(size); // blank at index 8 (bottom-right)
  assert.ok(canMove(solved, size, 7), 'left of blank should be movable');
  assert.ok(canMove(solved, size, 5), 'above blank should be movable');
  assert.ok(!canMove(solved, size, 0), 'diagonal/far cell should not be movable');
  assert.strictEqual(move(solved, size, 0), null, 'move() must reject non-adjacent slides');

  const next = move(solved, size, 7);
  assert.ok(next, 'valid move returned null');
  assert.deepStrictEqual(next, [1, 2, 3, 4, 5, 6, 7, 0, 8]);
  assert.deepStrictEqual(
    [...next].sort((a, b) => a - b),
    [...solved].sort((a, b) => a - b),
    'move changed the tile multiset'
  );
});

if (failures > 0) {
  console.error('\n' + failures + ' test(s) failed');
  process.exit(1);
} else {
  console.log('\nAll tests passed.');
}