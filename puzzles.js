import { Chess } from 'chess.js';

export const themes = ['middlegame', 'fork', 'pin', 'deflection', 'defensiveMove', 'endgame', 'long', 'veryLong', 'mix'];
export const difficulties = ['easiest', 'easier', 'normal', 'harder', 'hardest'];

export function parseBatch(data) {
  if (!Array.isArray(data?.puzzles)) throw new Error('Unexpected Lichess response');
  const seen = new Set();
  return data.puzzles.flatMap(entry => {
    const { puzzle: p, game } = entry ?? {};
    if (!p || !/^[a-zA-Z0-9]+$/.test(p.id ?? '') || seen.has(p.id) ||
      !Number.isFinite(p.rating) || !Array.isArray(p.solution) || !p.solution.length ||
      !p.solution.every(m => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) return [];
    try {
      const board = new Chess(p.fen);
      let lastMove = p.lastMove ?? null;
      if (!p.fen) {
        if (!game?.pgn) return [];
        // Lichess batch PGN ends with the opponent's setup move.
        board.loadPgn(game.pgn);
        lastMove = board.history({ verbose: true }).at(-1)?.lan ?? null;
      }
      const fen = board.fen();
      for (const move of p.solution) board.move(move);
      seen.add(p.id);
      return [{ id: p.id, rating: p.rating, fen, lastMove, solution: p.solution }];
    } catch {
      return []; // One malformed entry should not discard the rest of the batch.
    }
  });
}

export function lichessClient({ fetcher = fetch, now = Date.now } = {}) {
  let busy = false;
  let retryAt = 0;
  const reject = (status, message, retryAfter) => Object.assign(new Error(message), { status, retryAfter });
  return async (theme, difficulty) => {
    if (!themes.includes(theme) || !difficulties.includes(difficulty)) {
      throw reject(400, 'Choose a supported theme and difficulty.');
    }
    if (now() < retryAt) throw reject(429, 'Lichess is rate-limiting requests. Try again shortly.', Math.ceil((retryAt - now()) / 1000));
    if (busy) throw reject(503, 'A puzzle request is already running. Try again shortly.');
    busy = true;
    try {
      const url = new URL('/api/puzzle/batch/' + theme, 'https://lichess.org');
      url.search = new URLSearchParams({ nb: '10', difficulty });
      const res = await fetcher(url, {
        headers: { 'User-Agent': 'E-Chess (https://github.com/ATMmonitor667/E-Chess)', Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      });
      if (res.status === 429) {
        const header = res.headers.get('retry-after');
        const seconds = Math.max(60, /^\d+$/.test(header ?? '') ? Number(header) :
          Math.ceil((Date.parse(header ?? '') - now()) / 1000) || 0);
        retryAt = now() + seconds * 1000;
        throw reject(429, 'Lichess is rate-limiting requests. Try again shortly.', seconds);
      }
      if (!res.ok) throw new Error('Lichess status ' + res.status);
      const puzzles = parseBatch(await res.json());
      if (!puzzles.length) throw new Error('No usable puzzles returned');
      return puzzles;
    } catch (error) {
      if (error.status === 429) throw error;
      throw reject(502, 'Could not load puzzles from Lichess. Try again.');
    } finally {
      busy = false;
    }
  };
}
