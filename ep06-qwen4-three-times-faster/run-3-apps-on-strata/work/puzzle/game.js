'use strict';

(function (root) {
  // Board representation: flat array 0..n-1 where 0 is the blank tile.
  // Solved state is [1, 2, ..., n-1, 0].

  function createBoard(size) {
    const board = [];
    for (let i = 1; i < size * size; i++) board.push(i);
    board.push(0);
    return board;
  }

  function sizeOf(board) {
    return Math.round(Math.sqrt(board.length));
  }

  function isSolved(board) {
    for (let i = 0; i < board.length - 1; i++) {
      if (board[i] !== i + 1) return false;
    }
    return board[board.length - 1] === 0;
  }

  function isValidBoard(board) {
    const n = board.length;
    if (!Array.isArray(board) || board.length === 0) return false;
    const seen = new Set(board);
    return seen.size === n && seen.has(0) &&
      board.every(t => Number.isInteger(t) && t >= 0 && t < n);
  }

  function countInversions(board) {
    const tiles = board.filter(t => t !== 0);
    let inv = 0;
    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        if (tiles[i] > tiles[j]) inv++;
      }
    }
    return inv;
  }

  function isSolvable(board) {
    if (!isValidBoard(board)) return false;
    const size = sizeOf(board);
    const inv = countInversions(board);
    if (size % 2 === 1) {
      return inv % 2 === 0;
    }
    // Even width: solvable iff inversions + blank row from the bottom (1-based) is odd.
    const blankRowFromBottom = size - Math.floor(board.indexOf(0) / size);
    return (inv + blankRowFromBottom) % 2 === 1;
  }

  function neighbors(index, size) {
    const row = Math.floor(index / size);
    const col = index % size;
    const out = [];
    if (row > 0) out.push(index - size);
    if (row < size - 1) out.push(index + size);
    if (col > 0) out.push(index - 1);
    if (col < size - 1) out.push(index + 1);
    return out;
  }

  // Random-walk shuffle from the solved state: every shuffle is solvable by construction.
  function shuffle(size, numMoves, rng) {
    rng = rng || Math.random;
    numMoves = numMoves || 200;
    const n = size * size;
    let board;
    do {
      board = createBoard(size);
      let blank = n - 1;
      let prev = -1;
      for (let m = 0; m < numMoves; m++) {
        const options = neighbors(blank, size).filter(x => x !== prev);
        const pick = options[Math.floor(rng() * options.length)];
        board[blank] = board[pick];
        board[pick] = 0;
        prev = blank;
        blank = pick;
      }
    } while (isSolved(board)); // never hand back an already-solved board
    return board;
  }

  const api = {
    createBoard,
    sizeOf,
    isSolved,
    isValidBoard,
    countInversions,
    isSolvable,
    neighbors,
    shuffle,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SlidingPuzzle = api;
  }

  // ---- Browser UI (skipped under Node) ----
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    initUI(api);
  }

  function initUI(P) {
    const SIZE = 4;
    let board = P.createBoard(SIZE);
    let moves = 0;

    const grid = document.getElementById('grid');
    const movesEl = document.getElementById('moves');
    const shuffleBtn = document.getElementById('shuffle');
    const statusEl = document.getElementById('status');

    function render() {
      grid.innerHTML = '';
      board.forEach((tile, i) => {
        const cell = document.createElement('button');
        cell.className = 'tile' + (tile === 0 ? ' blank' : '');
        cell.textContent = tile === 0 ? '' : tile;
        cell.disabled = tile === 0;
        cell.addEventListener('click', () => tryMove(i));
        grid.appendChild(cell);
      });
      movesEl.textContent = String(moves);
      const solved = P.isSolved(board);
      statusEl.textContent = solved ? 'Solved! 🎉' : '';
      grid.classList.toggle('solved', solved);
    }

    function tryMove(index) {
      if (P.isSolved(board)) return;
      const blank = board.indexOf(0);
      if (!P.neighbors(blank, SIZE).includes(index)) return;
      board[blank] = board[index];
      board[index] = 0;
      moves++;
      render();
    }

    shuffleBtn.addEventListener('click', () => {
      board = P.shuffle(SIZE);
      moves = 0;
      render();
    });

    render();
  }
})(typeof window !== 'undefined' ? window : globalThis);