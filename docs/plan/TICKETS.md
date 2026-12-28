# Tickets

Paths are relative to `web/` unless they start with `docs/`. Lanes, gates and shared rules are in [README.md](README.md). Size: S is a small change, M a module or screen, L the largest here.

# Wave 1: foundations

Mostly new files. No ticket here waits for another lane, for Supabase or for the uncommitted work.

## A1. Find tactics in real games (L)

**Lane** A · **Depends on** nothing · **Files** new `scripts/game-tactics.mjs`, `scripts/tactic-rules.mjs`, `tests/gameTactics.test.ts`

Turn a PGN file of finished games into puzzles with the same fields as the Lichess ones.

- Read games with chess.js. Skip unfinished games and games that do not replay legally.
- Run the installed Stockfish 19 build under Node. It answers UCI commands there; checked on this computer.
- Keep a position when the previous move was a mistake and exactly one reply wins: the best move is clearly winning and the second best is not. Put the thresholds in `tactic-rules.mjs` as named constants.
- Follow the line while the solver still has only one good move. Store 1 to 4 solver moves.
- `fen` is the position **before** the opponent's mistake, and `moves` starts with that mistake. This is how Lichess stores puzzles and what `puzzle()` in `chess.ts` expects.
- Id: `game-` plus a hash of the position after the setup move, so running twice gives the same ids.
- Tag only themes that can be proved from the moves, such as `mateIn1`, `mateIn2` and `fork`.
- Write to a JSON file. No database access in this ticket.

**Source of games.** Use files Rahat supplies, or rated games from database.lichess.org, which Lichess releases as CC0. Its broadcast games are CC BY-SA 4.0 and need credit. Do not scrape other sites.

**Done when** a small PGN with a known fork and a known mate yields both, a quiet game yields none, a second run gives the same output, and every solution replays legally.

## A2. Estimate ratings for game tactics (M)

**Lane** A · **Depends on** A1 · **Files** new `scripts/estimate-rating.mjs`, `tests/estimateRating.test.ts`

These positions have no players' results, so their rating has to be estimated.

- Fit a small formula on Lichess puzzles whose rating is known. Inputs: number of solver moves, whether the first move is a capture, check or quiet move, material given up, pieces on the board, and mate length.
- Hold back a fifth of the puzzles. Report the average error on those, next to the error from always guessing the average.
- Store the typical error in `deviation`, so the app can mark the rating as an estimate.
- Keep results between 400 and 3000.

**Done when** the error on held-back puzzles is reported and beats guessing the average. If it does not, say so and store one wide estimate per solution length instead.

## B1. Racer rules and scoring (M)

**Lane** B · **Depends on** nothing · **Files** new `src/race.ts`, `tests/race.test.ts`

Plain functions with no React, no timers and no network. Time is passed in.

- Modes: 3 minutes, 5 minutes, and Survival with no clock.
- Score is the number of puzzles solved. Three misses end the run. These match how Chess.com describes Puzzle Rush.
- One wrong move is a miss and moves on to the next puzzle.
- A different move that also gives checkmate counts as correct. Reuse `matchLine` from `chess.ts`.
- The opponent's replies play by themselves between the solver's moves.
- Result: score, misses, time used, highest rating solved, best streak, and the ids of missed puzzles.

**Done when** tests cover: third miss ends the run, the clock ending mid-puzzle does not score it, an alternative mate counts, a promotion works, and nothing changes after the run ends.

## B2. Difficulty ladder (M)

**Lane** B · **Depends on** B1 · **Files** `src/race.ts`, `tests/race.test.ts`

- Target rating starts at 400 and rises 40 per solved puzzle. Puzzle 35 is then about 1760 and puzzle 56 about 2600, so scores like 34 or 55 are reachable but hard. Keep both numbers as constants for B6. This climb is a design choice; Chess.com does not publish its own.
- A miss does not lower the target.
- Take the puzzle source as a function argument: `(min, max, seen, limit) => Promise<Drill[]>`. B4 plugs in the real one.
- Fetch ahead so the next puzzle is ready before it is needed. Never repeat a puzzle in a run.
- When a rating step is empty, widen the range. The local SQLite copy starts at 1000, so early puzzles will be too hard until D0 is in place.
- When fetching fails, use the bundled puzzles sorted by rating, and stop cleanly if they run out.

