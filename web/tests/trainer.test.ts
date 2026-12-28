import test from 'node:test'
import assert from 'node:assert/strict'
import { addPuzzles, bands, dailyBand, pool, range, ratingOf, startBand, type Attempt } from '../src/chess'
import { fetchPuzzles, loadPuzzles } from '../src/library'
import data from '../src/puzzles.json'
// @ts-expect-error Plain JavaScript shared with the command-line script.
import { check } from '../scripts/upload-game-tactics.mjs'
// @ts-expect-error Plain JavaScript shared with the command-line script.
import { toRow } from '../scripts/tactic-rules.mjs'

const tries = (good: number): Attempt[] =>
  [0, 1, 2, 3, 4].map((i) => ({
    id: 'p' + i,
    at: 0,
    kind: 'Tactics',
    correct: i < good,
    line: i < good,
    hints: 0,
    depth: 0,
    input: '',
  }))

test('easier bands exist and daily difficulty is what it was before them', () => {
  assert.deepEqual(range(bands.indexOf('400–699')), [400, 700])
  assert.deepEqual(range(bands.indexOf('700–999')), [700, 1000])
  assert.deepEqual(range(startBand), [1900, 2200])
  assert.deepEqual(range(dailyBand([])), [1900, 2200])
  assert.deepEqual(range(dailyBand(tries(5))), [2200, 2600])
  assert.deepEqual(range(dailyBand(tries(3))), [1900, 2200])
  assert.deepEqual(range(dailyBand(tries(0))), [1600, 1900])
  for (const [i, name] of bands.entries())
    if (i) assert.ok(name.startsWith(String(range(i)[0])), name + ' starts at its lower limit')
  assert.equal(range(bands.length - 1)[1], 9999)
})
test('game tactics are filtered by source and their rating is marked as an estimate', () => {
  addPuzzles([{ ...data[0], id: 'game-1', source: 'game', rating: 1637, url: '' }])
  const [game, ...others] = pool(0, '', 'game')
  assert.equal(others.length, 0)
  assert.equal(ratingOf(game), 'about 1650')
  assert.ok(pool(0, '', 'lichess').every((d) => d.id !== 'game-1'))
  assert.equal(pool(0).length, data.length + 1)
  assert.equal(ratingOf(pool(0, '', 'lichess')[0]), String(pool(0, '', 'lichess')[0].rating))
})
test('the source reaches the server, and a failed request is tried again later', async (t) => {
  const bodies: Record<string, unknown>[] = []
  let fail = false
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)))
    return fail ? new Response('', { status: 503 }) : Response.json({ total: 0, unseen: 0, rows: [] })
  })
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  await fetchPuzzles({ min: 0, max: 9999, source: 'game' })
  assert.equal(bodies.at(-1)!.source, 'game')
  fail = true
  assert.equal(await loadPuzzles(0, '', [], 'game'), undefined)
  fail = false
  assert.equal(await loadPuzzles(0, '', []), undefined)
  assert.equal(bodies.length, 2)
  now += 31000
  assert.deepEqual(await loadPuzzles(0, '', []), { total: 0, unseen: 0 })
  // The same question is sent once, and a new attempt makes it a new question.
  const sent = bodies.length
  await Promise.all([loadPuzzles(3, 'fork', ['a', 'b']), loadPuzzles(3, 'fork', ['b', 'a', 'a'])])
  await loadPuzzles(3, 'fork', ['a', 'b'])
  assert.equal(bodies.length, sent + 1)
  await loadPuzzles(3, 'fork', ['a', 'b', 'c'])
  assert.equal(bodies.length, sent + 2)
})
test('the uploader refuses rows without a rating or with a changed solution', () => {
  const row = { ...toRow('r3k3/7p/8/1N6/8/8/8/4K3 b q - 0 1', 'h7h6', ['b5c7']), rating: 900, deviation: 292 }
  assert.deepEqual(check(row).themes, ['oneMove'])
  assert.throws(() => check({ ...row, rating: null }), /No rating/)
  assert.throws(() => check({ ...row, id: 'game-000000000000' }), /does not match/)
  assert.throws(() => check({ ...row, moves: 'h7h6 b5b8' }))
})
