// A small rules engine for boards up to 12 files x 10 ranks. Square index = rank * width + file,
// with rank 0 at White's side. It never feeds custom boards to Stockfish.
export type Side = 'w' | 'b'
export type Man = { type: string; color: Side }
export type Rules = {
  id: string
  name: string
  short: string
  width: number
  height: number
  back: string[] | 'random'
  double: boolean
  enPassant: boolean
  castling: boolean
  promote: string[]
  checks?: number
  /** Full FEN for setups that are not a mirrored back rank. */
  start?: string
  /** hill: a king on d4/e4/d5/e5 wins. race: first king to the last rank. horde: White has pawns, no king. */
  goal?: 'hill' | 'race' | 'horde'
  /** Losing chess: captures are compulsory and kings are ordinary pieces. */
  antichess?: boolean
  /** Racing Kings: no move may give check. */
  noChecks?: boolean
  /** Atomic: a capture explodes, removing the capturing piece and every non-pawn piece next to it. */
  atomic?: boolean
  /** Cylinder: the a- and h-files touch, so pieces wrap around the side edges. */
  cylinder?: boolean
  /** Crazyhouse: captured pieces go to the capturer's pocket and can be dropped back on the board. */
  drops?: boolean
  /** Marseillais: two moves per turn. White's first turn is one move; a check ends the turn. */
  doubleMove?: boolean
  /** The tactical skill the variant trains, shown in the app. */
  trains?: string
  family: 'Lab' | 'Classic' | 'Tactics'
  blurb: string
  notes: string[]
}
export type Position = {
  rules: Rules
  board: (Man | null)[]
  turn: Side
  ep: number
  /** Castling rights as rook files, uppercase for White (Shredder style, e.g. "HAha"). */
  castle: string
  half: number
  checks: Record<Side, number>
  seen: string[]
  /** Crazyhouse pockets: piece letters each side can drop. */
  pocket?: Record<Side, string>
  /** Crazyhouse: squares holding promoted pieces, which return to the pocket as pawns. */
  promoted?: number[]
  /** Marseillais: the side to move has already made the first move of its turn. */
  second?: boolean
  /** Marseillais: this turn has only one move (White's first turn). */
  single?: boolean
}
export type VMove = {
  from: number
  to: number
  piece: string
  captured?: string
  promo?: string
  ep?: boolean
  rook?: [number, number]
  /** Crazyhouse: a piece dropped from the pocket. from is -1. */
  drop?: boolean
}

type Shape = { leaps: [number, number][]; slides: [number, number][]; range: number }
const sym = (pairs: [number, number][]) => {
  const out = new Set<string>()
  for (const [a, b] of pairs)
    for (const [x, y] of [
      [a, b],
      [b, a],
    ])
      for (const sx of [1, -1]) for (const sy of [1, -1]) out.add(x * sx + ',' + y * sy)
  return [...out].map((s) => s.split(',').map(Number) as [number, number])
}
const ortho = sym([[1, 0]]),
  diag = sym([[1, 1]]),
  knight = sym([[1, 2]])
export const shapes: Record<string, Shape> = {
  n: { leaps: knight, slides: [], range: 0 },
  b: { leaps: [], slides: diag, range: 99 },
  r: { leaps: [], slides: ortho, range: 99 },
  q: { leaps: [], slides: [...ortho, ...diag], range: 99 },
  k: { leaps: [...ortho, ...diag], slides: [], range: 0 },
  // Wizard: one diagonal step, or a (1,3) leap that can jump blockers.
  w: { leaps: [...diag, ...sym([[1, 3]])], slides: [], range: 0 },
  // Dragon: bishop slides plus knight leaps.
  d: { leaps: knight, slides: diag, range: 99 },
  // Courier: up to two squares diagonally, without jumping.
  c: { leaps: [], slides: diag, range: 2 },
  // Tower knight: rook slides plus knight leaps.
  t: { leaps: knight, slides: ortho, range: 99 },
  // Archbishop: bishop plus knight.
  a: { leaps: knight, slides: diag, range: 99 },
  // Chancellor: rook plus knight.
  e: { leaps: knight, slides: ortho, range: 99 },
}
export const values: Record<string, number> = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0, w: 3.4, d: 6.4, c: 2.2, t: 7.6, a: 7, e: 8.2 }
export const pieceNames: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king', w: 'wizard', d: 'dragon', c: 'courier', t: 'tower knight', a: 'archbishop', e: 'chancellor',
}

