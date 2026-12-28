import test from 'node:test'
import assert from 'node:assert/strict'
import { bestFork, briefs, dangerMap, empty, forcing, forkScore, judge, loose, makeForge, makeRoute, place, shortest, sq } from '../src/creative'
import { fromFen } from '../src/fairy'

const W = (type: string) => ({ type, color: 'w' as const })
const brief = (id: string) => briefs.find((b) => b.id === id)!
function compose(id: string, extra: [string, string][]) {
  const b = brief(id)
  const used = extra.map(([, t]) => t)
  for (const t of used) assert.ok(b.tray.includes(t), id + ' tray has ' + t)
  return judge(place(place(empty(), b.fixed), extra.map(([s, t]) => [s, W(t)])))
}

test('every Mate Architect brief has a known solution', () => {
  const solutions: Record<string, [string, string][]> = {
    corner: [['a1', 'r'], ['c3', 'k']],
    smother: [['h6', 'n'], ['a1', 'k']],
    open: [['a1', 'k'], ['d1', 'q'], ['b3', 'b'], ['h5', 'n']],
    bishops: [['c5', 'k'], ['c2', 'b'], ['e7', 'b']],
    escort: [['d6', 'k'], ['c6', 'p']],
    castle: [['g1', 'k'], ['g4', 'q'], ['b2', 'b']],
    quiet: [['c2', 'k'], ['h3', 'r']],
  }
  for (const b of briefs) {
    const v = compose(b.id, solutions[b.id])
    assert.ok(v.ok, b.id + ': ' + (!v.ok && v.reason))
  }
  const smother = compose('smother', [['h6', 'n'], ['a1', 'k']])
  assert.ok(smother.ok && smother.unique && smother.economy && smother.stars === 3)
})

test('compositions reject illegal positions', () => {
  assert.equal(compose('corner', [['g6', 'k']]).ok, false) // no mate and kings far: just no mate
  const adjacent = compose('corner', [['g8', 'r'], ['g6', 'k']])
  assert.ok(!adjacent.ok && /check/.test(adjacent.reason))
  const v = judge(place(empty(), [['e8', { type: 'k', color: 'b' }], ['e7', W('k')]]))
  assert.ok(!v.ok && /next to/.test(v.reason))
})

test('fork forge scores only safe double attacks and puzzles always have a fork', () => {
  const pos = place(empty(), [['e8', { type: 'k', color: 'b' }], ['a8', { type: 'r', color: 'b' }], ['h1', { type: 'r', color: 'b' }]])
  assert.equal(forkScore(pos, 'n', sq('c7')).value, 15) // king (10) and rook (5), on a square nobody guards
  assert.equal(forkScore(pos, 'n', sq('d6')).value, 0) // only the king is hit
  assert.equal(forkScore(pos, 'n', sq('c1')).value, 0) // guarded by the h1 rook
  for (const piece of ['n', 'w', 'd']) {
    const f = makeForge(piece)
    assert.ok(bestFork(f.pos, f.piece).best >= 6)
  }
})

test('safe routes have a par between 3 and 6 on unguarded squares', () => {
  for (const piece of ['n', 'w', 'd']) {
    const r = makeRoute(piece)
    assert.ok(r.par >= 3 && r.par <= 6)
    assert.equal(shortest(r.pos, piece, r.start, r.goal, dangerMap(r.pos)), r.par)
    assert.ok(!r.danger.has(r.start) && !r.danger.has(r.goal))
  }
})

test('check sweep and loose pieces read the board', () => {
  const pos = fromFen('4k3/8/8/8/3n4/8/1B6/R3K3 w - - 0 1')
  assert.deepEqual([...forcing(pos, 'captures')], [sq('b2') + '-' + sq('d4')])
  const checks = forcing(pos, 'checks')
  assert.ok(checks.has(sq('a1') + '-' + sq('a8')))
  assert.deepEqual(loose(pos), [sq('d4')])
})