**Done when** a simulated 60-solve run never repeats, never gets easier by more than the width of a step, and survives a failing source.

## B3. Racer screen (L)

**Lane** B · **Depends on** B2 · **Files** new `src/Racer.tsx`, `src/racer.css`, temporary `dev/racer.html` and `dev/racer.tsx`

- Start: choose a mode. Playing: board, large score, clock, three strike marks, current puzzle rating. End: score, misses, play again.
- Use the existing `Board` component. Moves commit as soon as they are played; there is no submit button.
- Flip the board to the solver's side for each puzzle and say who is to move.
- A quick right or wrong signal that does not rely on color alone.
- Count time from timestamps, so a background tab cannot gain or lose time. Leaving the page ends the run.
- Do not edit `main.tsx` yet; the voice coach has uncommitted changes there. View the screen at `/dev/racer.html`, which the dev server serves and the build ignores. The page must wrap it in `Provider` from `store.tsx`.

**Done when** a full run can be played with mouse and keyboard on the lane's port, and `dist/` contains nothing from `dev/`.

## C1. Chess960 castling (L)

**Lane** C · **Depends on** nothing · **Files** `src/fairy.ts`, `tests/fairy.test.ts`

Castling currently assumes rooks in the corners. Fix these places in `fairy.ts`:

- `pseudo`: finds the rook at file 0 or the last file, and drops castling when the king already stands on its target square. In Chess960 that is legal.
- `apply`: writes the king first and then reads the rook's square. When the king lands on the rook's square, the rook is lost. Lift both pieces, then place both. It also clears castling rights only for corner squares.
- `san`: picks `O-O` or `O-O-O` by whether the king moved right. In Chess960 a king can move left to castle on the king's side. Decide by the rook's side.
- `readPosition` and `fromFen`: accept both `KQkq` and rook-file letters such as `GEge`. `readPosition` strips everything except `KQkq` today.
- The board needs a clear way to castle when the king's target is also a normal king move. Return castling moves so the screen can offer "king onto own rook"; C4 builds that.

Then set `castling: true` for `chess960` and correct its notes, which say castling is off.

**Done when** existing tests still pass, position 518 gives the standard counts 20, 400 and 8902, and at least 20 shuffled starts match Stockfish 19 to depth 3 with `UCI_Chess960` on. The installed build runs `go perft` under Node; checked. Stockfish is a development check here, not part of the app. Include positions where king or rook does not move, and ones where they swap squares.

## C2. Shuffled starts for every variant (L)

**Lane** C · **Depends on** C1 · **Files** `src/fairy.ts`, `tests/fairy.test.ts`

Add a shuffled setup per variant. Both sides mirror each other unless the table says otherwise.

| Variant | Shuffle |
| --- | --- |
| Three-check, King of the Hill | Chess960 back rank with C1 castling |
| Antichess | Chess960 back rank, no castling, as now |
| Horde | Shuffle Black only. White's pawns stay |
| Capablanca 10 × 8 | Bishops on opposite colors, king between rooks. King still lands on c or i when castling |
| Wizard 10 × 10 | Bishops on opposite colors, **Wizards on opposite colors**, king between rooks. No castling |
| Dragon 12 × 10 | Same as Wizard; Dragons go anywhere |
| Mini 6 × 6 | King between rooks. No castling |
| Racing Kings | Shuffle each side's eight pieces within its own four files on ranks 1 and 2, mirrored left to right. Bishops on opposite colors, no side in check |

Wizards need the color rule because both of their moves, (1,1) and (1,3), keep them on one color, as a bishop's do.

- Reject starts where a side is in check or can win at once. For Racing Kings also require at least one legal move.
- Only the 8 × 8 mirrored games have 960 starts. Call the others "Shuffled" in the app.
- For Capablanca, published rules disagree on the number of starts and add limits of their own. Use the table and call it an E-Chess shuffle.
- Take a random function as an argument, as `shuffle960` does, so tests can repeat a start.

**Done when** 500 shuffles per variant meet every rule in the table and each start survives save and load.

## C3. Piece explainer (M)

**Lane** C · **Depends on** nothing, but runs after C2 because the lane is one worker · **Files** new `src/guide.ts`, `src/PieceGuide.tsx`, `src/guide.css`, `tests/guide.test.ts`

