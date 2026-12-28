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

**Train** includes daily exercises, tactics, engine sparring and endgames. **Study** has openings, history lessons and the rematch queue. Open **Lab** for variants, creative modes and the piece forge.

The **3D** toggle above the board preserves your position. Use the palette icon to adjust the viewing angle, switch between Studio, Classic, Space and Aurora, change the board colors or choose Standard and Orbital pieces in 2D. Preferences and the most recent local two-player game stay in this browser. Standard boards support **F** to flip, the arrow keys to review moves and **Esc** to exit the enlarged view.

Right-drag to draw an arrow. Use Shift for green, Ctrl for red or Alt for blue. On touchscreens, press the arrow icon, pick a color, tap the start and destination, then press **Done**. Repeat an arrow to remove it or use the eraser to clear the board. Changes of position clear arrows. Flipping the board rotates them.

The interface uses local shadcn/ui components, Tailwind CSS and original SVG artwork. The 3D view loads Three.js geometry on demand, projects the models onto the interactive squares and draws them into a canvas using a software depth buffer. It does not require a WebGL context.

## Try the training loop

1. In Rematch queue, import a completed PGN or select the sample game.
2. For the sample, select Black's 15th move, Nxd7, tag Deflection, then bookmark the position. Up to three positions can be saved per game.
3. Start the rematch. Enter White's move, add it, predict Black's reply and check the line. Stockfish checks the position only after submission.
4. Select **Try a new position with this idea** for an unseen position with the selected tag, when one is available. Rematches and fresh puzzles have separate records.

Click or drag pieces, or enter SAN such as `Nf3`, `O-O` or `c8=Q`. Coordinate notation also works. Right-click squares to mark threats. Tactics practice plays the reference reply automatically. Calculate mode adds another candidate, a predicted line, optional visualization and a position evaluation from the starting player's side.

Openings include three Vienna and six Caro-Kann lines. Each asks for one decision, offers a plan and a PGN export, and can start sparring from the decision or resulting middlegame. Notes use the first four canonical FEN fields. Endgames include four short drills with explicit goals. History lessons ask for three moves from the [Opera Game](https://en.wikipedia.org/wiki/Opera_Game). The explanations are original. Recall scores compare against the repertoire or game record.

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

A static copy of `dist/` has no server, so it falls back to the bundled 128 puzzles. The same happens when the database file is missing. The plan calls for moving to Postgres only when accounts or shared content need it.

For an updated export, decompress it first and pass the CSV file instead. The importer streams rows into a prepared SQLite database, replaces its puzzle table contents and writes a fresh src/puzzles.json. Pass a second path to write a different database. Review the new selection and run the tests before release. Keep raw exports, SQLite files and personal PGNs outside version control.

## Boundaries

Stockfish.js [v19.0.2 source and build scripts](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) are provided upstream. This app distributes the unmodified Lite single-threaded build with its GPLv3 notice at /engine/Copying.txt. The engine is isolated from variant previews. Sparring skill levels are engine settings. Bounded analysis is approximate. Comparison uses a 45 centipawn tolerance and flags close decisions under 100 centipawns for review. Further notices are at /notices.txt.

Piece forge previews Wizard, Dragon, Courier and Tower Knight movement. Variant games include Wizard Board, Dragon Board, Mini 6 × 6, Three-check sprint and Tactical Chess960. These use experimental local rules and a separate bot. Creative modes include five short composition and vision games. Leela, online multiplayer, account sync, live opening explorer statistics and tournament scouting remain outside this build.
