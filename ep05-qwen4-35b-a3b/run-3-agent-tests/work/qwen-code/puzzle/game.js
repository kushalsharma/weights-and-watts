/* Sliding-tiles puzzle.
 * Core logic is exported via module.exports so test.js can run it under Node;
 * the browser UI below only wires up when a DOM is present. */
(function () {
  'use strict';

  /** Solved board for a size x size grid: [1, 2, ..., n*n-1, 0] where 0 is the blank. */
  function createSolved(size) {
    var tiles = [];
    for (var i = 1; i < size * size; i++) tiles.push(i);
    tiles.push(0);
    return tiles;
  }

  function isSolved(tiles) {
    for (var i = 0; i < tiles.length - 1; i++) {
      if (tiles[i] !== i + 1) return false;
    }
    return tiles[tiles.length - 1] === 0;
  }

  /** Number of inversions among the non-blank tiles. */
  function countInversions(tiles) {
    var nums = tiles.filter(function (t) { return t !== 0; });
    var inv = 0;
    for (var i = 0; i < nums.length; i++) {
      for (var j = i + 1; j < nums.length; j++) {
        if (nums[i] > nums[j]) inv++;
      }
    }
    return inv;
  }

  /**
   * Solvability rule for the sliding-tiles puzzle:
   *  - odd board width: solvable iff the inversion count is even;
   *  - even board width: solvable iff the blank's row counted from the bottom
   *    (1-indexed) and the inversion count have opposite parity.
   */
  function isSolvable(tiles, size) {
    var inversions = countInversions(tiles);
    if (size % 2 === 1) return inversions % 2 === 0;
    var blank = tiles.indexOf(0);
    var rowFromBottom = size - Math.floor(blank / size);
    return rowFromBottom % 2 === 1
      ? inversions % 2 === 0
      : inversions % 2 === 1;
  }

  /**
   * Random shuffle guaranteed to be solvable: Fisher-Yates, then a swap of two
   * non-blank tiles (which flips solvability without moving the blank) if the
   * permutation came out unsolvable. Never returns the solved board.
   */
  function shuffle(size, rng) {
    var random = rng || Math.random;
    var tiles;
    do {
      tiles = createSolved(size);
      for (var i = tiles.length - 1; i > 0; i--) {
        var j = Math.floor(random() * (i + 1));
        var tmp = tiles[i]; tiles[i] = tiles[j]; tiles[j] = tmp;
      }
      if (!isSolvable(tiles, size)) {
        var a = tiles.findIndex(function (t) { return t !== 0; });
        var b = tiles.findIndex(function (t, idx) { return t !== 0 && idx !== a; });
        var swap = tiles[a]; tiles[a] = tiles[b]; tiles[b] = swap;
      }
    } while (isSolved(tiles));
    return tiles;
  }

  /** True if position `pos` is orthogonally adjacent to the blank. */
  function canMove(tiles, size, pos) {
    var blank = tiles.indexOf(0);
    var br = Math.floor(blank / size), bc = blank % size;
    var pr = Math.floor(pos / size), pc = pos % size;
    return Math.abs(br - pr) + Math.abs(bc - pc) === 1;
  }

  /** Returns a new board with the tile at `pos` slid into the blank, or null. */
  function move(tiles, size, pos) {
    if (!canMove(tiles, size, pos)) return null;
    var next = tiles.slice();
    var blank = next.indexOf(0);
    var tmp = next[blank]; next[blank] = next[pos]; next[pos] = tmp;
    return next;
  }

  var api = {
    createSolved: createSolved,
    isSolved: isSolved,
    countInversions: countInversions,
    isSolvable: isSolvable,
    shuffle: shuffle,
    canMove: canMove,
    move: move
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return; // Node: stop here, no DOM wiring.
  }

  // ---------- browser UI ----------
  if (typeof document === 'undefined') return;

  var size = 4;
  var tiles = [];
  var moves = 0;

  var boardEl = document.getElementById('board');
  var movesEl = document.getElementById('moves');
  var messageEl = document.getElementById('message');
  var sizeEl = document.getElementById('size');
  var shuffleBtn = document.getElementById('shuffle');
  var resetBtn = document.getElementById('reset');

  function render() {
    boardEl.style.setProperty('--size', size);
    boardEl.textContent = '';
    tiles.forEach(function (tile, i) {
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = tile === 0 ? 'tile blank' : 'tile';
      cell.textContent = tile === 0 ? '' : String(tile);
      cell.disabled = tile === 0;
      cell.addEventListener('click', function () { tryMove(i); });
      boardEl.appendChild(cell);
    });
    movesEl.textContent = String(moves);
  }

  function tryMove(pos) {
    var next = move(tiles, size, pos);
    if (!next) return;
    tiles = next;
    moves += 1;
    render();
    if (isSolved(tiles)) {
      messageEl.textContent = 'Solved in ' + moves + (moves === 1 ? ' move!' : ' moves!');
    }
  }

  function newGame(nextSize) {
    if (nextSize) size = nextSize;
    tiles = shuffle(size);
    moves = 0;
    messageEl.textContent = '';
    render();
  }

  shuffleBtn.addEventListener('click', function () { newGame(); });
  resetBtn.addEventListener('click', function () {
    tiles = createSolved(size);
    moves = 0;
    messageEl.textContent = '';
    render();
  });
  sizeEl.addEventListener('change', function () { newGame(Number(sizeEl.value)); });

  newGame(4);
})();