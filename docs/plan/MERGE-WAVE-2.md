# Merging wave 2

Covers A3, A4, B4, B5, C4 and C5. This is the wave most likely to conflict, because the new parts get connected to shared files.

## Order: A, then B, then C

1. **A, Tactics.** It changes how puzzles are fetched, and the racer uses that.
2. **B, Racer.** Merged onto the final puzzle query, so its connection is tested for real.
3. **C, Variants.** Shares only `tests/chess.test.ts` with the others, so it can move earlier if it is ready first.

Do not merge B before A. The racer would pass its checks against the old query and could break afterwards.

## Before you start

- Wave 1 and gates D0 and G1 are on the integration branch.
- Lane branches were created from that branch. If one was not, merge the integration branch into it first and rerun its checks.
- A3's database change has been applied, and its result is in the hand-off note.

Merge in `.worktrees/integration`, one lane at a time, with `npx tsc --noEmit`, `npm test` and `npm run build` after each.

## Expected conflicts

| File | Lanes | Resolve by |
| --- | --- | --- |
| `chess.ts` | A changes bands, B adds `racer` to `Page` | Keep both |
| `main.tsx` | B, plus the voice coach's import | Keep both. The racer goes in `links`, `groups` and the page switch |
| `tests/chess.test.ts` | A changes band tests, C the movement test | Keep both |
| `library.ts` | A only | If B changed it, take A's version and adjust `Racer.tsx` |
| `Exercise.tsx`, `Training.tsx` | A, plus openings work from G1 | Keep the openings behavior, including the removed submit button, and re-apply A4 on top |
| `package-lock.json` | Any lane that added a package | Take one side, run `npm install`, then commit the result |

## Watch out for

- **Daily difficulty.** Bands are stored by position in a list. If A4 added easier bands at the front and missed one use, daily training becomes easier with no error. Check that a new player still starts at 1900 to 2199.
- **Code and database out of step.** A3 replaces a database function. An older copy of the app may call the old form. Test the main folder's app after the change, not only the integration copy.
- **Master Leeter shares the database.** Confirm only `chess_*` objects changed and that the space used is within D0's limit.
- **Browser access.** With the browser key, confirm a read works and that insert, update and delete are refused.
- **A git revert does not undo database changes.** A3's hand-off must include the previous function text so it can be put back.
- **Racer results leaking into training.** Play a run, then confirm the Progress page and daily goal did not change.
- **Icon missing.** `Artwork.tsx` needs a `racer` entry. The type check catches this if `Page` was merged correctly.
- **Old saved variant results.** Open the app with results saved before C4 and check that they still show.
- **`reachable` removed.** C5 drops it from `Lab.tsx`. Search for leftover imports, including in `tests/fairy.test.ts` and `tests/chess.test.ts`.
- **`dev/` must be gone.**

## Finished when

- Tactics shows both sources with ratings, and works with the network off.
- A racer run starts easy, gets harder, ends on the third miss and saves its best score.
- Each of the ten variants starts shuffled. Castling works in Chess960, Three-check, King of the Hill, Capablanca, and for Black in Horde.
- Wizard, Dragon and Capablanca open an explainer for every new piece.
- Openings and the voice coach still work.
- Wave 3 branches are created from this commit.
