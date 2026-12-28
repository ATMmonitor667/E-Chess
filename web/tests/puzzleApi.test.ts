import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openPuzzles, parseQuery, puzzleApi } from '../server/puzzleApi'
import { addPuzzles, pool, puzzles } from '../src/chess'
import data from '../src/puzzles.json'

const dir = mkdtempSync(join(tmpdir(), 'e-chess-'))
const path = join(dir, 'puzzles.sqlite')
const seed = new DatabaseSync(path)
seed.exec(
  'CREATE TABLE puzzle(id TEXT PRIMARY KEY, fen TEXT, moves TEXT, rating INTEGER, deviation INTEGER, popularity INTEGER, plays INTEGER, themes TEXT, url TEXT, opening TEXT); CREATE TABLE puzzle_theme(theme TEXT, id TEXT, PRIMARY KEY (theme, id)) WITHOUT ROWID',
)
for (const r of data) {
  seed
    .prepare('INSERT INTO puzzle VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(r.id, r.fen, r.moves, r.rating, r.deviation, r.popularity, r.plays, r.themes, r.url, r.opening)
  for (const t of r.themes.split(' ')) seed.prepare('INSERT INTO puzzle_theme VALUES (?,?)').run(t, r.id)
}
seed.close()

test('queries match the rating band and theme, and leave out seen puzzles', () => {
  const db = openPuzzles(path)
  const forks = data.filter(
    (r) => r.rating >= 1600 && r.rating < 2200 && r.themes.split(' ').includes('fork'),
  )
  const all = db.query({ min: 1600, max: 2200, motif: 'fork', limit: 50 })
  assert.equal(all.total, forks.length)
  assert.deepEqual(all.rows.map((r) => r.id).sort(), forks.map((r) => r.id).sort())
  const rest = db.query({ min: 1600, max: 2200, motif: 'fork', seen: [forks[0].id], limit: 50 })
  assert.equal(rest.unseen, forks.length - 1)
  assert.ok(!rest.rows.some((r) => r.id === forks[0].id))
  assert.deepEqual(db.query({ motif: "x' OR 1=1 --" }), { total: 0, unseen: 0, rows: [] })
  assert.equal(db.query({ limit: 5 }).rows.length, 5)
  assert.equal(db.query({ source: 'lichess' }).total, data.length)
  assert.deepEqual(db.query({ source: 'game' }), { total: 0, unseen: 0, rows: [] })
  db.close()
})
test('invalid queries are refused', () => {
  for (const q of [{ min: 'a' }, { seen: 'x' }, { seen: [1] }, { motif: 3 }, { source: 'x' }, []])
    assert.throws(() => parseQuery(q))
})
test('the endpoint reports a missing database, wrong methods and bad input', async () => {
  const run = async (file: string, init: RequestInit) => {
    const server = createServer(puzzleApi(file)).listen(0, '127.0.0.1')
    await new Promise((r) => server.once('listening', r))
    const reply = await fetch('http://127.0.0.1:' + (server.address() as AddressInfo).port, init)
    const body = await reply.json()
    server.close()
    return { status: reply.status, body }
  }
  assert.equal((await run(path, {})).status, 405)
  assert.equal((await run(path, { method: 'POST', body: '{' })).status, 400)
  assert.equal((await run(join(dir, 'none.sqlite'), { method: 'POST', body: '{}' })).status, 503)
})
test('database puzzles join the pool once and the bundled pack stays unchanged', () => {
  const before = pool(0).length
  addPuzzles([data[0], { ...data[1], id: 'extra' }, { ...data[1], id: 'extra' }])
  assert.equal(pool(0).length, before + 1)
  assert.equal(puzzles.length, data.length)
})
test.after(() => {
  try {
    rmSync(dir, { recursive: true, force: true })
  } catch {
    /* Windows can hold the file until exit. */
  }
})
