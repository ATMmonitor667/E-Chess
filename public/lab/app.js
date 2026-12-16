import {
  createEngine, makePiece, typeOf, colorOf, capturedPowers, square, fileOf, rankOf, squareName, from, to, promotionOf, isSwitch,
  PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, CANNON, NIGHTRIDER, TIDE_PERIOD, MATE,
} from './engine.js';
import { puzzles, puzzlePosition } from './puzzles.js';

const byId = id => document.getElementById(id);
const engine = createEngine(); // always holds the position on screen
const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king', 'cannon', 'nightrider'];
const SIDES = ['White', 'Black'];
const LEVELS = {
  casual: { depth: 2, ms: 300, noise: 90 }, club: { depth: 4, ms: 700, noise: 30 },
  sharp: { depth: 20, ms: 1500 }, ruthless: { depth: 20, ms: 4000 },
};
const RULE_ORDER = ['shuffle', 'swap', 'pieces', 'inherit', 'tide'];
const NEARLY_MATE = MATE - 1000;
const STORE = 'e-chess:lab:riptide'; // kept apart from Train so Lab results never mix with standard practice

let stored = {};
try { stored = JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { /* storage is optional */ }
const settings = { rules: Object.fromEntries(RULE_ORDER.map(rule => [rule, true])), opponent: 'club', color: 0, dots: 'shown', ...stored.settings };
const solved = stored.solved ?? {}; // puzzle index -> 'clean' or 'helped'

let mode = 'play', game = null, puzzle = null, puzzleIndex = stored.puzzleIndex ?? 0;
let selected = null, targets = [], switching = false, peeking = false, flipped = false;
let viewing = null, busy = false, result = null, highlight = [], hinted = [];
let best = null, hintLevel = 0; // engine's view of the current position, gathered while you think

function persist() {
  const saved = game && { start: game.start, moves: game.moves, reviews: game.reviews, color: game.color, opponent: game.opponent };
  try { localStorage.setItem(STORE, JSON.stringify({ settings, solved, puzzleIndex, game: saved })); } catch { /* storage is optional */ }
}

// --- Engine jobs: one at a time in a worker. A job is dropped once cancelJobs() runs or wanted() turns false. ---
const worker = new Worker('/lab/worker.js', { type: 'module' });
let jobs = [], running = null, session = 0, jobId = 0;
worker.onerror = () => { byId('status').textContent = 'The engine could not start. Reload the page.'; };
worker.onmessage = ({ data }) => {
  const job = running;
  running = null;
  if (job?.id === data.id && isWanted(job)) job.done(data.result);
  nextJob();
};
const isWanted = job => job.session === session && job.wanted();
function nextJob() {
  jobs = jobs.filter(isWanted);
  if (running || !jobs.length) return;
  running = jobs.shift();
  const { id, job, position, options } = running;
  worker.postMessage({ id, job, position, options });
}
function ask(job, options, done, { position = engine.save(), wanted = () => true } = {}) {
  jobs.push({ id: ++jobId, job, position, options, done, wanted, session });
  nextJob();
}
function cancelJobs() {
  session++;
  jobs = [];
  best = null;
  hintLevel = 0;
  busy = false;
}

// --- Board drawing ---
const describe = piece => {
  const powers = capturedPowers(piece).map(type => NAMES[type]);
  return NAMES[typeOf(piece)] + (powers.length ? ', also moves as a ' + powers.join(' and ') : '');
};
function pieceSvg(piece) {
  const powers = capturedPowers(piece), r = powers.length > 2 ? 7.5 : 10, near = r < 10 ? 8 : 11, far = 45 - near;
  const corners = [[far, far], [near, far], [far, near], [near, near]];
  return '<svg viewBox="0 0 45 45" aria-hidden="true"><use href="#piece-' + typeOf(piece) + '" class="' + (colorOf(piece) ? 'black' : 'white') + '-man"/>' +
    powers.map((type, i) => {
      const [x, y] = corners[i], size = r * 1.5;
      return `<circle class="badge" cx="${x}" cy="${y}" r="${r}"/><use href="#piece-${type}" class="badge-icon" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}"/>`;
    }).join('') + '</svg>';
}
const column = sq => flipped ? engine.width - 1 - fileOf(sq) : fileOf(sq);
const row = sq => flipped ? rankOf(sq) : 7 - rankOf(sq);
const place = (element, sq) => { element.style.transform = `translate(${column(sq) * 100}%,${row(sq) * 100}%)`; };
let men = new Map(), framed = '';

function drawFrame() {
  const files = engine.width, key = files + String(flipped);
  if (framed === key) return;
  framed = key;
  byId('board').style.setProperty('--files', files);
  byId('squares').replaceChildren(...Array.from({ length: files * 8 }, (_, i) => {
    const x = i % files, y = i / files | 0, file = flipped ? files - 1 - x : x, rank = flipped ? y : 7 - y;
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.tabIndex = i ? -1 : 0;
    cell.dataset.sq = square(file, rank);
    cell.dataset.base = 'sq ' + ((file + rank) % 2 ? 'light' : 'dark');
    cell.innerHTML = (x ? '' : `<span class="coord rank" aria-hidden="true">${rank + 1}</span>`) +
      (y < 7 ? '' : `<span class="coord file" aria-hidden="true">${String.fromCharCode(97 + file)}</span>`);
    return cell;
  }));
}
function drawMen() {
  men = new Map();
  for (const sq of engine.squares) {
    const piece = engine.at(sq);
    if (!piece) continue;
    const element = document.createElement('div');
    element.className = 'man';
    element.dataset.piece = piece;
    element.innerHTML = pieceSvg(piece);
    place(element, sq);
    men.set(sq, element);
  }
  byId('pieces').replaceChildren(...men.values());
}
const afterTide = (sq, tide) => tide && rankOf(sq) === tide[0] ? square((fileOf(sq) + tide[1] + engine.width) % engine.width, tide[0]) : sq;
// Moves the sprites to match a move the engine has just made, then slides the tide rank.
function animate(move) {
  const f = from(move), t = to(move), mover = men.get(f), other = men.get(t), tide = engine.tideAfter(engine.ply);
  men.delete(f);
  men.delete(t);
  if (isSwitch(move)) { men.set(f, other); place(other, f); } else other?.remove();
  men.set(t, mover);
  place(mover, t);
  const board = men = new Map([...men].map(([sq, element]) => [afterTide(sq, tide), element]));
  const settle = () => {
    if (board !== men) return;
    for (const [sq, element] of board) {
      const piece = engine.at(sq);
      const wraps = tide && rankOf(sq) === tide[0] && fileOf(sq) === (tide[1] > 0 ? 0 : engine.width - 1);
      element.classList.toggle('still', Boolean(wraps));
      place(element, sq);
      if (piece && element.dataset.piece !== String(piece)) {
        element.dataset.piece = piece;
        element.innerHTML = pieceSvg(piece);
      }
    }
  };
  if (tide) setTimeout(settle, 260); else settle();
}

const yourTurn = () => !busy && !result && viewing === null && !peeking &&
  (mode === 'puzzles' || game.opponent === 'friend' || engine.side === game.color);
const nextTide = () => {
  const moves = TIDE_PERIOD - engine.ply % TIDE_PERIOD;
  return { moves, tide: engine.tideAfter(engine.ply + moves) };
};
function drawTide() {
  const { moves, tide } = nextTide();
  byId('tide').hidden = byId('clock').hidden = byId('show-tide').hidden = !tide;
  if (!tide) return;
  const [rank, direction] = tide, band = byId('tide');
  band.style.top = (flipped ? rank : 7 - rank) * 12.5 + '%';
  band.className = (direction > 0 === !flipped ? '' : 'left ') + (moves === 1 ? 'due' : '');
  band.innerHTML = '<svg viewBox="0 0 40 30"><path d="M4 5l10 10L4 25M18 5l10 10-10 10"/></svg>'.repeat(2);
  byId('pips').innerHTML = Array.from({ length: TIDE_PERIOD }, (_, i) => `<i class="${i < moves ? 'left' : ''}"></i>`).join('');
  const edge = direction > 0 ? String.fromCharCode(96 + engine.width) : 'a';
  byId('tide-text').textContent = `Rank ${rank + 1} slides toward the ${edge}-file ` +
    (moves === 1 ? 'right after this move' : `in ${moves} moves, counting both sides`);
}
function statusText() {
  if (mode === 'puzzles') {
    if (puzzle.state) return puzzle.state;
    return busy ? 'Checking your move' : SIDES[puzzle.color] + ' to mate in ' + puzzle.mateIn;
  }
  if (viewing !== null) return 'Looking back';
  if (result) return result;
  if (busy) return 'Opponent is thinking';
  return (game.opponent === 'friend' ? SIDES[engine.side] + ' to move' : 'Your move') + (engine.inCheck(engine.side) ? ', in check' : '');
}
function draw() {
  drawFrame();
  const checked = engine.inCheck(engine.side) ? engine.kingOf(engine.side) : null, hits = new Set(targets.map(to));
  for (const cell of byId('squares').children) {
    const sq = Number(cell.dataset.sq), piece = engine.at(sq), hit = hits.has(sq) && (settings.dots === 'shown' || switching);
    cell.className = [cell.dataset.base, highlight.includes(sq) && 'recent', sq === selected && 'chosen', sq === checked && 'check',
      hinted.includes(sq) && 'hinted', hit && (piece ? 'capture' : 'dot')].filter(Boolean).join(' ');
    cell.setAttribute('aria-label', squareName(sq) + (piece ? ' ' + SIDES[colorOf(piece)] + ' ' + describe(piece) : ' empty'));
    cell.setAttribute('aria-pressed', String(sq === selected));
  }
  drawTide();
  byId('status').textContent = statusText();
  const used = engine.switched[engine.side];
  byId('switch').hidden = !engine.rules.swap;
  byId('switch').disabled = !yourTurn() || Boolean(used);
  byId('switch').textContent = used && yourTurn() ? 'Switch used' : 'King switch';
  byId('switch').setAttribute('aria-pressed', String(switching));
  byId('show-tide').setAttribute('aria-pressed', String(peeking));
  byId('hint').disabled = byId('move').disabled = !yourTurn();
  byId('undo').disabled = !game?.moves.length;
  const piece = selected === null ? 0 : engine.at(selected);
  byId('piece-info').textContent = peeking ? 'This is the board after the next tide if nothing else moved. Press Show tide again to return.'
    : switching ? 'Choose one of your pieces to trade places with your king. You can do this once per game, even in check.'
      : piece ? SIDES[colorOf(piece)] + ' ' + describe(piece) + '.' : '';
}
function say(title, body = '', bad = false) {
  const heading = document.createElement('b');
  heading.textContent = title;
  byId('review').className = bad ? 'bad' : '';
  byId('review').replaceChildren(heading, body);
}
function drawMoves() {
  byId('moves').replaceChildren(...(game?.sans ?? []).flatMap((san, i) => {
    const button = document.createElement('button'), loss = game.reviews[i]?.loss ?? 0;
    button.dataset.move = i;
    button.textContent = san;
    button.setAttribute('aria-pressed', String(i === viewing));
    if (loss >= 1) {
      const mark = document.createElement('small');
      mark.textContent = loss >= 99 ? 'mate' : '−' + loss.toFixed(1);
      button.append(mark);
    }
    if (i % 2) return [button];
    const number = document.createElement('span');
    number.textContent = i / 2 + 1 + '.';
    return [number, button];
  }));
  if (viewing === null) byId('moves').scrollTop = byId('moves').scrollHeight;
}

// --- Choosing a move ---
function clearChoice() {
  selected = null;
  targets = [];
  switching = false;
  hinted = [];
  byId('promotion').hidden = true;
}
function redraw() { clearChoice(); drawMen(); draw(); }
function pick(sq) {
  if (peeking) { togglePeek(); return; }
  if (!yourTurn()) return;
  const choices = targets.filter(move => to(move) === sq), piece = engine.at(sq);
  if (choices.length > 1) { choosePromotion(choices); return; }
  if (choices.length) { play(choices[0]); return; }
  const wasSelected = selected === sq;
  clearChoice();
  if (piece && !wasSelected) {
    selected = sq;
    if (colorOf(piece) === engine.side) targets = engine.legalMoves().filter(move => from(move) === sq && !isSwitch(move));
  }
  draw();
}
function choosePromotion(choices) {
  const panel = byId('promotion');
  panel.hidden = false;
  panel.replaceChildren(...choices.map(move => {
    const type = promotionOf(move) === 1 ? QUEEN : engine.rules.pieces ? NIGHTRIDER : KNIGHT, button = document.createElement('button');
    button.setAttribute('aria-label', 'Promote to ' + NAMES[type]);
    button.innerHTML = pieceSvg(makePiece(type, engine.side));
    button.addEventListener('click', event => { event.stopPropagation(); play(move); });
    return button;
  }));
  panel.onclick = redraw;
  panel.firstChild.focus();
}
function play(move) {
  clearChoice();
  if (mode === 'puzzles') playPuzzle(move); else playGame(move);
}
function makeMove(move) {
  const san = engine.san(move), tide = engine.tideAfter(engine.ply + 1);
  engine.make(move);
  highlight = [from(move), to(move)].map(sq => afterTide(sq, tide));
  animate(move);
  return san;
}
function togglePeek() {
  if (!peeking && viewing !== null) return;
  peeking = !peeking;
  clearChoice();
  if (peeking) {
    const now = engine.save(), { tide: [rank, direction] } = nextTide(), shifted = [...now.board], { width } = now;
    for (let file = 0; file < width; file++) shifted[rank * width + (file + direction + width) % width] = now.board[rank * width + file];
    engine.load({ ...now, board: shifted });
    drawMen();
    engine.load(now);
  } else drawMen();
  draw();
}

// --- Playing a game ---
function newGame(saved = null) {
  cancelJobs();
  Object.assign(game = saved ?? { start: engine.deal(settings.rules), moves: [], reviews: {}, color: settings.color, opponent: settings.opponent },
    { sans: [], keys: [] });
  mode = 'play';
  viewing = null;
  peeking = false;
  highlight = [];
  engine.load(game.start);
  game.keys.push(engine.key());
  for (const move of game.moves) {
    game.sans.push(engine.san(move));
    engine.make(move);
    game.keys.push(engine.key());
  }
  flipped = game.opponent !== 'friend' && game.color === 1;
  result = findResult();
  showMode();
  redraw();
  drawMoves();
  if (!game.moves.length) say('New game', game.start.rules.tide ? 'Watch the marked rank. It slides after every seventh move, counting both sides.' : 'Each of your moves is reviewed here.');
  continueGame();
  persist();
}
function findResult() {
  if (!engine.hasLegalMove()) {
    if (!engine.inCheck(engine.side)) return 'Stalemate, a draw';
    return game.opponent === 'friend' ? SIDES[engine.side ^ 1] + ' wins by checkmate' : 'Checkmate. You ' + (engine.side === game.color ? 'lost' : 'won');
  }
  if (engine.quiet >= 100) return 'Draw: 50 moves without a capture or pawn move';
  return game.keys.filter(key => key === game.keys.at(-1)).length > 2 ? 'Draw by repetition' : null;
}
function addMove(move) {
  game.sans.push(makeMove(move));
  game.moves.push(move);
  game.keys.push(engine.key());
  result = findResult();
}
function continueGame() {
  if (result || game.opponent === 'friend') return;
  if (engine.side !== game.color) {
    busy = true;
    draw();
    ask('search', LEVELS[game.opponent], ({ move }) => {
      busy = false;
      if (viewing !== null) goLive();
      addMove(move);
      draw();
      drawMoves();
      persist();
      continueGame();
    });
    return;
  }
  const turn = game.moves.length;
  ask('search', { depth: 20, ms: 1300 }, found => {
    best = found;
    if (hintLevel) hint();
  }, { wanted: () => game.moves.length === turn });
}
function playGame(move) {
  const index = game.moves.length, known = game.opponent === 'friend' ? null : best;
  best = null;
  hintLevel = 0;
  addMove(move);
  const after = engine.save();
  draw();
  drawMoves();
  persist();
  continueGame(); // queues the reply ahead of the review, so the game never waits for feedback
  if (!known) return;
  if (known.move === move) review(index, { loss: 0, title: 'Best move', body: 'Expected line: ' + known.line.join(' ') });
  else if (result) judge(index, known, null);
  else ask('search', { depth: Math.max(2, known.depth - 1), ms: 1500 }, found => judge(index, known, found),
    { position: after, wanted: () => game.moves[index] === move });
}
// Compares the move played with the engine's choice, at matching depth.
function judge(index, known, found) {
  const score = found ? -found.score : engine.inCheck(engine.side) ? MATE : 0, loss = (known.score - score) / 100;
  const stronger = `Stronger was ${known.line[0]}. Expected line: ${known.line.join(' ')}`;
  if (known.score > NEARLY_MATE && score < NEARLY_MATE) review(index, { loss: 99, title: 'You had a forced mate', body: 'It starts ' + known.line.join(' ') });
  else if (score < -NEARLY_MATE && known.score > -NEARLY_MATE) review(index, { loss: 99, title: 'This allows a forced mate', body: `They can play ${found.line.join(' ')}. ${stronger}` });
  else if (loss < 0.4 || score > NEARLY_MATE || known.score < -NEARLY_MATE) review(index, { loss: 0, title: 'A sound move', body: 'The engine’s first choice was ' + known.line[0] + '.' });
  else review(index, { loss, title: `That cost about ${loss.toFixed(1)} pawns`, body: stronger });
}
function review(index, note) {
  game.reviews[index] = note;
  if (viewing === null) showReview(index);
  drawMoves();
  persist();
}
function showReview(index) {
  const note = game.reviews[index];
  say(game.sans[index] + ': ' + note.title, note.body, note.loss >= 1);
}
function rewind(count) {
  engine.load(game.start);
  for (const move of game.moves.slice(0, count)) engine.make(move);
}
function lookBack(index) {
  peeking = false;
  viewing = index;
  rewind(index);
  highlight = [from(game.moves[index]), to(game.moves[index])];
  redraw();
  drawMoves();
  byId('live').hidden = false;
  const note = game.reviews[index];
  say('Before ' + game.sans[index], note ? note.title + '. ' + note.body : 'The marked squares show the move that was played.', note?.loss >= 1);
}
function goLive() {
  viewing = null;
  byId('live').hidden = true;
  rewind(game.moves.length);
  highlight = [];
  redraw();
  drawMoves();
}
function undo() {
  const solo = game.opponent !== 'friend', opening = solo ? game.color : 0; // as Black, keep the engine's first move
  let count = solo && engine.side === game.color && viewing === null ? 2 : 1;
  if (viewing !== null && solo) count = game.moves.length % 2 === game.color ? 2 : 1;
  count = Math.min(count, game.moves.length - opening);
  if (count < 1) return;
  cancelJobs();
  peeking = false;
  for (; count; count--) {
    game.moves.pop();
    game.sans.pop();
    game.keys.pop();
    delete game.reviews[game.moves.length];
  }
  goLive();
  result = findResult();
  say('Move taken back', 'Look for something better.');
  draw();
  persist();
  continueGame();
}
function hint() {
  const show = (squares, body) => { hinted = squares; draw(); say('Hint', body); };
  if (mode === 'puzzles') {
    puzzle.helped = true;
    const point = move => show([from(move)], isSwitch(move) ? 'Use the king switch.' : 'Start with the marked piece.');
    if (!puzzle.step) point(puzzle.solution); else ask('solve', { mateIn: puzzle.mateIn }, found => point(found.move));
    return;
  }
  hintLevel = Math.max(1, hintLevel);
  if (!best) { say('Hint', 'Looking…'); return; }
  const { move, line } = best;
  if (hintLevel === 1) show([from(move)], isSwitch(move) ? 'Think about the king switch. Press Hint again for the move.' : 'The marked piece has the strongest move. Press Hint again to see it.');
  else show([from(move), to(move)], 'The engine would play ' + line[0] + '.');
  hintLevel = 2;
}

// --- Puzzles ---
function showPuzzle(index) {
  cancelJobs();
  mode = 'puzzles';
  result = viewing = null;
  peeking = false;
  highlight = [];
  puzzleIndex = (index + puzzles.length) % puzzles.length;
  const { mateIn, move, needs, side } = puzzles[puzzleIndex];
  puzzle = { mateIn, solution: move, needs, color: side, step: 0, helped: false, state: '' };
  engine.load(puzzlePosition(puzzles[puzzleIndex]));
  flipped = side === 1;
  showMode();
  redraw();
  drawPuzzleList();
  say('Puzzle ' + (puzzleIndex + 1), 'Only one first move forces mate. The defender resists as long as possible.');
  persist();
}
function finishPuzzle(state) {
  busy = false;
  result = puzzle.state = state;
  draw();
}
function playPuzzle(move) {
  const before = engine.save(), shown = highlight, current = puzzle, { mateIn } = puzzle;
  busy = true;
  const san = makeMove(move);
  draw();
  ask('attempt', { move, mateIn }, ({ solved: works, over, reply, replySan }) => {
    if (works && over) {
      if (solved[puzzleIndex] !== 'clean') solved[puzzleIndex] = puzzle.helped ? 'helped' : 'clean';
      const reasons = { tide: 'the tide', switch: 'the king switch', inherit: 'a captured power' };
      say('Checkmate', puzzle.needs.length ? 'This mate only works because of ' + puzzle.needs.map(rule => reasons[rule]).join(' and ') + '.' : 'No special rule was needed, just calculation.');
      finishPuzzle('Solved');
      drawPuzzleList();
      persist();
      return;
    }
    setTimeout(() => {
      if (current !== puzzle || puzzle.state) return;
      busy = false;
      if (works) {
        puzzle.mateIn--;
        puzzle.step++;
        makeMove(reply);
        draw();
      } else {
        engine.load(before);
        highlight = shown;
        redraw();
      }
    }, works ? 450 : 1100);
    if (works) { say('Right: ' + san, `The defender tries ${replySan}. Now mate in ${mateIn - 1}.`); return; }
    puzzle.helped = true;
    say('Not this one: ' + san, over ? 'That is stalemate, so it is only a draw.' : replySan + ' escapes the mate. Look again.', true);
  }, { position: before });
}
function showSolution() {
  if (puzzle.state) return;
  cancelJobs();
  clearChoice();
  puzzle.helped = true;
  puzzle.state = 'Solution';
  busy = true;
  const current = puzzle, shown = [], later = step => setTimeout(() => { if (current === puzzle) step(); }, 900);
  const step = () => ask('solve', { mateIn: puzzle.mateIn }, found => {
    const before = engine.save(), move = puzzle.step ? found.move : puzzle.solution;
    const add = next => { shown.push(makeMove(next)); say('Solution', shown.join(' ')); draw(); };
    add(move);
    if (!engine.hasLegalMove()) { finishPuzzle('Solution'); return; }
    ask('attempt', { move, mateIn: puzzle.mateIn }, ({ reply }) => later(() => {
      add(reply);
      puzzle.mateIn--;
      puzzle.step++;
      later(step);
    }), { position: before });
  });
  draw();
  step();
}
function drawPuzzleList() {
  byId('puzzle-list').innerHTML = [1, 2, 3].map(mateIn => `<h3>Mate in ${mateIn}</h3><div class="numbers">` + puzzles.map((entry, i) => {
    if (entry.mateIn !== mateIn) return '';
    const note = { clean: ', solved', helped: ', solved with help' }[solved[i]] ?? '';
    return `<button data-puzzle="${i}" class="${solved[i] ?? ''}" ${i === puzzleIndex ? 'aria-current="true"' : ''} aria-label="Puzzle ${i + 1}${note}">${i + 1}</button>`;
  }).join('') + '</div>').join('');
}
function showMode() {
  const playing = mode === 'play';
  byId('mode-play').setAttribute('aria-pressed', String(playing));
  byId('mode-puzzles').setAttribute('aria-pressed', String(!playing));
  byId('play-actions').hidden = byId('moves').hidden = !playing;
  byId('puzzle-actions').hidden = byId('puzzle-list').hidden = playing;
  byId('live').hidden = true;
}

// --- Rules and setup ---
// A diagram cell is a piece code, 0 for empty, or [piece, 'dot' | 'marked'].
function diagram(files, cells, caption, className = '') {
  return `<figure class="${className}"><div class="mini" style="grid-template-columns:repeat(${files},1fr)">` + cells.map((cell, i) => {
    const [piece, mark] = [cell].flat(), shade = (i % files + (i / files | 0)) % 2 ? 'shade' : '';
    return `<span class="${shade} ${mark ?? ''}">${piece ? pieceSvg(piece) : ''}</span>`;
  }).join('') + `</div><figcaption>${caption}</figcaption></figure>`;
}
const white = type => makePiece(type, 0), black = type => makePiece(type, 1), dot = [0, 'dot'];
const RULES = {
  shuffle: ['Shuffled armies', 'Both back ranks are dealt in the same random order, bishops on opposite colours. Deals are checked so that the first capture never wins a pawn for free. Opening memory does not help.',
    diagram(10, [ROOK, NIGHTRIDER, KING, BISHOP, KNIGHT, QUEEN, CANNON, ROOK, BISHOP, KNIGHT].map(white), 'One possible back rank', 'wide')],
  swap: ['King switch', 'Once per game, instead of moving, your king trades places with any of your pieces, even while in check. A pawn cannot be sent to the first or last rank. Check this escape before you trust a mating attack.',
    diagram(5, [0, white(PAWN), 0, 0, white(ROOK), 0, 0, 0, 0, 0, [white(KING), 'marked'], 0, 0, 0, 0], 'Before') +
    diagram(5, [0, white(PAWN), 0, 0, [white(KING), 'marked'], 0, 0, 0, 0, 0, white(ROOK), 0, 0, 0, 0], 'After switching with the rook')],
  pieces: ['Two new pieces', 'The board grows to 10 by 8. The cannon moves like a rook but captures only by jumping exactly one piece. The nightrider repeats a knight’s jump in a straight line until blocked. Pawns promote to a queen or a nightrider.',
    diagram(5, [white(CANNON), dot, white(PAWN), 0, [black(ROOK), 'marked']], 'The cannon jumps the pawn to take the rook') +
    diagram(5, [0, 0, [black(ROOK), 'marked'], 0, 0, 0, 0, 0, 0, 0, 0, dot, 0, 0, [black(PAWN), 'marked'], 0, 0, dot, 0, 0, white(NIGHTRIDER), 0, 0, 0, 0], 'Nightrider: two of its lines')],
  inherit: ['Captured powers', 'A piece keeps the movement of everything it captures. Recapture it and you take the whole collection. Pawns gain powers too, kings never do, and a plain pawn has none to give. Gold badges show what a piece has collected.',
    diagram(3, [white(ROOK), 0, [black(KNIGHT), 'marked']], 'The rook takes a knight') + diagram(3, [0, 0, makePiece(ROOK, 0, 1)], 'It now moves as both')],
  tide: ['The tide', 'After every seventh move, counting both sides, one rank slides a square sideways and wraps around the edge. The order is fixed: rank 4 toward the last file, 5 toward the a-file, 3 toward the last file, 6 toward the a-file, then repeat. Legality is judged after the slide, so the tide can give check or mate, and you cannot make a move that leaves your king in check once it has moved.',
    diagram(5, [white(ROOK), 0, black(BISHOP), 0, white(KNIGHT)], 'Before') + diagram(5, [white(KNIGHT), white(ROOK), 0, black(BISHOP), 0], 'After sliding right')],
};
function drawSetup() {
  const on = RULE_ORDER.filter(rule => settings.rules[rule]).length;
  const staged = RULE_ORDER.every((rule, i) => Boolean(settings.rules[rule]) === i < on);
  RULE_ORDER.forEach(rule => { byId('rule-' + rule).checked = Boolean(settings.rules[rule]); });
  [...byId('stages').children].forEach((button, i) => button.setAttribute('aria-pressed', String(staged && on === i + 1)));
  for (const id of ['opponent', 'color', 'dots']) byId(id).value = settings[id];
}
byId('stages').innerHTML = RULE_ORDER.map((_, i) => `<button type="button" data-stage="${i + 1}">Stage ${i + 1}</button>`).join('');
byId('rule-list').innerHTML = RULE_ORDER.map(rule => {
  const [title, text, diagrams] = RULES[rule];
  return `<div class="rule"><div><label><input type="checkbox" id="rule-${rule}">${title}</label><p>${text}</p></div><div class="diagrams">${diagrams}</div></div>`;
}).join('');

// --- Events ---
const board = byId('board');
let drag = null;
const squareAt = event => {
  const box = board.getBoundingClientRect();
  const x = Math.floor((event.clientX - box.left) / box.width * engine.width), y = Math.floor((event.clientY - box.top) / box.height * 8);
  if (x < 0 || y < 0 || x >= engine.width || y > 7) return null;
  return square(flipped ? engine.width - 1 - x : x, flipped ? y : 7 - y);
};
board.addEventListener('pointerdown', event => {
  if (event.button || !byId('promotion').hidden) return;
  event.preventDefault();
  const sq = squareAt(event);
  pick(sq);
  if (selected !== sq || !targets.length) return;
  drag = { sq, man: men.get(sq), x: event.clientX, y: event.clientY, moved: false };
  board.setPointerCapture(event.pointerId);
});
board.addEventListener('pointermove', event => {
  if (!drag || (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7)) return;
  drag.moved = true;
  drag.man.classList.add('held');
  const box = board.getBoundingClientRect();
  drag.man.style.transform = `translate(${event.clientX - box.left - box.width / engine.width / 2}px,${event.clientY - box.top - box.height / 16}px)`;
});
function drop(event) {
  if (!drag) return;
  const { sq, man, moved } = drag, target = squareAt(event);
  drag = null;
  if (!moved) return;
  man.classList.remove('held');
  place(man, sq);
  if (event.type === 'pointerup' && targets.some(move => to(move) === target)) pick(target);
  else { clearChoice(); draw(); }
}
board.addEventListener('pointerup', drop);
board.addEventListener('pointercancel', drop);
byId('squares').addEventListener('keydown', event => {
  const cell = event.target.closest('button'), cells = [...byId('squares').children];
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -engine.width, ArrowDown: engine.width }[event.key];
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(Number(cell.dataset.sq)); return; }
  const next = step && cells[cells.indexOf(cell) + step];
  if (!next) return;
  event.preventDefault();
  cell.tabIndex = -1;
  next.tabIndex = 0;
  next.focus();
});
const onClick = (id, action) => byId(id).addEventListener('click', action);
onClick('mode-play', () => { if (mode !== 'play') newGame(game); });
onClick('mode-puzzles', () => { if (mode !== 'puzzles') showPuzzle(puzzleIndex); });
onClick('switch', () => {
  const on = !switching;
  clearChoice();
  switching = on;
  if (on) targets = engine.legalMoves().filter(isSwitch);
  draw();
});
onClick('show-tide', togglePeek);
onClick('hint', hint);
onClick('undo', undo);
onClick('flip', () => { flipped = !flipped; peeking = false; redraw(); });
onClick('new-game', () => newGame());
onClick('live', goLive);
onClick('solution', showSolution);
onClick('restart', () => showPuzzle(puzzleIndex));
onClick('next', () => showPuzzle(puzzleIndex + 1));
byId('puzzle-list').addEventListener('click', ({ target }) => { if (target.dataset.puzzle) showPuzzle(Number(target.dataset.puzzle)); });
byId('moves').addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (button && !busy) lookBack(Number(button.dataset.move));
});
byId('move-form').addEventListener('submit', event => {
  event.preventDefault();
  const input = byId('move');
  if (!yourTurn() || !input.value.trim()) return;
  const move = engine.parseMove(input.value);
  if (!move) { say('Move not recognised', `“${input.value}” is not a legal move here, or more than one piece can make it.`, true); return; }
  input.value = '';
  play(move);
});
byId('stages').addEventListener('click', ({ target }) => {
  const stage = Number(target.dataset.stage);
  if (!stage) return;
  RULE_ORDER.forEach((rule, i) => { settings.rules[rule] = i < stage; });
  drawSetup();
  persist();
});
for (const rule of RULE_ORDER) byId('rule-' + rule).addEventListener('change', event => { settings.rules[rule] = event.target.checked; drawSetup(); persist(); });
byId('opponent').addEventListener('change', event => { settings.opponent = event.target.value; persist(); });
byId('color').addEventListener('change', event => { settings.color = Number(event.target.value); persist(); });
byId('dots').addEventListener('change', event => { settings.dots = event.target.value; persist(); draw(); });
byId('setup').addEventListener('submit', event => { event.preventDefault(); newGame(); scrollTo({ top: 0, behavior: 'smooth' }); });

drawSetup();
newGame(stored.game?.start ? stored.game : null);