const common = [
  'Kings are royal: checkmate wins, stalemate is a draw.',
  'Draw by threefold repetition, the 50-move rule, or bare kings.',
]
const prototype = [
  'Pawns move one square forward and capture one square diagonally. No double step or en passant.',
  'Pawns promote on the far rank. No castling in this version.',
  ...common,
]
export const variants: Rules[] = [
  {
    id: 'wizard',
    family: 'Lab',
    name: 'Wizard Board',
    short: '10 × 10',
    width: 10,
    height: 10,
    back: 'rnbwqkwbnr'.split(''),
    double: false,
    enPassant: false,
    castling: false,
    promote: ['q', 'r', 'b', 'n'],
    blurb: 'Two Wizards per side. Train unusual forks and distant safe squares.',
    notes: [
      'Wizard (W): steps one square diagonally or leaps (1,3)/(3,1) in any direction, jumping blockers.',
      'Back ranks R N B W Q K W B N R, pawns on ranks 2 and 9.',
      ...prototype,
    ],
  },
  {
    id: 'dragon',
    family: 'Lab',
    name: 'Dragon Board',
    short: '12 × 10',
    width: 12,
    height: 10,
    back: 'rnbwdqkdwbnr'.split(''),
    double: false,
    enPassant: false,
    castling: false,
    promote: ['q', 'r', 'b', 'n'],
    blurb: 'Wizards and Dragons. Diagonal batteries, interference and fork threats.',
    notes: [
      'Dragon (D): slides like a bishop or leaps like a knight.',
      'Wizard (W): steps one square diagonally or leaps (1,3)/(3,1), jumping blockers.',
      'Back ranks R N B W D Q K D W B N R, pawns on ranks 2 and 9.',
      ...prototype,
    ],
  },
  {
    id: 'mini',
    family: 'Lab',
    name: 'Mini 6 × 6',
    short: '6 × 6',
    width: 6,
    height: 6,
    back: 'rnqknr'.split(''),
    double: false,
    enPassant: false,
    castling: false,
    promote: ['q', 'r', 'n'],
    blurb: 'No bishops, no room to hide. Quick calculation on a tiny board.',
    notes: ['Back ranks R N Q K N R, pawns on ranks 2 and 5.', 'Pawns promote to queen, rook or knight.', ...prototype.slice(0, 1), 'No castling.', ...common],
  },
  {
    id: 'threecheck',
    family: 'Classic',
    name: 'Three-check sprint',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    double: true,
    enPassant: true,
    castling: true,
    promote: ['q', 'r', 'b', 'n'],
    checks: 3,
    blurb: 'Standard rules, but the third check wins. Forcing moves and king safety.',
    notes: [
      'Standard chess rules with castling, double steps and en passant.',
      'Giving a third check wins at once, even if it is not mate.',
      'Habit warning: in normal chess a check is not a goal by itself.',
      ...common,
    ],
  },
  {
    id: 'chess960',
    family: 'Classic',
    name: 'Tactical Chess960',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'random',
    double: true,
    enPassant: true,
    castling: true,
    promote: ['q', 'r', 'b', 'n'],
    blurb: 'Shuffled back rank. Unfamiliar geometry forces real threat scanning.',
    notes: [
      'Back ranks are shuffled the same way for both sides: bishops on opposite colors, king between the rooks.',
      'Normal pawn rules including double steps and en passant.',
      'Castling: the king ends on c1 or g1 and the rook next to it on d1 or f1, as in normal chess, wherever they started. To castle, move the king onto its own rook.',
      'Every square the king or that rook crosses must be empty, and the king may not start in, pass through or land in check.',
      ...common,
    ],
  },
  {
    id: 'capablanca',
    family: 'Classic',
    name: 'Capablanca 10 × 8',
    short: '10 × 8',
    width: 10,
    height: 8,
    back: 'rnabqkbenr'.split(''),
    double: true,
    enPassant: true,
    castling: true,
    promote: ['q', 'e', 'a', 'r', 'b', 'n'],
    blurb: 'A bridge to compound pieces: the Archbishop and the Chancellor join a wider army.',
    notes: [
      'Archbishop (A): moves like a bishop or a knight. Chancellor (C, shown with a badge): moves like a rook or a knight.',
      'Back ranks R N A B Q K B C N R. Pawns double-step and take en passant as usual.',
      'Castling: the king moves three squares, to i1 or c1, and the rook lands next to it on the inside.',
      'Pawns can promote to any piece except a king.',
      ...common,
    ],
  },
  {
    id: 'hill',
    family: 'Classic',
    name: 'King of the Hill',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    double: true,
    enPassant: true,
    castling: true,
    promote: ['q', 'r', 'b', 'n'],
    goal: 'hill',
    blurb: 'Standard chess, but a king that reaches the centre wins. Every central square becomes a race.',
    notes: [
      'All standard rules apply, including castling.',
      'You also win by moving your king safely to d4, e4, d5 or e5.',
      'Habit warning: in normal chess an early king walk to the centre is usually fatal.',
      ...common,
    ],
  },
  {
    id: 'horde',
    family: 'Classic',
    name: 'Horde',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    start: 'rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1',
    double: true,
    enPassant: true,
    castling: true,
    promote: ['q', 'r', 'b', 'n'],
    goal: 'horde',
    blurb: 'Thirty-six white pawns against a normal army. Pawn breaks, blockades and sacrifices.',
    notes: [
      'White has 36 pawns and no king. Black has the normal pieces.',
      'Black wins by capturing every white piece. White wins by checkmating Black.',
      'White pawns on the first rank may also move two squares.',
      'Black can still castle. If White has no legal move, the game is a draw.',
    ],
  },
  {
    id: 'antichess',
    family: 'Classic',
    name: 'Antichess',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    double: true,
    enPassant: true,
    castling: false,
    promote: ['q', 'r', 'b', 'n', 'k'],
    antichess: true,
    blurb: 'Lose all your pieces to win. Captures are compulsory, so you must see every capture.',
    notes: [
      'If you can capture, you must, but you may choose which capture.',
      'Kings are ordinary pieces: no check, no checkmate, no castling. Pawns may promote to a king.',
      'You win by losing all your pieces, or by having no legal move.',
      'Draw by threefold repetition or the 50-move rule.',
    ],
  },
  {
    id: 'racing',
    family: 'Classic',
    name: 'Racing Kings',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    start: '8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1',
    double: false,
    enPassant: false,
    castling: false,
    promote: [],
    goal: 'race',
    noChecks: true,
    blurb: 'No pawns, no checks. Race your king to the eighth rank while blocking the other one.',
    notes: [
      'The first king to reach the eighth rank wins.',
      'No move may give check, and you still may not move into check.',
      'If White reaches the eighth rank first, Black gets one move to reach it too: then it is a draw.',
      'Draw by stalemate, threefold repetition or the 50-move rule.',
    ],
  },
  {
    id: 'atomic',
    name: 'Atomic',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    double: true,
    enPassant: true,
    castling: true,
    promote: ['q', 'r', 'b', 'n'],
    family: 'Tactics',
    atomic: true,
    blurb: 'Every capture explodes. One capture next to the enemy king can end the game.',
    trains: 'Seeing what a capture does to every square around it, and keeping your own king out of the blast.',
    notes: [
      'A capture explodes: the captured piece, the capturing piece and every piece except pawns on the eight squares around it leave the board.',
      'Blow up the enemy king to win at once, even if your own king is in check.',
      'Kings cannot capture. A move that would blow up your own king is illegal.',
      'Kings standing next to each other cannot give check, because neither may capture.',
      'Habit warning: in normal chess a trade is not a bomb. Count the blast squares before you capture.',
    ],
  },
  {
    id: 'crazyhouse',
    name: 'Crazyhouse',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    double: true,
    enPassant: true,
    castling: true,
    promote: ['q', 'r', 'b', 'n'],
    family: 'Tactics',
    drops: true,
    blurb: 'Captured pieces change sides and can be dropped back in. Attacks never run out of fuel.',
    trains: 'Mating attacks and king safety: you count attackers and defenders, including the pieces in each pocket.',
    notes: [
      'When you capture a piece it goes to your pocket in your colour.',
      'Instead of moving, you may drop a pocket piece on any empty square. Pawns may not be dropped on the first or last rank.',
      'A drop may block a check or give one, and a dropped piece can give checkmate.',
      'A promoted piece returns to the pocket as a pawn when it is captured.',
      'Habit warning: in normal chess a sacrifice must pay off on the board. Here the piece comes back to your opponent.',
      ...common,
    ],
  },
  {
    id: 'marseillais',
    name: 'Double move',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    double: true,
    enPassant: false,
    castling: true,
    promote: ['q', 'r', 'b', 'n'],
    family: 'Tactics',
    doubleMove: true,
    blurb: 'Marseillais chess: each turn is two moves. Two-move combinations become one turn.',
    trains: 'Calculating two moves ahead at once, and spotting the double threats your opponent can make in one turn.',
    notes: [
      'Each side makes two moves per turn. White’s first turn is a single move, to keep it fair.',
      'If your first move gives check, your turn ends at once.',
      'If you are in check, your first move must get out of it. Neither move may leave your king in check.',
      'No en passant in this version. Castling counts as one move.',
      ...common,
    ],
  },
  {
    id: 'cylinder',
    name: 'Cylinder',
    short: '8 × 8',
    width: 8,
    height: 8,
    back: 'rnbqkbnr'.split(''),
    double: true,
    enPassant: true,
    castling: true,
    promote: ['q', 'r', 'b', 'n'],
    family: 'Tactics',
    cylinder: true,
    blurb: 'The a- and h-files touch. Pieces wrap around the side edges, so attacks come from both directions.',
    trains: 'Board vision: checking lines and forks that wrap around the edge break the habit of treating the side files as walls.',
    notes: [
      'The board is a cylinder: the a-file is next to the h-file. Moving off one side brings a piece in on the other.',
      'Rooks, bishops, queens, knights, kings and pawn captures all wrap. Pieces still stop at the first and last ranks.',
      'Castling works as in normal chess, without wrapping.',
      ...common,
    ],
  },
]
export const standard: Rules = {
  ...variants.find((v) => v.id === 'threecheck')!,
  id: 'standard',
  name: 'Standard',
  checks: undefined,
  family: 'Classic',
  blurb: '',
  notes: [],
}

