# E-Chess

E-Chess runs in the browser. The board, standard chess rules, local studies, a selected Lichess puzzle pack and a single-threaded Stockfish worker are served as static assets. Once hosted, the app needs no process on the developer's computer.

## Development

Use Node.js 22.18 or a compatible newer release with npm. Run these commands from the web directory.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Serve the generated `dist/` at the origin root with `.wasm` served as `application/wasm`. The .openai hosting manifest targets this static output. The engine's JS and WASM checksums are checked by Vite before serving or building. The complete npm Stockfish package is large, but the app serves only the Lite single-threaded variant.

## Play and customize the board

Open **Play** and choose **Computer** to play Stockfish. Select one of five difficulty settings and a color, then press **Start game**. You can also move a white piece to start immediately when White is selected. **Two players** lets you share this device, resume your last local game, take back moves and download the PGN.

Turn on **Voice coach** before or during a computer game to have each of your moves graded and explained out loud: the idea or the problem, the reply to expect, the stronger move and why, a principle to remember and a plan. After the computer moves, it also says what that move does and what to watch. Stockfish supplies the evaluation and the lines. src/position.ts reads facts from the board (captures, threats, forks, pins, blocked lines, activity, plans) and src/explain.ts turns them into sentences. It does not use a language model. After a mistake the opponent waits while you choose **Try again** or **Play on**. Coach settings has a shorter spoken version. Speech uses the browser's own voices. Edge's natural voices and Chrome's Google voices are synthesized online by the browser, so the spoken text goes to that service; the other listed voices stay on the device.

**Take back** undoes your last move and the computer's reply at any point in a computer game. The bar beside the board shows Stockfish's evaluation from White's side, in pawns, or M and a number for a forced checkmate.

**Train** includes daily exercises, tactics, engine sparring and endgames. **Study** has openings, history lessons and the rematch queue. Open **Lab** for variants, creative modes and the piece forge.

The **3D** toggle above the board preserves your position. Use the palette icon to adjust the viewing angle, switch between Studio, Classic, Space and Aurora, change the board colors or choose Standard and Orbital pieces in 2D. Preferences and the most recent local two-player game stay in this browser. Standard boards support **F** to flip, the arrow keys to review moves and **Esc** to exit the enlarged view.

Right-drag to draw an arrow. Use Shift for green, Ctrl for red or Alt for blue. On touchscreens, press the arrow icon, pick a color, tap the start and destination, then press **Done**. Repeat an arrow to remove it or use the eraser to clear the board. Changes of position clear arrows. Flipping the board rotates them.

The interface uses local shadcn/ui components, Tailwind CSS and original SVG artwork. The 3D view loads Three.js geometry on demand, projects the models onto the interactive squares and draws them into a canvas using a software depth buffer. It does not require a WebGL context.

## Try the training loop

1. In Rematch queue, import a completed PGN or select the sample game.
2. For the sample, select Black's 15th move, Nxd7, tag Deflection, then bookmark the position. Up to three positions can be saved per game.
3. Start the rematch. Play White's move, then predict Black's reply. Stockfish checks the line as soon as the reply is played.
4. Select **Try a new position with this idea** for an unseen position with the selected tag, when one is available. Rematches and fresh puzzles have separate records.

Click or drag pieces, or enter SAN such as `Nf3`, `O-O` or `c8=Q`. Coordinate notation also works. Right-click squares to mark threats. Every move is judged as soon as it is played. Typed moves are judged when you press Enter. Tactics practice plays the reference reply automatically. Calculate mode adds another candidate, a predicted line and optional visualization. It is checked when you choose the evaluation of the final position.

**Tactics racer** gives you puzzles that get harder until time runs out or you miss three. It starts at rating 400, adds 40 per solve and levels off at 2800. It uses Lichess puzzles only. Best scores stay in this browser, apart from training progress.

Openings cover 17 lines: three Vienna lines, three replies each to the Sicilian and the French and two to the Caro-Kann for White, and six Caro-Kann lines for Black. **Learn** explains every move, the plans of both sides and why common mistakes fail. **Drill** plays the opponent's moves and judges yours at once. **Explore** is a free board that names the position and shows your repertoire move in it.

