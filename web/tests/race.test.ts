import assert from 'node:assert/strict'
import test from 'node:test'
import { puzzles, type Drill } from '../src/chess'
import {
  addRun,
  attempt,
  deal,
  elapsed,
  expire,
  finish,
  ladder,
  ratingStep,
  readRecords,
  start,
  summary,
  target,
  topRating,
  type Race,
  type Source,
} from '../src/race'

const drill = (id: string, fen: string, line: string[], rating = 1000): Drill => ({
  id,
  kind: 'Tactics',
  fen,
  line,
  rating,
})
// Two rooks: both Ra8 and Rb8 are mate.
const mate = drill('mate', '6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1', ['a1a8'])
const long = drill('long', '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', ['e2e4', 'e8e7', 'e4e5'], 1200)
const promote = drill('promote', '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', ['e7e8q'])
const miss = (race: Race, at: number) => attempt(deal(race, long, at), 'e2e3', at).race

test('a solved line scores once, with the opponent replying in between', () => {
  let race = deal(start('three'), long, 0)
  let step = attempt(race, 'e2e4', 1000)
  assert.equal(step.outcome, 'right')
  assert.deepEqual(step.race.played, ['e2e4', 'e8e7'])
  assert.equal(step.race.score, 0)
  step = attempt(step.race, 'e5', 3000)
  assert.equal(step.outcome, 'solved')
  race = step.race
  assert.deepEqual(summary(race), {
    mode: 'three',
    score: 1,
    misses: 0,
    time: 3000,
    highest: 1200,
    bestStreak: 1,
    missed: [],
  })
})

test('a wrong move later in the line is one miss and resets the streak', () => {
  let race = attempt(deal(start('three'), mate, 0), 'a1a8', 10).race
  race = attempt(deal(race, long, 10), 'e2e4', 20).race
  const step = attempt(race, 'e1d2', 30)
  assert.equal(step.outcome, 'missed')
  assert.equal(step.race.streak, 0)
  assert.equal(step.race.bestStreak, 1)
  assert.deepEqual(summary(step.race).missed, ['long'])
})

test('the third miss ends the run and nothing changes afterwards', () => {
  let race = miss(miss(start('survival'), 0), 10)
  assert.equal(race.over, undefined)
  race = miss(race, 20)
  assert.equal(race.over, 'strikes')
  assert.equal(deal(race, mate, 30), race)
  assert.equal(attempt(race, 'a1a8', 40).race, race)
  assert.equal(expire(race, 1e9), race)
  assert.equal(finish(race, 'quit', 1e9), race)
})

test('the clock ending mid-puzzle does not score it', () => {
  const race = deal(start('three'), mate, 0)
  assert.equal(expire(race, 179_999), race)
  const step = attempt(race, 'a1a8', 180_000)
  assert.equal(step.outcome, 'late')
  assert.equal(step.race.over, 'time')
  assert.equal(step.race.score, 0)
  assert.equal(expire(race, 500_000).spent, 180_000)
})

test('the clock stands still between puzzles and survival has no limit', () => {
  const race = attempt(deal(start('three'), mate, 0), 'a1a8', 5000).race
  assert.equal(elapsed(race, 60_000), 5000)
  assert.equal(elapsed(deal(race, long, 60_000), 61_000), 6000)
  const endless = deal(start('survival'), mate, 0)
  assert.equal(expire(endless, 1e9), endless)
})

test('another checkmate counts, a promotion needs the right piece, illegal input is ignored', () => {
  assert.equal(attempt(deal(start('five'), mate, 0), 'b1b8', 1).outcome, 'solved')
  assert.equal(attempt(deal(start('five'), promote, 0), 'e7e8q', 1).outcome, 'solved')
  assert.equal(attempt(deal(start('five'), promote, 0), 'e7e8n', 1).outcome, 'missed')
  const race = deal(start('five'), mate, 0)
  for (const input of ['', 'a1h8', 'nonsense']) assert.equal(attempt(race, input, 1).race, race)
})

test('running out of puzzles ends the run', () => {
  assert.equal(deal(start('five'), undefined, 0).over, 'empty')
})

test('best scores are kept per mode, with the last 50 runs', () => {
  const run = (mode: Race['mode'], score: number): Race => ({ ...start(mode), score, over: 'time' })
  let records = readRecords(null)
  let added = addRun(records, run('three', 5), 1)
  assert.equal(added.best, true)
  added = addRun(added.records, run('three', 5), 2)
  assert.equal(added.best, false, 'an equal score is not a new best')
  added = addRun(added.records, run('five', 2), 3)
  assert.deepEqual(added.records.best, { three: 5, five: 2 })
  records = added.records
  assert.equal(addRun(records, run('five', 0), 4).records, records, 'a run with no answers is not saved')
  assert.equal(addRun(records, start('five'), 4).records, records, 'an unfinished run is not saved')
  for (let i = 0; i < 60; i++) records = addRun(records, run('five', 1), i).records
  assert.equal(records.runs.length, 50)
  assert.equal(records.best.three, 5)
  assert.deepEqual(readRecords(JSON.stringify(records)), records)
})

