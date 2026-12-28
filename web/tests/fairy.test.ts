import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import {
  apply,
  attacks,
  botMove,
  fromFen,
  legal,
  reach,
  setup,
  shuffle960,
  status,
  san,
  standard,
  toFen,
  variants,
  readPosition,
  gameRecord,
  type Position,
} from '../src/fairy'
import { reachable } from '../src/Lab'

const rule = (id: string) => variants.find((v) => v.id === id)!
function perft(pos: Position, depth: number): number {
  if (!depth) return 1
  let n = 0
  for (const m of legal(pos)) n += depth === 1 ? 1 : perft(apply(pos, m, false), depth - 1)
  return n
}

test('standard move generation matches known perft counts', () => {
  assert.equal(perft(setup(standard), 3), 8902)
  // Kiwipete exercises castling, en passant, pins and promotions.
  const kiwi = fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1')
  assert.equal(perft(kiwi, 1), 48)
  assert.equal(perft(kiwi, 2), 2039)
  const ep = fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1')
  assert.equal(perft(ep, 3), 2812)
})

test('random standard games agree with chess.js move for move', () => {
  let seed = 7
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let g = 0; g < 12; g++) {
    const ref = new Chess()
    let pos = setup(standard)
    for (let ply = 0; ply < 80 && !ref.isGameOver(); ply++) {
      const mine = legal(pos)
      assert.equal(mine.length, ref.moves().length, ref.fen())
      const m = mine[Math.floor(random() * mine.length)]
      const text = san(pos, m)
      ref.move(text)
      pos = apply(pos, m)
      assert.equal(toFen(pos).split(' ').slice(0, 4).join(' '), ref.fen().split(' ').slice(0, 4).join(' '))
    }
  }
})

test('Wizard and Dragon boards use the planned setups', () => {
  const wiz = setup(rule('wizard'))
  assert.equal(toFen(wiz).split(' ')[0], 'rnbwqkwbnr/pppppppppp/10/10/10/10/10/10/PPPPPPPPPP/RNBWQKWBNR')
  const dragon = setup(rule('dragon'))
  assert.equal(toFen(dragon).split(' ')[0].split('/')[0], 'rnbwdqkdwbnr')
  assert.equal(dragon.board.length, 120)
  // No double steps in the prototype rules: 10 single pawn steps plus knight and wizard leaps.
  const first = legal(wiz).map((m) => san(wiz, m))
  assert.ok(first.includes('e3') && !first.includes('e4'))
  assert.ok(first.includes('We4') && first.includes('Wc4'))
  assert.equal(legal(wiz).length, 10 + 4 + 4)
})

test('fairy pieces move as the Lab previews and wizards jump blockers', () => {
  for (const type of ['w', 'd']) {
    const pos = fromFen('12/12/12/12/12/12/12/12/12/12 w - - 0 1', { ...rule('dragon') })
    pos.board[4 * 12 + 5] = { type, color: 'w' }
    const targets = reach(pos, 4 * 12 + 5)
    for (let i = 0; i < 120; i++)
      assert.equal(targets.includes(i), reachable(type, 5, 4, i % 12, Math.floor(i / 12)), type + ' ' + i)
  }
  const pos = setup(rule('wizard'))
  // White's d1 wizard leaps over its own pawns to c4 or e4 and steps nowhere else.
  assert.ok(attacks(pos, 3, 3 * 10 + 2))
  assert.ok(!attacks(pos, 2, 2 * 10 + 4)) // bishop on c1 is blocked by d2
})

test('three-check ends on the third check and Chess960 keeps legal back ranks', () => {
  let pos = fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', rule('threecheck'))
  pos = { ...pos, checks: { w: 2, b: 0 } }
  const check = legal(pos).find((m) => san(pos, m) === 'Ra8+')!
  const after = apply(pos, check)
  assert.deepEqual(status(after), { over: true, winner: 'w', reason: 'third check' })
  for (let i = 0; i < 50; i++) {
    const row = shuffle960()
    const bishops = row.flatMap((p, x) => (p === 'b' ? [x % 2] : []))
    const [r1, k, r2] = row.flatMap((p, x) => (p === 'r' || p === 'k' ? [x] : []))
    assert.notEqual(bishops[0], bishops[1])
    assert.equal(row[k], 'k')
    assert.ok(row[r1] === 'r' && row[r2] === 'r')
  }
})