export const fileName = (x: number) => 'abcdefghijkl'[x]
export const squareName = (rules: Rules, i: number) => fileName(i % rules.width) + (Math.floor(i / rules.width) + 1)
export const other = (c: Side): Side => (c === 'w' ? 'b' : 'w')

export function shuffle960(random = Math.random) {
  const row: string[] = Array(8).fill('')
  const free = () => row.flatMap((p, i) => (p ? [] : [i]))
  const at = (list: number[]) => list[Math.floor(random() * list.length)]
  row[at([0, 2, 4, 6])] = 'b'
  row[at([1, 3, 5, 7])] = 'b'
  row[at(free())] = 'q'
  row[at(free())] = 'n'
  row[at(free())] = 'n'
  const [a, b, c] = free()
  row[a] = 'r'
  row[b] = 'k'
  row[c] = 'r'
  return row
}

export function setup(rules: Rules, back?: string[]): Position {
  if (rules.start) return fromFen(rules.start, rules)
  const { width: w, height: h } = rules
  const order = back ?? (rules.back === 'random' ? shuffle960() : rules.back)
  const board: (Man | null)[] = Array(w * h).fill(null)
  for (let x = 0; x < w; x++) {
    board[x] = { type: order[x], color: 'w' }
    board[w + x] = { type: 'p', color: 'w' }
    board[(h - 2) * w + x] = { type: 'p', color: 'b' }
    board[(h - 1) * w + x] = { type: order[x], color: 'b' }
  }
  const pos: Position = {
    rules,
    board,
    turn: 'w',
    ep: -1,
    castle: '',
    half: 0,
    checks: { w: 0, b: 0 },
    seen: [],
  }
  pos.castle = readCastle(pos, rules.castling ? 'KQkq' : '-')
  if (rules.drops) {
    pos.pocket = { w: '', b: '' }
    pos.promoted = []
  }
  if (rules.doubleMove) pos.single = true
  pos.seen = [positionKey(pos)]
  return pos
}

/** Only mirrored 8 x 8 back ranks have the 960 standard starts. Horde, Racing Kings and larger boards get an E-Chess shuffle. */
export const shuffleLabel = (rules: Rules) =>
  rules.width === 8 && rules.height === 8 && !rules.start ? '960' : 'Shuffled'

/**
 * Shuffles a back rank: two bishops (and two Wizards) go on opposite colours and the
 * king stands between the rooks when the army has both. Other pieces go anywhere.
 */
export function shuffleBack(back: string[], random = Math.random) {
  const pick = (n: number) => Math.floor(random() * n)
  const pairOk = (row: string[], t: string) => {
    const at = row.flatMap((p, x) => (p === t ? [x % 2] : []))
    return at.length !== 2 || at[0] !== at[1]
  }
  for (;;) {
    const row = [...back]
    for (let i = row.length - 1; i > 0; i--) {
      const j = pick(i + 1)
      ;[row[i], row[j]] = [row[j], row[i]]
    }
    const rooks = row.flatMap((p, x) => (p === 'r' ? [x] : []))
    const k = row.indexOf('k')
    const between = rooks.length !== 2 || k < 0 || (rooks[0] < k && k < rooks[1])
    if (between && pairOk(row, 'b') && pairOk(row, 'w')) return row
  }
}

/** Racing Kings: White's eight pieces shuffled on e1-h2, Black mirrored on a1-d2. */
function racingStart(rules: Rules, random: () => number) {
  const army = 'kqrrbbnn'.split('')
  for (;;) {
    for (let i = army.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[army[i], army[j]] = [army[j], army[i]]
    }
    // Slot s: file 4 + (s % 4), rank s < 4 ? 0 : 1. Bishops must sit on opposite colours.
    const colour = (s: number) => (4 + (s % 4) + (s < 4 ? 0 : 1)) % 2
    const bishops = army.flatMap((p, s) => (p === 'b' ? [colour(s)] : []))
    if (bishops[0] === bishops[1]) continue
    const board: (Man | null)[] = Array(rules.width * rules.height).fill(null)
    army.forEach((type, s) => {
      const x = 4 + (s % 4),
        y = s < 4 ? 0 : 1
      board[y * rules.width + x] = { type, color: 'w' }
      board[y * rules.width + 7 - x] = { type, color: 'b' }
    })
    const pos: Position = { rules, board, turn: 'w', ep: -1, castle: '', half: 0, checks: { w: 0, b: 0 }, seen: [] }
    return pos
  }
}

/** A position is a fair start when nobody is in check and the side to move cannot win at once. */
export function fairStart(pos: Position) {
  if (!pos.rules.antichess && (inCheck(pos, 'w') || inCheck(pos, 'b'))) return false
  const moves = legal(pos)
  if (!moves.length) return false
  return !moves.some((m) => winsAtOnce(pos, m))
}

/**
 * Whether a move wins on the spot: the same answer as status(apply(pos, m)).winner === pos.turn,
 * but the full status, which generates every reply, only runs for moves that give check or
 * reach a goal. Tests compare the two on positions from bot games in every variant.
 */
