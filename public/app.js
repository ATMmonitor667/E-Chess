import { Chess } from '/chess.js';

const byId = id => document.getElementById(id);
const boardEl = byId('board');
const status = message => { byId('status').textContent = message; };
const glyph = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const name = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
const side = c => c === 'w' ? 'White' : 'Black';
let queue = [], index = -1, current, position = new Chess(), cursor = 0, selected, highlight, finished = true;

function draw() {
  const focus = document.activeElement?.dataset?.square;
  const orientation = current ? current.fen.split(' ')[1] : 'w';
  const rows = position.board();
  const grid = orientation === 'b' ? [...rows].reverse().map(row => [...row].reverse()) : rows;
  const files = orientation === 'b' ? 'hgfedcba' : 'abcdefgh';
  boardEl.replaceChildren();
  grid.forEach((row, r) => row.forEach((piece, c) => {
    const rank = orientation === 'b' ? r + 1 : 8 - r;
    const square = files[c] + rank;
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'sq ' + ((r + c) % 2 ? 'dark' : 'light');
    cell.dataset.square = square;
    cell.disabled = finished;
    if (highlight?.includes(square)) cell.classList.add('recent');
    if (selected === square) cell.classList.add('chosen');
    cell.setAttribute('aria-label', square + (piece ? ' ' + side(piece.color) + ' ' + name[piece.type] : ' empty'));
    cell.setAttribute('aria-pressed', String(selected === square));
    if (piece) {
      const span = document.createElement('span');
      span.className = 'piece ' + (piece.color === 'w' ? 'white' : '');
      span.setAttribute('aria-hidden', 'true');
      span.textContent = glyph[piece.type];
      cell.append(span);
    }
    for (const [kind, value] of [[c === 0 && 'rank', rank], [r === 7 && 'file', files[c]]]) {
      if (!kind) continue;
      const coord = document.createElement('span');
      coord.className = 'coord ' + kind;
      coord.setAttribute('aria-hidden', 'true');
      coord.textContent = value;
      cell.append(coord);
    }
    cell.addEventListener('click', () => pick(square));
    boardEl.append(cell);
  }));
  if (focus && !finished) boardEl.querySelector('[data-square="' + focus + '"]')?.focus();
  byId('move').disabled = byId('play').disabled = finished;
}

function show(i) {
  index = i;
  current = queue[i];
  position = new Chess(current.fen);
  selected = null;
  highlight = current.lastMove?.match(/.{2}/g)?.slice(0, 2);
  cursor = 0;
  finished = false;
  byId('details').textContent = 'Puzzle ' + (i + 1) + ' of ' + queue.length + ' · Lichess rating ' + current.rating;
  byId('source').href = 'https://lichess.org/training/' + current.id;
  byId('next').disabled = i + 1 >= queue.length;
  byId('move').value = '';
  status(side(position.turn()) + ' to move.');
  draw();
}

function submit(input) {
  if (finished || !input.trim()) return;
  let move;
  try { move = position.move(input.trim()); } catch {
    status('That move isn’t legal in this position.');
    return;
  }
  if (move.lan !== current.solution[cursor] && !position.isCheckmate()) {
    position.undo();
    status('Not the best move. Try another line.');
    return;
  }
  selected = null;
  highlight = [move.from, move.to];
  cursor++;
  if (!position.isCheckmate() && cursor < current.solution.length) {
    const reply = position.move(current.solution[cursor++]);
    highlight = [reply.from, reply.to];
    status('Correct. Opponent played ' + reply.san + '. Find your next move.');
  }
  if (position.isCheckmate() || cursor >= current.solution.length) {
    status('Solved! ' + (index + 1 >= queue.length ? 'Load another session when you’re ready.' : 'Try the next puzzle.'));
    finished = true;
  }
  draw();
  if (finished) (byId('next').disabled ? byId('load') : byId('next')).focus();
}

function pick(square) {
  if (finished) return;
  const piece = position.get(square);
  if (piece?.color === position.turn()) {
    selected = selected === square ? null : square;
    draw();
    return;
  }
  if (!selected) return;
  const promote = position.get(selected)?.type === 'p' && /[18]$/.test(square);
  submit(selected + square + (promote ? byId('promotion').value : ''));
}

byId('filters').addEventListener('submit', async event => {
  event.preventDefault();
  const load = byId('load');
  if (load.disabled) return;
  load.disabled = true;
  status('Loading puzzles from Lichess…');
  try {
    const query = new URLSearchParams({ theme: byId('theme').value, difficulty: byId('difficulty').value });
    const response = await fetch('/api/puzzles?' + query);
    const data = await response.json();
    if (!response.ok) {
      const wait = response.headers.get('Retry-After');
      throw new Error(data.error + (wait ? ' Wait ' + wait + ' seconds.' : ''));
    }
    queue = data.puzzles;
    show(0);
  } catch (error) {
    status(error.message || 'Unable to load puzzles.');
  } finally {
    load.disabled = false;
  }
});
byId('next').addEventListener('click', () => { if (index + 1 < queue.length) show(index + 1); });
byId('move-form').addEventListener('submit', event => {
  event.preventDefault();
  submit(byId('move').value);
  byId('move').value = '';
});
draw();
