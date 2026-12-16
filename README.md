# E-Chess

Train calculation with playable 8×8 tactics sourced from Lichess. This is the first runnable slice of E-Chess, not the complete roadmap.

## Run locally

Requires Node.js 22+ and an internet connection for live puzzles. No Lichess account or API key is required.

```sh
npm ci
npm start
```

Open http://localhost:3000. Choose a theme and difficulty, then select **Load puzzles**. Click a piece and its destination, or enter a move such as `Nf3` or `e2e4`. The trainer plays the opponent's reply after a correct move. **Next puzzle** uses the same batch, without making another API request.

## Lab: Riptide

Open http://localhost:3000/lab for a chess variant built to be harder to calculate. It has no hidden information and no randomness after the deal. Play four engine levels or a friend on the same screen, get each move reviewed, or solve 48 forced mates. Five rules can be switched on one at a time:

1. **Shuffled armies:** both back ranks are dealt in the same random order.
2. **King switch:** once per game, swap your king with any of your pieces, even in check.
3. **Two new pieces:** a 10×8 board with a cannon (captures by jumping one piece) and a nightrider (repeats a knight's jump in a line).
4. **Captured powers:** a piece keeps the movement of everything it captures.
5. **The tide:** after every seventh half-move, one rank slides a square and wraps around.

There is no castling or en passant. Lab progress is saved in the browser under its own key and never mixes with Train.

The code is in `public/lab`: `engine.js` holds the rules, search and mate solver, `worker.js` runs it off the main thread, and `puzzles.js` is the puzzle set. The engine is written for this variant, so Stockfish and chess.js are not involved.

## How it works

- `GET /api/puzzles?theme=middlegame&difficulty=harder` calls the [Lichess batch API](https://lichess-org.github.io/api/#tag/puzzles/GET/api/puzzle/batch/{angle}) for ten puzzles. Requests identify E-Chess, run one at a time, and back off on HTTP 429.
- The server prefers the solver-ready FEN. When the response omits it, the server replays the supplied game PGN, which ends with the opponent's setup move. It verifies that the provided solution is legal from that position before giving it to the trainer.
- This is an unranked local trainer; the browser receives the solution to check moves. It does not report scores to Lichess. Anonymous difficulty is relative to a 1500 puzzle rating, not an exact numeric filter.
- Use the [Lichess puzzle database](https://database.lichess.org/#puzzles) for bulk import or exact rating ranges rather than repeatedly fetching batches. See [the roadmap](E-Chess-Project-Plan.txt) for offline drills, engine play, repertoire prep, and custom variants.

Run `npm test` for API normalization, rate-limit handling, HTTP routes, and the Riptide rules. The Riptide tests compare standard positions with published perft counts and re-prove every puzzle by exhaustive search, which takes a few seconds.
