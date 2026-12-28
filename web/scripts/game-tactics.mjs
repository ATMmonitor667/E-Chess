// Find tactics in finished games: node scripts/game-tactics.mjs games.pgn [output.json] [engines]
import { spawn } from 'node:child_process'
import { createReadStream, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import {
  MATE,
  MAX_SOLVER_MOVES,
  WINNING,
  isFirstMove,
  isMistake,
  isNextMove,
  toRow,
} from './tactic-rules.mjs'

// Fixed node counts on one thread, so a second run gives the same answers.
export const SCAN_NODES = 60000
export const CHECK_NODES = 600000
const enginePath = fileURLToPath(
  new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url),
)

export function openEngine() {
  const child = spawn(process.execPath, [enginePath], { stdio: ['pipe', 'pipe', 'ignore'] })
  let listen = () => {}
  let fail = () => {}
  let stopped
  const stop = (message) => {
    stopped ??= Error(message)
    fail(stopped)
  }
  child.on('error', (e) => stop('Stockfish did not start: ' + e.message))
  child.on('exit', () => stop('Stockfish stopped'))
  child.stdin.on('error', () => stop('Stockfish stopped'))
  createInterface({ input: child.stdout }).on('line', (line) => listen(line))
  const send = (text) => child.stdin.write(text + '\n')
  send('uci')
  send('setoption name Hash value 32')
  return {
    // The best moves for the side to move, best first, each with its expected line.
    analyse(fen, nodes, count = 1) {
      return new Promise((done, reject) => {
        if (stopped) return reject(stopped)
        const timer = setTimeout(() => stop('Stockfish did not answer'), 120000)
        const lines = []
        fail = (e) => {
          clearTimeout(timer)
          reject(e)
        }
        listen = (text) => {
          const info = text.match(/multipv (\d+) score (cp|mate) (-?\d+)(?! \w*bound).* pv (.+)/)
          if (info) {
            const n = +info[3]
            const cp = info[2] === 'cp' ? n : n > 0 ? MATE - n : -MATE - n
            const pv = info[4].trim().split(' ')
            lines[info[1] - 1] = { move: pv[0], cp, pv }
          } else if (text.startsWith('bestmove')) {
            clearTimeout(timer)
            listen = fail = () => {}
            done(lines.filter(Boolean))
          }
        }
        send('ucinewgame')
        send('setoption name MultiPV value ' + count)
        send('position fen ' + fen)
        send('go nodes ' + nodes)
      })
    },
    close: () => child.kill(),
  }
}

export async function* splitGames(lines) {
  let game = []
  let inMoves = false
  for await (const line of lines) {
    const tag = /^\[\w+ "/.test(line)
    if (tag && inMoves) {
      yield game.join('\n')
      game = []
      inMoves = false
    }
    if (!tag && line.trim()) inMoves = true
    game.push(line)
  }
  if (inMoves) yield game.join('\n')
}

// Returns nothing for unfinished games, other variants and games that do not replay legally.
export function readGame(pgn) {
  const board = new Chess()
  try {
    board.loadPgn(pgn.trim())
  } catch {
    return
  }
  const { Result, Variant, Site = '', Link = '', Opening = '' } = board.getHeaders()
  const moves = board.history({ verbose: true })
  if (!moves.length || moves.some((m) => m.san === '--')) return
  if (!['1-0', '0-1', '1/2-1/2'].includes(Result) && !board.isGameOver()) return
  if (Variant && !/^(standard|from position)$/i.test(Variant)) return
  return {
    moves: moves.map((m) => ({ before: m.before, after: m.after, lan: m.lan })),
    url: [Site, Link].find((s) => /^https:\/\/\S+$/.test(s)) ?? '',
    opening: /^\?*$/.test(Opening) ? '' : Opening.replace(/[:',]/g, '').trim().replace(/\s+/g, '_'),
  }
}

export async function solve(engine, fen) {
  const board = new Chess(fen)
  const line = []
  for (let n = 0; n < MAX_SOLVER_MOVES; n++) {
    const best = await engine.analyse(board.fen(), CHECK_NODES, 2)
    if (!(n ? isNextMove(best) : isFirstMove(best))) break
    if (n) line.push(board.history({ verbose: true }).at(-1).lan)
    line.push(board.move(best[0].move).lan)
    if (board.isGameOver()) break
    const [reply] = await engine.analyse(board.fen(), CHECK_NODES)
    board.move(reply.move)
    if (board.isGameOver()) break
  }
  return line
}

export async function findTactics(engine, game) {
  const rows = []
  // Scores for the side that solves, before and after each move of its opponent.
  let before = (await engine.analyse(game.moves[0].before, SCAN_NODES))[0].cp
  for (const [i, move] of game.moves.entries()) {
    const after = (await engine.analyse(move.after, SCAN_NODES))[0]?.cp
    if (after === undefined) break // The game is over.
    if (after >= WINNING && isMistake(-before, after)) {
      const line = await solve(engine, move.after)
      if (line.length) {
        const url =
          game.url && /^https:\/\/lichess\.org\//.test(game.url) ? game.url + '#' + (i + 1) : game.url
        rows.push(toRow(move.before, move.lan, line, { url, opening: game.opening }))
      }
    }
    before = after
  }
  return rows
}

export async function findAll(source, engines = 1, report = () => {}) {
  const games = splitGames(source)
  const found = []
  const count = { games: 0, skipped: 0, tactics: 0 }
  let next = 0
  const run = async () => {
    const engine = openEngine()
    try {
      for (;;) {
        const { value, done } = await games.next()
        if (done) return
        const at = next++
        const game = readGame(value)
        if (game) {
          found[at] = await findTactics(engine, game)
          count.games++
          count.tactics += found[at].length
        } else count.skipped++
        report(count)
      }
    } finally {
      engine.close()
    }
  }
  await Promise.all(Array.from({ length: engines }, run))
  // The same position can come up in several games. Keep the first.
  const unique = new Map()
  for (const row of found.flat()) if (row && !unique.has(row.id)) unique.set(row.id, row)
  return { rows: [...unique.values()], ...count, tactics: unique.size }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , path, output = '../.scratch/game-tactics.json', engines = '4'] = process.argv
  if (!path) throw Error('Pass a PGN file of finished games')
  if (!(+engines >= 1 && +engines <= 16)) throw Error('Pass 1 to 16 engines')
  const source = createInterface({ input: createReadStream(path), crlfDelay: Infinity })
  const { rows, ...count } = await findAll(source, Math.floor(+engines), (c) => {
    if ((c.games + c.skipped) % 25 === 0) console.log(c)
  })
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, JSON.stringify(rows, null, 1) + '\n')
  console.log(count, 'written to', output)
}
