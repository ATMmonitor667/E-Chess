import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { opponent, play, side } from './chess'

// Facts read straight from a position. Nothing here guesses: each function checks the board.

export const pieces: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}
export const worth: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
export const list = (items: string[]) =>
  items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1)

// The most material the side to move can win by starting captures on one square.
export function exchange(board: Chess, square: Square): number {
  // Asking for attackers first avoids generating every legal move in the position.
  const captures = board
    .attackers(square, board.turn())
    .flatMap((from) => board.moves({ square: from, verbose: true }))
    .filter((m) => m.to === square && m.captured)
  if (!captures.length) return 0
  const price = (m: Move) => (m.piece === 'k' ? 100 : worth[m.piece]) - (m.promotion === 'q' ? 0.5 : 0)
  const move = captures.reduce((a, b) => (price(b) < price(a) ? b : a))
  const next = new Chess(board.fen())
  next.move(move.san)
  const promoted = move.promotion ? worth[move.promotion] - 1 : 0
  return Math.max(0, worth[move.captured!] + promoted - exchange(next, square))
}

// The same position with the other side to move, to see what is threatened.
export function pass(board: Chess) {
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
export function squares(board: Chess, color: Color) {
  return board
    .board()
    .flat()
    .filter((p) => p?.color === color)
    .map((p) => p!)
}

export type Trade = { won: PieceSymbol[]; lost: PieceSymbol[]; net: number }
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
export function named(types: PieceSymbol[]) {
  return list(
    (['q', 'r', 'b', 'n', 'p'] as const).flatMap((type) => {
      const count = types.filter((t) => t === type).length
      if (!count) return []
      return count === 1
        ? 'a ' + pieces[type]
        : (['two', 'three'][count - 2] ?? count) + ' ' + pieces[type] + 's'
    }),
  )
}

// Pieces hit at once by the piece on a square, when it can't simply be captured.
export function fork(board: Chess, square: Square) {
  const attacker = board.get(square)
  if (!attacker || exchange(board, square)) return []
  const targets = squares(board, opponent(attacker.color)).filter(
    (p) =>
      p.type !== 'p' &&
      board.attackers(p.square, attacker.color).includes(square) &&
      (p.type === 'k' || worth[p.type] > worth[attacker.type] || !board.attackers(p.square, p.color).length),
  )
  return targets.length > 1 ? targets.map((p) => pieces[p.type]) : []
}
const homes: Record<Color, Record<string, PieceSymbol>> = {
  w: { b1: 'n', g1: 'n', c1: 'b', f1: 'b' },
  b: { b8: 'n', g8: 'n', c8: 'b', f8: 'b' },
}
export function undeveloped(board: Chess, color: Color) {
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

const at = (file: number, rank: number) =>
  file >= 0 && file < 8 && rank >= 0 && rank < 8 ? (('abcdefgh'[file] + (rank + 1)) as Square) : undefined
const straight = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
const diagonal = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]
const directions: Partial<Record<PieceSymbol, number[][]>> = {
  b: diagonal,
  r: straight,
  q: [...straight, ...diagonal],
}
function ray(from: Square, [dx, dy]: number[]) {
  const path: Square[] = []
  let [x, y] = [from.charCodeAt(0) - 97 + dx, +from[1] - 1 + dy]
  for (let sq = at(x, y); sq; sq = at((x += dx), (y += dy))) path.push(sq)
  return path
}
// Squares a piece attacks or could move to, leaving out those held by its own side.
export function reach(board: Chess, square: Square) {
  const piece = board.get(square)
  if (!piece) return 0
  let count = 0
  for (let x = 0; x < 8; x++)
    for (let y = 0; y < 8; y++) {
      const sq = at(x, y)!
      if (board.get(sq)?.color !== piece.color && board.attackers(sq, piece.color).includes(square)) count++
    }
  return count
}
// An enemy piece that shields its king, or something more valuable, from the piece on this square.
export function pin(board: Chess, square: Square) {
  const piece = board.get(square)
  if (!piece) return
  for (const way of directions[piece.type] ?? []) {
    const [front, behind] = ray(square, way).filter((sq) => board.get(sq))
    const a = front && board.get(front)
    const b = behind && board.get(behind)
    if (!a || !b || a.color === piece.color || b.color === piece.color) continue
    if (a.type === 'p' || a.type === 'k') continue
    if (b.type === 'k' || (worth[b.type] > worth[a.type] && worth[b.type] > worth[piece.type]))
      return { piece: a.type, square: front, behind: b.type }
  }
}
// Queen and bishop on one diagonal, looking at a square next to the enemy king.
function battery(board: Chess, square: Square, color: Color) {
  const piece = board.get(square)
  if (piece?.type !== 'q' && piece?.type !== 'b') return
  const king = squares(board, opponent(color)).find((p) => p.type === 'k')!.square
  for (const way of diagonal)
    for (const [start, dir] of [
      [square, way],
      [square, [-way[0], -way[1]]],
    ] as [Square, number[]][]) {
      const partner = ray(start, dir).find((sq) => board.get(sq))
      const other = partner && board.get(partner)
      if (!other || other.color !== color || other.type !== (piece.type === 'q' ? 'b' : 'q')) continue
      for (const [front, heading] of [
        [partner, dir],
        [square, [-dir[0], -dir[1]]],
      ] as [Square, number[]][])
        for (const sq of ray(front, heading)) {
          const near = Math.abs(sq.charCodeAt(0) - king.charCodeAt(0)) < 2 && Math.abs(+sq[1] - +king[1]) < 2
          if (near && sq !== king) return sq
          if (board.get(sq)) break
        }
    }
}
const filePawns = (board: Chess, file: string, color?: Color) =>
  [...(color === 'b' ? [] : squares(board, 'w')), ...(color === 'w' ? [] : squares(board, 'b'))].filter(
    (p) => p.type === 'p' && p.square[0] === file,
  )

export type Fact = { kind: string; text: string }
// What a move achieves, strongest point first. Each entry completes "It ...".
// `cp` is the evaluation after it for the side that moved, so a line in a lost position is never
// sold as winning material. `you` is the player being coached, who may be on either side.
export function purpose(
  fen: string,
  move: Move,
  line: string[],
  cp: number,
  previous?: Move,
  you: Color = move.color,
): Fact[] {
  const me = move.color
  const them = opponent(me)
  const mine = me === you
  const own = mine ? 'your ' : 'its '
  const foe = mine ? 'the ' : 'your '
  const before = new Chess(fen)
  const after = new Chess(move.after)
  const facts: Fact[] = []
  const add = (kind: string, text: string) => facts.push({ kind, text })
  const name = pieces[move.piece]
  if (after.isCheckmate()) return [{ kind: 'checkmate', text: 'delivers checkmate' }]
  const result = trade(fen, [move.san, ...line], me)
  const recapture = move.captured && previous?.captured && previous.to === move.to
  const safe = !exchange(after, move.to)
  const castled = move.isKingsideCastle() || move.isQueensideCastle()
  if (move.promotion) add('promote', 'promotes to a ' + pieces[move.promotion])
  if (recapture) add('recapture', 'takes back the ' + pieces[move.captured!] + ' on ' + move.to)
  else if (move.captured && safe)
    add(
      'win',
      'wins a ' +
        pieces[move.captured] +
        (mine ? ' that ' + side(them) + ' has' : ' that you have') +
        ' no good way to take back',
    )
  else if (result.net > 0 && result.won.length && cp >= 100)
    add(
      'gain',
      'leads to winning ' +
        named(result.won) +
        (result.lost.length ? ' for ' + named(result.lost) : '') +
        ' in the line the engine expects',
    )
  else if (move.captured && line.length) {
    const reply = play(move.after, [line[0]]).history({ verbose: true })[0]
    if (reply.to === move.to && reply.captured) {
      if (move.piece === move.captured) add('trade', 'trades ' + name + 's')
      else if (worth[move.piece] > worth[move.captured] + 1)
        add('sacrifice', 'gives up ' + own + name + ' for a ' + pieces[move.captured])
      else add('trade', 'trades ' + own + name + ' for a ' + pieces[move.captured])
    } else add('capture', 'captures a ' + pieces[move.captured])
  }
  const hit = fork(after, move.to)
  if (hit.length) add('fork', 'attacks ' + foe + list(hit) + ' at the same time')
  if (castled) add('castle', 'moves ' + own + 'king away from the centre and brings a rook into play')
  const idle = pass(before)
  let saved: ReturnType<typeof squares>[number] | undefined
  if (idle && !move.captured) {
    if (exchange(idle, move.from) && safe) add('escape', 'gets ' + own + name + ' out of danger')
    saved = squares(before, me).find(
      (p) =>
        p.square !== move.from && p.type !== 'k' && exchange(idle, p.square) && !exchange(after, p.square),
    )
    if (saved) add('protect', 'protects ' + own + pieces[saved.type] + ' on ' + saved.square + ' from attack')
  }
  if (after.isCheck()) add('check', 'gives check')
  const threat = pass(after)
  let target: Square | undefined
  if (threat && !hit.length && safe) {
    const prey = squares(after, them)
      .filter(
        (p) =>
          p.type !== 'k' &&
          exchange(threat, p.square) &&
          !exchange(before, p.square) &&
          (!before.isCheck() || after.attackers(p.square, me).includes(move.to)),
      )
      .sort((a, b) => worth[b.type] - worth[a.type])[0]
    target = prey?.square
    if (prey) add('threat', 'threatens ' + foe + pieces[prey.type] + ' on ' + prey.square)
  }
  const pinned = safe ? pin(after, move.to) : undefined
  if (pinned) {
    const old = pin(before, move.from)
    const kept = old?.square === pinned.square && old.behind === pinned.behind
    add(
      'pin',
      (kept ? 'keeps ' : 'pins ') +
        foe +
        pieces[pinned.piece] +
        ' on ' +
        pinned.square +
        (kept ? ' pinned' : '') +
        ' against ' +
        (mine ? 'the ' : 'your ') +
        pieces[pinned.behind],
    )
  }
  const centre = (['d4', 'e4', 'd5', 'e5'] as Square[]).filter(
    (sq) => sq !== move.to && after.attackers(sq, me).includes(move.to),
  )
  const developed = homes[me][move.from] === move.piece && +fen.split(' ')[5] <= 15
  if (developed)
    add('develop', 'develops ' + own + name + (centre.length ? ', where it covers ' + list(centre) : ''))
  if (move.piece === 'p') {
    const start = move.from[1] === (me === 'w' ? '2' : '7')
    const bishop = after.get(((move.from[0] === 'e' ? 'f' : 'c') + (me === 'w' ? 1 : 8)) as Square)
    if (['d4', 'e4', 'd5', 'e5'].includes(move.to) && !move.captured)
      add('centre', 'puts a pawn in the centre')
    if ('de'.includes(move.from[0]) && start && bishop?.type === 'b' && bishop.color === me)
      add('line', 'opens a path for ' + own + 'bishop')
    if (!move.promotion && passed(after, move.to, me)) add('passed', 'advances a passed pawn')
  }
  if (move.piece === 'r' || castled) {
    const rook = castled ? (((move.to[0] === 'g' ? 'f' : 'd') + move.to[1]) as Square) : move.to
    const file = rook[0]
    if (castled || move.from[0] !== file) {
      if (!filePawns(after, file).length) add('file', 'puts ' + own + 'rook on the open ' + file + '-file')
      else if (!filePawns(after, file, me).length)
        add(
          'file',
          'puts ' + own + 'rook on the ' + file + '-file, where none of ' + own + 'own pawns are in the way',
        )
    }
  }
  const aim = safe ? battery(after, move.to, me) : undefined
  if (aim && (move.piece === 'q' || move.piece === 'b'))
    add(
      'battery',
      'lines up ' +
        own +
        'queen and bishop towards ' +
        aim +
        ', right next to ' +
        (mine ? 'the enemy' : 'your') +
        ' king',
    )
  // Quieter gains, for moves that do none of the above.
  const guarded = squares(after, me)
    .filter(
      (p) =>
        p.square !== move.to &&
        p.square !== saved?.square &&
        p.type !== 'k' &&
        after.attackers(p.square, me).includes(move.to) &&
        !before.attackers(p.square, me).includes(move.from) &&
        after.attackers(p.square, them).length,
    )
    .sort((a, b) => worth[b.type] - worth[a.type])[0]
  if (guarded && !castled && safe)
    add('support', 'adds protection to ' + own + pieces[guarded.type] + ' on ' + guarded.square)
  if (move.piece === 'p') {
    const denied = (['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const)
      .map((f) => (f + (+move.to[1] + (me === 'w' ? 1 : -1))) as Square)
      .filter((sq) => Math.abs(sq.charCodeAt(0) - move.to.charCodeAt(0)) === 1 && !after.get(sq))
      .map((sq) => ({
        sq,
        by: before.attackers(sq, them).find((from) => 'nb'.includes(before.get(from)!.type)),
      }))
      .find((x) => x.by)
    if (denied)
      add(
        'deny',
        'takes the ' +
          denied.sq +
          ' square away from ' +
          (mine ? side(them) + '’s ' : 'your ') +
          pieces[before.get(denied.by!)!.type],
      )
  }
  const pressure = squares(after, them)
    .filter(
      (p) =>
        p.type !== 'k' &&
        p.square !== target &&
        after.attackers(p.square, me).includes(move.to) &&
        !before.attackers(p.square, me).includes(move.from),
    )
    .sort((a, b) => worth[b.type] - worth[a.type])[0]
  if (pressure && !hit.length && safe && !pinned)
    add('pressure', 'puts pressure on ' + foe + pieces[pressure.type] + ' on ' + pressure.square)
  if (move.piece !== 'p' && move.piece !== 'k' && !castled && !developed && safe) {
    const [was, now] = [reach(before, move.from), reach(after, move.to)]
    if (now >= was + 3)
      add('active', 'gives ' + own + name + ' more room: it reaches ' + now + ' squares instead of ' + was)
  }
  if (before.isCheck()) add('evade', 'gets ' + own + 'king out of check')
  return facts
}

// Observable costs of a quiet move, most serious first. Only used when the engine disliked it.
export function drawbacks(move: Move, earlier: Move[]): string[] {
  const me = move.color
  const before = new Chess(move.before)
  const after = new Chess(move.after)
  const name = pieces[move.piece]
  const costs: string[] = []
  const waiting = undeveloped(after, me)
  const number = +move.before.split(' ')[5]
  const had = before.getCastlingRights(me)
  const has = after.getCastlingRights(me)
  const castled = move.isKingsideCastle() || move.isQueensideCastle()
  if (move.piece === 'k' && !castled && (had.k || had.q))
    costs.push('Moving the king also gives up the right to castle.')
  if (move.piece === 'r' && ((had.k && !has.k) || (had.q && !has.q)))
    costs.push('Moving that rook also gives up the right to castle on that side.')
  const old = pin(before, move.from)
  const still = pin(after, move.to)
  if (old && !move.captured && still?.square !== old.square)
    costs.push(
      'Your ' +
        name +
        ' was pinning the ' +
        pieces[old.piece] +
        ' on ' +
        old.square +
        ' against the ' +
        pieces[old.behind] +
        ', and now that ' +
        pieces[old.piece] +
        ' is free to move again.',
    )
  const blocked = squares(after, me).find(
    (p) =>
      'brq'.includes(p.type) &&
      p.square !== move.to &&
      before.get(p.square)?.type === p.type &&
      reach(before, p.square) - reach(after, p.square) >= 3,
  )
  if (blocked && !castled)
    costs.push(
      'The ' +
        name +
        ' now stands in the way of your ' +
        pieces[blocked.type] +
        ' on ' +
        blocked.square +
        '.',
    )
  const king = squares(after, me).find((p) => p.type === 'k')!.square
  if (
    move.piece === 'p' &&
    'fgh'.includes(move.from[0]) &&
    'gh'.includes(king[0]) &&
    king[1] === (me === 'w' ? '1' : '8') &&
    move.from[1] === (me === 'w' ? '2' : '7')
  )
    costs.push(
      'Pushing a pawn in front of your castled king leaves squares around it that no pawn can cover again.',
    )
  if (number <= 12 && waiting >= 2 && !move.captured) {
    const home = waiting + ' of your knights and bishops are still on their starting squares'
    if (move.piece === 'q') costs.push('The queen is out early while ' + home + '.')
    else if (
      move.piece !== 'p' &&
      earlier.some((m) => m.color === me && m.to === move.from && m.piece === move.piece)
    )
      costs.push('You moved the same ' + name + ' again while ' + home + '.')
    else if (move.piece === 'p' && 'afgh'.includes(move.from[0]))
      costs.push('That pawn move does not help development, and ' + home + '.')
  }
  if (move.piece === 'n' && 'ah'.includes(move.to[0]))
    costs.push('A knight on the edge of the board reaches fewer squares than one near the centre.')
  else if (move.piece !== 'p' && move.piece !== 'k' && !castled) {
    const [was, now] = [reach(before, move.from), reach(after, move.to)]
    if (now <= was - 3)
      costs.push(
        'The ' + name + ' reaches only ' + now + ' squares from ' + move.to + ', down from ' + was + '.',
      )
  }
  if (move.piece === 'p' && move.captured && filePawns(after, move.to[0], me).length > 1)
    costs.push(
      'It leaves you with two pawns on the ' + move.to[0] + '-file, and they cannot protect each other.',
    )
  return costs
}

// Things worth doing next, taken from the features of the position. The most useful come first.
export function plans(board: Chess, me: Color): Fact[] {
  const them = opponent(me)
  const enemy = side(them)
  const ours = squares(board, me)
  const theirs = squares(board, them)
  const number = +board.fen().split(' ')[5]
  const ideas: Fact[] = []
  const add = (kind: string, text: string) => ideas.push({ kind, text })
  const total = (set: typeof ours) => set.reduce((n, p) => n + worth[p.type], 0)
  const officers = (set: typeof ours) => set.filter((p) => p.type !== 'p' && p.type !== 'k')
  const lead = total(ours) - total(theirs)
  const rights = board.getCastlingRights(me)
  const back = me === 'w' ? '1' : '8'
  const kingAt = ours.find((p) => p.type === 'k')!.square
  if (number <= 15 && (rights.k || rights.q)) {
    const near = [...(rights.k ? 'fg' : 'bcd')].filter((f) => board.get((f + back) as Square)).length
    add(
      'plan-castle',
      near
        ? 'Your king is still in the centre. Clear the pieces between king and rook so you can castle.'
        : 'Your king is still in the centre, and the squares next to it are clear, so castling soon makes sense.',
    )
  }
  const waiting = ours.filter((p) => homes[me][p.square] === p.type)
  if (number <= 15 && waiting.length)
    add(
      'plan-develop',
      'Bring out your ' + list(waiting.slice(0, 3).map((p) => pieces[p.type] + ' on ' + p.square)) + ' next.',
    )
  if (lead >= 2)
    add(
      'plan-ahead',
      'You are ahead in material, so trading pieces brings you closer to a winning endgame. Keep your pawns.',
    )
  if (lead <= -2)
    add(
      'plan-behind',
      'You are behind in material, so avoid even trades and look for ways to create threats.',
    )
  const runner = ours
    .filter((p) => p.type === 'p' && passed(board, p.square, me))
    .sort((a, b) => (me === 'w' ? +b.square[1] - +a.square[1] : +a.square[1] - +b.square[1]))[0]
  if (runner)
    add(
      'plan-passer',
      'Your pawn on ' +
        runner.square +
        ' is passed: no enemy pawn can stop it. Support it and push it when it is safe.',
    )
  const danger = theirs
    .filter((p) => p.type === 'p' && passed(board, p.square, them))
    .sort((a, b) => (them === 'w' ? +b.square[1] - +a.square[1] : +a.square[1] - +b.square[1]))[0]
  if (danger)
    add(
      'plan-block',
      enemy +
        ' has a passed pawn on ' +
        danger.square +
        '. Keep a piece in front of it so it cannot advance.',
    )
  const rooks = ours.filter((p) => p.type === 'r')
  const open = [...'edcfbgah'].find((f) => !filePawns(board, f).length)
  if (open && rooks.length && !rooks.some((r) => r.square[0] === open))
    add('plan-file', 'The ' + open + '-file has no pawns on it. Try to get a rook there first.')
  const files = (color: Color) =>
    new Set(
      squares(board, color)
        .filter((p) => p.type === 'p')
        .map((p) => p.square[0]),
    )
  const isolated = theirs.find((p) => {
    if (p.type !== 'p' || passed(board, p.square, them)) return false
    const n = p.square.charCodeAt(0)
    const beside = files(them)
    return !beside.has(String.fromCharCode(n - 1)) && !beside.has(String.fromCharCode(n + 1))
  })
  if (isolated)
    add(
      'plan-isolated',
      enemy +
        '’s pawn on ' +
        isolated.square +
        ' has no pawns beside it to protect it, so it makes a good target for your pieces.',
    )
  if (
    officers(ours).length + officers(theirs).length <= 5 &&
    ![...ours, ...theirs].some((p) => p.type === 'q')
  )
    add(
      'plan-king',
      'With the queens gone and few pieces left, your king is a strong piece. Walk it towards the centre.',
    )
  const lazy = officers(ours)
    .filter((p) => p.type !== 'q' && !waiting.includes(p) && number > (p.type === 'r' ? 15 : 8))
    .map((p) => ({ ...p, room: reach(board, p.square) }))
    .sort((a, b) => a.room - b.room)[0]
  if (lazy && lazy.room <= 3)
    add(
      'plan-worst',
      'Your least active piece is the ' +
        pieces[lazy.type] +
        ' on ' +
        lazy.square +
        ', with ' +
        (lazy.room ? 'only ' + lazy.room + (lazy.room === 1 ? ' square' : ' squares') : 'no squares') +
        ' to go to. Look for a way to give it more room.',
    )
  const shield = theirs.find((p) => p.type === 'k')!.square
  if (number > 8 && 'gh'.includes(shield[0]) && 'abc'.includes(kingAt[0]))
    add(
      'plan-storm',
      'The kings are on opposite sides, so you can push the pawns in front of ' +
        enemy +
        '’s king without exposing your own.',
    )
  return ideas
}