A line recalled without a miss or hint returns after 3, 7, 14, 30 and then 60 days. A miss brings it back the next day. Practicing early does not extend the interval. Due lines come first, the least known leading, followed by new lines. Positions are matched by the first four canonical FEN fields, so transpositions share names, repertoire moves and notes. Names and ECO codes follow the CC0 [Lichess opening list](https://github.com/lichess-org/chess-openings) for positions near the repertoire. The explanations are original.

Run `npm run openings:check -- names`, `lines`, `mistakes` or `swaps` after editing `src/repertoire.ts`. It compares the names with the Lichess list and checks the lines and refutations with Stockfish.

Endgames include four short drills with explicit goals. History lessons ask for three moves from the [Opera Game](https://en.wikipedia.org/wiki/Opera_Game). The explanations are original. Recall scores compare against the repertoire or game record.

Daily practice favors due game positions, related puzzles, an opening and an ending. The initial puzzle band is 1900–2199. The last five tactics attempts can move the daily selection up or down one band. Only daily attempts count toward the five-exercise daily goal. First attempts are separate from repeats. Rematches are scheduled after 1, 3, 7 or 14 days according to recent results.

## Data and privacy

The application stores attempts, the current imported main line, saved positions, preferences and notes in browser local storage on the current origin. Clearing site storage removes them. They do not sync across browsers, domains or devices. Avoid importing live games. Engine tools are for practice and completed games.

The [CC0 Lichess database](https://database.lichess.org/#puzzles) is the source of the bundled 128-position pack. This is an automatically filtered and legally replayed sample, pending editorial review. The importer validates each selected move and stores the original FEN before the setup move. The displayed position applies the first token and the answer begins with the second. Only the compact JSON is checked in.

The 4,194,304-byte prefix of the December 2026 puzzle export was downloaded on 2026-12-15. SHA-256 of that prefix is `020fc5041cb06bc96e02a17f994d41189b237b41683d5dbc104ff54c11d06936`. That input yielded 46,700 distinct eligible positions. A later monthly dump will have a different digest.

```sh
curl --fail --location --range 0-4194303 -o sample.csv.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
npm run puzzles -- sample.csv.zst
```

This fills the SQLite database at `data/puzzles.sqlite` (about 24 MB and 46,700 puzzles for the pinned sample). `npm run dev` and `npm run preview` serve it read-only at `/api/puzzles`, and Tactics, Daily training and follow-up puzzles draw unseen positions from it. Set `PUZZLE_DB` to use a file elsewhere. Attempts stay in the browser, which sends the ids of puzzles already tried so the local server can skip them.

### Supabase tactics database

With Supabase settings present, the app reads puzzles straight from `public.chess_puzzles`, also in a static copy of `dist/`. It falls back to the local SQLite server, then to the bundled 128 puzzles. Create `.env.local` in this directory before `npm run dev` or `npm run build`:

```sh
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Both values are public and end up in the browser bundle. Never put a secret key or `DATABASE_URL` in this file. The ids of puzzles already tried are sent with each request so that they can be skipped, and are not stored.

The project is shared with Master Leeter. E-Chess owns only the objects named `chess_*`, defined in supabase/chess-puzzles.sql: one table and the function `chess_puzzles_pick(min_rating, max_rating, motif, seen, max_rows)`. Browser roles can read them and cannot write. `source` is `lichess` or `game`, and an optional `origin` argument picks one of them. Use `fetchPuzzles` in src/library.ts to request a rating range.

The importer keeps up to 4,000 puzzles per 100 rating points from 400 up, including one-move solutions, and replays each one. It writes in one transaction and stops if the database would pass 250 MB, half of the free plan's 500 MB. The input is the first 64 MB of the December 2026 dump, SHA-256 `f08fe9990cd2bb5b867cfc29fc24e4bef88b8b7c0df93d3bd5712f5e0be0eaed`. `DATABASE_URL` is read from Master Leeter's own env file and never copied here. Leave out `--write` for a dry run.

```sh
curl --fail --location --range 0-67108863 -o sample-64mb.csv.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
node --env-file=../../Master_Leeter/apps/api/.env.local scripts/supabase-puzzles.mjs sample-64mb.csv.zst --write
```

### Tactics from other games

The database also holds 870 tactics found in 2,000 rated Lichess games from November 2026 (CC0). Their ratings are estimates, typically off by 300 to 400 points, so the trainer shows them as "about". To add more, starting from a monthly game dump:

```sh
node scripts/sample-games.mjs lichess_db_standard_rated.pgn.zst games.pgn
node scripts/game-tactics.mjs games.pgn tactics.json
node scripts/estimate-rating.mjs apply tactics.json
node --env-file=../../Master_Leeter/apps/api/.env.local scripts/upload-game-tactics.mjs tactics.json --write
```

You can also pass your own PGN file of finished games to the second command. Leave out `--write` for a dry run.

### Refresh the local SQLite copy

For an updated export, decompress it first and pass the CSV file instead. The importer streams rows into a prepared SQLite database, replaces its puzzle table contents and writes a fresh src/puzzles.json. Pass a second path to write a different database. Review the new selection and run the tests before release. Keep raw exports, SQLite files and personal PGNs outside version control.

## Boundaries

Stockfish.js [v19.0.2 source and build scripts](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) are provided upstream. This app distributes the unmodified Lite single-threaded build with its GPLv3 notice at /engine/Copying.txt. The engine is isolated from variant previews. Sparring skill levels are engine settings. Bounded analysis is approximate. Comparison uses a 45 centipawn tolerance and flags close decisions under 100 centipawns for review. Further notices are at /notices.txt.

Piece forge previews Wizard, Dragon, Courier, Tower Knight, Archbishop and Chancellor movement. There are 14 variant games: Wizard Board, Dragon Board, Mini 6 × 6, Three-check sprint, Tactical Chess960, Capablanca, King of the Hill, Horde, Antichess, Racing Kings, Atomic, Crazyhouse, Double move and Cylinder. Each can start from a shuffled position, and those with new pieces explain them. These use experimental local rules and a separate bot. Creative modes include five short composition and vision games. Leela, online multiplayer, account sync, live opening explorer statistics and tournament scouting remain outside this build.