export function winsAtOnce(pos: Position, m: VMove) {
  const next = apply(pos, m, false)
  const r = pos.rules
  const me = pos.turn,
    them = other(me)
  if (r.atomic && kingOf(next, them) < 0) return true
  if (r.goal === 'hill' && onHill(next, me)) return true
  if (r.goal === 'horde' && me === 'b' && !next.board.some((p) => p?.color === 'w')) return true
  if (r.goal === 'race' && lastRank(next, me)) return status(next).winner === me
  if (r.checks && pos.checks[me] + 1 >= r.checks && inCheck(next, them)) return true
  if (r.antichess || !inCheck(next, them)) return false
  return status(next).winner === me
}

/**
 * A shuffled start for any variant. Pass a seeded random function to repeat a start.
 * Castling, where the variant has it, follows the Chess960 rules from the new squares.
 */
export function shuffledStart(rules: Rules, random = Math.random): Position {
  for (;;) {
    let pos: Position
    if (rules.goal === 'race') pos = racingStart(rules, random)
    else if (rules.goal === 'horde') {
      const black = shuffleBack('rnbqkbnr'.split(''), random).join('')
      const white = (rules.start ?? '').split(' ')[0].split('/').slice(1).join('/')
      pos = fromFen(black + '/' + white + ' w kq - 0 1', rules)
    } else {
      const base = rules.back === 'random' ? 'rnbqkbnr'.split('') : rules.back
      pos = setup({ ...rules, start: undefined }, shuffleBack(base, random))
      pos.rules = rules
    }
    pos.seen = [positionKey(pos)]
    if (fairStart(pos)) return pos
  }
}

const backRank = (rules: Rules, c: Side) => (c === 'w' ? 0 : rules.height - 1)
/** The rooks of colour c on its back rank, by file. */
function homeRooks(pos: Position, c: Side) {
  const { width: w } = pos.rules
  const row = backRank(pos.rules, c) * w
  const files: number[] = []
  for (let x = 0; x < w; x++) {
    const p = pos.board[row + x]
    if (p?.type === 'r' && p.color === c) files.push(x)
  }
  return files
}
/** Turns a FEN castling field (KQkq, or X-FEN/Shredder file letters) into rook-file rights. */
export function readCastle(pos: Position, field: string) {
  const { width: w, castling } = pos.rules
  if (!castling || !field || field === '-') return ''
  const out: string[] = []
  for (const ch of field) {
    const c: Side = ch === ch.toUpperCase() ? 'w' : 'b'
    const k = kingOf(pos, c)
    const row = backRank(pos.rules, c)
    if (k < 0 || Math.floor(k / w) !== row) continue
    const rooks = homeRooks(pos, c)
    const up = ch.toUpperCase()
    let file = -1
    if (up === 'K') file = rooks.filter((x) => x > k % w).pop() ?? -1
    else if (up === 'Q') file = rooks.find((x) => x < k % w) ?? -1
    else if (up >= 'A' && up <= 'L') file = up.charCodeAt(0) - 65
    if (file < 0 || !rooks.includes(file) || file === k % w) continue
    const letter = c === 'w' ? fileName(file).toUpperCase() : fileName(file)
    if (!out.includes(letter)) out.push(letter)
  }
  return out.join('')
}
/** Writes rights as KQkq when the rook is the outermost one on its side, else as its file letter. */
export function writeCastle(pos: Position) {
  const { width: w } = pos.rules
  const parts: [number, string][] = []
  for (const letter of pos.castle) {
    const c: Side = letter === letter.toUpperCase() ? 'w' : 'b'
    const file = letter.toLowerCase().charCodeAt(0) - 97
    const k = kingOf(pos, c) % w
    const rooks = homeRooks(pos, c)
    const king = file > k
    const outer = king ? rooks.filter((x) => x > k).pop() : rooks.find((x) => x < k)
    const text = outer === file ? (king ? 'K' : 'Q') : fileName(file).toUpperCase()
    parts.push([(c === 'w' ? 0 : 2) + (king ? 0 : 1), c === 'w' ? text : text.toLowerCase()])
  }
  return parts.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('')
}

/** Reads the board, turn, castling and en passant fields of an 8x8 FEN. */
export function fromFen(fen: string, rules = standard): Position {
  const [field, turn = 'w', castle = '-', ep = '-', half = '0'] = fen.trim().split(/\s+/)
  const { placement, pocket } = splitPocket(field, rules)
  const rows = placement.split('/')
  const board: (Man | null)[] = Array(rules.width * rules.height).fill(null)
  const promoted: number[] = []
  rows.forEach((row, r) => {
    let x = 0
    const y = rules.height - 1 - r
    for (const ch of row.match(/\d+|./g) ?? []) {
      if (/\d/.test(ch)) x += +ch
      else if (ch === '~') promoted.push(y * rules.width + x - 1)
      else {
        board[y * rules.width + x] = { type: ch.toLowerCase(), color: ch === ch.toLowerCase() ? 'b' : 'w' }
        x++
      }
    }
  })
  const pos: Position = {
    rules,
    board,
    turn: turn as Side,
    ep: ep === '-' ? -1 : (+ep.slice(1) - 1) * rules.width + ep.charCodeAt(0) - 97,
    castle: '',
    half: +half || 0,
    checks: { w: 0, b: 0 },
    seen: [],
  }
  pos.castle = readCastle(pos, castle)
  if (rules.drops) {
    pos.pocket = { w: [...pocket].filter((c) => c !== c.toLowerCase()).join('').toLowerCase(), b: [...pocket].filter((c) => c === c.toLowerCase()).join('') }
    pos.promoted = promoted
  }
  pos.seen = [positionKey(pos)]
  return pos
}
/** Separates a Crazyhouse pocket, written [QRp] after the board or as an extra rank, from the board. */
export function splitPocket(field: string, rules: Rules) {
  const bracket = field.match(/^(.*?)\[([a-z]*)\]$/i)
  if (bracket) return { placement: bracket[1], pocket: bracket[2] }
  const rows = field.split('/')
  if (rows.length === rules.height + 1 && /^[a-z]*$/i.test(rows[rules.height]))
    return { placement: rows.slice(0, rules.height).join('/'), pocket: rows[rules.height] }
  return { placement: field, pocket: '' }
}
export function toFen(pos: Position) {
  const { width: w, height: h } = pos.rules
  const rows: string[] = []
  for (let y = h - 1; y >= 0; y--) {
    let row = '',
      gap = 0
    for (let x = 0; x < w; x++) {
      const p = pos.board[y * w + x]
      if (!p) gap++
      else {
        if (gap) row += gap
        gap = 0
        row += p.color === 'w' ? p.type.toUpperCase() : p.type
        if (pos.promoted?.includes(y * w + x)) row += '~'
      }
    }
    rows.push(row + (gap || ''))
  }
  const sort = (t: string) => [...t].sort((a, b) => 'qrbnp'.indexOf(a) - 'qrbnp'.indexOf(b)).join('')
  const pocket = pos.pocket ? '[' + sort(pos.pocket.w).toUpperCase() + sort(pos.pocket.b) + ']' : ''
  return [rows.join('/') + pocket, pos.turn, writeCastle(pos) || '-', pos.ep < 0 ? '-' : squareName(pos.rules, pos.ep), pos.half, 1].join(' ')
}
export const positionKey = (pos: Position) => toFen(pos).split(' ').slice(0, 4).join(' ') + (pos.second ? ' 2' : '')

