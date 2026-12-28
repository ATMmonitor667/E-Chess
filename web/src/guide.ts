// Facts for the piece explainer. Every square shown is computed with reach() from fairy.ts,
// so the pictures always agree with the rules engine.
import { fromFen, reach, standard, values, pieceNames, type Position, type Rules } from './fairy'

export type PieceEntry = {
  type: string
  name: string
  /** One sentence on how it moves. */
  moves: string
  /** What it can jump and what blocks it. */
  jumps: string
  /** Set when another piece moves exactly the same way. */
  twin?: string
  good: string
  weak: string
  /** A legal move on an 8 x 8 board that attacks two pieces at once. */
  example: { fen: string; from: string; to: string; targets: string[]; text: string }
  /** The 7 x 7 demo board: the piece starts on d4, with friendly blockers and enemy pawns around it. */
  demo: { own: string[]; enemy: string[] }
}

/**
 * Piece forge's empty-board move rule, read from the engine's own piece shapes so the preview
 * always agrees with the rules. Coordinates are files and ranks on a board up to 12 x 12.
 */
export function reachable(type: string, x: number, y: number, a: number, b: number) {
  const board = fromFen('12/12/12/12/12/12/12/12/12/12/12/12 w - - 0 1', forgeRules)
  board.board[y * 12 + x] = { type, color: 'w' }
  return reach(board, y * 12 + x).includes(b * 12 + a)
}
/** The pieces the Lab's Piece forge offers, as [letter, name, one-line move]. */
export const labPieces = [
  ['w', 'Wizard', 'Step one square diagonally or jump three squares along one axis and one along the other.'],
  ['d', 'Dragon', 'Slide like a bishop or jump like a knight.'],
  ['c', 'Courier', 'Slide up to two squares diagonally.'],
  ['t', 'Tower knight', 'Slide like a rook or jump like a knight.'],
  ['a', 'Archbishop', 'Slide like a bishop or jump like a knight, as in Capablanca chess.'],
  ['e', 'Chancellor', 'Slide like a rook or jump like a knight, as in Capablanca chess.'],
]

const fork = (fen: string, from: string, to: string, targets: string[], text: string) => ({ fen, from, to, targets, text })

export const pieceGuide: Record<string, PieceEntry> = {
  w: {
    type: 'w',
    name: 'Wizard',
    moves: 'Steps one square diagonally, or leaps three squares along one line and one square to the side.',
    jumps: 'The long leap jumps over anything in between, so it can never be blocked. Only a friendly piece on the landing square stops it.',
    good: 'Long, unblockable leaps make surprise forks from far away.',
    weak: 'Both of its moves keep it on one colour, like a bishop, so half the board is out of its reach.',
    example: fork('8/4k3/8/6r1/8/8/8/K1W5 w - - 0 1', 'c1', 'd4', ['e7', 'g5'], 'Wd4+ leaps from c1, checks the king on e7 and attacks the rook on g5.'),
    demo: { own: ['e5', 'd5'], enemy: ['e7', 'a3'] },
  },
  d: {
    type: 'd',
    name: 'Dragon',
    moves: 'Slides diagonally like a bishop, or jumps like a knight.',
    jumps: 'The knight jump leaps over pieces. The diagonal slide stops at the first piece in its way.',
    twin: 'It moves exactly like the Archbishop from Capablanca chess.',
    good: 'It mixes long diagonals with knight jumps, so one move can attack in two different ways.',
    weak: 'It cannot move straight along a file or rank, so it is slow to stop a rook or a passed pawn.',
    example: fork('8/6k1/2r5/8/8/3D4/8/7K w - - 0 1', 'd3', 'e5', ['g7', 'c6'], 'De5+ checks along the diagonal to g7 and attacks the rook on c6 with a knight jump.'),
    demo: { own: ['e5', 'd5', 'e4'], enemy: ['b2', 'e6'] },
  },
  a: {
    type: 'a',
    name: 'Archbishop',
    moves: 'Slides diagonally like a bishop, or jumps like a knight.',
    jumps: 'The knight jump leaps over pieces. The diagonal slide stops at the first piece in its way.',
    twin: 'It moves exactly like the Dragon from the Dragon board.',
    good: 'It can fork with a knight jump and pin along a diagonal in the same game, and it guards squares near its own king well.',
    weak: 'It cannot move straight along a file or rank, so a rook on an open file can outrun it.',
    example: fork('8/6k1/2q5/8/8/3A4/8/K7 w - - 0 1', 'd3', 'e5', ['g7', 'c6'], 'Ae5+ checks along the diagonal to g7 and attacks the queen on c6 with a knight jump.'),
    demo: { own: ['e5', 'd5', 'e4'], enemy: ['b2', 'e6'] },
  },
  e: {
    type: 'e',
    name: 'Chancellor',
    moves: 'Slides along files and ranks like a rook, or jumps like a knight.',
    jumps: 'The knight jump leaps over pieces. The straight slide stops at the first piece in its way.',
    twin: 'It moves exactly like the Tower knight from Piece forge.',
    good: 'A knight check from it cannot be blocked, while its rook line keeps hitting something else.',
    weak: 'It has no diagonal moves, so a pawn or bishop touching it diagonally can attack it without being hit back.',
    example: fork('8/4k3/8/7b/8/8/8/K2E4 w - - 0 1', 'd1', 'd5', ['e7', 'h5'], 'Ed5+ checks the king on e7 with a knight jump and attacks the bishop on h5 along the rank.'),
    demo: { own: ['d5', 'e5'], enemy: ['g4', 'e6'] },
  },
  t: {
    type: 't',
    name: 'Tower knight',
    moves: 'Slides along files and ranks like a rook, or jumps like a knight.',
    jumps: 'The knight jump leaps over pieces. The straight slide stops at the first piece in its way.',
    twin: 'It moves exactly like the Chancellor from Capablanca chess.',
    good: 'It is nearly as strong as a queen in open positions, and its knight checks cannot be blocked.',
    weak: 'It has no diagonal moves, so a pawn or bishop touching it diagonally can attack it without being hit back.',
    example: fork('8/4k3/8/7n/8/8/8/K2T4 w - - 0 1', 'd1', 'd5', ['e7', 'h5'], 'Td5+ checks the king on e7 with a knight jump and attacks the knight on h5 along the rank.'),
    demo: { own: ['d5', 'e5'], enemy: ['g4', 'e6'] },
  },
  c: {
    type: 'c',
    name: 'Courier',
    moves: 'Slides one or two squares diagonally.',
    jumps: 'It never jumps: a piece on the first diagonal square blocks the second.',
    good: 'It is a nimble short-range attacker that can hit two pieces on different diagonals.',
    weak: 'It stays on one colour and reaches only two squares, so it is easy to escape from.',
    example: fork('8/8/1r3k2/8/8/4C3/8/7K w - - 0 1', 'e3', 'd4', ['f6', 'b6'], 'Cd4+ checks the king on f6 and attacks the rook on b6, each two squares away diagonally.'),
    demo: { own: ['e5'], enemy: ['b2', 'f2'] },
  },
}

