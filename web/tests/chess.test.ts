import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import {
  followUp,
  key,
  parseMove,
  play,
  puzzle,
  puzzles,
  importGame,
  makeCard,
  matchLine,
  exportStudy,
  reviewAt,
  type Attempt,
} from '../src/chess'
import data from '../src/puzzles.json'
import { normalize, score, analyze } from '../src/engine'
import { openings, endings, historyPack, sample } from '../src/study'
import { reachable } from '../src/guide'
import { Provider } from '../src/store'
import { Exercise } from '../src/Exercise'

test('Lichess setup is separate from the validated solution for all 128 source games', () => {
  assert.equal(data.length, 128)
  assert.equal(new Set(data.map((d) => d.id)).size, data.length)
  assert.equal(new Set(puzzles.map((d) => key(d.fen))).size, data.length)
  assert.ok(data.filter((d) => /defensiveMove|quietMove/.test(d.themes)).length >= 20)
  for (const row of data) {
    const d = puzzle(row)
    const [setup, ...solution] = row.moves.split(' ')
    const board = new Chess(row.fen)
    const startingSide = board.turn()
    board.move(setup)
    assert.notEqual(board.turn(), startingSide)
    assert.equal(d.fen, board.fen())
    assert.deepEqual(d.line, solution)
    assert.ok([3, 5, 7].includes(solution.length))
    for (const s of solution) assert.equal(board.move(s).lan, s)
  }
})
test('SAN and coordinate entry refuse illegal moves, null moves and partial SAN', () => {
  assert.equal(parseMove(DEFAULT_POSITION, 'e2e4')?.san, 'e4')
  assert.equal(parseMove(DEFAULT_POSITION, 'Nf3')?.lan, 'g1f3')
  for (const text of ['--', 'e5', 'e2e6', 'Qh5', 'e', 'e2', 'e4!?', 'e4 e5'])
    assert.equal(parseMove(DEFAULT_POSITION, text), undefined)
})
test('special moves and several accepted endgame choices', () => {
  const castle = play(DEFAULT_POSITION, ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'])
  assert.equal(parseMove(castle.fen(), '0-0')?.lan, 'e1g1')
  const ep = play(DEFAULT_POSITION, ['e4', 'a6', 'e5', 'd5'])
  assert.ok(parseMove(ep.fen(), 'exd6')?.isEnPassant())
  assert.ok(key(ep.fen()).endsWith('d6'))
  const promotion = endings[0]
  for (const s of [...promotion.line, ...promotion.alternatives!]) {
    assert.equal(parseMove(promotion.fen, s)?.promotion, s.at(-1)?.toLowerCase())
    assert.equal(play(promotion.fen, [s]).isInsufficientMaterial(), false)
  }
  assert.ok(play(promotion.fen, ['c8=B']).isInsufficientMaterial())
  assert.ok(play(endings[1].fen, endings[1].line).isCheckmate())
  assert.ok(play(endings[2].fen, endings[2].line).isDraw())
  assert.ok(play(endings[3].fen, endings[3].line).isCheckmate())
})
test('PGN rematch at a chosen ply leads to a different unseen position on the same theme', () => {
  const game = importGame(sample)
  const card = makeCard(game, 30, 'deflection')
  assert.deepEqual(card.line, ['Qb8+', 'Nxb8', 'Rd8#'])
  assert.equal(play(card.fen).turn(), 'w')
  const first = followUp(card, [])!
  const second = followUp(card, [first.id])!
  assert.ok(second.theme?.includes('deflection'))
  assert.notEqual(second.id, first.id)
  assert.notEqual(key(second.fen), key(card.fen))
  assert.throws(() => importGame('1. e4 e5 *'))
  assert.throws(() => importGame('1. e5 Nf6 1-0'))
  assert.throws(() => importGame(''))
  assert.equal(importGame('1. e4 e5 1/2-1/2').result, '1/2-1/2')
})
test('transpositions share notes but move sequences are preserved for study export', () => {
  const a = play(openings[5].fen, openings[5].line.slice(0, 2))
  const b = play(openings[6].fen, openings[6].line.slice(0, 2))
  assert.equal(key(a.fen()), key(b.fen()))
  for (const d of openings) {
    const game = new Chess()
    game.loadPgn(exportStudy(d))
    assert.equal(game.fen(), play(d.fen, d.line).fen())
    assert.ok(game.getComment())
  }
  for (const d of historyPack) assert.doesNotThrow(() => play(d.fen, d.line))
})
test('analysis and historical metadata are hidden until submission', () => {
  const props = { go: () => {}, spar: () => {} }
  for (const d of [historyPack[2], puzzles[0], makeCard(importGame(sample), 30, 'deflection')]) {
    const children = createElement(Exercise, { drill: d, next: () => {}, retry: () => {} })
    const html = renderToStaticMarkup(createElement(Provider, { ...props, children }))
    assert.doesNotMatch(html, /Qb8\+|Rd8#|Qxc8|Morphy|Stockfish|lichess.org|Deflection|Mate In 2/)
  }
})
test('first move, strongest reply and full line are separate outcomes', () => {
  const d = puzzles[0]
  assert.deepEqual(matchLine(d.fen, d.line, ['Qxc8+']), { depth: 1, first: true, reply: false, full: false })
  assert.deepEqual(matchLine(d.fen, d.line, ['Qxc8+', 'Qxc8', 'Rxc8#']), {
    depth: 3,
    first: true,
    reply: true,
    full: true,
  })
})
test('worker cancellation and score normalization', async () => {
  assert.equal(normalize(-100, 'b', 'w'), 100)
  assert.equal(normalize(40, 'b', 'b'), 40)
  assert.equal(score({ cp: 99990, mate: 3, depth: 11, line: [] }), 'Mate in 3')
  const request = new AbortController()
  request.abort()
  await assert.rejects(analyze(DEFAULT_POSITION, [], 'w', request.signal), { name: 'AbortError' })
  const mate = await analyze(endings[1].fen, endings[1].line, 'w', new AbortController().signal)
  assert.ok(mate.cp > 0)
})
test('failed rematches then successive successes schedule 1, 3, 7 and 14 days', () => {
  const attempts: Attempt[] = []
  for (const days of [1, 3, 7, 14]) {
    attempts.push({
      id: 'review',
      at: 0,
      kind: 'Rematch',
      correct: days !== 1,
      hints: 0,
      input: '',
      depth: 0,
    })
    assert.equal(reviewAt(attempts, 'review'), days * 86400000)
  }
})
test('piece previews use separate empty-board movement rules', () => {
  for (const s of ['w', 'd', 't', 'c']) assert.ok(!reachable(s, 3, 3, 3, 3))
  assert.ok(reachable('w', 1, 9, 4, 8))
  assert.ok(reachable('w', 1, 9, 2, 8))
  assert.ok(!reachable('w', 1, 9, 3, 7))
  assert.ok(reachable('d', 1, 0, 10, 9))
  assert.ok(reachable('d', 3, 3, 5, 4))
  assert.ok(!reachable('c', 3, 3, 6, 6))
  assert.ok(reachable('t', 3, 3, 7, 3))
  // Piece forge's Archbishop and Chancellor come from the same engine shapes.
  assert.ok(reachable('a', 3, 3, 5, 4) && reachable('a', 3, 3, 6, 6) && !reachable('a', 3, 3, 3, 5))
  assert.ok(reachable('e', 3, 3, 3, 9) && reachable('e', 3, 3, 4, 5) && !reachable('e', 3, 3, 4, 4))
})