/** Does the piece on `from` attack `to`, given the current blockers? Pawns attack diagonally forward. */
export function attacks(pos: Position, from: number, to: number) {
  const p = pos.board[from]
  if (!p || from === to) return false
  if (pos.rules.cylinder) return wrapAttacks(pos, from, to)
  const w = pos.rules.width
  const fx = from % w,
    fy = Math.floor(from / w),
    dx = (to % w) - fx,
    dy = Math.floor(to / w) - fy
  if (p.type === 'p') return Math.abs(dx) === 1 && dy === (p.color === 'w' ? 1 : -1)
  const s = shapes[p.type]
  if (s.leaps.some(([a, b]) => a === dx && b === dy)) return true
  if (!s.slides.length) return false
  const n = Math.max(Math.abs(dx), Math.abs(dy))
  if (n > s.range) return false
  const sx = Math.sign(dx),
    sy = Math.sign(dy)
  if (sx * n !== dx || sy * n !== dy || !s.slides.some(([a, b]) => a === sx && b === sy)) return false
  for (let k = 1; k < n; k++) if (pos.board[(fy + sy * k) * w + fx + sx * k]) return false
  return true
}
/** attacks() on a cylinder board, where files wrap around. */
function wrapAttacks(pos: Position, from: number, to: number) {
  const p = pos.board[from]!
  const { width: w, height: h } = pos.rules
  const fx = from % w,
    fy = Math.floor(from / w),
    tx = to % w,
    ty = Math.floor(to / w)
  const dx = (tx - fx + w) % w
  if (p.type === 'p') return (dx === 1 || dx === w - 1) && ty - fy === (p.color === 'w' ? 1 : -1)
  const s = shapes[p.type]
  if (s.leaps.some(([a, b]) => (fx + a + w * 4) % w === tx && fy + b === ty)) return true
  for (const [a, b] of s.slides)
    for (let k = 1; k <= s.range; k++) {
      const y = fy + b * k
      if (y < 0 || y >= h) break
      const t = y * w + ((fx + a * k) % w + w) % w
      if (t === from) break
      if (t === to) return true
      if (pos.board[t]) break
    }
  return false
}
export function attackers(pos: Position, sq: number, by: Side) {
  const out: number[] = []
  pos.board.forEach((p, i) => {
    if (p?.color === by && attacks(pos, i, sq)) out.push(i)
  })
  return out
}
/** In Atomic a king never captures, so it attacks nothing, and a square next to the enemy king is safe. */
export const attacked = (pos: Position, sq: number, by: Side) =>
  pos.rules.atomic
    ? !touchesKing(pos, sq, by) && pos.board.some((p, i) => p?.color === by && p.type !== 'k' && attacks(pos, i, sq))
    : pos.board.some((p, i) => p?.color === by && attacks(pos, i, sq))
/**
 * Whether a square the castling king crosses is attacked. In Atomic, as in python-chess and
 * lichess, squares next to the enemy king are safe, attacks are seen through the king's start
 * square, and the landing square is tested with the rook already on its new square.
 */
function pathAttacked(pos: Position, sq: number, by: Side, rook: [number, number], last: boolean) {
  if (!pos.rules.atomic) return attacked(pos, sq, by)
  const k = kingOf(pos, other(by))
  const board = pos.board.slice()
  const r = board[rook[0]]
  board[k] = null
  if (last) {
    board[rook[0]] = null
    board[rook[1]] = r
  }
  return attacked({ ...pos, board }, sq, by)
}
function touchesKing(pos: Position, sq: number, c: Side) {
  const k = kingOf(pos, c)
  const w = pos.rules.width
  return k >= 0 && Math.abs((k % w) - (sq % w)) <= 1 && Math.abs(Math.floor(k / w) - Math.floor(sq / w)) <= 1
}
export const kingOf = (pos: Position, c: Side) => pos.board.findIndex((p) => p?.type === 'k' && p.color === c)
export function inCheck(pos: Position, c = pos.turn) {
  const k = kingOf(pos, c)
  return k >= 0 && attacked(pos, k, other(c))
}

/** Squares a piece could move to on an otherwise unchanged board, ignoring checks. */
export function reach(pos: Position, from: number) {
  const p = pos.board[from]
  if (!p) return []
  const { width: w, height: h } = pos.rules
  const x = from % w,
    y = Math.floor(from / w)
  const out: number[] = []
  const wrap = !!pos.rules.cylinder
  const inside = (a: number, b: number) => (wrap || (a >= 0 && a < w)) && b >= 0 && b < h
  const at = (a: number, b: number) => b * w + (((a % w) + w) % w)
  if (p.type === 'p') {
    const dir = p.color === 'w' ? 1 : -1
    const one = (y + dir) * w + x
    if (inside(x, y + dir) && !pos.board[one]) {
      out.push(one)
      const home = p.color === 'w' ? 1 : h - 2
      const two = (y + 2 * dir) * w + x
      const horde = pos.rules.goal === 'horde' && p.color === 'w' && y === 0
      if (pos.rules.double && (y === home || horde) && inside(x, y + 2 * dir) && !pos.board[two]) out.push(two)
    }
    for (const sx of [-1, 1]) {
      if (!inside(x + sx, y + dir)) continue
      const t = at(x + sx, y + dir)
      if ((pos.board[t] && pos.board[t]!.color !== p.color) || t === pos.ep) out.push(t)
    }
    return out
  }
  const s = shapes[p.type]
  for (const [a, b] of s.leaps)
    if (inside(x + a, y + b)) {
      const t = at(x + a, y + b)
      if (pos.board[t]?.color !== p.color && !out.includes(t)) out.push(t)
    }
  for (const [a, b] of s.slides)
    for (let k = 1; k <= s.range && inside(x + a * k, y + b * k); k++) {
      const t = at(x + a * k, y + b * k)
      if (t === from || pos.board[t]?.color === p.color) break
      if (!out.includes(t)) out.push(t)
      if (pos.board[t]) break
    }
  return out
}

