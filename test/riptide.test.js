import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createEngine, makePiece, capturedPowers, square, squareName, from, to, promotionOf, isSwitch,
  PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, CANNON, NIGHTRIDER,
} from '../public/lab/engine.js';
import { puzzles, puzzlePosition } from '../public/lab/puzzles.js';
import { createApp } from '../server.js';

const engine = createEngine();
const ALL = { shuffle: true, swap: true, pieces: true, inherit: true, tide: true };
const at = name => square(name.charCodeAt(0) - 97, Number(name.slice(1)) - 1);
// setUp({ e1: [KING, 0] }) loads a position; kings default to a1 and j8.
function setUp(men, { side = 0, ply = side, rules = {}, switched = [0, 0] } = {}) {
  const board = new Array(80).fill(0), all = { a1: [KING, 0], j8: [KING, 1], ...men };
  for (const [name, man] of Object.entries(all)) {
    if (man) board[(Number(name.slice(1)) - 1) * 10 + name.charCodeAt(0) - 97] = makePiece(...man);
  }
  engine.load({ rules: { pieces: true, ...rules }, width: 10, side, ply, switched, board });
}
const targets = name => [...new Set(engine.legalMoves().filter(m => from(m) === at(name) && !isSwitch(m)).map(m => squareName(to(m))))].sort();
const perft = depth => depth === 0 ? 1 : engine.legalMoves().reduce((total, move) => {
  engine.make(move);
  total += perft(depth - 1);
  engine.unmake(move);
  return total;
}, 0);

test('matches standard chess perft when every extra rule is off', () => {
  engine.deal({}); // castling and en passant cannot occur this early, so the published counts apply
  assert.deepEqual([1, 2, 3, 4].map(perft), [20, 400, 8902, 197281]);
});

test('cannon slides like a rook but captures only over exactly one piece', () => {
  setUp({ c4: [CANNON, 0], e4: [PAWN, 0], g4: [ROOK, 1], i4: [ROOK, 1], c6: [PAWN, 1] });
  assert.deepEqual(targets('c4'), ['a4', 'b4', 'c1', 'c2', 'c3', 'c5', 'd4', 'g4']);
  setUp({ j1: [CANNON, 1], e1: [PAWN, 0] });
  assert.equal(engine.inCheck(0), true);
  setUp({ j1: [CANNON, 1], e1: [PAWN, 0], g1: [PAWN, 0] });
  assert.equal(engine.inCheck(0), false);
  setUp({ j1: [CANNON, 1] });
  assert.equal(engine.inCheck(0), false);
});

test('nightrider repeats a knight jump until blocked', () => {
  setUp({ b1: [NIGHTRIDER, 0], e7: [PAWN, 1], d2: [PAWN, 0] });
  assert.deepEqual(targets('b1'), ['a3', 'c3', 'd5', 'e7']);
  setUp({ d7: [NIGHTRIDER, 1] }); // d7-c5-b3-a1
  assert.equal(engine.inCheck(0), true);
  setUp({ d7: [NIGHTRIDER, 1], b3: [PAWN, 0] });
  assert.equal(engine.inCheck(0), false);
});

test('pieces pinned against a cannon or nightrider line cannot expose the king', () => {
  setUp({ d7: [NIGHTRIDER, 1], b3: [ROOK, 0] });
  assert.deepEqual(targets('b3'), []);
  setUp({ a8: [CANNON, 1], a5: [ROOK, 0], a3: [BISHOP, 0] }); // leaving the file uncovers a single screen
  assert.deepEqual(targets('a3'), []);
});

test('captures pass on every collected power, except to kings', () => {
  setUp({ c4: [ROOK, 0], c6: [KNIGHT, 1], b7: [PAWN, 1] }, { rules: { inherit: true } });
  for (const san of ['Rxc6', 'b7xc6']) engine.make(engine.parseMove(san));
  assert.deepEqual(capturedPowers(engine.at(at('c6'))), [KNIGHT, ROOK]);
  setUp({ b2: [QUEEN, 1] }, { rules: { inherit: true } });
  engine.make(engine.parseMove('Kxb2'));
  assert.deepEqual(capturedPowers(engine.at(at('b2'))), []);
  setUp({ c4: [ROOK, 0], c6: [KNIGHT, 1] });
  engine.make(engine.parseMove('Rxc6'));
  assert.deepEqual(capturedPowers(engine.at(at('c6'))), []);
});

test('pawns promote by any move and keep their powers', () => {
  setUp({ b7: [PAWN, 0, 1] }); // pawn with a knight's jump
  const promotions = engine.legalMoves().filter(m => from(m) === at('b7') && promotionOf(m));
  assert.deepEqual(promotions.map(m => squareName(to(m)) + promotionOf(m)).sort(), ['b81', 'b82', 'd81', 'd82']);
  engine.make(engine.parseMove('b7d8q'));
  assert.equal(engine.at(at('d8')), makePiece(QUEEN, 0, 1));
});

