// Creative and board-vision modes. Pure helpers so the scoring rules are testable.
import {
  apply,
  attackers,
  attacked,
  fromFen,
  inCheck,
  kingOf,
  legal,
  other,
  reach,
  status,
  standard,
  values,
  type Man,
  type Position,
  type Side,
} from './fairy'

export const empty = () => fromFen('8/8/8/8/8/8/8/8 w - - 0 1')
export const sq = (name: string) => (+name.slice(1) - 1) * 8 + name.charCodeAt(0) - 97
const at = (list: number[], random: () => number) => list[Math.floor(random() * list.length)]
export function place(pos: Position, list: [string, Man][]) {
  const board = pos.board.slice()
  for (const [name, man] of list) board[sq(name)] = man
  return { ...pos, board }
}
const W = (type: string): Man => ({ type, color: 'w' })
const B = (type: string): Man => ({ type, color: 'b' })

// ---------- Mate Architect ----------
export type Brief = { id: string; title: string; prompt: string; fixed: [string, Man][]; tray: string[] }
export const briefs: Brief[] = [
  { id: 'corner', title: 'Corner shop', prompt: 'Warm-up: the cornered king has no air. Use as few pieces as you can.', fixed: [['h8', B('k')], ['h7', B('p')], ['g7', B('p')]], tray: ['k', 'r', 'n'] },
  { id: 'smother', title: 'No air', prompt: 'Only a knight. Make the king’s own army the jailer.', fixed: [['h8', B('k')], ['g8', B('r')], ['g7', B('p')], ['h7', B('p')]], tray: ['k', 'n'] },
  { id: 'open', title: 'Open field', prompt: 'A lone king on e5. Mate it in the middle of the board.', fixed: [['e5', B('k')]], tray: ['k', 'q', 'n', 'b'] },
  { id: 'bishops', title: 'Scissors', prompt: 'Two bishops and a king against a king on the edge.', fixed: [['a5', B('k')], ['a6', B('p')]], tray: ['k', 'b', 'b'] },
  { id: 'escort', title: 'Promotion party', prompt: 'Mate with a pawn move. Promotion counts.', fixed: [['d8', B('k')], ['c8', B('b')], ['e8', B('b')]], tray: ['k', 'p', 'r', 'n'] },
  { id: 'castle', title: 'Behind the wall', prompt: 'The black king is castled and safe. Prove it is not.', fixed: [['g8', B('k')], ['f7', B('p')], ['g7', B('p')], ['h6', B('p')], ['f8', B('r')]], tray: ['k', 'q', 'b'] },
  { id: 'quiet', title: 'Whisper', prompt: 'Build a mate where the mating move captures nothing and you use only three pieces.', fixed: [['a1', B('k')], ['a2', B('p')]], tray: ['k', 'r', 'n', 'b'] },
]
export type Verdict = { ok: false; reason: string } | { ok: true; mates: string[]; unique: boolean; quiet: boolean; economy: boolean; stars: number; used: number }

/** Is White to move with a mate in one, from a legal position? Stars reward a unique key, a quiet key and no spare pieces. */
export function judge(pos: Position): Verdict {
  const wk = kingOf(pos, 'w'),
    bk = kingOf(pos, 'b')
  if (wk < 0) return { ok: false, reason: 'Place the white king.' }
  if (bk < 0) return { ok: false, reason: 'The black king is missing.' }
  if (Math.abs((wk % 8) - (bk % 8)) <= 1 && Math.abs(Math.floor(wk / 8) - Math.floor(bk / 8)) <= 1)
    return { ok: false, reason: 'The kings cannot stand next to each other.' }
  if (pos.board.some((p, i) => p?.type === 'p' && (i < 8 || i >= 56)))
    return { ok: false, reason: 'Pawns cannot stand on the first or last rank.' }
  const white = { ...pos, turn: 'w' as Side, castle: '', ep: -1 }
  if (inCheck(white, 'b')) return { ok: false, reason: 'Black is already in check, so the position is illegal with White to move.' }
  const mates = legal(white).filter((m) => status(apply(white, m)).reason === 'checkmate')
  if (!mates.length) return { ok: false, reason: 'No mate in one yet. Look at every flight square.' }
  const unique = new Set(mates.map((m) => m.from + '-' + m.to)).size === 1
  const quiet = mates.some((m) => !m.captured)
  const extra = white.board.flatMap((p, i) => (p?.color === 'w' && p.type !== 'k' ? [i] : []))
  // Economy: every white piece except the king is needed for the mate.
  const economy = extra.every((i) => {
    const board = white.board.slice()
    board[i] = null
    const without = { ...white, board }
    return inCheck(without, 'b') || !legal(without).some((m) => status(apply(without, m)).reason === 'checkmate')
  })
  const names = mates.map((m) => {
    const file = 'abcdefgh'
    return (m.piece === 'p' ? '' : m.piece.toUpperCase()) + (m.captured ? 'x' : '') + file[m.to % 8] + (Math.floor(m.to / 8) + 1) + (m.promo ? '=' + m.promo.toUpperCase() : '') + '#'
  })
  return { ok: true, mates: [...new Set(names)], unique, quiet, economy, stars: 1 + +unique + +economy, used: extra.length + 1 }
}

