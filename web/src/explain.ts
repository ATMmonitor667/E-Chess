import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { opponent, play, side } from './chess'
import { evaluate, type Analysis } from './engine'

// Every sentence here is a fact read from the position or from the engine's own line.
// When neither shows a concrete reason, the coach says so instead of inventing one.

export const grades = {
  best: 'Best move',
  excellent: 'Excellent',
  good: 'Good move',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
} as const
export type Grade = keyof typeof grades
export type Verdict = {
  grade: Grade
  san: string
  // The engine's choice, when it was a different and better move.
  better?: { san: string; lan: string }
  text: string[]
  bad: boolean
}
type Input = {
  start: string
  moves: string[]
  before: Analysis
  best: Analysis
  after: Analysis
}

const pieces: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}
const worth: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const list = (items: string[]) =>
  items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1)

// Chance of winning in percent, using the curve Lichess fits to its games.
export function chances(cp: number) {
  const bounded = Math.max(-2000, Math.min(2000, cp))
  return 100 / (1 + Math.exp(-0.00368208 * bounded))
}

// The most material the side to move can win by starting captures on one square.
export function exchange(board: Chess, square: Square): number {
  const captures = board.moves({ verbose: true }).filter((m) => m.to === square && m.captured)
  if (!captures.length) return 0
  const price = (m: Move) => (m.piece === 'k' ? 100 : worth[m.piece]) - (m.promotion === 'q' ? 0.5 : 0)
  const move = captures.reduce((a, b) => (price(b) < price(a) ? b : a))
  const next = new Chess(board.fen())
  next.move(move.san)
  const promoted = move.promotion ? worth[move.promotion] - 1 : 0
  return Math.max(0, worth[move.captured!] + promoted - exchange(next, square))
}

// The same position with the other side to move, to see what is threatened.
function pass(board: Chess) {
  if (board.isCheck()) return
  const parts = board.fen().split(' ')
  parts[1] = opponent(board.turn())
  parts[3] = '-'
  try {
    return new Chess(parts.join(' '))
  } catch {
    return
  }
}
function squares(board: Chess, color: Color) {
  return board
    .board()
    .flat()
    .filter((p) => p?.color === color)
    .map((p) => p!)
}

type Trade = { won: PieceSymbol[]; lost: PieceSymbol[]; net: number }
// Material changing hands in a line, up to the last point where no recapture is pending.
export function trade(fen: string, line: string[], me: Color): Trade {
  const board = new Chess(fen)
  const won: PieceSymbol[] = []
  const lost: PieceSymbol[] = []
  let promoted = 0
  let settled: Trade = { won: [], lost: [], net: 0 }
  for (const san of line) {
    const move = board.move(san)
    if (move.captured) (move.color === me ? won : lost).push(move.captured)
    if (move.promotion) promoted += (worth[move.promotion] - 1) * (move.color === me ? 1 : -1)
    if (exchange(board, move.to)) continue
    const sum = (p: PieceSymbol[]) => p.reduce((n, x) => n + worth[x], 0)
    const a = [...won]
    const b = [...lost]
    for (const type of won) {
      const twin = b.findIndex((x) => worth[x] === worth[type])
      if (twin < 0) continue
      b.splice(twin, 1)
      a.splice(a.indexOf(type), 1)
    }
    settled = { won: a, lost: b, net: sum(won) - sum(lost) + promoted }
  }
  return settled
}
function named(types: PieceSymbol[]) {
  return list(
    (['q', 'r', 'b', 'n', 'p'] as const).flatMap((type) => {
      const count = types.filter((t) => t === type).length
      if (!count) return []
      return count === 1 ? 'a ' + pieces[type] : (['two', 'three'][count - 2] ?? count) + ' ' + pieces[type] + 's'
    }),
  )
}

