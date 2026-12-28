import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { matchLine, puzzle } from '../src/chess'
// @ts-expect-error Plain JavaScript shared with the command-line script.
import { findAll, readEval, readGame, splitGames } from '../scripts/game-tactics.mjs'
// @ts-expect-error Plain JavaScript shared with the command-line script.
import { isFirstMove, isMistake, isNextMove, MATE, themes, toRow } from '../scripts/tactic-rules.mjs'

type Row = { id: string; fen: string; moves: string; themes: string; url: string } & Parameters<
  typeof puzzle
>[0]
const mate = `[Event "Mate"]
[Site "https://lichess.org/abcdefgh"]
[Result "1-0"]
[Opening "Bishop's Opening: Test"]

1. e4 { [%eval 0.3] [%clk 0:03:00] } e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
`
const fork = `[Event "Fork"]
[Result "1-0"]
[SetUp "1"]
[FEN "r4rk1/ppq2p1p/1np3p1/8/4N3/2P5/PPQ2PPP/R4RK1 b - - 0 1"]

1... Qd7 2. Nf6+ Kh8 3. Nxd7 1-0
`
const quiet = `[Event "Quiet"]
[Result "1/2-1/2"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. O-O Nxe4 5. d4 Nd6 6. Bxc6 dxc6 7. dxe5 Nf5 8. Qxd8+ Kxd8 1/2-1/2
`
const unfinished = mate.replaceAll('1-0', '*').replace(' 4. Qxf7#', '')
const illegal = '[Event "Illegal"]\n[Result "1-0"]\n\n1. e4 e5 2. Ke3 1-0\n'
const lines = (...games: string[]) => games.join('\n').split('\n')
const cp = (...scores: number[]) => scores.map((s, i) => ({ move: 'm' + i, cp: s }))

test('a known mate and a known fork are found, and quiet, unfinished and illegal games give nothing', async () => {
  const source = lines(mate, fork, quiet, unfinished, illegal)
  const [one, two] = await Promise.all([findAll(source, 2), findAll(source, 1)])
  assert.deepEqual(one, two)
  assert.deepEqual([one.games, one.skipped], [3, 2])
  const rows = one.rows as Row[]
  assert.equal(rows.length, 2)
  const [a, b] = rows
  assert.equal(a.moves, 'g8f6 h5f7')
  assert.match(a.themes, /\bmateIn1\b/)
  assert.equal(a.url, 'https://lichess.org/abcdefgh#6')
  assert.match(b.moves, /^c7d7 e4f6 \w+ f6d7/)
  assert.match(b.themes, /\bfork\b/)
  for (const row of rows) {
    assert.match(row.id, /^game-[0-9a-f]{12}$/)
    const drill = puzzle(row)
    assert.ok(drill.line.length % 2)
    assert.ok(matchLine(drill.fen, drill.line, drill.line).full)
  }
})
test('games are split and read with their link and opening', async () => {
  const games: string[] = []
  for await (const g of splitGames(lines(mate, fork, quiet))) games.push(g)
  assert.equal(games.length, 3)
  assert.equal(readGame(games[0]).opening, 'Bishops_Opening_Test')
  assert.equal(readGame(games[1]).url, '')
  assert.equal(readGame(mate.replace('[Result', '[Variant "Atomic"]\n[Result')), undefined)
})
test('scores saved by Lichess are read from the side of White', () => {
  assert.equal(readEval('[%eval -0.35] [%clk 0:01:00]'), -35)
  assert.equal(readEval('[%eval #3]'), MATE - 3)
  assert.equal(readEval('[%eval #-3]'), -(MATE - 3))
  assert.equal(readEval('a quiet move'), undefined)
  const pgn = '[Result "1-0"]\n\n1. e4 { [%eval 0.3] } e5 { [%eval 0.2] } 2. Nf3 { [%eval 0.1] } Nc6 1-0'
  assert.deepEqual(readGame(pgn).evals, [30, 20, 10, undefined])
  assert.equal(readGame(pgn.replace('{ [%eval 0.2] }', '')).evals, undefined)
  const twice = pgn.replace('{ [%eval 0.2] }', '{ [%eval 0.2] } { Inaccuracy. }')
  assert.deepEqual(readGame(twice).evals, [30, 20, 10, undefined])
})
test('a tactic needs a mistake and exactly one winning reply', () => {
  assert.ok(isMistake(0, 500))
  assert.ok(!isMistake(450, 700))
  assert.ok(!isMistake(-900, 0))
  assert.ok(isFirstMove(cp(500, 0)))
  assert.ok(!isFirstMove(cp(900, 400)))
  assert.ok(!isFirstMove(cp(MATE - 1, 600)))
  assert.ok(!isFirstMove(cp(500)))
  assert.ok(isNextMove(cp(500)))
  assert.ok(isNextMove(cp(602, 70)))
  assert.ok(!isNextMove(cp(900, 400)))
  assert.ok(isNextMove(cp(MATE - 1, MATE - 1)))
  assert.ok(!isNextMove(cp(MATE - 2, MATE - 3)))
})
test('themes are tagged only when the moves prove them', () => {
  const fen = '4k3/8/8/8/8/8/P7/R3K3 w Q - 0 1'
  assert.deepEqual(themes(fen, ['a2a3']), ['oneMove'])
  const board = new Chess('r3k3/8/8/1N6/8/8/8/4K3 w q - 0 1')
  assert.deepEqual(themes(board.fen(), ['b5c7']), ['oneMove'])
  assert.deepEqual(themes(board.fen(), ['b5c7', 'e8d7', 'c7a8']), ['fork', 'short'])
})
test('the same position always gets the same id, whatever the move counters say', () => {
  const start = 'r3k3/7p/8/1N6/8/8/8/4K3 b q - '
  const id = (counters: string) => toRow(start + counters, 'h7h6', ['b5c7']).id
  assert.equal(id('0 1'), id('4 30'))
})