function pseudo(pos: Position) {
  const { width: w, height: h } = pos.rules
  const moves: VMove[] = []
  pos.board.forEach((p, from) => {
    if (p?.color !== pos.turn) return
    for (const to of reach(pos, from)) {
      const target = pos.board[to]
      const ep = p.type === 'p' && to === pos.ep && !target
      const base: VMove = { from, to, piece: p.type, captured: ep ? 'p' : target?.type, ep: ep || undefined }
      if (pos.rules.atomic && p.type === 'k' && base.captured) continue
      const last = Math.floor(to / w) === (p.color === 'w' ? h - 1 : 0)
      if (p.type === 'p' && last) for (const promo of pos.rules.promote) moves.push({ ...base, promo })
      else moves.push(base)
    }
  })
  // Castling, including Chess960: the king lands on the c or g file (c or i on 10 files) and the
  // rook next to it on the inside, wherever they started. Every square either piece crosses or
  // lands on must be empty apart from those two, and the king may not pass an attacked square.
  // The king may stay where it is; legal() then checks the king is safe after the rook moves.
  if (pos.castle) {
    const c = pos.turn
    const k = kingOf(pos, c)
    const row = backRank(pos.rules, c) * w
    const enemy = other(c)
    for (const letter of pos.castle) {
      if ((letter === letter.toUpperCase()) !== (c === 'w') || k < 0 || Math.floor(k / w) * w !== row) continue
      const rook = row + letter.toLowerCase().charCodeAt(0) - 97
      if (pos.board[rook]?.type !== 'r' || pos.board[rook]?.color !== c) continue
      const king = rook > k
      const to = row + (king ? w - 2 : 2)
      const rookTo = row + (king ? w - 3 : 3)
      const span = [k, to, rook, rookTo]
      let clear = true
      for (let i = Math.min(...span); i <= Math.max(...span); i++) if (i !== k && i !== rook && pos.board[i]) clear = false
      const step = Math.sign(to - k)
      for (let i = k; clear; i += step) {
        if (pathAttacked(pos, i, enemy, [rook, rookTo], i === to)) clear = false
        if (i === to) break
      }
      if (clear) moves.push({ from: k, to, piece: 'k', rook: [rook, rookTo] })
    }
  }
  // Crazyhouse drops: any pocket piece on any empty square, but no pawns on the first or last rank.
  const pocket = pos.pocket?.[pos.turn]
  if (pocket)
    for (const piece of new Set(pocket))
      pos.board.forEach((sq, to) => {
        const y = Math.floor(to / w)
        if (!sq && !(piece === 'p' && (y === 0 || y === h - 1))) moves.push({ from: -1, to, piece, drop: true })
      })
  return moves
}

export function apply(pos: Position, m: VMove, record = true): Position {
  const { width: w } = pos.rules
  const board = pos.board.slice()
  if (m.drop) return finish(pos, m, board, pos.castle, -1, record)
  const p = board[m.from]!
  if (m.rook) {
    // Lift both pieces before placing either: in Chess960 they may land on each other's squares.
    const rook = board[m.rook[0]]
    board[m.from] = null
    board[m.rook[0]] = null
    board[m.to] = p
    board[m.rook[1]] = rook
  } else {
    board[m.to] = m.promo ? { type: m.promo, color: p.color } : p
    board[m.from] = null
  }
  if (m.ep) board[m.to + (p.color === 'w' ? -w : w)] = null
  // Atomic: the capturing piece and every non-pawn piece around the target square explode.
  if (pos.rules.atomic && m.captured) {
    const tx = m.to % w,
      ty = Math.floor(m.to / w)
    board[m.to] = null
    for (let y = ty - 1; y <= ty + 1; y++)
      for (let x = tx - 1; x <= tx + 1; x++) {
        if (x < 0 || y < 0 || x >= w || y >= pos.rules.height) continue
        if (board[y * w + x] && board[y * w + x]!.type !== 'p') board[y * w + x] = null
      }
  }
  let castle = pos.castle
  if (castle) {
    if (p.type === 'k') castle = castle.replace(p.color === 'w' ? /[A-L]/g : /[a-l]/g, '')
    // A right ends when its rook leaves home or is captured there.
    castle = [...castle]
      .filter((letter) => {
        const c: Side = letter === letter.toUpperCase() ? 'w' : 'b'
        const sq = backRank(pos.rules, c) * w + letter.toLowerCase().charCodeAt(0) - 97
        return m.from !== sq && m.to !== sq
      })
      .join('')
    // Atomic explosions can remove a king or rook without either moving.
    if (pos.rules.atomic && m.captured)
      castle = [...castle]
        .filter((letter) => {
          const c: Side = letter === letter.toUpperCase() ? 'w' : 'b'
          const sq = backRank(pos.rules, c) * w + letter.toLowerCase().charCodeAt(0) - 97
          return board[sq]?.type === 'r' && board[sq]?.color === c && kingOf({ ...pos, board }, c) >= 0
        })
        .join('')
  }
  // Record an en passant square only when an enemy pawn could use it, as FEN does.
  const x = m.to % w
  const cyl = pos.rules.cylinder
  const ep =
    pos.rules.enPassant &&
    p.type === 'p' &&
    Math.abs(m.to - m.from) === 2 * w &&
    [x - 1, x + 1].some((f) => {
      if (cyl) f = (f + w) % w
      return f >= 0 && f < w && board[m.to - x + f]?.type === 'p' && board[m.to - x + f]?.color !== p.color
    })
      ? (m.to + m.from) / 2
      : -1
  return finish(pos, m, board, castle, ep, record)
}

