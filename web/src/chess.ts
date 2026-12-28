import { Chess, DEFAULT_POSITION, type Color, type Move } from 'chess.js'
import data from './puzzles.json'

export type Page =
  | 'play'
  | 'today'
  | 'tactics'
  | 'racer'
  | 'openings'
  | 'endgames'
  | 'history'
  | 'queue'
  | 'spar'
  | 'progress'
  | 'lab'
  | 'variants'
  | 'arena'
export type Kind = 'Tactics' | 'Opening' | 'Endgame' | 'History' | 'Rematch'
export type Drill = {
  id: string
  kind: Kind
  fen: string
  last?: string
  line: string[]
  title?: string
  prompt?: string
  idea?: string
  alternatives?: string[]
  theme?: string
  url?: string
  rating?: number
  intro?: string
  setup?: string[]
  origin?: Origin
  source?: string
  notes?: string[]
}
export type Origin = 'lichess' | 'game'
export type Game = { name: string; start: string; moves: string[]; result: string }
export type Attempt = {
  id: string
  at: number
  kind: Kind
  correct: boolean | null
  hints: number
  depth: number
  reply?: boolean
  line?: boolean
  judgment?: boolean
  input: string
  candidates?: string
  note?: string
  marks?: string[]
  daily?: boolean
  // Plies missed in a full opening line. Empty after a clean recall.
  missed?: number[]
}

