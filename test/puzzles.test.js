import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { parseBatch, lichessClient } from '../puzzles.js';
import { createApp } from '../server.js';

// Minimal synthetic PGN showing that the opponent's last move is already applied.
const game = { pgn: 'f3 e5 g4' };
const puzzle = { id: 'demo1', solution: ['d8h4'], initialPly: 2, rating: 1200 };
const sample = { puzzles: [{ game, puzzle }] };

test('replays batch PGN and begins with the first solver move', () => {
  const [item] = parseBatch(sample);
  const board = new Chess(item.fen);
  assert.equal(board.turn(), 'b');
  assert.equal(item.lastMove, 'g2g4');
  assert.equal(board.move(item.solution[0]).san, 'Qh4#');
});

test('uses solver-ready FEN directly and drops bad entries and duplicates', () => {
  const [original] = parseBatch(sample);
  const withFen = { puzzle: { ...puzzle, fen: original.fen, lastMove: 'g2g4' } };
  const bad = { game, puzzle: { ...puzzle, id: 'wrong', solution: ['a8a1'] } };
  assert.deepEqual(parseBatch({ puzzles: [withFen, withFen, bad] }), [original]);
});

test('passes theme and difficulty, rejects invalid filters, and handles 429 backoff', async () => {
  let clock = 0;
  let calls = 0;
  const load = lichessClient({
    now: () => clock,
    fetcher: async (url, init) => {
      assert.equal(url.href, 'https://lichess.org/api/puzzle/batch/fork?nb=10&difficulty=hardest');
      assert.match(init.headers['User-Agent'], /E-Chess/);
      calls++;
      return calls === 1 ? new Response(null, { status: 429, headers: { 'Retry-After': '90' } }) : Response.json(sample);
    },
  });
  await assert.rejects(load('fake', 'hardest'), { status: 400 });
  await assert.rejects(load('fork', 'hardest'), { status: 429, retryAfter: 90 });
  clock = 60_000;
  await assert.rejects(load('fork', 'hardest'), { status: 429, retryAfter: 30 });
  assert.equal(calls, 1);
  clock = 90_000;
  assert.equal((await load('fork', 'hardest'))[0].id, 'demo1');
});

test('rejects overlapping calls and releases the request slot afterward', async () => {
  let resolve;
  const load = lichessClient({ fetcher: () => new Promise(r => { resolve = r; }) });
  const running = load('fork', 'normal');
  await assert.rejects(load('fork', 'normal'), { status: 503 });
  resolve(Response.json(sample));
  assert.equal((await running).length, 1);
  const later = load('fork', 'normal');
  resolve(Response.json(sample));
  assert.equal((await later).length, 1);
});

test('serves the trainer, its chess module, and the same-origin puzzle endpoint', async t => {
  const server = createApp(lichessClient({ fetcher: async () => Response.json(sample) }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  assert.match(await (await fetch(url)).text(), /Tactics room/);
  assert.equal((await fetch(url + '/chess.js')).status, 200);
  const res = await fetch(url + '/api/puzzles?theme=fork&difficulty=hardest');
  assert.equal(res.status, 200);
  assert.equal((await res.json()).puzzles[0].id, 'demo1');
  assert.equal((await fetch(url + '/api/puzzles?theme=bogus')).status, 400);
});
