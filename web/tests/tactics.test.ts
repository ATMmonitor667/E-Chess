import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, botMove, fromFen, legal, readPosition, san, setup, shuffledStart, status, toFen, variants, winsAtOnce, type Position } from '../src/fairy'

const rule = (id: string) => variants.find((v) => v.id === id)!
const load = (fen: string, id: string) => {
  const pos = readPosition(fen, rule(id))
  assert.equal(typeof pos, 'object', fen + ': ' + pos)
  return pos as Position
}
const perft = (pos: Position, depth: number): number =>
  depth === 1 ? legal(pos).length : legal(pos).reduce((n, m) => n + perft(apply(pos, m, false), depth - 1), 0)
const play = (pos: Position, text: string) => {
  const m = legal(pos).find((x) => san(pos, x).replace(/[+#]$/, '') === text)
  assert.ok(m, text + ' is legal in ' + toFen(pos))
  return apply(pos, m!)
}

// Published counts from python-chess's perft suite (examples/perft/atomic.perft and crazyhouse.perft).
const published: [string, string, number[]][] = [
  ['atomic', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', [20, 400, 8902]],
  ['atomic', 'rn2kb1r/1pp1p2p/p2q1pp1/3P4/2P3b1/4PN2/PP3PPP/R2QKB1R b KQkq -', [40, 1238]],
  ['atomic', 'rn1qkb1r/p5pp/2p5/3p4/N3P3/5P2/PPP4P/R1BQK3 w Qkq -', [28, 833, 23353]],
  ['atomic', '8/8/8/8/8/8/2k5/rR4KR w KQ -', [18, 180, 4364]],
  ['atomic', 'r3k1rR/5K2/8/8/8/8/8/8 b kq -', [25, 282, 6753]],
  ['atomic', 'Rr2k1rR/3K4/3p4/8/8/8/7P/8 w kq -', [21, 465, 10631]],
  ['crazyhouse', '2k5/8/8/8/8/8/8/4K3[QRBNPqrbnp] w - -', [301]],
  ['crazyhouse', '2k5/8/8/8/8/8/8/4K3[Qn] w - -', [67, 3083]],
  ['crazyhouse', 'r1bqk2r/pppp1ppp/2n1p3/4P3/1b1Pn3/2NB1N2/PPP2PPP/R1BQK2R[] b KQkq -', [42, 1347]],
  ['crazyhouse', '4k3/1Q~6/8/8/4b3/8/Kpp5/8/ b - -', [20, 360, 5445]],
  ['crazyhouse', '2rn1b1r/1pp2n1p/B1PBk1pP/5p1P/P5p1/2P2RP1/RP1QNP2/1NBK4[QPp] w - -', [99, 3932]],
]

test('Atomic and Crazyhouse move counts match the published perft suite', () => {
  for (const [id, fen, counts] of published) {
    const pos = load(fen, id)
    assert.deepEqual(counts.map((_, i) => perft(pos, i + 1)), counts, id + ' ' + fen)
  }
})

test('Atomic captures explode, kings cannot capture, and blowing up the king wins', () => {
  // The e5 knight takes on d7: the queen on d8 and bishop on c8 go, the pawns on c7 and e7 stay.
  let pos = load('rnbqkbnr/pppppppp/8/4N3/8/8/PPPPPPPP/R1BQKBNR w KQkq - 0 1', 'atomic')
  pos = play(pos, 'Nxd7')
  assert.equal(toFen(pos).split(' ')[0], 'rn3bnr/ppp1pppp/8/8/8/8/PPPPPPPP/R1BQKBNR')
  assert.deepEqual(status(pos), { over: true, winner: 'w', reason: 'blowing up the king' })
  // A king never captures, and a capture next to your own king is illegal.
  const kings = load('4k3/8/8/8/8/8/4p3/4K3 w - - 0 1', 'atomic')
  assert.ok(!legal(kings).some((m) => m.piece === 'k' && m.captured))
  const near = load('k7/8/8/8/8/8/3pR3/4K3 w - - 0 1', 'atomic')
  assert.ok(!legal(near).some((m) => m.captured), 'Rxd2 would blow up the white king')
  // Kings side by side cannot check each other: the rook on e8 does not check the king on e1.
  const touching = load('4r3/8/8/8/8/8/3k4/4K3 w - - 0 1', 'atomic')
  assert.ok(legal(touching).length > 0)
  assert.ok(!status(touching).over)
})

test('Crazyhouse captures fill the pocket and drops come back', () => {
  let pos = setup(rule('crazyhouse'))
  for (const m of ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3']) pos = play(pos, m)
  assert.deepEqual(pos.pocket, { w: 'p', b: 'p' })
  assert.match(toFen(pos), /\[Pp\] b /)
  // Black drops the pawn: e2 is empty now, but no pawn may go on the first rank.
  const drops = legal(pos).filter((m) => m.drop)
  assert.ok(drops.some((m) => san(pos, m) === 'P@e2+' || san(pos, m) === 'P@e2'))
  assert.ok(!drops.some((m) => m.piece === 'p' && m.to < 8))
  pos = play(pos, 'P@e2')
  assert.equal(pos.pocket!.b, '')
  // A promoted queen goes back to the pocket as a pawn, and ~ survives save and load.
  const promoted = load('4k3/1Q~6/8/8/8/8/8/K7[] b - - 0 1', 'crazyhouse')
  assert.ok(promoted.promoted!.includes(49))
  assert.equal(toFen(readPosition(toFen(promoted), rule('crazyhouse')) as Position), toFen(promoted))
  const taker = load('2r1k3/1Q~6/8/8/8/8/8/K7[] b - - 0 1', 'crazyhouse')
  const after = play(taker, 'Rc7')
  const taken = play(play(after, 'Kb1'), 'Rxb7')
  assert.equal(taken.pocket!.b, 'p')
})

test('Double move: White opens with one move, then two per turn, and a check ends the turn', () => {
  let pos = setup(rule('marseillais'))
  pos = play(pos, 'e4')
  assert.equal(pos.turn, 'b')
  pos = play(pos, 'e5')
  assert.equal(pos.turn, 'b')
  assert.equal(pos.second, true)
  pos = play(pos, 'Nc6')
  assert.equal(pos.turn, 'w')
  pos = play(pos, 'Bc4')
  pos = play(pos, 'Bxf7')
  assert.equal(pos.turn, 'b', 'a check on the first move would end the turn; here it is the second')
  // A checking first move hands the turn over at once.
  let check = setup(rule('marseillais'))
  for (const m of ['e4', 'f5', 'Nf6', 'Qh5']) check = play(check, m)
  assert.equal(check.turn, 'b')
  assert.ok(!check.second)
  assert.ok(botMove(check, 1))
})

test('Cylinder pieces wrap around the side edges', () => {
  const rules = rule('cylinder')
  const empty = fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', rules)
  const rook = legal(empty, 0).map((m) => m.to)
  assert.ok(rook.includes(7) && rook.includes(5), 'the a1 rook reaches h1 and f1 by wrapping')
  const knight = fromFen('4k3/8/8/8/8/8/8/N3K3 w - - 0 1', rules)
  const jumps = legal(knight, 0).map((m) => m.to)
  assert.ok(jumps.includes(23) && jumps.includes(14), 'the a1 knight reaches h3 and g2')
  const pawn = fromFen('4k3/8/8/8/8/7p/P7/4K3 w - - 0 1', rules)
  assert.ok(legal(pawn, 8).some((m) => m.to === 23 && m.captured), 'a2 takes on h3')
  // A bishop on the h-file gives check from across the edge.
  const check = fromFen('8/8/8/8/1k6/8/7B/4K3 b - - 0 1', rules)
  assert.ok(status(check).over === false)
  assert.equal(readPosition('8/8/8/8/1k6/8/7B/4K3 w - - 0 1', rules), 'The side that just moved is still in check.')
  const start = setup(rules)
  // 392, not 400: after 1.c3 the queen pins the f7 pawn by wrapping d1-a4-h5-f7 (after 1.g3 the f1 bishop pins d7 through h3-a4).
  assert.deepEqual([1, 2].map((d) => perft(start, d)), [20, 392])
})

test('the bot plays legal moves in every tactics variant', () => {
  for (const id of ['atomic', 'crazyhouse', 'marseillais', 'cylinder']) {
    let pos = setup(rule(id))
    for (let i = 0; i < 6 && !status(pos).over; i++) {
      const m = botMove(pos, 1, () => 0.3)!
      assert.ok(legal(pos).some((x) => x.from === m.from && x.to === m.to && x.piece === m.piece), id)
      pos = apply(pos, m)
    }
    assert.ok(rule(id).trains && rule(id).trains!.length > 20)
  }
})

test('bot self-play sweep: every variant, standard and shuffled starts, only legal moves', () => {
  // A short version of the wave 3 sweep: two games per variant, 40 plies each, so it stays quick.
  // Every 8 plies it also checks the fast "wins at once" test against the full game status.
  let seed = 11
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const same = (a: { from: number; to: number; piece: string; promo?: string; drop?: boolean }, b: typeof a) =>
    a.from === b.from && a.to === b.to && a.piece === b.piece && a.promo === b.promo && !!a.drop === !!b.drop
  assert.equal(variants.length, 14)
  for (const rules of variants) {
    for (const mix of [false, true]) {
      let pos = mix ? shuffledStart(rules, random) : setup(rules)
      for (let ply = 0; ply < 40 && !status(pos).over; ply++) {
        const list = legal(pos)
        if (ply % 8 === 0)
          for (const m of list) assert.equal(winsAtOnce(pos, m), status(apply(pos, m)).winner === pos.turn, rules.id + ' ' + toFen(pos))
        const m = botMove(pos, 1, random)
        assert.ok(m && list.some((x) => same(x, m)), rules.id + ': bot move is legal in ' + toFen(pos))
        pos = apply(pos, m!)
      }
      const back = readPosition(toFen(pos), rules)
      assert.equal(typeof back, 'object', rules.id + ' ' + toFen(pos))
    }
  }
})