test('checkmate, stalemate and repetition are detected', () => {
  const mate = fromFen('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1')
  assert.equal(status(mate).reason, 'checkmate')
  const stale = fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
  assert.equal(status(stale).reason, 'stalemate')
  let pos = setup(rule('mini'))
  for (let i = 0; i < 2; i++)
    for (const text of ['Nc3', 'Nc4', 'Nb1', 'Nb6']) {
      const m = legal(pos).find((x) => san(pos, x) === text)
      assert.ok(m, text + ' ' + toFen(pos))
      pos = apply(pos, m)
    }
  assert.equal(status(pos).reason, 'threefold repetition')
})

test('the sparring bot takes a free queen and plays legal moves on every board', () => {
  const pos = fromFen('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1')
  assert.equal(san(pos, botMove(pos, 2, () => 0)!), 'Rxd5')
  for (const v of variants) {
    const start = setup(v)
    const m = botMove(start, 1)
    assert.ok(m && legal(start).some((x) => x.from === m.from && x.to === m.to))
  }
})

test('classic variants match published perft counts', () => {
  const counts: Record<string, number[]> = {
    capablanca: [28, 784, 25228],
    horde: [8, 128, 1274],
    racing: [21, 421, 11264],
    antichess: [20, 400, 8067],
    hill: [20, 400, 8902],
  }
  for (const [id, expected] of Object.entries(counts))
    expected.forEach((n, d) => assert.equal(perft(setup(rule(id)), d + 1), n, id + ' depth ' + (d + 1)))
})

test('Capablanca castles three squares and new goals end the game', () => {
  const capa = fromFen('r4k3r/10/10/10/10/10/10/R4K3R w KQkq - 0 1', rule('capablanca'))
  const castles = legal(capa).filter((m) => m.rook)
  assert.deepEqual(castles.map((m) => [m.to, ...m.rook!]).sort(), [[2, 0, 3], [8, 9, 7]])
  assert.deepEqual(castles.map((m) => san(capa, m)).sort(), ['O-O', 'O-O-O'])
  const hill = fromFen('4k3/8/8/8/8/4K3/8/8 w - - 0 1', rule('hill'))
  const up = legal(hill).find((m) => san(hill, m) === 'Ke4')!
  assert.deepEqual(status(apply(hill, up)), { over: true, winner: 'w', reason: 'reaching the hill' })
  const anti = fromFen('4k3/8/8/3p4/4P3/8/8/R7 w - - 0 1', rule('antichess'))
  assert.deepEqual(legal(anti).map((m) => san(anti, m)), ['exd5'])
  const last = fromFen('8/8/8/8/8/8/8/p6P w - - 0 1', rule('antichess'))
  assert.equal(status(apply(last, legal(last)[0])).reason, 'having no legal move')
  const q = fromFen('4k3/8/8/8/8/8/3P4/3q4 b - - 0 1', rule('horde'))
  const take = legal(q).find((m) => m.captured)!
  assert.equal(status(apply(q, take)).winner, 'b')
})

test('racing kings forbids checks and lets Black equalise the race', () => {
  const race = setup(rule('racing'))
  for (const m of legal(race)) assert.ok(!san(race, m).includes('+'))
  const tie = fromFen('7K/k7/8/8/8/8/8/8 b - - 0 1', rule('racing'))
  assert.equal(status(tie).over, false)
  const after = apply(tie, legal(tie).find((m) => san(tie, m) === 'Ka8')!)
  assert.deepEqual(status(after), { over: true, reason: 'both kings arriving' })
  const win = fromFen('8/7K/k7/8/8/8/8/7N w - - 0 1', rule('racing'))
  const go = apply(win, legal(win).find((m) => san(win, m) === 'Kh8')!)
  assert.equal(status(go).winner, 'w')
})

test('variant positions round-trip through save and load', () => {
  for (const v of variants) {
    let pos = setup(v)
    for (let i = 0; i < 6; i++) pos = apply(pos, legal(pos)[i % legal(pos).length])
    const loaded = readPosition(toFen(pos), v)
    assert.ok(typeof loaded !== 'string', v.id + ': ' + loaded)
    assert.equal(toFen(loaded as Position), toFen(pos), v.id)
  }
  assert.match(readPosition('8/8/8/8/8/8/8/8 w - - 0 1', rule('wizard')) as string, /10 ranks/)
  assert.match(readPosition('4k3/8/8/8/8/8/8/8 w - - 0 1', rule('hill')) as string, /one king/)
  assert.match(readPosition('4k3/8/8/8/8/8/8/4KX2 w - - 0 1', rule('hill')) as string, /Unknown piece/)
  const record = gameRecord(rule('mini'), setup(rule('mini')), ['c3', 'f4', 'Nd3'], '*')
  assert.match(record, /\[Variant "Mini 6 × 6"\]/)
  assert.match(record, /1\. c3 f4 2\. Nd3 \*$/)
})
