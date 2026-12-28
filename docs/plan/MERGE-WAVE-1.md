# Merging wave 1

Covers A1, A2, B1 to B3 and C1 to C3. Lanes and gates are in [README.md](README.md).

## Order: C, then B, then A

1. **C, Variants.** The only lane that changes existing code (`fairy.ts`). Merging it first means any broken board game is found before anything else changes.
2. **B, Racer.** New files only.
3. **A, Tactics.** New scripts only; nothing in the app calls them yet.

No lane depends on another here, so a late lane can be left out and merged later.

## Before you start

- Rahat has agreed to local commits. Ask once. This covers the lane branches and the uncommitted work below.
- Each lane has committed its work, passes its checks and left a hand-off note.
- Do not merge in the main folder. It holds other threads' uncommitted files. Use a separate worktree:

```sh
git worktree add .worktrees/integration -b integration/tactics-variants 29f39d9
cd .worktrees/integration/web
npm ci
```

## Merge

One lane at a time, with the checks after each:

```sh
git merge --no-ff lane/variants
npx tsc --noEmit
npm test
npm run build
```

Then `lane/racer`, then `lane/tactics`. If a check fails, fix it on the lane branch and merge again before moving on.

## Watch out for

- **`fairy.ts` has more users than Variant games.** `creative.ts`, `Arena.tsx`, `VBoard.tsx` and `botWorker.ts` use it too. Open Creative modes and play one round.
- **Castling in the ordinary variants.** Castle both ways in Three-check and Capablanca. C1 rewrites the code they share.
- **File names on Windows.** `race.ts` with `Racer.tsx` is fine; `racer.ts` with `Racer.tsx` is not. The same goes for `guide.ts` and `PieceGuide.tsx`.
- **`dev/` belongs to lane B until B4.** Keep it, but check that `dist/` has nothing from it.
- **Edits outside the lane.** Run `git diff --stat 29f39d9 lane/racer` and the same for the others. Wave 1 should show no change to `main.tsx`, `Training.tsx`, `Exercise.tsx`, `library.ts`, `PlayRoom.tsx` or `Spar.tsx`.
- **Whole-file diffs.** Git converts line endings on this computer. If a file shows every line changed, compare with `git diff --ignore-space-at-eol` before resolving anything.
- **PGN, JSON output and credentials.** `.gitignore` covers PGN, CSV, SQLite and `.env` files, but not A1's JSON output. Make sure it was not committed.

## Then bring in the other threads' work (gate G1)

Wave 2 edits files that the openings, voice coach and Supabase threads are changing now. Wait until each says it is finished.

1. In the main folder, commit each thread's files as its own commit, named file by file. Do not use `git add -A`.
2. Check the staged Supabase files for passwords, connection strings and secret keys.
3. Merge that branch into `integration/tactics-variants` and run the checks.

Expect few conflicts, because wave 1 stayed off those files. After this, the voice coach tests join the count: 35 from the base and 6 of theirs, plus the lanes' new ones.

## Finished when

- All checks pass on the integration branch with the other threads' work included.
- Play, Openings, Tactics, Creative modes and Variant games each open and accept a move.
- Wave 2 branches are created from this commit.

## If it goes wrong

Before anyone builds on it, undo a merge with `git revert -m 1 <merge commit>`. Fix the lane, revert the revert, then merge the fix.
