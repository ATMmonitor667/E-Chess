// Estimate ratings for tactics that nobody has played yet, from Lichess puzzles whose rating is known.
//   node scripts/estimate-rating.mjs fit lichess.csv[.zst]    refits scripts/rating-model.json
//   node scripts/estimate-rating.mjs apply tactics.json       fills in rating and deviation
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { constants, zstdDecompressSync } from 'node:zlib'
import { Chess } from 'chess.js'
import { values } from './tactic-rules.mjs'

export const LOWEST = 400
export const HIGHEST = 3000
const modelPath = fileURLToPath(new URL('./rating-model.json', import.meta.url))
const SAMPLE = 24000 // Puzzles replayed when fitting. Takes well under a minute.

export const names = [
  'base',
  'twoMoves',
  'threeMoves',
  'fourMoves',
  'mateIn1',
  'mateIn2',
  'mateIn3',
  'mateIn4',
  'firstCapture',
  'firstCheck',
  'takesBack',
  'laterQuiet',
  'givenUp',
  'pieces',
  'legalMoves',
]

function balance(board, color) {
  let sum = 0
  for (const p of board.board().flat())
    if (p && p.type !== 'k') sum += (p.color === color ? 1 : -1) * values[p.type]
  return sum
}

export const solverMoves = (moves) => Math.floor(moves.split(' ').length / 2)

// One number per name above.
export function features({ fen, moves }) {
  const board = new Chess(fen)
  const [setup, ...line] = moves.split(' ')
  const last = board.move(setup, { strict: false })
  const solver = board.turn()
  const pieces = board.board().flat().filter(Boolean).length
  const legal = board.moves().length
  const start = balance(board, solver)
  let first
  let quiet = 0
  let given = 0
  line.forEach((lan, i) => {
    const move = board.move(lan)
    if (i === 0) first = move
    else if (i % 2 === 0 && !move.captured && !board.isCheck()) quiet++
    if (i % 2) given = Math.max(given, start - balance(board, solver))
  })
  const n = Math.min(4, Math.ceil(line.length / 2))
  const mate = board.isCheckmate() ? n : 0
  return [
    1,
    +(n === 2),
    +(n === 3),
    +(n === 4),
    +(mate === 1),
    +(mate === 2),
    +(mate === 3),
    +(mate === 4),
    +!!first.captured,
    +/[+#]$/.test(first.san),
    +(!!last.captured && first.to === last.to),
    quiet,
    Math.min(9, given),
    pieces,
    legal,
  ]
}

// Least squares, solved by elimination. The tiny ridge keeps unused columns harmless.
export function fit(inputs, ratings) {
  const n = inputs[0].length
  const m = Array.from({ length: n }, () => Array(n + 1).fill(0))
  inputs.forEach((x, row) => {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) m[i][j] += x[i] * x[j]
      m[i][n] += x[i] * ratings[row]
    }
  })
  for (let i = 0; i < n; i++) m[i][i] += 1e-3
  for (let i = 0; i < n; i++) {
    let pivot = i
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[pivot][i])) pivot = r
    ;[m[i], m[pivot]] = [m[pivot], m[i]]
    for (let r = 0; r < n; r++) {
      if (r === i) continue
      const f = m[r][i] / m[i][i]
      for (let c = i; c <= n; c++) m[r][c] -= f * m[i][c]
    }
  }
  return m.map((row, i) => row[n] / row[i])
}

const clamp = (r) => Math.max(LOWEST, Math.min(HIGHEST, Math.round(r)))
export const predict = (weights, x) => clamp(x.reduce((sum, v, i) => sum + v * weights[i], 0))

export function loadModel(path = modelPath) {
  return JSON.parse(readFileSync(path, 'utf8'))
}
export function estimate(row, model = loadModel()) {
  const weights = names.map((name) => model.weights[name])
  const n = Math.max(1, Math.min(4, solverMoves(row.moves)))
  return { ...row, rating: predict(weights, features(row)), deviation: model.typicalError[n - 1] }
}

// Every fifth puzzle by hash is held back, so the split does not depend on file order.
export const heldBack = (id) => createHash('sha256').update(id).digest()[0] % 5 === 0

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
const rms = (list) => Math.sqrt(mean(list.map((e) => e * e)))

export function evaluate(rows) {
  const data = rows.map((row) => ({ ...row, x: features(row), held: heldBack(row.id) }))
  const train = data.filter((d) => !d.held)
  const test = data.filter((d) => d.held)
  const weights = fit(
    train.map((d) => d.x),
    train.map((d) => d.rating),
  )
  const average = mean(train.map((d) => d.rating))
  const errors = test.map((d) => ({
    n: Math.min(4, solverMoves(d.moves)),
    e: predict(weights, d.x) - d.rating,
  }))
  const guess = test.map((d) => average - d.rating)
  return {
    trained: train.length,
    heldBack: test.length,
    averageError: Math.round(mean(errors.map(({ e }) => Math.abs(e)))),
    averageErrorWhenGuessing: Math.round(mean(guess.map(Math.abs))),
    typicalError: [1, 2, 3, 4].map((n) => {
      const group = errors.filter((d) => d.n === n)
      return Math.round(rms((group.length > 30 ? group : errors).map(({ e }) => e)))
    }),
    weights: Object.fromEntries(names.map((name, i) => [name, +weights[i].toFixed(2)])),
  }
}

// The dump is a series of zstd frames, each after a 12-byte header holding its size. The last may be cut off.
function readCsv(path) {
  const file = readFileSync(path)
  if (!path.endsWith('.zst')) return file.toString()
  const parts = []
  for (let at = 0; at + 12 < file.length; ) {
    if (file.readUInt32LE(at) !== 0x184d2a50)
      throw Error('Unrecognized file. Decompress it and pass the .csv.')
    const end = at + 12 + file.readUInt32LE(at + 8)
    parts.push(zstdDecompressSync(file.subarray(at + 12, end), { finishFlush: constants.ZSTD_e_flush }))
    at = end
  }
  return Buffer.concat(parts).toString()
}

// Well-tested puzzles of 1 to 4 solver moves, spread evenly over the file.
export function readRated(path, limit = SAMPLE) {
  const rows = []
  const lines = readCsv(path).split('\n')
  if (path.endsWith('.zst')) lines.pop()
  for (const line of lines) {
    const [id, fen, moves, rating, deviation, popularity, plays, , url] = line.split(',')
    if (!url || +deviation > 95 || +popularity < 70 || +plays < 50) continue
    if (![2, 4, 6, 8].includes(moves.split(' ').length)) continue
    rows.push({ id, fen, moves, rating: +rating })
  }
  const step = Math.max(1, rows.length / limit)
  return Array.from({ length: Math.min(limit, rows.length) }, (_, i) => rows[Math.floor(i * step)])
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , command, path] = process.argv
  if (!path || !['fit', 'apply'].includes(command))
    throw Error('Use: fit lichess.csv[.zst], or apply tactics.json')
  if (command === 'fit') {
    const model = evaluate(readRated(path))
    console.log(model)
    if (model.averageError >= model.averageErrorWhenGuessing)
      throw Error('No better than guessing. Model not saved.')
    writeFileSync(modelPath, JSON.stringify(model, null, 2) + '\n')
  } else {
    if (!existsSync(modelPath)) throw Error('Run fit first')
    const model = loadModel()
    const rows = JSON.parse(readFileSync(path, 'utf8')).map((row) => estimate(row, model))
    writeFileSync(path, JSON.stringify(rows, null, 1) + '\n')
    console.log(rows.length, 'ratings estimated')
  }
}