/** Shared end of apply(): pockets, promoted marks, the move clock, whose turn it is, and the record. */
function finish(pos: Position, m: VMove, board: (Man | null)[], castle: string, ep: number, record = true): Position {
  const w = pos.rules.width
  const next: Position = {
    rules: pos.rules,
    board,
    turn: other(pos.turn),
    ep,
    castle,
    half: m.piece === 'p' || m.captured ? 0 : pos.half + 1,
    checks: pos.checks,
    seen: pos.seen,
  }
  if (pos.pocket) {
    const pocket = { ...pos.pocket }
    let promoted = pos.promoted ?? []
    if (m.drop) {
      board[m.to] = { type: m.piece, color: pos.turn }
      pocket[pos.turn] = pocket[pos.turn].replace(m.piece, '')
    } else {
      const taken = m.ep ? m.to + (pos.turn === 'w' ? -w : w) : m.to
      if (m.captured) pocket[pos.turn] += promoted.includes(taken) ? 'p' : m.captured
      promoted = promoted.filter((sq) => sq !== taken && sq !== m.to)
      const moved = (sq: number, to: number) => (promoted = promoted.map((s) => (s === sq ? to : s)))
      if (m.rook) {
        const king = promoted.includes(m.from),
          rook = promoted.includes(m.rook[0])
        promoted = promoted.filter((sq) => sq !== m.from && sq !== m.rook![0])
        if (king) promoted.push(m.to)
        if (rook) promoted.push(m.rook[1])
      } else moved(m.from, m.to)
      if (m.promo) promoted = [...promoted, m.to]
    }
    next.pocket = pocket
    next.promoted = promoted
  }
  // Marseillais: the mover keeps the turn after a first move that gives no check.
  if (pos.rules.doubleMove && !pos.single && !pos.second && !inCheck(next, other(pos.turn))) {
    next.turn = pos.turn
    next.second = true
  }
  if (record) {
    if (!pos.rules.antichess && inCheck(next)) next.checks = { ...pos.checks, [pos.turn]: pos.checks[pos.turn] + 1 }
    next.seen = [...pos.seen, positionKey(next)]
  }
  return next
}

export function legal(pos: Position, from?: number) {
  let moves = pseudo(pos)
  if (pos.rules.antichess) {
    if (moves.some((m) => m.captured)) moves = moves.filter((m) => m.captured)
  } else if (pos.rules.atomic)
    // Atomic: never blow up your own king; blowing up the enemy king wins even out of check.
    moves = moves.filter((m) => {
      const next = apply(pos, m, false)
      if (kingOf(next, pos.turn) < 0) return false
      return kingOf(next, other(pos.turn)) < 0 || !inCheck(next, pos.turn)
    })
  else
    moves = moves.filter((m) => {
      const next = apply(pos, m, false)
      return !inCheck(next, pos.turn) && !(pos.rules.noChecks && inCheck(next, other(pos.turn)))
    })
  return from === undefined ? moves : moves.filter((m) => m.from === from)
}
const onHill = (pos: Position, c: Side) => {
  const k = kingOf(pos, c)
  const w = pos.rules.width
  return k >= 0 && [3, 4].includes(k % w) && [3, 4].includes(Math.floor(k / w))
}
const lastRank = (pos: Position, c: Side) => {
  const k = kingOf(pos, c)
  return k >= 0 && Math.floor(k / pos.rules.width) === pos.rules.height - 1
}

export type Status = { over: boolean; winner?: Side; reason: string }
export function status(pos: Position): Status {
  const target = pos.rules.checks
  if (target) {
    for (const c of ['w', 'b'] as Side[])
      if (pos.checks[c] >= target) return { over: true, winner: c, reason: 'third check' }
  }
  const { goal, antichess } = pos.rules
  if (pos.rules.atomic)
    for (const c of ['w', 'b'] as Side[])
      if (kingOf(pos, c) < 0) return { over: true, winner: other(c), reason: 'blowing up the king' }
  if (goal === 'hill')
    for (const c of ['w', 'b'] as Side[]) if (onHill(pos, c)) return { over: true, winner: c, reason: 'reaching the hill' }
  if (goal === 'horde' && !pos.board.some((p) => p?.color === 'w'))
    return { over: true, winner: 'b', reason: 'capturing the whole horde' }
  if (goal === 'race') {
    const w = lastRank(pos, 'w'),
      b = lastRank(pos, 'b')
    if (w && b) return { over: true, reason: 'both kings arriving' }
    if (b) return { over: true, winner: 'b', reason: 'winning the race' }
    // White got there first: Black may still draw by arriving on the very next move.
    if (w && (pos.turn === 'w' || !legal(pos).some((m) => m.piece === 'k' && Math.floor(m.to / pos.rules.width) === pos.rules.height - 1)))
      return { over: true, winner: 'w', reason: 'winning the race' }
  }
  if (antichess && !pos.board.some((p) => p?.color === pos.turn))
    return { over: true, winner: pos.turn, reason: 'losing every piece' }
  const moves = legal(pos)
  if (!moves.length && antichess) return { over: true, winner: pos.turn, reason: 'having no legal move' }
  if (!moves.length)
    return inCheck(pos)
      ? { over: true, winner: other(pos.turn), reason: 'checkmate' }
      : { over: true, reason: 'stalemate' }
  if (pos.half >= 100) return { over: true, reason: 'the 50-move rule' }
  const key = pos.seen.at(-1)
  if (pos.seen.filter((s) => s === key).length >= 3) return { over: true, reason: 'threefold repetition' }
  if (!antichess && !goal && pos.board.every((p) => !p || p.type === 'k')) return { over: true, reason: 'bare kings' }
  return { over: false, reason: '' }
}

export function san(pos: Position, m: VMove) {
  const name = squareName.bind(null, pos.rules)
  let text: string
  if (m.drop) text = m.piece.toUpperCase() + '@' + name(m.to)
  else if (m.rook) text = m.rook[0] > m.from ? 'O-O' : 'O-O-O'
  else if (m.piece === 'p') text = (m.captured ? fileName(m.from % pos.rules.width) + 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '')
  else {
    const rivals = legal(pos).filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from)
    const w = pos.rules.width
    let hint = ''
    if (rivals.length) {
      if (rivals.every((o) => o.from % w !== m.from % w)) hint = fileName(m.from % w)
      else if (rivals.every((o) => Math.floor(o.from / w) !== Math.floor(m.from / w))) hint = name(m.from).slice(1)
      else hint = name(m.from)
    }
    // The chancellor is stored as 'e' but written C, as on its badge.
    text = (m.piece === 'e' ? 'C' : m.piece.toUpperCase()) + hint + (m.captured ? 'x' : '') + name(m.to)
  }
  const next = apply(pos, m)
  const end = status(next)
  if (end.winner === pos.turn && (end.reason === 'checkmate' || end.reason === 'blowing up the king')) text += '#'
  else if (!pos.rules.antichess && inCheck(next, other(pos.turn))) text += '+'
  return text
}