// ---------- Fork Forge ----------
export const forgePieces = ['n', 'w', 'd', 'n', 'w']
export type Forge = { pos: Position; piece: string }
export function forkScore(pos: Position, piece: string, i: number) {
  if (pos.board[i]) return { safe: false, hits: [] as number[], value: 0 }
  const board = pos.board.slice()
  board[i] = W(piece)
  const trial = { ...pos, board }
  const safe = !attacked(trial, i, 'b')
  const hits = reach(trial, i).filter((t) => board[t]?.color === 'b')
  const value = hits.reduce((s, t) => s + (board[t]!.type === 'k' ? 10 : values[board[t]!.type]), 0)
  return { safe, hits, value: safe && hits.length >= 2 ? Math.round(value * 10) / 10 : 0 }
}
export function bestFork(pos: Position, piece: string) {
  let best = 0
  const squares: number[] = []
  for (let i = 0; i < 64; i++) {
    const v = forkScore(pos, piece, i).value
    if (v > best) {
      best = v
      squares.length = 0
    }
    if (v && v === best) squares.push(i)
  }
  return { best, squares }
}
export function makeForge(piece: string, random = Math.random): Forge {
  for (;;) {
    let pos = empty()
    const free = () => pos.board.flatMap((p, i) => (p || i < 8 ? [] : [i]))
    const army = ['k', 'q', 'r', 'r', 'b', 'n', 'p', 'p'].filter(() => random() < 0.75)
    if (!army.includes('k')) army.unshift('k')
    for (const t of army) {
      let spot = at(free(), random)
      while (t === 'p' && spot >= 56) spot = at(free(), random)
      pos = { ...pos, board: pos.board.map((p, i) => (i === spot ? B(t) : p)) }
    }
    const { best, squares } = bestFork(pos, piece)
    if (best >= 6 && squares.length <= 3) return { pos, piece }
  }
}

// ---------- Safe Route ----------
export type Route = { pos: Position; start: number; goal: number; piece: string; par: number; danger: Set<number> }
export function dangerMap(pos: Position) {
  const out = new Set<number>()
  for (let i = 0; i < 64; i++) if (pos.board[i]?.color === 'b' || attackers(pos, i, 'b').length) out.add(i)
  return out
}
export function steps(pos: Position, piece: string, from: number) {
  const board = pos.board.slice()
  board[from] = W(piece)
  return reach({ ...pos, board }, from)
}
export function shortest(pos: Position, piece: string, start: number, goal: number, danger: Set<number>) {
  const dist = new Map([[start, 0]])
  const queue = [start]
  while (queue.length) {
    const cur = queue.shift()!
    if (cur === goal) return dist.get(cur)!
    for (const n of steps(pos, piece, cur))
      if (!danger.has(n) && !dist.has(n)) {
        dist.set(n, dist.get(cur)! + 1)
        queue.push(n)
      }
  }
  return Infinity
}
export function makeRoute(piece: string, random = Math.random): Route {
  for (;;) {
    let pos = empty()
    const army = ['q', 'r', 'b', 'n', 'p', 'p', 'p', 'r', 'b'].filter(() => random() < 0.7)
    for (const t of army) {
      const free = pos.board.flatMap((p, i) => (p || i < 8 || i >= 56 ? [] : [i]))
      const spot = at(free, random)
      pos = { ...pos, board: pos.board.map((p, i) => (i === spot ? B(t) : p)) }
    }
    const danger = dangerMap(pos)
    const safe = Array.from({ length: 64 }, (_, i) => i).filter((i) => !danger.has(i))
    const start = at(safe.filter((i) => i < 16), random)
    const goal = at(safe.filter((i) => i >= 48), random)
    if (start === undefined || goal === undefined) continue
    const par = shortest(pos, piece, start, goal, danger)
    if (par >= 3 && par <= 6) return { pos, start, goal, piece, par, danger }
  }
}

// ---------- Check Sweep and Loose Pieces ----------
export function forcing(pos: Position, kind: 'checks' | 'captures') {
  const out = new Set<string>()
  for (const m of legal(pos)) {
    if (kind === 'captures' ? m.captured : inCheck(apply(pos, m, false), other(pos.turn))) out.add(m.from + '-' + m.to)
  }
  return out
}
/** Pieces (not kings) that the other side attacks and nobody defends. Pins are ignored on purpose. */
export function loose(pos: Position) {
  const out: number[] = []
  pos.board.forEach((p, i) => {
    if (!p || p.type === 'k') return
    if (attackers(pos, i, other(p.color)).length && !attackers(pos, i, p.color).length) out.push(i)
  })
  return out
}
export { fromFen, standard }
