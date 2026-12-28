import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_POSITION } from 'chess.js'
import { key, parseMove, play, type Attempt } from '../src/chess'
import { nameOf } from '../src/openingNames'
import {
  intervals,
  nextLine,
  openings,
  repertoireMoves,
  schedule,
  swaps,
  swapsOrder,
  transpositions,
} from '../src/repertoire'

const DAY = 86400000
const byId = (id: string) => openings.find((l) => l.id === id)!
const attempt = (id: string, day: number, missed?: number[]): Attempt => ({
  id,
  at: day * DAY,
  kind: 'Opening',
  correct: !missed?.length,
  hints: 0,
  depth: 0,
  input: '',
  missed,
})

test('Every line, explanation and refutation is legal and written in exact SAN', () => {
  assert.equal(new Set(openings.map((l) => l.id)).size, openings.length)
  for (const l of openings) {
    const board = play(DEFAULT_POSITION, l.setup)
    assert.equal(l.fen, board.fen())
    assert.equal(l.notes.length, l.line.length)
    assert.ok(l.line.length % 2, l.id + ' ends on your move')
    for (const [i, san] of l.line.entries()) {
      for (const m of l.mistakes.filter((x) => x.at === i)) {
        assert.notEqual(m.move, san)
        const side = play(board.fen())
        for (const s of [m.move, ...m.line]) {
          assert.equal(parseMove(side.fen(), s)?.san, s, l.id + ' ' + s)
          side.move(s)
        }
      }
      assert.ok(l.notes[i].length > 10)
      assert.equal(board.move(san).san, san)
    }
    assert.ok(l.mistakes.length >= 2 && l.mistakes.every((m) => m.at < l.line.length))
    assert.ok(l.plan && l.rival && l.watch && nameOf([...l.setup, ...l.line]))
  }
})
test('White has a reply to 1…e5, 1…c5, 1…e6 and 1…c6', () => {
  for (const [reply, move] of [
    ['e5', 'Nc3'],
    ['c5', 'Nc3'],
    ['e6', 'd4'],
    ['c6', 'd4'],
  ]) {
    const fen = play(DEFAULT_POSITION, ['e4', reply]).fen()
    assert.deepEqual(
      repertoireMoves(fen).map((r) => r.move),
      [move],
    )
  }
})
test('Names and repertoire moves survive a different move order', () => {
  const a = ['e4', 'c5', 'Nc3', 'd6', 'f4', 'Nc6']
  const b = ['e4', 'c5', 'Nc3', 'Nc6', 'f4', 'd6']
  const fen = play(DEFAULT_POSITION, b).fen()
  assert.equal(key(fen), key(play(DEFAULT_POSITION, a).fen()))
  assert.equal(transpositions(fen, a).length, 0)
  assert.equal(transpositions(fen, b)[0].line.id, 'sicilian-d6')
  assert.equal(repertoireMoves(fen)[0].move, 'Nf3')
  const classical = ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5']
  assert.equal(nameOf(classical)?.name, 'Caro-Kann Defense: Classical Variation')
  assert.equal(nameOf(['d4', 'e6', 'e4', 'd5', 'Nc3', 'Nf6'])?.eco, 'C11')
  assert.equal(nameOf([]), undefined)
})
test('Swapped move orders are recognized, listed mistakes are not excused', () => {
  for (const [id, plies] of Object.entries(swaps)) {
    for (const ply of plies) {
      const l = byId(id)
      const [first, reply, second] = l.line.slice(ply)
      const before = l.line.slice(0, ply)
      assert.ok(swapsOrder(l, ply, second) && !swapsOrder(l, ply, first))
      assert.equal(
        key(play(l.fen, [...before, second, reply, first]).fen()),
        key(play(l.fen, [...before, first, reply, second]).fen()),
      )
      assert.ok(!l.mistakes.some((m) => m.at === ply && m.move === second))
    }
  }
  assert.ok(!swapsOrder(byId('white-caro-c5'), 12, 'b4'))
})
test('Misses return the next day and clean recalls spread out', () => {
  const id = openings[0].id
  const log = [attempt(id, 0, [2])]
  assert.equal(schedule(log, id).due, DAY)
  let day = 1
  for (const gap of intervals.slice(1)) {
    log.push(attempt(id, day, []))
    assert.equal(schedule(log, id).due, (day + gap) * DAY)
    day += gap
  }
  const early = [...log, attempt(id, day - 5, [])]
  assert.equal(schedule(early, id).due, schedule(log, id).due)
  assert.equal(schedule([...early, attempt(id, day, [0])], id).due, (day + 1) * DAY)
  assert.equal(schedule([attempt(id, 0)], id).seen, 0)
})
test('The next line is the weakest due one, then a new one', () => {
  const [a, b, c] = openings
  const log = [attempt(a.id, 0, []), attempt(b.id, 0, [0])]
  assert.equal(nextLine(log, undefined, 5 * DAY), b)
  assert.equal(nextLine(log, b.id, 5 * DAY), a)
  assert.equal(nextLine(log, undefined, 0.5 * DAY), c)
})
