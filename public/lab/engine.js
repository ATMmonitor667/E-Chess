// Riptide rules, search and mate solver. Runs unchanged in the page, in a worker and under `node --test`.
//
// The board is a 14-wide padded mailbox, so rays stop at the -1 border without bounds checks.
// A piece is one integer: bits 0-3 type, bit 4 colour (1 = black), bits 5-9 movement powers.
// A move is one integer: from | to << 8 | promotion << 16 (1 queen, 2 knight/nightrider) | king switch << 18.

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6, CANNON = 7, NIGHTRIDER = 8;
export const TIDE_PERIOD = 7; // half-moves between tides
export const MATE = 100000;

const JUMP = 1, DIAGONAL = 2, STRAIGHT = 4, LOB = 8, RIDE = 16;
const NATIVE = [0, 0, JUMP, DIAGONAL, STRAIGHT, DIAGONAL | STRAIGHT, 0, LOB, RIDE];
const POWER_PIECE = [KNIGHT, BISHOP, ROOK, CANNON, NIGHTRIDER]; // piece named by each power bit
const LETTERS = '?PNBRQKCH';
const STRIDE = 14;
const STRAIGHTS = [1, -1, STRIDE, -STRIDE];
const DIAGONALS = [STRIDE + 1, STRIDE - 1, -STRIDE + 1, -STRIDE - 1];
const JUMPS = [2 * STRIDE + 1, 2 * STRIDE - 1, -2 * STRIDE + 1, -2 * STRIDE - 1, STRIDE + 2, STRIDE - 2, -STRIDE + 2, -STRIDE - 2];
const KING_STEPS = [...STRAIGHTS, ...DIAGONALS];
const TIDES = [[3, 1], [4, -1], [2, 1], [5, -1]]; // [rank index, direction], repeating

export const makePiece = (type, color, extra = 0) => type | color << 4 | (NATIVE[type] | extra) << 5;
export const typeOf = piece => piece & 15;
export const colorOf = piece => piece >> 4 & 1;
export const powersOf = piece => piece >> 5;
export const square = (file, rank) => (rank + 2) * STRIDE + file + 2;
export const fileOf = sq => sq % STRIDE - 2;
export const rankOf = sq => (sq / STRIDE | 0) - 2;
export const squareName = sq => String.fromCharCode(97 + fileOf(sq)) + (rankOf(sq) + 1);
export const from = move => move & 255;
export const to = move => move >> 8 & 255;
export const promotionOf = move => move >> 16 & 3;
export const isSwitch = move => (move >> 18 & 1) === 1;

// Piece types whose movement was picked up by capturing. Rook plus bishop is reported as a queen.
export function capturedPowers(piece) {
  let powers = powersOf(piece) & ~NATIVE[typeOf(piece)];
  const types = [];
  if ((powers & (STRAIGHT | DIAGONAL)) === (STRAIGHT | DIAGONAL)) {
    types.push(QUEEN);
    powers &= ~(STRAIGHT | DIAGONAL);
  }
  POWER_PIECE.forEach((type, bit) => { if (powers >> bit & 1) types.push(type); });
  return types;
}

// Material value of every piece code. Combined powers are worth more than their sum.
const VALUES = new Int32Array(1024);
for (let powers = 0; powers < 32; powers++) {
  let value = 0, count = 0;
  [320, 330, 500, 430, 500].forEach((worth, bit) => {
    if (!(powers >> bit & 1) || (bit === 0 && powers & RIDE)) return; // a nightrider already jumps like a knight
    value += worth;
    count++;
  });
  if (powers & STRAIGHT && powers & LOB) value -= 120;
  value += Math.max(0, count - 1) * 110;
  for (const color of [0, 1]) for (let type = PAWN; type <= NIGHTRIDER; type++) {
    VALUES[type | color << 4 | powers << 5] = type === KING ? 0 : type === PAWN ? 100 + Math.round(value * 0.95) : value;
  }
}