// --- Experimental sparring bot: small alpha-beta search on material and activity. ---
function evaluate(pos: Position) {
  const { width: w, height: h } = pos.rules
  let score = 0
  pos.board.forEach((p, i) => {
    if (!p) return
    const x = i % w,
      y = Math.floor(i / w)
    let v = (p.type === 'k' && pos.rules.antichess ? 3 : values[p.type]) * 100
    const centre = -(Math.abs(x - (w - 1) / 2) + Math.abs(y - (h - 1) / 2))
    if (p.type !== 'k') v += centre * (p.type === 'p' ? 1 : 4)
    if (p.type === 'p') v += (p.color === 'w' ? y : h - 1 - y) * 6
    if (p.type === 'k') v -= centre * 3 * (pos.board.filter(Boolean).length > 12 ? -1 : 1)
    score += p.color === 'w' ? v : -v
  })
  if (pos.pocket) for (const c of ['w', 'b'] as Side[]) for (const t of pos.pocket[c]) score += (c === 'w' ? 1 : -1) * values[t] * 90
  if (pos.rules.antichess) score = -score
  if (pos.rules.checks) score += (pos.checks.w - pos.checks.b) * 220
  for (const c of ['w', 'b'] as Side[]) {
    const k = kingOf(pos, c)
    if (k < 0) continue
    const sign = c === 'w' ? 1 : -1
    const x = k % w,
      y = Math.floor(k / w)
    if (pos.rules.goal === 'race') score += sign * y * 90
    if (pos.rules.goal === 'hill') score -= sign * (Math.abs(x - 3.5) + Math.abs(y - 3.5)) * 40
  }
  return pos.turn === 'w' ? score : -score
}
function order(moves: VMove[]) {
  return moves.sort((a, b) => (b.captured ? values[b.captured] * 10 - values[b.piece] : 0) - (a.captured ? values[a.captured] * 10 - values[a.piece] : 0) + ((b.promo ? 50 : 0) - (a.promo ? 50 : 0)))
}
/** Search limits: a node count and a clock deadline in milliseconds (performance.now()). */
type Budget = { nodes: number; until: number }
function spent(b: Budget) {
  if (b.nodes <= 0) return true
  // Reading the clock is slow next to a node, so look every 64 nodes.
  if ((b.nodes & 63) === 0 && performance.now() > b.until) {
    b.nodes = 0
    return true
  }
  return false
}
function search(pos: Position, depth: number, alpha: number, beta: number, budget: Budget): number {
  budget.nodes--
  // Out of nodes or time: score the position as it stands instead of generating replies.
  if (spent(budget)) return evaluate(pos)
  const r = pos.rules
  const st = r.checks || r.goal || r.antichess || r.atomic ? status(pos) : undefined
  if (st?.over) return st.winner ? (st.winner === pos.turn ? 99999 + depth : -99999 - depth) : 0
  const moves = legal(pos)
  if (!moves.length) return r.antichess ? 99999 : inCheck(pos) ? -99999 - depth : 0
  if (depth <= 0 || budget.nodes <= 0) {
    // Settle hanging captures one ply further.
    let best = evaluate(pos)
    if (depth < -1 || budget.nodes <= 0) return best
    if (best >= beta) return best
    alpha = Math.max(alpha, best)
    for (const m of order(moves.filter((m) => m.captured || m.promo))) {
      const v = child(apply(pos, m), pos, depth - 1, alpha, beta, budget)
      if (v > best) best = v
      if (v > alpha) alpha = v
      if (alpha >= beta) break
    }
    return best
  }
  let best = -Infinity
  for (const m of order(moves)) {
    const v = child(apply(pos, m), pos, depth - 1, alpha, beta, budget)
    if (v > best) best = v
    if (v > alpha) alpha = v
    if (alpha >= beta) break
  }
  return best
}
/** Scores a child from the parent's side: in Double move the same side may move again. */
function child(next: Position, pos: Position, depth: number, alpha: number, beta: number, budget: Budget) {
  return next.turn === pos.turn ? search(next, depth, alpha, beta, budget) : -search(next, depth, -beta, -alpha, budget)
}
export function botMove(pos: Position, level = 2, random = Math.random): VMove | undefined {
  const moves = order(legal(pos))
  if (!moves.length) return
  // Large boards and Crazyhouse drops make each node costly, so the clock caps the search too.
  const budget = { nodes: level >= 3 ? 60000 : 20000, until: performance.now() + (level >= 3 ? 2000 : level === 2 ? 1000 : 400) }
  const scored = moves.map((m) => ({ m, v: child(apply(pos, m), pos, level - 1, -Infinity, Infinity, budget) }))
  const top = Math.max(...scored.map((s) => s.v))
  // Level 1 sometimes misses a better move; higher levels pick among the best few.
  const slack = level === 1 ? 120 : 8
  const pool = scored.filter((s) => s.v >= top - slack)
  return pool[Math.floor(random() * pool.length)].m
}

/** Checks a pasted position against a variant's board size and kings before loading it. */
export function readPosition(text: string, rules: Rules): Position | string {
  const fields = text.trim().split(/\s+/)
  const { placement, pocket } = splitPocket(fields[0] ?? '', rules)
  if (pocket && !rules.drops) return 'Only Crazyhouse positions have a pocket.'
  if (!/^[pnbrq]*$/i.test(pocket)) return 'A pocket holds only pawns, knights, bishops, rooks and queens.'
  const rows = placement.split('/')
  if (rows.length !== rules.height) return 'This board needs ' + rules.height + ' ranks separated by /.'
  for (const row of rows) {
    const tokens = row.match(/\d+|./g) ?? []
    let n = 0
    for (const t of tokens) {
      if (/\d/.test(t)) n += +t
      else if (t === '~' && rules.drops) continue
      else if (!/[pnbrqkwdctae]/i.test(t)) return 'Unknown piece letter "' + t + '".'
      else n++
    }
    if (n !== rules.width) return 'Each rank needs ' + rules.width + ' squares; one has ' + n + '.'
  }
  if (fields[1] && !/^[wb]$/.test(fields[1])) return 'Side to move must be w or b.'
  const pos = fromFen([fields[0], fields[1] ?? 'w', fields[2] ?? '-', fields[3] ?? '-', fields[4] ?? '0'].join(' '), rules)
  if (pos.ep >= pos.board.length || pos.ep < -1 || Number.isNaN(pos.ep)) pos.ep = -1
  if (!rules.antichess) {
    const kings = (c: Side) => pos.board.filter((p) => p?.type === 'k' && p.color === c).length
    if (kings('b') !== 1 || (rules.goal !== 'horde' && kings('w') !== 1)) return 'Each royal side needs exactly one king.'
    if (inCheck(pos, other(pos.turn))) return 'The side that just moved is still in check.'
  }
  return pos
}

/** A PGN-style record with the variant and starting position in its headers. */
export function gameRecord(rules: Rules, start: Position, moves: string[], result = '*') {
  const body = moves.map((m, i) => (i % 2 ? m : i / 2 + 1 + '. ' + m)).join(' ')
  return [
    '[Event "E-Chess variant lab"]',
    '[Variant "' + rules.name + '"]',
    '[FEN "' + toFen(start) + '"]',
    '[Result "' + result + '"]',
    '',
    (body + ' ' + result).trim(),
  ].join('\n')
}