test('tide slides the scheduled rank, wraps, and is undone exactly', () => {
  setUp({ j4: [ROOK, 0], e4: [KNIGHT, 1], e5: [PAWN, 1] }, { ply: 6, rules: { tide: true } });
  const before = engine.save(), key = engine.key(), move = engine.parseMove('Kb1');
  engine.make(move);
  assert.deepEqual(['a4', 'f4', 'e5', 'j4'].map(name => engine.at(at(name)) & 15), [ROOK, KNIGHT, PAWN, 0]);
  assert.deepEqual([7, 14, 21, 28, 35, 8].map(engine.tideAfter), [[3, 1], [4, -1], [2, 1], [5, -1], [3, 1], null]);
  engine.unmake(move);
  assert.deepEqual(engine.save(), before);
  assert.equal(engine.key(), key);
});

test('legality is judged after the tide', () => {
  // The rook on d4 slides to e4 and would attack the king on e1, so waiting moves are illegal.
  const men = { a1: null, e1: [KING, 0], d4: [ROOK, 1], h2: [PAWN, 0] };
  setUp(men, { ply: 6, rules: { tide: true } });
  assert.equal(engine.inCheck(0), false);
  assert.deepEqual(targets('h2'), []);
  setUp(men, { ply: 4, rules: { tide: true } });
  assert.deepEqual(targets('h2'), ['h3', 'h4']);
});

test('king switch works once, out of check, and keeps pawns off the end ranks', () => {
  setUp({ a8: [ROOK, 1], e4: [BISHOP, 0], c2: [PAWN, 0] }, { rules: { swap: true } });
  assert.equal(engine.inCheck(0), true);
  assert.deepEqual(engine.legalMoves().filter(isSwitch).map(engine.san), ['K⇄e4']);
  engine.make(engine.parseMove('switch e4'));
  assert.equal(engine.kingOf(0), at('e4'));
  assert.equal(engine.at(at('a1')), makePiece(BISHOP, 0));
  assert.deepEqual(engine.switched, [1, 0]);
});

test('stalemate leaves no legal move and no check', () => {
  setUp({ c2: [QUEEN, 1] });
  assert.equal(engine.hasLegalMove(), false);
  assert.equal(engine.inCheck(0), false);
});

test('reads SAN and coordinates, and refuses ambiguous or illegal input', () => {
  setUp({ c3: [KNIGHT, 0], g3: [KNIGHT, 0], b7: [PAWN, 0] });
  assert.equal(engine.san(engine.parseMove('c3e4')), 'Nce4');
  assert.equal(engine.parseMove('Nce4'), engine.parseMove('c3e4'));
  assert.equal(engine.san(engine.parseMove('b8=H')), 'b8=H');
  for (const input of ['Ne4', 'b7b8', 'Nc9', '']) assert.equal(engine.parseMove(input), null, input);
});

test('random games restore every move and agree on checks', () => {
  for (let game = 0; game < 25; game++) {
    engine.load(engine.deal(ALL));
    for (let ply = 0; ply < 80; ply++) {
      const before = engine.save(), key = engine.key(), moves = engine.legalMoves();
      if (!moves.length) break;
      for (const move of moves) {
        engine.make(move);
        assert.equal(engine.inCheck(engine.side ^ 1), false);
        engine.unmake(move);
      }
      assert.deepEqual(engine.save(), before);
      assert.equal(engine.key(), key);
      for (const color of [0, 1]) { // a king is in check exactly when the enemy could capture it
        engine.load({ ...before, side: color ^ 1 });
        assert.equal(engine.generate(true).some(move => to(move) === engine.kingOf(color)), engine.inCheck(color));
      }
      engine.load(before);
      engine.make(moves[Math.random() * moves.length | 0]);
    }
  }
});

test('shuffled deals mirror each other and split the bishops', () => {
  for (let i = 0; i < 50; i++) {
    const { board } = engine.deal(ALL), back = board.slice(0, 10).map(piece => piece & 15);
    assert.deepEqual(board.slice(70).map(piece => piece & 15), back);
    assert.equal((back.indexOf(BISHOP) + back.lastIndexOf(BISHOP)) % 2, 1);
  }
});

test('search finds a forced mate and returns a legal line', () => {
  const { mateIn, move } = puzzles.find(puzzle => puzzle.mateIn === 2);
  engine.load(puzzlePosition(puzzles.find(puzzle => puzzle.mateIn === 2)));
  const before = engine.save(), found = engine.search({ depth: 6, ms: 20_000 });
  assert.equal(found.move, move);
  assert.equal(engine.line(found.pv).length, mateIn * 2 - 1);
  assert.deepEqual(engine.save(), before);
});

test('every puzzle has exactly one mating first move and no faster mate', () => {
  for (const [i, puzzle] of puzzles.entries()) {
    engine.load(puzzlePosition(puzzle));
    for (let n = 1; n < puzzle.mateIn; n++) assert.deepEqual(engine.matingMoves(n, true), [], 'puzzle ' + (i + 1));
    assert.deepEqual(engine.matingMoves(puzzle.mateIn), [puzzle.move], 'puzzle ' + (i + 1));
  }
});

test('serves the Lab page and its modules', async t => {
  const server = createApp(async () => []);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  assert.match(await (await fetch(url + '/lab')).text(), /Riptide/);
  for (const file of ['app.js', 'engine.js', 'worker.js', 'puzzles.js']) {
    const res = await fetch(url + '/lab/' + file);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /javascript/);
  }
  assert.equal((await fetch(url + '/lab/lab.css')).status, 200);
});