export function createEngine() {
  const board = new Int16Array(12 * STRIDE);
  const undo = [];
  let rules = {}, width = 10, squares = [], side = 0, ply = 0, quiet = 0, hashA = 0, hashB = 0;
  let kings = [0, 0], switched = [0, 0], placement = [];

  // --- Hashing ---------------------------------------------------------------------------------
  let seed = 0x9E3779B9 | 0;
  const random32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const keysA = new Int32Array(1024 * 168), keysB = new Int32Array(1024 * 168);
  for (let i = 0; i < keysA.length; i++) { keysA[i] = random32(); keysB[i] = random32(); }
  const phaseA = Array.from({ length: 28 * 4 }, random32), phaseB = Array.from({ length: 28 * 4 }, random32);
  const toggle = (piece, sq) => { const i = piece * 168 + sq; hashA ^= keysA[i]; hashB ^= keysB[i]; };
  // Where we are in the tide cycle and who may still switch are part of the position.
  const phase = () => (rules.tide ? ply % 28 : ply % 2) * 4 + switched[0] * 2 + switched[1];
  const keyA = () => hashA ^ phaseA[phase()];
  const keyB = () => hashB ^ phaseB[phase()];

  // --- Positions -------------------------------------------------------------------------------
  function load(position) {
    ({ rules, width, side, ply } = position);
    quiet = position.quiet ?? 0;
    switched = [...position.switched];
    board.fill(-1);
    undo.length = 0;
    squares = [];
    hashA = hashB = 0;
    for (let rank = 0; rank < 8; rank++) for (let file = 0; file < width; file++) {
      const sq = square(file, rank), piece = position.board[rank * width + file];
      squares.push(sq);
      board[sq] = piece;
      if (!piece) continue;
      toggle(piece, sq);
      if (typeOf(piece) === KING) kings[colorOf(piece)] = sq;
    }
    buildPlacement();
  }
  const save = () => ({ rules, width, side, ply, quiet, switched: [...switched], board: squares.map(sq => board[sq]) });

  // Shuffled deals are rejected until bishops are on opposite colours and every first-move capture
  // can be recaptured, so the first capture never wins a pawn for free.
  function deal(chosen, random = Math.random) {
    const files = chosen.pieces ? 10 : 8;
    const standard = chosen.pieces
      ? [ROOK, KNIGHT, BISHOP, CANNON, QUEEN, KING, NIGHTRIDER, BISHOP, KNIGHT, ROOK]
      : [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];
    for (;;) {
      const back = [...standard];
      if (chosen.shuffle) {
        for (let i = back.length - 1; i > 0; i--) {
          const j = random() * (i + 1) | 0;
          [back[i], back[j]] = [back[j], back[i]];
        }
        if ((back.indexOf(BISHOP) + back.lastIndexOf(BISHOP)) % 2 === 0) continue;
      }
      const cells = new Array(files * 8).fill(0);
      back.forEach((type, file) => {
        cells[file] = makePiece(type, 0);
        cells[files + file] = makePiece(PAWN, 0);
        cells[6 * files + file] = makePiece(PAWN, 1);
        cells[7 * files + file] = makePiece(type, 1);
      });
      const position = { rules: { ...chosen }, width: files, side: 0, ply: 0, quiet: 0, switched: [0, 0], board: cells };
      load(position);
      if (!chosen.shuffle || isFairDeal()) return position;
    }
  }
  function isFairDeal() {
    if (inCheck(0) || inCheck(1)) return false;
    return generate(true).every(capture => {
      make(capture);
      const recapturable = legalMoves().some(move => to(move) === to(capture) && !isSwitch(move));
      unmake(capture);
      return recapturable;
    });
  }

  // --- Attacks and move generation -------------------------------------------------------------
  function isAttacked(sq, by) {
    for (const step of STRAIGHTS) {
      let t = sq + step, piece = board[t];
      if (piece > 0 && colorOf(piece) === by && typeOf(piece) === KING) return true;
      while (piece === 0) piece = board[t += step];
      if (piece < 0) continue;
      if (colorOf(piece) === by && powersOf(piece) & STRAIGHT) return true;
      if (!rules.pieces) continue;
      do piece = board[t += step]; while (piece === 0); // past exactly one screen
      if (piece > 0 && colorOf(piece) === by && powersOf(piece) & LOB) return true;
    }
    for (const step of DIAGONALS) {
      let t = sq + step, piece = board[t];
      if (piece > 0 && colorOf(piece) === by) {
        if (typeOf(piece) === KING) return true;
        if (typeOf(piece) === PAWN && (by === 0 ? step < 0 : step > 0)) return true;
      }
      while (piece === 0) piece = board[t += step];
      if (piece > 0 && colorOf(piece) === by && powersOf(piece) & DIAGONAL) return true;
    }
    for (const step of JUMPS) {
      let t = sq + step, piece = board[t];
      if (piece > 0) {
        if (colorOf(piece) === by && powersOf(piece) & (JUMP | RIDE)) return true;
        continue;
      }
      if (!rules.pieces) continue;
      while (piece === 0) piece = board[t += step];
      if (piece > 0 && colorOf(piece) === by && powersOf(piece) & RIDE) return true;
    }
    return false;
  }
  const inCheck = color => isAttacked(kings[color], color ^ 1);

  // Pseudo-legal moves. capturesOnly also keeps queen promotions, for quiescence search.
  function generate(capturesOnly = false) {
    const moves = [], enemy = side ^ 1, forward = side ? -STRIDE : STRIDE;
    const lastRank = side ? 0 : 7, homeRank = side ? 6 : 1;
    for (const sq of squares) {
      const piece = board[sq];
      if (!piece || colorOf(piece) !== side) continue;
      if (typeOf(piece) === KING) {
        for (const step of KING_STEPS) {
          const target = board[sq + step];
          if (target === 0 ? !capturesOnly : target > 0 && colorOf(target) === enemy) moves.push(sq | sq + step << 8);
        }
        continue;
      }
      const pawn = typeOf(piece) === PAWN, powers = powersOf(piece);
      const add = t => {
        if (!pawn || rankOf(t) !== lastRank) { moves.push(sq | t << 8); return; }
        moves.push(sq | t << 8 | 1 << 16);
        if (!capturesOnly) moves.push(sq | t << 8 | 2 << 16);
      };
      const addQuiet = t => { if (!capturesOnly || (pawn && rankOf(t) === lastRank)) add(t); };
      const addCapture = (t, target) => { if (target > 0 && colorOf(target) === enemy) add(t); };
      if (pawn) {
        const ahead = sq + forward;
        // A pawn that already slides straight gets these squares from its captured power below.
        if (board[ahead] === 0 && !(powers & (STRAIGHT | LOB))) {
          addQuiet(ahead);
          if (!capturesOnly && rankOf(sq) === homeRank && board[ahead + forward] === 0) add(ahead + forward);
        }
        if (!(powers & DIAGONAL)) for (const t of [ahead - 1, ahead + 1]) addCapture(t, board[t]);
      }
      if (powers & (STRAIGHT | LOB)) for (const step of STRAIGHTS) {
        let t = sq + step, target = board[t];
        while (target === 0) { addQuiet(t); target = board[t += step]; }
        if (target < 0) continue;
        if (powers & STRAIGHT) addCapture(t, target);
        if (powers & LOB) {
          do target = board[t += step]; while (target === 0);
          addCapture(t, target);
        }
      }
      if (powers & DIAGONAL) for (const step of DIAGONALS) {
        let t = sq + step, target = board[t];
        while (target === 0) { addQuiet(t); target = board[t += step]; }
        addCapture(t, target);
      }
      if (powers & (JUMP | RIDE)) for (const step of JUMPS) {
        let t = sq + step, target = board[t];
        while (target === 0) {
          addQuiet(t);
          if (!(powers & RIDE)) break;
          target = board[t += step];
        }
        if (target) addCapture(t, target);
      }
    }
    if (!capturesOnly && rules.swap && !switched[side]) {
      const king = kings[side], pawnBanned = rankOf(king) === 0 || rankOf(king) === 7;
      for (const sq of squares) {
        const piece = board[sq];
        if (!piece || colorOf(piece) !== side || sq === king || (pawnBanned && typeOf(piece) === PAWN)) continue;
        moves.push(king | sq << 8 | 1 << 18);
      }
    }
    return moves;
  }

  // The [rank index, direction] that slides once `count` half-moves have been played, or null.
  const tideAfter = count => (rules.tide && count > 0 && count % TIDE_PERIOD === 0 ? TIDES[(count / TIDE_PERIOD - 1) % 4] : null);
  function slideRank(rank, direction) {
    const first = square(0, rank), last = square(width - 1, rank);
    for (let sq = first; sq <= last; sq++) if (board[sq]) toggle(board[sq], sq);
    if (direction > 0) {
      const wrapped = board[last];
      board.copyWithin(first + 1, first, last);
      board[first] = wrapped;
    } else {
      const wrapped = board[first];
      board.copyWithin(first, first + 1, last + 1);
      board[last] = wrapped;
    }
    for (let sq = first; sq <= last; sq++) {
      const piece = board[sq];
      if (!piece) continue;
      toggle(piece, sq);
      if (typeOf(piece) === KING) kings[colorOf(piece)] = sq;
    }
  }

  function make(move) {
    const f = from(move), t = to(move), piece = board[f], target = board[t];
    undo.push(piece, target, quiet, hashA, hashB, kings[0], kings[1], switched[0], switched[1]);
    toggle(piece, f);
    if (target) toggle(target, t);
    if (isSwitch(move)) {
      board[f] = target;
      board[t] = piece;
      toggle(target, f);
      toggle(piece, t);
      kings[side] = t;
      switched[side] = 1;
      quiet++;
    } else {
      const type = typeOf(piece), promotion = promotionOf(move);
      let moved = piece;
      if (target && rules.inherit && type !== KING) moved |= powersOf(target) << 5;
      if (promotion) moved = makePiece(promotion === 1 ? QUEEN : rules.pieces ? NIGHTRIDER : KNIGHT, side, powersOf(moved));
      board[f] = 0;
      board[t] = moved;
      toggle(moved, t);
      if (type === KING) kings[side] = t;
      quiet = target || type === PAWN ? 0 : quiet + 1;
    }
    ply++;
    side ^= 1;
    const tide = tideAfter(ply);
    if (tide) slideRank(...tide);
  }
  function unmake(move) {
    const tide = tideAfter(ply);
    if (tide) slideRank(tide[0], -tide[1]);
    ply--;
    side ^= 1;
    [board[from(move)], board[to(move)], quiet, hashA, hashB, kings[0], kings[1], switched[0], switched[1]] = undo.splice(-9);
  }

  // Legality is judged after any tide, so a slide can expose or shelter a king.
  function isLegal(move) {
    const mover = side;
    make(move);
    const legal = !inCheck(mover);
    unmake(move);
    return legal;
  }
  const legalMoves = () => generate().filter(isLegal);
  const hasLegalMove = () => generate().some(isLegal);

  // --- Notation --------------------------------------------------------------------------------
  function san(move) {
    const f = from(move), t = to(move), type = typeOf(board[f]), capture = board[t] > 0;
    let text;
    if (isSwitch(move)) text = 'K⇄' + squareName(t);
    else {
      const pawnStep = fileOf(f) === fileOf(t) && Math.abs(rankOf(f) - rankOf(t)) <= 2;
      text = type !== PAWN ? LETTERS[type] : capture || !pawnStep ? squareName(f) : '';
      if (type !== PAWN && type !== KING) {
        const rivals = legalMoves().filter(m => !isSwitch(m) && to(m) === t && from(m) !== f && typeOf(board[from(m)]) === type);
        if (rivals.length) text += rivals.every(m => fileOf(from(m)) !== fileOf(f)) ? squareName(f)[0] : squareName(f);
      }
      text += (capture ? 'x' : '') + squareName(t);
      if (promotionOf(move)) text += '=' + (promotionOf(move) === 1 ? 'Q' : rules.pieces ? 'H' : 'N');
    }
    make(move);
    if (inCheck(side)) text += hasLegalMove() ? '+' : '#';
    if (tideAfter(ply)) text += ' ≈';
    unmake(move);
    return text;
  }
  function line(moves) {
    const text = moves.map(move => { const s = san(move); make(move); return s; });
    for (const move of [...moves].reverse()) unmake(move);
    return text;
  }
  // Accepts Nf3, e2e4, e7e8q or "switch e4". Returns null when it is unknown or ambiguous.
  function parseMove(input) {
    const plain = text => text.replace(/[+#≈x=\s]/g, '');
    const typed = plain(input.trim().replace(/^(king\s*)?switch\s*/i, 'K⇄'));
    if (!typed) return null;
    const matches = legalMoves().filter(move => {
      const suffix = ['', 'q', rules.pieces ? 'h' : 'n'][promotionOf(move)];
      const coordinates = squareName(from(move)) + squareName(to(move)) + suffix;
      return plain(san(move)) === typed || (!isSwitch(move) && coordinates === typed.toLowerCase());
    });
    return matches.length === 1 ? matches[0] : null;
  }

  // --- Evaluation ------------------------------------------------------------------------------
  function buildPlacement() {
    placement = Array.from({ length: 9 }, (_, type) => {
      const table = new Int16Array(12 * STRIDE);
      for (const sq of squares) {
        const rank = rankOf(sq), edge = Math.min(fileOf(sq), width - 1 - fileOf(sq));
        const central = Math.min(edge, 3) + Math.min(rank, 7 - rank);
        if (type === PAWN) table[sq] = [0, 0, 4, 12, 25, 50, 90, 0][rank] + (edge >= 3 && rank >= 3 ? 8 : 0);
        else if (type === KING) table[sq] = rank === 0 ? 18 - Math.min(edge, 3) * 6 : rank === 1 ? 0 : -25 * Math.min(rank, 4);
        else if (type === KNIGHT || type === NIGHTRIDER) table[sq] = central * 7 - 20;
        else if (type === BISHOP) table[sq] = central * 4 - 8;
        else if (type === QUEEN) table[sq] = central * 2;
        else table[sq] = rank === 6 ? 14 : 0;
      }
      return table;
    });
  }
  const mirror = sq => (11 - (sq / STRIDE | 0)) * STRIDE + sq % STRIDE;
  let noise = 0, noiseSeed = 0;
  function evaluate() { // centipawns, from the side to move
    let score = rules.swap ? (switched[1] - switched[0]) * 35 : 0;
    for (let i = 0; i < squares.length; i++) {
      const sq = squares[i], piece = board[sq];
      if (!piece) continue;
      if (colorOf(piece)) score -= VALUES[piece] + placement[typeOf(piece)][mirror(sq)];
      else score += VALUES[piece] + placement[typeOf(piece)][sq];
    }
    for (let color = 0; color < 2; color++) {
      const ahead = kings[color] + (color ? -STRIDE : STRIDE);
      for (let side = -1; side < 2; side++) {
        const guard = board[ahead + side];
        if (guard > 0 && colorOf(guard) === color) score += color ? -9 : 9;
      }
    }
    if (noise) score += ((hashA ^ noiseSeed) >>> 3) % (2 * noise + 1) - noise;
    return side ? -score : score;
  }

  // --- Search: iterative deepening, alpha-beta, transposition table, quiescence ----------------
  const TABLE = 1 << 18, EXACT = 0, LOWER = 1, UPPER = 2;
  const tableA = new Int32Array(TABLE), tableB = new Int32Array(TABLE), tableMove = new Int32Array(TABLE);
  const tableScore = new Int32Array(TABLE), tableDepth = new Int8Array(TABLE), tableBound = new Int8Array(TABLE);
  const history = new Int32Array(2 * 65536);
  let killers = [], lines = [], nodes = 0, deadline = 0, stopped = false;
  const outOfTime = () => {
    if ((++nodes & 1023) === 0 && performance.now() > deadline) stopped = true;
    return stopped;
  };
  // Returns a picker that yields moves best-first without sorting the whole list.
  function bestFirst(moves, tableBest, height) {
    const [killerA, killerB] = killers[height] ?? [];
    const scores = moves.map(move => {
      const target = board[to(move)];
      if (move === tableBest) return 1e9;
      if (!isSwitch(move) && target > 0) return 1e7 + VALUES[target] * 16 - VALUES[board[from(move)]];
      if (promotionOf(move)) return promotionOf(move) === 1 ? 9e6 : 10;
      if (move === killerA) return 8e6;
      if (move === killerB) return 7e6;
      return isSwitch(move) ? 0 : history[side << 16 | move & 65535];
    });
    return i => {
      let best = i;
      for (let j = i + 1; j < moves.length; j++) if (scores[j] > scores[best]) best = j;
      [moves[i], moves[best]] = [moves[best], moves[i]];
      [scores[i], scores[best]] = [scores[best], scores[i]];
      return moves[i];
    };
  }
  function quiesce(alpha, beta, height, depth) {
    if (outOfTime()) return 0;
    const mover = side, checked = depth > -3 && inCheck(mover);
    let best = -MATE + height;
    if (!checked) {
      best = evaluate();
      if (best >= beta || depth < -7) return best;
      if (best > alpha) alpha = best;
    }
    const standing = best, moves = generate(!checked), pick = bestFirst(moves, 0, 99);
    for (let i = 0; i < moves.length; i++) {
      const move = pick(i);
      if (!checked) { // skip captures that cannot reach alpha even after gaining the captured powers
        const gain = VALUES[Math.max(0, board[to(move)])] * (rules.inherit ? 1.9 : 1) + (promotionOf(move) ? 800 : 0);
        if (standing + gain + 200 < alpha) continue;
      }
      make(move);
      if (inCheck(mover)) { unmake(move); continue; }
      const score = -quiesce(-beta, -alpha, height + 1, depth - 1);
      unmake(move);
      if (stopped) return 0;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (score >= beta) break;
    }
    return best;
  }
  function alphaBeta(depth, alpha, beta, height) {
    lines[height] = [];
    if (outOfTime() || (height && quiet >= 100)) return 0;
    const mover = side, checked = inCheck(mover);
    if (checked && height < 40) depth++;
    if (depth <= 0) return quiesce(alpha, beta, height, 0);
    const a = keyA(), b = keyB(), slot = a & TABLE - 1;
    let tableBest = 0;
    if (tableA[slot] === a && tableB[slot] === b) {
      tableBest = tableMove[slot];
      if (height && beta - alpha < 2 && tableDepth[slot] >= depth) {
        let score = tableScore[slot];
        if (score > MATE - 500) score -= height; else if (score < -MATE + 500) score += height;
        const bound = tableBound[slot];
        if (bound === EXACT || (bound === LOWER && score >= beta) || (bound === UPPER && score <= alpha)) return score;
      }
    }
    const moves = generate(), pick = bestFirst(moves, tableBest, height), alphaAtStart = alpha;
    let best = -MATE + height, bestMove = 0, searched = 0;
    for (let i = 0; i < moves.length; i++) {
      const move = pick(i), calm = isSwitch(move) || (!board[to(move)] && !promotionOf(move));
      make(move);
      if (inCheck(mover)) { unmake(move); continue; }
      searched++;
      let score;
      if (searched === 1) score = -alphaBeta(depth - 1, -beta, -alpha, height + 1);
      else {
        const reduction = depth >= 3 && searched > 5 && calm && !checked ? (searched > 18 ? 2 : 1) : 0;
        score = -alphaBeta(depth - 1 - reduction, -alpha - 1, -alpha, height + 1);
        if (score > alpha && (reduction || score < beta) && !stopped) score = -alphaBeta(depth - 1, -beta, -alpha, height + 1);
      }
      unmake(move);
      if (stopped) return 0;
      if (score <= best) continue;
      best = score;
      bestMove = move;
      if (score > alpha) { alpha = score; lines[height] = [move, ...(lines[height + 1] ?? [])]; }
      if (score < beta) continue;
      if (calm) {
        history[side << 16 | move & 65535] += depth * depth;
        if (killers[height]?.[0] !== move) killers[height] = [move, killers[height]?.[0]];
      }
      break;
    }
    if (!searched) return checked ? -MATE + height : 0;
    tableA[slot] = a;
    tableB[slot] = b;
    tableMove[slot] = bestMove;
    tableDepth[slot] = depth;
    tableBound[slot] = best >= beta ? LOWER : best <= alphaAtStart ? UPPER : EXACT;
    tableScore[slot] = best > MATE - 500 ? best + height : best < -MATE + 500 ? best - height : best;
    return best;
  }
  // noise (in centipawns) weakens play without changing the rules. Score is from the side to move.
  function search({ depth: maxDepth, ms, noise: amplitude = 0 }) {
    const legal = legalMoves();
    if (!legal.length) return null;
    noise = amplitude;
    noiseSeed = Math.random() * 2 ** 31 | 0;
    for (const table of [tableA, tableB, history]) table.fill(0);
    killers = [];
    lines = [];
    nodes = 0;
    stopped = false;
    deadline = performance.now() + ms;
    let result = { move: legal[0], score: 0, depth: 0, pv: [legal[0]] };
    for (let depth = 1; depth <= maxDepth; depth++) {
      const score = alphaBeta(depth, -MATE, MATE, 0);
      if (stopped || !lines[0].length) break;
      result = { move: lines[0][0], score, depth, pv: lines[0].slice(0, 6) };
      if (MATE - Math.abs(score) <= depth) break; // forced mate fully seen
    }
    noise = 0;
    return result;
  }

  // --- Exhaustive mate solver, used for puzzles ------------------------------------------------
  // Every first move that forces mate within n moves. With firstOnly, stops at the first one.
  function matingMoves(n, firstOnly = false) {
    const mover = side, found = [];
    for (const move of generate()) {
      make(move);
      const mates = !inCheck(mover) && (n === 1 ? inCheck(side) && !hasLegalMove() : isLost(n - 1));
      unmake(move);
      if (!mates) continue;
      found.push(move);
      if (firstOnly) break;
    }
    return found;
  }
  const canMate = n => matingMoves(n, true).length > 0;
  // True when the side to move is mated, or cannot avoid mate in n whatever it plays.
  function isLost(n) {
    const defender = side;
    let moved = false;
    for (const move of generate()) {
      make(move);
      const legal = !inCheck(defender), escapes = legal && !canMate(n);
      unmake(move);
      if (escapes) return false;
      moved ||= legal;
    }
    return moved || inCheck(defender);
  }
  // The defence that lasts longest against mate in n, preferring captures. `escapes` means no mate remains.
  function bestDefence(n) {
    let best = null;
    for (const move of legalMoves()) {
      const capture = !isSwitch(move) && board[to(move)] > 0 ? 1 : 0;
      make(move);
      let moves = 1;
      while (moves <= n && !canMate(moves)) moves++;
      unmake(move);
      const rank = moves * 2 + capture;
      if (!best || rank > best.rank) best = { move, rank, escapes: moves > n };
    }
    return best;
  }

  return {
    load, save, deal, make, unmake, legalMoves, hasLegalMove, generate, inCheck, isAttacked, tideAfter, san, line, parseMove,
    evaluate, search, matingMoves, isLost, bestDefence,
    at: sq => board[sq], kingOf: color => kings[color], key: () => keyA() + '_' + keyB(),
    get side() { return side; }, get ply() { return ply; }, get quiet() { return quiet; }, get width() { return width; },
    get rules() { return rules; }, get switched() { return switched; }, get squares() { return squares; },
  };
}