// Pieces hit at once by the piece on a square, when it can't simply be captured.
function fork(board: Chess, square: Square) {
  const attacker = board.get(square)
  if (!attacker || exchange(board, square)) return []
  const targets = squares(board, opponent(attacker.color)).filter(
    (p) =>
      p.type !== 'p' &&
      board.attackers(p.square, attacker.color).includes(square) &&
      (p.type === 'k' ||
        worth[p.type] > worth[attacker.type] ||
        !board.attackers(p.square, p.color).length),
  )
  return targets.length > 1 ? targets.map((p) => pieces[p.type]) : []
}
const homes: Record<Color, Record<string, PieceSymbol>> = {
  w: { b1: 'n', g1: 'n', c1: 'b', f1: 'b' },
  b: { b8: 'n', g8: 'n', c8: 'b', f8: 'b' },
}
function undeveloped(board: Chess, color: Color) {
  return Object.entries(homes[color]).filter(([sq, type]) => {
    const p = board.get(sq as Square)
    return p?.type === type && p.color === color
  }).length
}
function passed(board: Chess, square: Square, color: Color) {
  const file = square.charCodeAt(0)
  const rank = +square[1]
  return !squares(board, opponent(color)).some(
    (p) =>
      p.type === 'p' &&
      Math.abs(p.square.charCodeAt(0) - file) < 2 &&
      (color === 'w' ? +p.square[1] > rank : +p.square[1] < rank),
  )
}

// What a move achieves, strongest point first. Each entry completes "It ...".
// `cp` is the evaluation after it, so a line in a lost position is never sold as winning material.
export function purpose(fen: string, move: Move, line: string[], cp: number, previous?: Move): string[] {
  const me = move.color
  const them = opponent(me)
  const before = new Chess(fen)
  const after = new Chess(move.after)
  const facts: string[] = []
  if (after.isCheckmate()) return ['delivers checkmate']
  const result = trade(fen, [move.san, ...line], me)
  const recapture = move.captured && previous?.captured && previous.to === move.to
  if (move.promotion) facts.push('promotes to a ' + pieces[move.promotion])
  if (recapture) facts.push('takes back the ' + pieces[move.captured!] + ' on ' + move.to)
  else if (move.captured && !exchange(after, move.to))
    facts.push('wins a ' + pieces[move.captured] + ' that ' + side(them) + ' has no good way to take back')
  else if (result.net > 0 && result.won.length && cp >= 100)
    facts.push(
      'leads to winning ' +
        named(result.won) +
        (result.lost.length ? ' for ' + named(result.lost) : '') +
        ' in the line the engine expects',
    )
  else if (move.captured && line.length) {
    const reply = play(move.after, [line[0]]).history({ verbose: true })[0]
    if (reply.to === move.to && reply.captured)
      facts.push(
        move.piece === move.captured
          ? 'trades ' + pieces[move.piece] + 's'
          : (worth[move.piece] > worth[move.captured] + 1 ? 'gives up your ' : 'trades your ') + pieces[move.piece] + ' for a ' + pieces[move.captured],
      )
    else facts.push('captures a ' + pieces[move.captured])
  }
  const hit = fork(after, move.to)
  if (hit.length) facts.push('attacks the ' + list(hit) + ' at the same time')
  if (move.isKingsideCastle() || move.isQueensideCastle())
    facts.push('moves your king away from the centre and brings a rook into play')
  const idle = pass(before)
  if (idle && !move.captured) {
    if (exchange(idle, move.from) && !exchange(after, move.to))
      facts.push('gets your ' + pieces[move.piece] + ' out of danger')
    const saved = squares(before, me).find(
      (p) => p.square !== move.from && p.type !== 'k' && exchange(idle, p.square) && !exchange(after, p.square),
    )
    if (saved) facts.push('protects your ' + pieces[saved.type] + ' on ' + saved.square + ', which was under attack')
  }
  if (after.isCheck()) facts.push('gives check')
  const threat = pass(after)
  if (threat && !hit.length && !exchange(after, move.to)) {
    const target = squares(after, them)
      .filter(
        (p) =>
          p.type !== 'k' &&
          exchange(threat, p.square) &&
          !exchange(before, p.square) &&
          (!before.isCheck() || after.attackers(p.square, me).includes(move.to)),
      )
      .sort((a, b) => worth[b.type] - worth[a.type])[0]
    if (target) facts.push('threatens the ' + pieces[target.type] + ' on ' + target.square)
  }
  const centre = (['d4', 'e4', 'd5', 'e5'] as Square[]).filter(
    (sq) => sq !== move.to && after.attackers(sq, me).includes(move.to),
  )
  if (homes[me][move.from] === move.piece && +fen.split(' ')[5] <= 15)
    facts.push(
      'develops your ' + pieces[move.piece] + (centre.length ? ', where it covers ' + list(centre) : ''),
    )
  if (move.piece === 'p') {
    const start = move.from[1] === (me === 'w' ? '2' : '7')
    const bishop = after.get(((move.from[0] === 'e' ? 'f' : 'c') + (me === 'w' ? 1 : 8)) as Square)
    const central = 'de'.includes(move.from[0]) && start
    if (['d4', 'e4', 'd5', 'e5'].includes(move.to) && !move.captured)
      facts.push('puts a pawn in the centre')
    if (central && bishop?.type === 'b' && bishop.color === me) facts.push('opens a path for your bishop')
    if (!move.promotion && passed(after, move.to, me)) facts.push('advances a passed pawn')
  }
  if (move.piece === 'r' && move.from[0] !== move.to[0]) {
    const pawns = [...squares(after, 'w'), ...squares(after, 'b')].filter((p) => p.type === 'p')
    if (!pawns.some((p) => p.square[0] === move.to[0]))
      facts.push('puts your rook on the open ' + move.to[0] + '-file')
  }
  if (before.isCheck()) facts.push('gets your king out of check')
  return facts
}

