# E-Chess

Train calculation with playable 8×8 tactics sourced from Lichess. This is the first runnable slice of E-Chess, not the complete roadmap.

## Run locally

Requires Node.js 22+ and an internet connection for live puzzles. No Lichess account or API key is required.

```sh
npm ci
npm start
```

Open http://localhost:3000. Choose a theme and difficulty, then select **Load puzzles**. Click a piece and its destination, or enter a move such as `Nf3` or `e2e4`. The trainer plays the opponent's reply after a correct move. **Next puzzle** uses the same batch, without making another API request.

## How it works

- `GET /api/puzzles?theme=middlegame&difficulty=harder` calls the [Lichess batch API](https://lichess-org.github.io/api/#tag/puzzles/GET/api/puzzle/batch/{angle}) for ten puzzles. Requests identify E-Chess, run one at a time, and back off on HTTP 429.
- The server prefers the solver-ready FEN. When the response omits it, the server replays the supplied game PGN, which ends with the opponent's setup move. It verifies that the provided solution is legal from that position before giving it to the trainer.
- This is an unranked local trainer; the browser receives the solution to check moves. It does not report scores to Lichess. Anonymous difficulty is relative to a 1500 puzzle rating, not an exact numeric filter.
- Use the [Lichess puzzle database](https://database.lichess.org/#puzzles) for bulk import or exact rating ranges rather than repeatedly fetching batches. See [the roadmap](E-Chess-Project-Plan.txt) for offline drills, engine play, repertoire prep, and custom variants.

Run `npm test` for API normalization, rate-limit handling, and HTTP route tests.
