// Checks the opening repertoire with the bundled Stockfish and the Lichess opening list.
// Usage: npm run openings:check -- [names | lines | mistakes | swaps]
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { openings, swaps } from '../src/repertoire'
import { openingNames } from '../src/openingNames'
import { key, play, words } from '../src/chess'

const part = process.argv[2]
let problems = 0
const flag = (text: string) => {
  problems++
  console.log('  ! ' + text)
}

async function names() {
  const known = new Map<string, string>()
  for (const file of ['b', 'c']) {
    const url = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master/' + file + '.tsv'
    const response = await fetch(url)
    if (!response.ok) throw Error('Could not read ' + url)
    const rows = (await response.text()).trim().split(/\r?\n/).slice(1)
    for (const row of rows) {
      const [eco, name, pgn] = row.split('\t')
      if (!/^1\. e4( |$)/.test(pgn)) continue
      const moves = words(pgn.replace(/\d+\./g, ' '))
      if (moves.length > 20) continue
      known.set(key(play(DEFAULT_POSITION, moves).fen()), eco + ' ' + name)
    }
  }
  for (const n of openingNames) {
    const source = known.get(key(play(DEFAULT_POSITION, n.moves).fen()))
    if (source !== n.eco + ' ' + n.name) flag(n.eco + ' ' + n.name + ' is listed as ' + source)
  }
  console.log('names: ' + openingNames.length + ' compared')
}

const engine = createRequire(import.meta.url).resolve('stockfish/bin/stockfish-19-lite-single.js')
function start() {
  const child = spawn(process.execPath, [engine])
  let buffer = ''
  let listen = (_: string) => {}
  child.stdout.on('data', (data) => {
    buffer += data
    const rows = buffer.split('\n')
    buffer = rows.pop()!
    rows.forEach((row) => listen(row.trim()))
  })
  const send = (text: string) => child.stdin.write(text + '\n')
  const seen = new Map<string, number>()
  // Centipawns for the side to move.
  const evaluate = (fen: string) =>
    new Promise<number>((resolve) => {
      const old = seen.get(fen)
      if (old != null) return resolve(old)
      const board = new Chess(fen)
      if (board.isGameOver()) return resolve(board.isCheckmate() ? -10000 : 0)
      let value = 0
      listen = (row) => {
        const match = row.match(/score (cp|mate) (-?\d+)/)
        if (match) value = match[1] === 'cp' ? +match[2] : Math.sign(+match[2]) * 10000
        if (row.startsWith('bestmove')) {
          seen.set(fen, value)
          resolve(value)
        }
      }
      send('position fen ' + fen)
      send('go nodes 150000')
    })
  return { evaluate, stop: () => child.kill() }
}

// The student's side should never drift below a small disadvantage.
async function lines() {
  const { evaluate, stop } = start()
  for (const d of openings) {
    const sign = (fen: string) => (fen.split(' ')[1] === d.color ? 1 : -1)
    const values: number[] = []
    for (let i = 0; i <= d.line.length; i++) {
      const fen = play(d.fen, d.line.slice(0, i)).fen()
      values.push(sign(fen) * (await evaluate(fen)))
    }
    console.log(d.id + ': ' + values.join(' '))
    if (values.at(-1)! < -60) flag('ends worse for the student')
    values.forEach((v, i) => {
      if (i % 2 === 1 && values[i - 1] - v > 45) flag(d.line[i - 1] + ' loses ' + (values[i - 1] - v))
    })
  }
  stop()
}

// Each listed mistake must cost something, and its refutation must keep that advantage.
async function mistakes() {
  const { evaluate, stop } = start()
  for (const d of openings) {
    for (const m of d.mistakes) {
      const before = d.line.slice(0, m.at)
      const mover = play(d.fen, before).turn()
      const value = async (moves: string[]) => {
        const board = play(d.fen, moves)
        return (board.turn() === mover ? 1 : -1) * (await evaluate(board.fen()))
      }
      const book = await value([...before, d.line[m.at]])
      const after = await value([...before, m.move])
      const end = await value([...before, m.move, ...m.line])
      const text = d.id + ' ' + m.move + ': book ' + book + ', mistake ' + after + ', line ends ' + end
      console.log(text)
      if (book - after < 40) flag('costs only ' + (book - after))
      if (end - after > 60) flag('the refutation gives back ' + (end - after))
    }
  }
  stop()
}

// Swapped move orders accepted without penalty must be about as good as the main order.
async function swapped() {
  const { evaluate, stop } = start()
  for (const [id, plies] of Object.entries(swaps)) {
    const d = openings.find((l) => l.id === id)!
    for (const ply of plies) {
      const cost =
        (await evaluate(play(d.fen, [...d.line.slice(0, ply), d.line[ply + 2]]).fen())) -
        (await evaluate(play(d.fen, d.line.slice(0, ply + 1)).fen()))
      console.log(id + ' ' + d.line[ply + 2] + ' before ' + d.line[ply] + ' costs ' + cost)
      if (cost > 45) flag('is not a safe swap')
    }
  }
  stop()
}

for (const [name, run] of Object.entries({ names, lines, mistakes, swaps: swapped }))
  if (!part || part === name) await run()
console.log(problems ? problems + ' to review' : 'No problems found')
process.exitCode = problems ? 1 : 0