// Observable costs of a quiet move. These are only used when the engine disliked it.
function drawback(board: Chess, move: Move, earlier: Move[]) {
  const me = move.color
  const waiting = undeveloped(board, me)
  const number = +move.before.split(' ')[5]
  const had = new Chess(move.before).getCastlingRights(me)
  const has = new Chess(move.after).getCastlingRights(me)
  const castled = move.isKingsideCastle() || move.isQueensideCastle()
  if (move.piece === 'k' && !castled && (had.k || had.q)) return 'Moving the king also gives up the right to castle.'
  if (move.piece === 'r' && ((had.k && !has.k) || (had.q && !has.q)))
    return 'Moving that rook also gives up the right to castle on that side.'
  if (number > 12 || waiting < 2 || move.captured) return
  const home = waiting + ' of your knights and bishops are still on their starting squares'
  if (move.piece === 'q') return 'The queen is out early while ' + home + '.'
  if (earlier.some((m) => m.color === me && m.to === move.from && m.piece === move.piece) && move.piece !== 'p')
    return 'You moved the same ' + pieces[move.piece] + ' again while ' + home + '.'
  if (move.piece === 'n' && 'ah'.includes(move.to[0]))
    return 'A knight on the edge of the board reaches fewer squares than one near the centre.'
  if (move.piece === 'p' && 'afgh'.includes(move.from[0]))
    return 'That pawn move does not help development, and ' + home + '.'
}

// Why the engine's reply hurts, read from the reply itself.
function punishment(before: Chess, move: Move, after: Chess, line: string[], net: Trade) {
  const me = move.color
  const them = side(opponent(me))
  const next = play(move.after, [line[0]])
  const reply = next.history({ verbose: true })[0]
  const cost = net.lost.length
    ? 'In the expected line you lose ' +
      named(net.lost) +
      (net.won.length ? ' and only get ' + named(net.won) + ' back.' : '.')
    : ''
  const text: string[] = []
  if (reply.captured && !reply.isEnPassant()) {
    const target = pieces[reply.captured] + ' on ' + reply.to
    const loose = exchange(after, reply.to) > 0
    const idle = pass(before)
    if (loose && reply.to === move.to)
      text.push(
        'Your ' +
          target +
          (after.attackers(reply.to, me).length
            ? ' is not protected well enough: ' + them + ' comes out ahead with ' + reply.san + '.'
            : ' has no protection, so ' + them + ' can take it with ' + reply.san + '.'),
      )
    else if (
      loose &&
      before.attackers(reply.to, me).includes(move.from) &&
      !after.attackers(reply.to, me).includes(move.to)
    )
      text.push(
        'Your ' +
          pieces[move.piece] +
          ' was guarding the ' +
          target +
          '. Now ' +
          them +
          ' can take it with ' +
          reply.san +
          '.',
      )
    else if (loose && idle && exchange(idle, reply.to))
      text.push(
        'Your ' + target + ' was already under attack, and this move leaves it there for ' + reply.san + '.',
      )
    else text.push(them + ' can reply ' + reply.san + ', taking your ' + target + '.')
  } else {
    const hit = fork(next, reply.to)
    text.push(
      them +
        ' can reply ' +
        reply.san +
        (hit.length ? ', attacking your ' + list(hit) + ' at the same time.' : '.'),
    )
  }
  const obvious =
    reply.captured && net.lost.length === 1 && !net.won.length && net.lost[0] === reply.captured
  if (cost && !obvious) text.push(cost)
  return text
}