export const side = (c: Color) => (c === 'w' ? 'White' : 'Black')
export const opponent = (c: Color) => (c === 'w' ? 'b' : 'w')
export const turn = (fen: string) => fen.split(' ')[1] as Color
export const key = (fen: string) => new Chess(fen).fen().split(' ').slice(0, 4).join(' ')
export const words = (s: string) => s.trim().split(/\s+/).filter(Boolean)
export function play(fen: string, moves: string[] = []) {
  const board = new Chess(fen)
  for (const m of moves) board.move(m)
  return board
}
export function parseMove(fen: string, text: string): Move | undefined {
  const input = text.trim().replace(/0/g, 'O')
  if (!input || input === '--') return
  try {
    const board = new Chess(fen)
    const move = board.move(input)
    // The permissive chess.js parser also accepts null moves and partial SAN.
    if (move.lan === input.toLowerCase() || move.san.replace(/[+#]$/, '') === input.replace(/[+#]$/, ''))
      return move
  } catch {
    /* Invalid SAN stays in the input for correction. */
  }
}
export function gameAt(game: Game, index: number) {
  return play(game.start, game.moves.slice(0, index))
}
export function importGame(text: string): Game {
  if (!text.trim() || text.length > 100000) throw Error('Paste one game under 100,000 characters.')
  const board = new Chess()
  try {
    board.loadPgn(text.trim())
  } catch {
    throw Error('Check the PGN for invalid notation or illegal moves.')
  }
  const { White, Black, Result } = board.getHeaders()
  const history = board.history({ verbose: true })
  if (!history.length || history.some((m) => m.san === '--')) throw Error('No playable game found.')
  if (!['1-0', '0-1', '1/2-1/2'].includes(Result) && !board.isGameOver())
    throw Error('Enter a completed game with a result such as 1-0, 0-1 or 1/2-1/2.')
  const result =
    Result && Result !== '*'
      ? Result
      : board.isCheckmate()
        ? board.turn() === 'w'
          ? '0-1'
          : '1-0'
        : '1/2-1/2'
  return {
    name: [White, Black].map((n, i) => (n && n !== '?' ? n : i ? 'Black' : 'White')).join(' vs '),
    start: history[0].before,
    moves: history.map((m) => m.san),
    result,
  }
}

export type PuzzleRow = (typeof data)[number] & { source?: string }
export function puzzle(row: PuzzleRow): Drill {
  const [last, ...line] = words(row.moves)
  const board = play(row.fen, [last])
  return {
    id: row.id,
    kind: 'Tactics',
    last,
    fen: board.fen(),
    line,
    theme: row.themes,
    rating: row.rating,
    url: row.url,
    origin: row.source === 'game' ? 'game' : 'lichess',
  }
}
// Ratings of tactics from other games are estimates, often a few hundred points off, so they are rounded.
export const ratingOf = (d: Drill) =>
  d.origin === 'game' ? 'about ' + Math.round(d.rating! / 50) * 50 : String(d.rating)
// The bundled pack always works offline. Batches from the puzzle database are added to the pool.
export const puzzles = data.map(puzzle)
const loaded = new Map<string, Drill>()
export function addPuzzles(rows: PuzzleRow[]) {
  for (const row of rows) if (!loaded.has(row.id)) loaded.set(row.id, puzzle(row))
}
export const bands = [
  'Mixed',
  '400–699',
  '700–999',
  '1000–1599',
  '1600–1899',
  '1900–2199',
  '2200–2599',
  '2600+',
]
export const motifs = [
  'fork',
  'pin',
  'sacrifice',
  'defensiveMove',
  'quietMove',
  'mateIn2',
  'deflection',
  'discoveredAttack',
]
export const label = (s: string) => s.replace(/([A-Z]|\d)/g, ' $1').replace(/^./, (a) => a.toUpperCase())
// Rating limits for a difficulty band, lower inclusive and upper exclusive.
export function range(band: number): [number, number] {
  const thresholds = [0, 400, 700, 1000, 1600, 1900, 2200, 2600, 9999]
  return band ? [thresholds[band], thresholds[band + 1]] : [0, 9999]
}
export function pool(band: number, motif = '', origin = '') {
  const [min, max] = range(band)
  return [...loaded.values(), ...puzzles.filter((d) => !loaded.has(d.id))].filter(
    (d) =>
      d.rating! >= min &&
      d.rating! < max &&
      (!motif || words(d.theme!).includes(motif)) &&
      (!origin || d.origin === origin),
  )
}
export function pick(drills: Drill[], seen: string[], avoid?: string) {
  const fresh = drills.filter((d) => !seen.includes(d.id) && d.id !== avoid)
  if (fresh.length) return fresh[0]
  return (
    drills.filter((d) => d.id !== avoid).sort((a, b) => seen.lastIndexOf(a.id) - seen.lastIndexOf(b.id))[0] ??
    drills[0]
  )
}
export const motifOf = (d: Drill) => motifs.find((m) => words(d.theme ?? '').includes(m))
// Where tactics practice starts. Daily training moves one band up or down from here.
export const startBand = bands.indexOf('1900–2199')
export function dailyBand(attempts: Attempt[]) {
  const tests = attempts.filter((a) => a.kind === 'Tactics').slice(-5)
  const n = tests.filter((a) => a.correct && a.line).length
  return tests.length < 5 ? startBand : n >= 4 ? startBand + 1 : n <= 1 ? startBand - 1 : startBand
}
export function followUp(d: Drill, seen: string[]) {
  const motif = motifOf(d)
  if (!motif) return
  return pool(0, motif).find((p) => p.id !== d.id && !seen.includes(p.id) && key(p.fen) !== key(d.fen))
}
export function reviewAt(attempts: Attempt[], id: string) {
  const history = attempts.filter((a) => a.id === id)
  const last = history.at(-1)
  if (!last) return 0
  const failed = history.findLastIndex((a) => !a.correct)
  const wins = history.length - failed - 1
  return last.at + [1, 3, 7, 14][Math.min(3, wins)] * 86400000
}
export function day(at = Date.now()) {
  const date = new Date(at)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
}
export function makeCard(game: Game, index: number, theme: string): Drill {
  const board = gameAt(game, index)
  const fen = board.fen()
  return {
    id: 'game-' + key(fen),
    kind: 'Rematch',
    title: game.name,
    source: game.start + ' ' + game.moves.join(' '),
    fen,
    last: board.history({ verbose: true }).at(-1)?.lan,
    theme,
    line: game.moves.slice(index, index + 3),
    prompt: 'Find a stronger continuation and predict the reply.',
  }
}
export function matchLine(fen: string, answer: string[], input: string[]) {
  const expected = play(fen, answer).history({ verbose: true })
  const chosen = play(fen, input).history({ verbose: true })
  let depth = 0
  for (const [i, move] of chosen.entries()) {
    if (expected[i]?.lan !== move.lan && !move.san.endsWith('#')) break
    depth++
  }
  return {
    depth,
    first: depth > 0,
    reply: chosen.length > 1 && depth >= 2,
    full: depth === expected.length || !!chosen[depth - 1]?.san.endsWith('#'),
  }
}
export function exportStudy(d: Drill) {
  const board = play(DEFAULT_POSITION, d.setup)
  board.setHeader('Event', d.title ?? 'E-Chess')
  d.line.forEach((move, i) => {
    board.move(move)
    if (d.notes?.[i]) board.setComment(d.notes[i])
  })
  if (d.idea) board.setComment([board.getComment(), d.idea].filter(Boolean).join(' '))
  return board.pgn()
}