Cover the six new pieces: Wizard, Dragon, Archbishop, Chancellor, Courier, Tower knight.

For each piece:

- One sentence on how it moves, then what it can jump and what blocks it.
- Rough value, read from `values` in `fairy.ts`.
- What it is good at, with one example such as a fork, and one weakness.
- A small board showing moves, captures and a blocker, with different marks for each. Tapping a square moves the piece so the reader can try it.

Compute squares with `reach` from `fairy.ts`, so the picture always agrees with the rules. Say plainly that the Archbishop and Dragon move the same way, as do the Chancellor and Tower knight.

Also write one short card per variant without new pieces: "No new pieces", then the rule that changes. Reuse facts from `notes`.

**Done when** a test checks that every non-standard piece in `variants` and in Piece forge has an entry, and that each example is legal.

# Wave 2: connect

Starts from the merged wave 1 branch. A3 and B4 need D0. A4 and B4 need G1.

## A3. Load game tactics into Supabase (M)

**Lane** A · **Depends on** A1, A2, D0 · **Files** new `scripts/upload-game-tactics.mjs`, `supabase/chess-puzzles.sql`

- Insert into the existing `chess_puzzles` table with `source = 'game'`. The column and that value are already in the schema.
- Add an optional source filter to `chess_puzzles_pick`. Postgres treats a new argument list as a second function, and two versions can make calls ambiguous, so replace the old one in the same transaction.
- This database also serves Master Leeter. Touch only objects named `chess_*`. Check the space used first and keep the limit D0 chose.
- Print what would be written by default; write only with a flag, as the D0 script does.
- Read the credential the way the D0 script does. Never print or commit it.

**Done when** both sources can be fetched, a second upload adds nothing, and the browser key can read but not insert, update or delete.

## A4. Trainer: sources, ratings and easier bands (M)

**Lane** A · **Depends on** A3, G1 · **Files** `src/library.ts`, `src/chess.ts`, `src/Training.tsx`, `src/Exercise.tsx`, tests

- Source filter: All, Lichess, Real games.
- Show the approximate rating while solving, not only afterwards. Mark game tactics as estimated, for example "about 1650".
- Bands start at 1000 today. Add easier ones from 400. `dailyBand` returns positions in the `bands` list, so inserting at the front silently changes daily difficulty; update `range`, `dailyBand` and the default band together.
- `Exercise.tsx` prints "Lichess #" for every puzzle with a link. Show the right source, and handle game tactics with no link.
- `library.ts` stops trying for the whole visit after one failed request. Allow a retry.
- D0 is already changing `library.ts` to try Supabase first, then the local server. Build on that. The new source filter must reach both.

**Done when** both sources can be practiced, a 400 to 999 puzzle can be chosen, daily difficulty is unchanged for an existing player, and the app still works offline with the bundled puzzles.

## B4. Add the racer to the app (S)

**Lane** B · **Depends on** B3, D0, G1 · **Files** `src/main.tsx`, `src/Artwork.tsx`, `src/chess.ts` (`Page` type only), `src/Racer.tsx`

- Add page `racer`, titled "Tactics racer", to the Train menu, its icon, and the page switch.
- Connect B2's puzzle source to the app's puzzle query. D0 is adding `fetchPuzzles({ min, max, motif, seen, limit })` to `library.ts`, which takes exact ratings and returns rows; turn them into drills with `puzzle()` from `chess.ts`. Import it; do not change it.
- Delete `dev/`.

**Done when** the racer opens from the desktop and phone menus and a run starts near rating 400.

## B5. Best scores and missed puzzles (M)

**Lane** B · **Depends on** B4 · **Files** `src/Racer.tsx`, `src/race.ts`, `src/racer.css`, tests

- Save the best score per mode and the last 50 runs under a new key, `e-chess-racer-v1`. Tolerate blocked or damaged storage.
- End screen: score, "New best" when earned, highest rating solved, and the missed puzzles with their ratings.
- Each missed puzzle can be replayed with its solution.
- Do not write racer results to training attempts. That would change daily difficulty.

**Done when** the best score survives a reload and the progress page is unchanged after a run.

## C4. Shuffled option in Variant games (M)

