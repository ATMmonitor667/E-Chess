import test from 'node:test'
import assert from 'node:assert/strict'
import data from '../src/puzzles.json'
import {
  estimate,
  features,
  fit,
  heldBack,
  loadModel,
  names,
  predict,
  // @ts-expect-error Plain JavaScript shared with the command-line script.
} from '../scripts/estimate-rating.mjs'

const value = (row: { fen: string; moves: string }, name: string) => features(row)[names.indexOf(name)]

test('features describe the solution', () => {
  const mate = { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1', moves: 'h7h6 a1a8' }
  // h6 gives the king a square, so this is a check and not a mate.
  assert.equal(value(mate, 'firstCheck'), 1)
  assert.equal(value(mate, 'mateIn1'), 0)
  assert.equal(value({ ...mate, moves: 'g8h8 a1a8' }, 'mateIn1'), 1)
  const takes = { fen: 'r3k3/8/8/8/3p4/8/8/3RK3 b - - 0 1', moves: 'a8a1 d1a1 d4d3 a1a8' }
  assert.equal(value(takes, 'firstCapture'), 1)
  assert.equal(value(takes, 'twoMoves'), 1)
  assert.equal(value(takes, 'pieces'), 5)
  for (const row of data) assert.equal(features(row).length, names.length)
})
test('the fit recovers a known formula', () => {
  const inputs = Array.from({ length: 50 }, (_, i) => [1, i % 7, (i * i) % 5])
  const weights = fit(
    inputs,
    inputs.map(([, a, b]) => 1000 + 40 * a - 25 * b),
  )
  ;[1000, 40, -25].forEach((w, i) => assert.ok(Math.abs(weights[i] - w) < 0.1))
})
test('the saved model beat guessing on puzzles it had not seen', () => {
  const model = loadModel()
  assert.ok(model.averageError < model.averageErrorWhenGuessing)
  assert.ok(model.heldBack > 1000)
  assert.deepEqual(Object.keys(model.weights), names)
  const share = data.filter((d) => heldBack(d.id)).length / data.length
  assert.ok(share > 0.08 && share < 0.35)
})
test('estimates are whole ratings from 400 to 3000 with a typical error', () => {
  assert.equal(predict([-500], [1]), 400)
  assert.equal(predict([9000], [1]), 3000)
  for (const row of data) {
    const r = estimate(row)
    assert.ok(Number.isInteger(r.rating) && r.rating >= 400 && r.rating <= 3000)
    assert.ok(r.deviation > 200 && r.deviation < 600)
    assert.equal(r.id, row.id)
  }
})