const standing = (a: Analysis) =>
  ({ Winning: 'winning', Better: 'better', Equal: 'about equal', Worse: 'worse', Losing: 'losing' })[
    evaluate(a) as 'Winning'
  ]

// Analyses are all from the moving player's side:
// `before` the move, `best` after the engine's first choice, `after` the move actually played.
export function explain({ start, moves, before, best, after }: Input): Verdict {
  const history = play(start, moves).history({ verbose: true })
  const move = history.at(-1)!
  const earlier = history.slice(0, -1)
  const previous = earlier.at(-1)
  const was = new Chess(move.before)
  const now = new Chess(move.after)
  // play() keeps the move history, which draws by repetition depend on.
  const final = play(start, moves)
  const me = move.color
  const them = side(opponent(me))
  const top = play(move.before, [before.line[0]]).history({ verbose: true })[0]
  const same = top.lan === move.lan
  const loss = same ? 0 : Math.max(0, chances(best.cp) - chances(after.cp))
  const missedMate = !same && !final.isCheckmate() && (best.mate ?? 0) > 0 && !((after.mate ?? 0) > 0)
  // After the first move of a mate in N, the engine reports N - 1 moves remaining.
  const mateIn = missedMate ? best.mate! + 1 : top.san.endsWith('#') && !final.isCheckmate() ? 1 : 0
  let grade: Grade =
    same || final.isCheckmate()
      ? 'best'
      : loss < 2
        ? 'excellent'
        : loss < 5
          ? 'good'
          : loss < 10
            ? 'inaccuracy'
            : loss < 15
              ? 'mistake'
              : 'blunder'
  // Winning chances barely move once a game is decided, so these errors need their own floor.
  const mine = trade(move.before, [move.san, ...after.line], me)
  const ideal = trade(move.before, [top.san, ...best.line], me)
  const drop = best.cp - after.cp
  const ladder = Object.keys(grades) as Grade[]
  const atLeast = (floor: Grade) => {
    if (ladder.indexOf(grade) < ladder.indexOf(floor)) grade = floor
  }
  const allowsMate = !same && (after.mate ?? 0) < 0 && !((best.mate ?? 0) < 0)
  if (!same && !final.isCheckmate()) {
    if (mateIn && mateIn <= 3) atLeast('inaccuracy')
    if (allowsMate && after.mate! >= -3) atLeast(after.mate === -1 ? 'blunder' : 'mistake')
    if (drop > 120 && mine.net < 0 && mine.net <= ideal.net - 2) atLeast('inaccuracy')
  }
  const bad = ['inaccuracy', 'mistake', 'blunder'].includes(grade)
  const text: string[] = []
  const sentence = (facts: string[]) =>
    facts
      .slice(0, 2)
      .map((fact, i) => (i ? 'It also ' : 'It ') + fact + '.')
      .join(' ')
  const played = purpose(move.before, move, after.line, after.cp, previous)
  // Only what sets the engine's move apart from the one played.
  const wanted = purpose(move.before, top, best.line, best.cp, previous).filter((f) => !played.includes(f))

  if (!bad) {
    if (was.moves().length === 1 && !final.isCheckmate()) text.push('That was your only legal move.')
    if ((after.mate ?? 0) < 0) {
      text.push(them + ' has a forced checkmate in ' + -after.mate! + ', and no move prevents it.')
      return { grade, san: move.san, text, bad }
    }
    if (played.length) text.push(sentence(played))
    if (final.isCheckmate()) return { grade, san: move.san, text, bad }
    if (final.isDraw()) text.push('The game is drawn.')
    else if ((after.mate ?? 0) > 0) text.push('You now have a forced checkmate in ' + after.mate + '.')
    else if (same && !played.length) text.push('It is a quiet move, and the engine’s first choice here.')
    else if (!same && (grade === 'good' || !played.length))
      text.push(
        (played.length ? '' : 'It is a quiet move. ') +
          (grade === 'good' ? 'The engine slightly prefers ' : 'The engine rates it level with ') +
          top.san +
          (wanted.length ? ', which ' + wanted[0] : '') +
          '.',
      )
    return { grade, san: move.san, text, bad }
  }

  let explained = false
  if (final.isStalemate()) {
    text.push('That is stalemate: ' + them + ' has no legal move, so the game is a draw.')
    explained = true
  } else if (final.isDraw()) {
    text.push('That ends the game as a draw, and you had better than a draw.')
    explained = true
  } else if (allowsMate) {
    text.push(
      'It allows a forced checkmate in ' + -after.mate! + ', starting with ' + after.line[0] + '.',
    )
    explained = true
  } else if (mateIn) {
    text.push('You had checkmate' + (mateIn > 1 ? ' in ' + mateIn : '') + ' here, and this move lets it go.')
    explained = true
  } else if (after.line.length && mine.net < 0 && mine.net < ideal.net && drop > 60) {
    text.push(...punishment(was, move, now, after.line, mine))
    explained = true
  }
  if (!explained) {
    const cost = drawback(now, move, earlier)
    if (cost) text.push(cost)
    if (after.line.length) {
      const reply = play(move.after, [after.line[0]]).history({ verbose: true })[0]
      const [threat] = purpose(move.after, reply, after.line.slice(1), -after.cp, move)
      if (threat || !cost)
        text.push(
          them +
            '’s best reply is ' +
            reply.san +
            (threat ? ', which ' + threat.replaceAll('your ', 'its ').replaceAll(side(me), 'you') : '') +
            '.',
        )
    }
  }

  if (top.san.endsWith('#')) text.push('Better was ' + top.san + ', which is checkmate.')
  else if (wanted.length) text.push('Better was ' + top.san + '. ' + sentence(wanted))
  else if (best.line.length)
    text.push('Better was ' + top.san + '. The engine expects ' + best.line.slice(0, 2).join(', then ') + ' after it.')
  else text.push('Better was ' + top.san + '.')
  const [from, to] = [standing(best), standing(after)]
  if (after.mate == null && !final.isGameOver())
    text.push(
      from === to
        ? to === 'winning'
          ? 'You are still winning.'
          : ''
        : 'Your position goes from ' + from + ' to ' + to + '.',
    )
  return {
    grade,
    san: move.san,
    better: { san: top.san, lan: top.lan },
    text: text.filter(Boolean),
    bad,
  }
}

// Chess notation read aloud: "Nxe5+" becomes "knight takes E5, check".
export function spoken(text: string) {
  return text
    .replace(
      /(?<![\w-])(?:(O-O-O|O-O)|([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=([QRBN]))?)([+#])?(?![\w-])/g,
      (_, castle, piece, file, rank, takes, square, promotion, mark) => {
        const name = (letter: string) => pieces[letter.toLowerCase() as PieceSymbol]
        const from = ((file ?? '') + (rank ?? '')).toUpperCase()
        const move = castle
          ? castle === 'O-O'
            ? 'castles kingside'
            : 'castles queenside'
          : [
              piece ? name(piece) : '',
              piece && from ? 'from ' + from : from,
              takes ? 'takes' : piece ? 'to' : '',
              square.toUpperCase(),
              promotion ? 'promoting to a ' + name(promotion) : '',
            ]
              .filter(Boolean)
              .join(' ')
        return move + (mark === '#' ? ', checkmate' : mark ? ', check' : '')
      },
    )
    .replace(/\b([a-h])-file/g, (_, file) => file.toUpperCase() + ' file')
}
