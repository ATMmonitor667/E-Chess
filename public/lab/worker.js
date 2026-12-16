import { createEngine } from './engine.js';

const engine = createEngine();
const jobs = {
  search(options) {
    const result = engine.search(options);
    return result && { ...result, line: engine.line(result.pv) };
  },
  // Judges a puzzle move and finds the defence to show: the longest, or one that escapes the mate.
  attempt({ move, mateIn }) {
    engine.make(move);
    if (!engine.hasLegalMove()) return { solved: engine.inCheck(engine.side), over: true };
    const reply = engine.bestDefence(Math.max(1, mateIn - 1));
    return { solved: mateIn > 1 && !reply.escapes, reply: reply.move, replySan: engine.san(reply.move) };
  },
  solve: ({ mateIn }) => {
    for (let n = 1; n <= mateIn; n++) {
      const [move] = engine.matingMoves(n, true);
      if (move) return { move };
    }
    return { move: null };
  },
};

self.onmessage = ({ data: { id, job, position, options } }) => {
  engine.load(position);
  self.postMessage({ id, result: jobs[job](options) });
};
