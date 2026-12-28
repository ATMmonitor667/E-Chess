# Tactics, racer and variants: build plan

Written 2026-12-27 against commit `29f39d9` plus the uncommitted work then in `web/`.

- [TICKETS.md](TICKETS.md): every ticket, with files, steps and what done looks like
- [MERGE-WAVE-1.md](MERGE-WAVE-1.md), [MERGE-WAVE-2.md](MERGE-WAVE-2.md), [MERGE-WAVE-3.md](MERGE-WAVE-3.md): merge order and what to watch for

**Status:** waves 1 and 2 are merged into `claude/project-thread-sgb5t1`. Gates D0 and G1 are met. Wave 3 is next. The sections below describe the starting point and were not rewritten.

## What is being built

| Asked for | Already there | Missing |
| --- | --- | --- |
| Tactics database on Supabase | Local SQLite, 46,700 Lichess puzzles rated 1000 to 2949 | Supabase table. Being built now by the thread "Connect Supabase tactics database", called **D0** here |
| Trainer with positions from real games and Lichess, each with an approximate rating | Tactics page with themes and difficulty bands. The rating shows only after solving | Easier bands, a second source beyond the Lichess puzzle set, ratings for that source, rating shown up front |
| Tactics racer that gets harder and gives a score | Nothing | All of it |
| Chess960 versions of the other variants | One Chess960 game, with castling switched off | Castling, shuffled starts for the other nine variants |
| Explainer for what new pieces do | A one-line note per piece, and a movement preview in Piece forge without the archbishop or chancellor | A real explainer, opened from the variant itself |

Two readings I chose:

- **Real games.** Every Lichess puzzle already comes from a real Lichess game. I read "real games as well as Lichess" as wanting another source too, so A2 finds tactics in any PGN file of finished games.
- **Approximate rating.** I read this as a rating on each position, not on the player. The project plan rules out an invented player rating, so none is planned.

## Lanes: three

| Lane | Owns | Never edits |
| --- | --- | --- |
| **A. Tactics** | `library.ts`, `Training.tsx`, `chess.ts`, `server/`, `scripts/`, `supabase/`, `vite.config.ts`, `package.json` | `main.tsx`, `fairy.ts`, `Variants.tsx` |
| **B. Racer** | new `race.ts`, `Racer.tsx`, `racer.css`; from wave 2 also `main.tsx`, `Artwork.tsx` | `Training.tsx`, `library.ts`, `fairy.ts` |
| **C. Variants** | `fairy.ts`, `Variants.tsx`, `Lab.tsx`, `VBoard.tsx`, `botWorker.ts`, new `guide.ts`, `PieceGuide.tsx`, `guide.css` | `main.tsx`, `chess.ts`, `Training.tsx` |

Why three: the work falls into three sets of files that barely touch. A fourth lane would have to split Chess960 from the explainers, and both end in `Variants.tsx`, so it would add a conflict and save little. Two lanes would put the racer behind the trainer, although it needs only the puzzle query.

Two small overlaps are planned. B4 adds one word to the `Page` type in `chess.ts`, and C5 updates one movement test in `tests/chess.test.ts`. Lane A owns the rest of both files.

## Waves

Tickets run top to bottom inside a lane. Lanes in a wave run at the same time.

| Wave | Lane A: Tactics | Lane B: Racer | Lane C: Variants |
| --- | --- | --- | --- |
| **1. Foundations** | A1 Find tactics in real games<br>A2 Estimate their rating | B1 Racer rules and scoring<br>B2 Difficulty ladder<br>B3 Racer screen | C1 Chess960 castling<br>C2 Shuffled starts for every variant<br>C3 Piece explainer |
| **2. Connect** | A3 Load game tactics into Supabase<br>A4 Trainer: sources, ratings, easier bands | B4 Add the racer to the app<br>B5 Best scores and missed puzzles | C4 Shuffled option in Variant games<br>C5 Explainers in Variant games and Piece forge |
| **3. Finish** | A5 Check the hosted copy | B6 Tune the climb, phone and keyboard | C6 Bot and rules sweep |

One topological order of everything: D0, A1, A2, B1, B2, B3, C1, C2, C3, G1, A3, A4, B4, B5, C4, C5, A5, B6, C6.

```mermaid
flowchart LR
  D0[D0 Supabase table] --> A3 & B4
  A1 --> A2 --> A3 --> A4 --> A5
  B1 --> B2 --> B3 --> B4 --> B5 --> B6
  C1 --> C2 --> C4 --> C5 --> C6
  C3 --> C5
  G1[G1 Openings and voice work saved] --> A4 & B4
```

## Gates

- **D0**: the Supabase thread is finished: table filled, browser access read-only, and the app reading from it. Needed by A3 and B4. Nothing in wave 1 waits for it.
- **G1**: "Improve opening theory mode" and "Build live voice move explainer" are finished and their changes are committed to the base branch. Needed by A4 (`Training.tsx`) and B4 (`main.tsx`).
- **Local commits**: Rahat has not asked for commits. Wave 1 can be built without any, but merging needs a commit on each lane branch, and G1 needs one for the work now uncommitted. Ask Rahat once, before the first merge. Nothing here needs a push.

## Keeping lanes apart on one computer

Each lane gets its own branch and git worktree. The main folder holds other threads' uncommitted work, so no lane works or merges there.

Set up once, from the main folder. The exclude line keeps worktrees out of `git status` without touching `.gitignore`.

```sh
echo ".worktrees/" >> .git/info/exclude
git worktree add .worktrees/tactics  -b lane/tactics  29f39d9
git worktree add .worktrees/racer    -b lane/racer    29f39d9
git worktree add .worktrees/variants -b lane/variants 29f39d9
```

Then in each worktree's `web/`: run `npm ci`, and use the lane's own port.

| Lane | Dev server |
| --- | --- |
| Main folder | 5173 |
| Tactics | `npm run dev -- --port 5181 --strictPort` |
| Racer | `npm run dev -- --port 5182 --strictPort` |
| Variants | `npm run dev -- --port 5183 --strictPort` |
| Integration | `npm run dev -- --port 5180 --strictPort` |

- Separate ports also keep saved progress separate, because the browser stores it per address.
- `data/puzzles.sqlite` is not in git. Set `PUZZLE_DB` to the main folder's copy; it is opened read-only.
- Files ignored by git, including `.env*`, do not reach a worktree. Only A3 needs write access to Supabase. Lanes B and C must not copy that credential. From wave 2, lanes A and B need the two browser-safe lines, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, in their own `web/.env.local`.
- A worktree starts from a commit, so it does not contain the uncommitted openings, voice or Supabase work. That is why wave 1 stays off those files.
- Start wave 2 and wave 3 lanes from the merged branch, not from `29f39d9`. For wave 3, bring each existing lane branch up to date with `git merge claude/project-thread-sgb5t1`.

## Rules for every ticket

1. Run in `web/`: `npx tsc --noEmit`, `npm test` and `npm run build`. On 2026-12-27 the type check passed and all 41 tests passed (35 without the six uncommitted voice coach tests).
2. Stay inside your lane's files. If you need another lane's file, write it in the hand-off note instead.
3. Windows treats `Racer.tsx` and `racer.ts` as the same module name. Never create such a pair. Hence `race.ts` and `guide.ts`.
4. Import a new stylesheet from its own component, not from `main.tsx`, `style.css` or `studio.css`.
5. Leave `README.md` alone. Put wording for it in the hand-off note; the person merging adds it.
6. Racer and variant scores stay out of the training progress page.
7. End with a hand-off note: files changed, anything another lane must know, what was not tested.
