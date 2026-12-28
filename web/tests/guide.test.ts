import test from 'node:test'
import assert from 'node:assert/strict'
import { attacks, fromFen, inCheck, legal, apply, values, variants, readPosition, type Position } from '../src/fairy'
import { forgePieces } from '../src/creative'
import { labPieces, reachable, demoPosition, demoSquares, exampleRules, demoRules, newPieces, pieceGuide, square, variantCard } from '../src/guide'

test('every new piece in the variants, the Lab and the Piece forge mode has a guide entry', () => {
  const used = new Set([...variants.flatMap(newPieces), ...labPieces.map((p) => p[0]), ...forgePieces.filter((t) => !'pnbrqk'.includes(t))])
  assert.deepEqual([...used].sort(), ['a', 'c', 'd', 'e', 't', 'w'])
  for (const t of used) {
    const g = pieceGuide[t]
    assert.ok(g, 'missing guide entry for ' + t)
    for (const text of [g.name, g.moves, g.jumps, g.good, g.weak, g.example.text]) assert.ok(text.length > 10 || text === g.name)
    assert.equal(typeof values[t], 'number')
  }
  assert.match(pieceGuide.a.twin!, /Dragon/)
  assert.match(pieceGuide.d.twin!, /Archbishop/)
  assert.match(pieceGuide.e.twin!, /Tower knight/)
  assert.match(pieceGuide.t.twin!, /Chancellor/)
})

test('each example is a legal move that attacks both targets', () => {
  for (const g of Object.values(pieceGuide)) {
    const pos = readPosition(g.example.fen, exampleRules)
    assert.equal(typeof pos, 'object', g.name + ': ' + pos)
    const p = pos as Position
    const from = square(exampleRules, g.example.from),
      to = square(exampleRules, g.example.to)
    assert.equal(p.board[from]?.type, g.type, g.name + ' stands on ' + g.example.from)
    const move = legal(p).find((m) => m.from === from && m.to === to)
    assert.ok(move, g.name + ' example move is legal')
    const after = apply(p, move!)
    for (const t of g.example.targets) {
      assert.equal(after.board[square(exampleRules, t)]?.color, 'b', t)
      assert.ok(attacks(after, to, square(exampleRules, t)), g.name + ' attacks ' + t)
    }
    assert.ok(inCheck(after, 'b'), g.name + ' example gives check')
    // The checked king cannot simply take the piece.
    assert.ok(!legal(after).some((m) => m.to === to && m.piece === 'k'))
  }
})

test('demo boards show moves, captures and blocked squares from reach', () => {
  for (const g of Object.values(pieceGuide)) {
    const pos = demoPosition(g.type)
    const from = square(demoRules, 'd4')
    const { moves, captures, blocked } = demoSquares(pos, from)
    assert.ok(moves.length > 0, g.name + ' has moves')
    assert.ok(captures.length > 0, g.name + ' has a capture')
    assert.ok(blocked.length > 0, g.name + ' shows a blocker')
    for (const i of captures) assert.equal(pos.board[i]?.color, 'b')
    for (const i of moves) assert.equal(pos.board[i], null)
    // On an empty board the reach agrees with Piece forge's own preview rule.
    if (!labPieces.some((f) => f[0] === g.type)) continue
    const empty = fromFen('7/7/7/7/7/7/7 w - - 0 1', demoRules)
    empty.board[from] = { type: g.type, color: 'w' }
    const seen = demoSquares(empty, from).moves.sort((a, b) => a - b)
    const expected = empty.board.flatMap((_, i) => (reachable(g.type, 3, 3, i % 7, Math.floor(i / 7)) ? [i] : []))
    assert.deepEqual(seen, expected, g.name)
  }
})

test('variants without new pieces get a short rule card', () => {
  for (const rules of variants) {
    const card = variantCard(rules)
    if (['wizard', 'dragon', 'capablanca'].includes(rules.id)) assert.match(card.title, /^New pieces: /)
    else {
      assert.equal(card.title, 'No new pieces')
      assert.ok(card.changes.length > 0)
      for (const line of card.changes) assert.ok(rules.notes.includes(line))
    }
  }
})
