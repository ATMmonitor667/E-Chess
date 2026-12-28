// Fill public.chess_puzzles in Supabase with Lichess puzzles spread evenly over the ratings.
// node --env-file=<file with DATABASE_URL> scripts/supabase-puzzles.mjs <sample.csv.zst> [--write]
import { readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { zstdDecompressSync, constants } from 'node:zlib'
import { Chess } from 'chess.js'

const perStep = 4000 // puzzles per 100 rating points
const lowest = 400
const maxDatabase = 250_000_000 // bytes, half of the 500 MB in Supabase's free plan

// The dump is a series of zstd frames, each after a 12-byte header holding its size.
function* rows(path) {
  const file = readFileSync(path)
  if (file.readUInt32LE() !== 0x184d2a50) throw Error('Pass the start of lichess_db_puzzle.csv.zst')
  let rest = ''
  for (let at = 0; at + 12 < file.length; ) {
    const end = at + 12 + file.readUInt32LE(at + 8)
    const text = zstdDecompressSync(file.subarray(at + 12, end), { finishFlush: constants.ZSTD_e_flush })
    const lines = (rest + text.toString()).split('\n')
    rest = lines.pop()
    yield* lines
    at = end
  }
}

if (!isMainThread) {
  // Replays every solution and keeps the first legal puzzles of each step.
  parentPort.postMessage(
    workerData.map((step) => {
      const kept = []
      const seen = new Set()
      for (const row of step) {
        if (kept.length === perStep) break
        try {
          const board = new Chess(row.fen)
          const [setup, ...solution] = row.moves.split(' ')
          board.move(setup, { strict: false })
          row.position = board.fen().split(' ').slice(0, 4).join(' ')
          for (const move of solution) board.move(move)
        } catch {
          continue
        }
        if (seen.has(row.position)) continue
        seen.add(row.position)
        kept.push(row)
      }
      return kept
    }),
  )
} else {
  const [, , path, flag] = process.argv
  if (!path) throw Error('Pass the downloaded Lichess sample')
  const steps = new Map()
  const games = new Set()
  for (const line of rows(path)) {
    const [id, fen, moves, rating, deviation, popularity, plays, themes, url, opening] = line.split(',')
    if (opening == null || !/^https:\/\/lichess\.org\//.test(url)) continue
    if (+rating < lowest || +rating > 3500 || +deviation > 95 || +popularity < 70 || +plays < 50) continue
    if (![2, 4, 6, 8].includes(moves.split(' ').length)) continue
    const step = Math.floor(rating / 100)
    if (!steps.has(step)) steps.set(step, [])
    const list = steps.get(step)
    const game = url.split('#')[0].replace('/black', '')
    // A few spares cover puzzles that fail validation. One puzzle per game.
    if (list.length >= perStep * 1.1 || games.has(game)) continue
    games.add(game)
    list.push({
      id,
      fen,
      moves,
      rating: +rating,
      deviation: +deviation,
      popularity: +popularity,
      plays: +plays,
      themes: themes.split(' ').filter(Boolean),
      url,
      opening: opening.trim(),
    })
  }
  const lists = [...steps.values()]
  const workers = 6
  const parts = await Promise.all(
    Array.from(
      { length: workers },
      (_, i) =>
        new Promise((resolve, reject) => {
          const data = lists.filter((_, n) => n % workers === i)
          new Worker(new URL(import.meta.url), { workerData: data }).once('message', resolve).once('error', reject)
        }),
    ),
  )
  const positions = new Set()
  const puzzles = parts.flat(2).filter(({ position }) => !positions.has(position) && positions.add(position))
  for (const p of puzzles) delete p.position
  const counts = {}
  for (const p of puzzles) counts[Math.floor(p.rating / 100) * 100] = (counts[Math.floor(p.rating / 100) * 100] ?? 0) + 1
  console.log(counts)
  console.log({ puzzles: puzzles.length, oneMove: puzzles.filter((p) => p.moves.split(' ').length === 2).length })
  if (flag !== '--write') {
    console.log('Dry run. Add --write to load them.')
  } else {
    const { default: pg } = await import('pg')
    const url = new URL(process.env.DATABASE_URL ?? '')
    if (!/\.supabase\.(co|com)$/.test(url.hostname)) throw Error('DATABASE_URL is not a Supabase database')
    const db = new pg.Client({
      host: url.hostname,
      port: +url.port || 5432,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.slice(1),
      ssl: { ca: readFileSync(new URL('../supabase/ca.crt', import.meta.url), 'utf8') },
    })
    await db.connect()
    const size = async () => +(await db.query('SELECT pg_database_size(current_database()) AS n')).rows[0].n
    try {
      const before = await size()
      // One transaction, so a failure leaves the database as it was.
      await db.query('BEGIN')
      await db.query(readFileSync(new URL('../supabase/chess-puzzles.sql', import.meta.url), 'utf8'))
      for (let i = 0; i < puzzles.length; i += 5000) {
        await db.query(
          `INSERT INTO public.chess_puzzles (id, fen, moves, rating, deviation, popularity, plays, themes, url, opening)
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS r(id text, fen text, moves text, rating smallint,
             deviation smallint, popularity smallint, plays integer, themes text[], url text, opening text)
           ON CONFLICT (id) DO UPDATE SET rating = excluded.rating, deviation = excluded.deviation,
             popularity = excluded.popularity, plays = excluded.plays, themes = excluded.themes`,
          [JSON.stringify(puzzles.slice(i, i + 5000))],
        )
        if ((await size()) > maxDatabase) throw Error('The database would pass 250 MB. Nothing was saved.')
      }
      await db.query('COMMIT')
      await db.query('ANALYZE public.chess_puzzles')
      console.log({ bytesBefore: before, bytesAfter: await size() })
    } catch (e) {
      await db.query('ROLLBACK').catch(() => {})
      throw e
    } finally {
      await db.end()
    }
  }
}