export const valueOf = (type: string) => values[type]
export const guideName = (type: string) => pieceGuide[type]?.name ?? pieceNames[type]

const sizedRules = (width: number, height: number): Rules => ({
  ...standard,
  id: 'guide',
  width,
  height,
  double: false,
  enPassant: false,
  castling: false,
})
/** A blank 12 x 12 board for Piece forge's previews. */
const forgeRules = sizedRules(12, 12)
/** Rules for the 8 x 8 example positions. */
export const exampleRules = sizedRules(8, 8)
/** Rules for the 7 x 7 demo boards. */
export const demoRules = sizedRules(7, 7)

export const square = (rules: Rules, name: string) => (+name.slice(1) - 1) * rules.width + name.charCodeAt(0) - 97

/** The demo board for a piece: the piece on d4, friendly white pawns as blockers, black pawns to capture. */
export function demoPosition(type: string, at = 'd4'): Position {
  const entry = pieceGuide[type]
  const pos = fromFen('7/7/7/7/7/7/7 w - - 0 1', demoRules)
  for (const s of entry.demo.own) pos.board[square(demoRules, s)] = { type: 'p', color: 'w' }
  for (const s of entry.demo.enemy) pos.board[square(demoRules, s)] = { type: 'p', color: 'b' }
  pos.board[square(demoRules, at)] = { type, color: 'w' }
  return pos
}

/**
 * Splits what a piece sees into plain moves, captures, and squares it would reach on an
 * empty board but cannot reach here (blocked by a friendly piece or hidden behind one).
 */
export function demoSquares(pos: Position, from: number) {
  const now = reach(pos, from)
  const empty = { ...pos, board: pos.board.map((p, i) => (i === from ? p : null)) }
  const all = reach(empty, from)
  return {
    moves: now.filter((i) => !pos.board[i]),
    captures: now.filter((i) => pos.board[i]),
    blocked: all.filter((i) => !now.includes(i)),
  }
}

const standardTypes = new Set(['p', 'n', 'b', 'r', 'q', 'k'])
/** Piece letters a variant uses that are not in normal chess, from its back rank and promotions. */
export function newPieces(rules: Rules) {
  const letters = [...(rules.back === 'random' ? [] : rules.back), ...rules.promote]
  return [...new Set(letters)].filter((t) => !standardTypes.has(t))
}

const commonNotes = [
  'Kings are royal: checkmate wins, stalemate is a draw.',
  'Draw by threefold repetition, the 50-move rule, or bare kings.',
]
/** A short card for a variant: its new pieces, or "No new pieces" and the rules that change. */
export function variantCard(rules: Rules) {
  const pieces = newPieces(rules)
  return {
    title: pieces.length ? 'New pieces: ' + pieces.map(guideName).join(', ') : 'No new pieces',
    pieces,
    changes: rules.notes.filter((n) => !commonNotes.includes(n)),
  }
}