test('damaged saved results do not break the racer', () => {
  const empty = { best: {}, runs: [] }
  for (const text of ['', '{', '7', '[]', '{"best":7,"runs":{}}', '{"best":{"three":"9"},"runs":[null,{}]}'])
    assert.deepEqual(readRecords(text), empty)
  assert.deepEqual(readRecords('{"best":{"three":9,"other":3}}').best, { three: 9 })
})

// A repeatable random source, so a failure can be replayed.
function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}
const library = (from: number, to: number, gap = 1): Drill[] =>
  Array.from({ length: Math.ceil((to - from) / gap) }, (_, i) =>
    drill('p' + i, long.fen, long.line, from + i * gap),
  )
const sourceOf =
  (all: Drill[], random = seeded(7)): Source =>
  async (min, max, seen, limit) =>
    all
      .filter((d) => d.rating! >= min && d.rating! < max && !seen.includes(d.id))
      .map((d) => [random(), d] as const)
      .sort((a, b) => a[0] - b[0])
      .slice(0, limit)
      .map((x) => x[1])
async function climb(source: Source, solves: number, bundled: Drill[] = [], missAt: number[] = []) {
  const steps = ladder(source, bundled)
  const dealt: Drill[] = []
  let score = 0
  while (score < solves) {
    const next = await steps.next(score)
    if (!next) break
    dealt.push(next)
    if (!missAt.includes(dealt.length)) score++
  }
  return dealt
}
function climbs(dealt: Drill[]) {
  assert.equal(new Set(dealt.map((d) => d.id)).size, dealt.length, 'a puzzle repeated')
  let hardest = 0
  for (const [i, d] of dealt.entries()) {
    assert.ok(d.rating! >= hardest - ratingStep, 'got easier at ' + i)
    hardest = Math.max(hardest, d.rating!)
  }
}

test('a 60-solve run climbs from 400 without repeats, misses included', async () => {
  const dealt = await climb(sourceOf(library(400, 3000)), 60, [], [5, 30])
  assert.equal(dealt.length, 62)
  climbs(dealt)
  assert.ok(dealt[0].rating! < 440)
  assert.ok(Math.abs(dealt.at(-1)!.rating! - target(59)) <= ratingStep)
})

test('missing low ratings and gaps widen the search', async () => {
  const dealt = await climb(
    sourceOf([...library(1000, 1500), ...library(1900, 3000).map((d) => ({ ...d, id: 'h' + d.id }))]),
    60,
  )
  assert.equal(dealt.length, 60)
  climbs(dealt)
  assert.ok(dealt[0].rating! < 1080)
})

test('a failing source falls back to the bundled puzzles, at the start or mid-run', async () => {
  const dead: Source = async () => {
    throw Error('offline')
  }
  const offline = await climb(dead, 60, puzzles)
  assert.ok(offline.length >= 50, 'only ' + offline.length)
  climbs(offline)

  const good = sourceOf(library(400, 3000))
  let calls = 0
  const flaky: Source = (...q) => (++calls > 20 ? dead(...q) : good(...q))
  const mixed = await climb(flaky, 60, puzzles)
  assert.ok(mixed.length > 40, 'only ' + mixed.length)
  climbs(mixed)
  assert.equal((await climb(dead, 60, puzzles.slice(0, 3))).length <= 3, true)
})

test('a long run levels off at the top and keeps going until the hard puzzles are used up', async () => {
  // As sparse as the real database: about 400 puzzles above 2800 and none from 3000.
  const all = [...library(400, 2800, 2), ...library(2800, 3000, 0.5).map((d) => ({ ...d, id: 'top' + d.id }))]
  const dealt = await climb(sourceOf(all), 1000)
  climbs(dealt)
  assert.ok(dealt.length > 400, 'only ' + dealt.length)
  assert.ok(dealt.slice(60).every((d) => d.rating! >= topRating - ratingStep))
})

test('one failed request does not jump the difficulty, and the source is tried again', async () => {
  const good = sourceOf(library(400, 3000))
  let calls = 0
  const blip: Source = async (...q) => {
    if (++calls === 5) throw Error('timeout')
    return good(...q)
  }
  const dealt = await climb(blip, 30, puzzles)
  climbs(dealt)
  assert.ok(calls > 20, 'the source was dropped')
  dealt.forEach((d, i) =>
    assert.ok(d.rating! <= target(i) + ratingStep, 'jumped to ' + d.rating + ' at ' + i),
  )
})

test('the next puzzle is fetched before it is asked for', async () => {
  let calls = 0
  const good = sourceOf(library(400, 3000))
  const steps = ladder((...q) => (calls++, good(...q)), [])
  await steps.next(0)
  const before = calls
  await steps.next(1)
  assert.equal(before, 2)
  assert.equal(calls, 3, 'only the step after was fetched')
})
