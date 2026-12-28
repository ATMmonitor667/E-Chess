// Decides whether a position from a finished game is a tactic. Scores are centipawns for the side to move,
// and a forced mate is worth 100000 minus its length, as in src/engine.ts.
import { createHash } from 'node:crypto'
import { Chess } from 'chess.js'

export const MATE = 100000
export const WINNING = 200 // The best move must reach at least this score.
export const NOT_WINNING = 100 // Every other first move must stay at or below this score.
export const MISTAKE = 0.3 // Winning chances the previous move must have given away, from 0 to 1.
export const ONLY_MOVE = 0.25 // Winning chances between the best and the second-best move. +5 against +1 passes.
export const MAX_SOLVER_MOVES = 4

export const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
export const isMate = (cp) => Math.abs(cp) > MATE - 1000
// The curve Lichess fitted to the results of real games.
export const chances = (cp) => 1 / (1 + Math.exp(-0.00368208 * cp))
export const position = (fen) => fen.split(' ').slice(0, 4).join(' ')

export function isMistake(before, after) {
  return after >= WINNING && chances(after) - chances(before) >= MISTAKE
}

// `lines` are the engine's best two moves as { move, cp }, best first. A forced move is not a puzzle.
export function isFirstMove(lines) {
  const [best, second] = lines
  if (!best || !second || best.cp < WINNING || second.cp > NOT_WINNING) return false
  return chances(best.cp) - chances(second.cp) >= ONLY_MOVE
}

// Later moves may be forced. The app accepts any checkmate, so a mate in one may have alternatives.
export function isNextMove(lines) {
  const [best, second] = lines
  if (!best || best.cp < WINNING) return false
  if (!second || best.cp === MATE - 1) return true
  if (isMate(best.cp) && !isMate(second.cp)) return true
  return chances(best.cp) - chances(second.cp) >= ONLY_MOVE
}

// Pieces the man on `square` attacks that are worth taking: the king, a dearer piece or an undefended one.
function targets(board, square) {
  const man = board.get(square)
  const enemy = man.color === 'w' ? 'b' : 'w'
  return board
    .board()
    .flat()
    .filter(
      (p) =>
        p &&
        p.color === enemy &&
        p.type !== 'p' &&
        board.attackers(p.square, man.color).includes(square) &&
        (values[p.type] > values[man.type] || !board.isAttacked(p.square, enemy)),
    )
    .map((p) => p.square)
}

// Only themes that the moves themselves prove. `line` starts with the solver's first move.
export function themes(fen, line) {
  const board = new Chess(fen)
  const found = new Set()
  const solver = Math.ceil(line.length / 2)
  let fork
  line.forEach((lan, i) => {
    const move = board.move(lan)
    if (i % 2) return
    if (move.promotion) found.add('promotion')
    if (move.isEnPassant()) found.add('enPassant')
    // A fork counts once the forking piece goes on to take one of its targets.
    if (fork?.square === move.from && fork.targets.includes(move.to)) found.add('fork')
    const attacked = move.piece === 'k' ? [] : targets(board, move.to)
    fork = attacked.length > 1 ? { square: move.to, targets: attacked } : undefined
  })
  if (board.isCheckmate()) found.add('mate').add('mateIn' + solver)
  found.add(['oneMove', 'short', 'long', 'veryLong'][solver - 1])
  return [...found].sort()
}

// `fen` is the position before the mistake and `setup` is the mistake, as in the Lichess puzzles.
export function toRow(fen, setup, line, { url = '', opening = '' } = {}) {
  const board = new Chess(fen)
  board.move(setup)
  return {
    id: 'game-' + createHash('sha256').update(position(board.fen())).digest('hex').slice(0, 12),
    fen,
    moves: [setup, ...line].join(' '),
    rating: null, // estimate-rating.mjs fills in the rating and its typical error.
    deviation: null,
    popularity: 0,
    plays: 0,
    themes: themes(board.fen(), line).join(' '),
    url,
    opening,
  }
}