**Lane** C · **Depends on** C1, C2 · **Files** `src/Variants.tsx`, `src/VBoard.tsx`, `src/botWorker.ts`

- A "Standard start / Shuffled start" switch for every variant. Tactical Chess960 is always shuffled.
- "New game" makes a new shuffle. Add "Same start again".
- Castle by moving the king onto its own rook, by tap or drag. Tapping your own rook selects it today, so check for castling first.
- Label records so shuffled and standard results are counted separately. Old saved results must still load.
- Copied game records include the shuffled start. `gameRecord` already writes a FEN header.

**Done when** each variant can be started shuffled, castled where allowed, copied and loaded back, against the bot and with two players.

## C5. Explainers in Variant games and Piece forge (S)

**Lane** C · **Depends on** C3, C4 · **Files** `src/Variants.tsx`, `src/Lab.tsx`, `src/PieceGuide.tsx`

- A "How the new pieces move" button on each variant that has them. Open it by itself the first time such a variant is chosen, then remember that it was seen.
- Variants without new pieces show their rule card.
- Add the Archbishop and Chancellor to Piece forge, and replace its own `reachable` rules with the guide. `tests/fairy.test.ts` and `tests/chess.test.ts` both import `reachable`, so update them too.

**Done when** Wizard, Dragon and Capablanca each explain every new piece on their board, and the guide works by keyboard and on a phone.

# Wave 3: finish

Waves 1 and 2 are merged. Start each lane from the latest `claude/project-thread-sgb5t1`. The three tickets do not depend on each other and share no source files.

What changed since the first draft: the app already reads Supabase directly, 870 tactics from real games are in the database, there are 14 variants instead of 10, and the racer uses Lichess puzzles only because the game ratings are estimates.

## A5. Check the hosted copy (S)

**Lane** A · **Depends on** A4 (merged) · **Files** `src/library.ts`, `src/Training.tsx`, `src/Exercise.tsx`, `vite.config.ts` if needed

- Serve `dist/` as plain files, with no local puzzle server. Tactics and the racer must load from Supabase.
- With the network blocked, both must run on the bundled 128 puzzles. The app retries the database after 30 seconds; check that it recovers when the network returns.
- Build once without `.env.local` too. That copy must work on the bundled puzzles.
- Changing a trainer filter sends the same database query two or three times. Send it once.
- Search all of `dist/` for a database password, connection string or secret key. The browser-safe key is allowed.
- Do not publish anything. Hosting is Rahat's decision.

**Done when** all three setups work, one filter change sends one query for that filter, and the build contains no secret.

## B6. Tune the climb, phone and keyboard (M)

**Lane** B · **Depends on** B5 (merged) · **Files** `src/race.ts`, `src/Racer.tsx`, `src/racer.css`, `tests/race.test.ts`

- Check the climb in every mode: starts at 400 and rises 40 per solve. Change it only with a reason, and record the final numbers.
- The database has 425 Lichess puzzles from 2800 to 2999 and none higher. The climb reaches 3000 after 65 solves, so check that a longer Survival run keeps going.
- On a phone, the board, score, clock and strikes fit without scrolling.
- The clock is meant to rest between puzzles. Prove it does not run while one is loading on a slow connection.
- Keep `source: 'lichess'` in the puzzle request.

**Done when** a run works at 375 px wide, by keyboard alone, and on a slowed connection.

## C6. Bot and rules sweep (M)

**Lane** C · **Depends on** C5 (merged) · **Files** `src/fairy.ts`, `src/Variants.tsx` for fixes, `tests/fairy.test.ts`, `tests/tactics.test.ts`

- Let the bot play itself in all 14 variants, from standard and shuffled starts. Every move must be legal, and every game must end or reach a move limit.
- Look hardest at Atomic, Crazyhouse, Double move and Cylinder. They are the newest, and nobody has played full bot games of them in the app yet. Play one of each in the browser.
- Report White and Black results per variant. This finds broken setups; it does not prove balance.
- Measure the bot's reply time on the 12 × 10 board and in Crazyhouse, where drops add many moves.
- The "500 shuffled starts" test takes about 20 seconds of the suite. Make it faster without checking fewer starts or rules.
- Keep the committed sweep under a minute. Run the larger one once and report it.

**Done when** the sweep finds no illegal move or crash, and any lopsided variant is named in the hand-off note.
