# Merging wave 3

Covers A5, B6 and C6. Small changes, but this is the last check before Rahat uses the result.

## Order: C, then B, then A

1. **C, Variants.** Rule fixes and tests only.
2. **B, Racer.** Tuning and layout.
3. **A, Tactics.** Last, because it checks the finished build for secrets. That check is only valid if nothing is merged after it.

If anything is merged after A, build again and repeat the secret check.

## Before you start

- Lane branches were created from the merged wave 2 branch.
- C6's hand-off names any lopsided variant. B6's gives the final difficulty numbers.

Merge in `.worktrees/integration`, one lane at a time, with `npx tsc --noEmit`, `npm test` and `npm run build` after each.

## Watch out for

- **Rule changes in `fairy.ts`.** Compare move counts with the wave 1 tests. A changed expected number needs a reason, not just an update.
- **Racer numbers in two places.** Start and step belong only in `race.ts`. Update tests that hard-coded the old values.
- **Racer source.** `Racer.tsx` must still ask for `source: 'lichess'`. Without it, estimated game ratings make the climb uneven.
- **Racer clock and fetching.** B6 checks the clock while loading and A5 changes how puzzles load. Test a run in the built copy on a slowed connection.
- **Offline fallback.** Block the network and check that Tactics and the racer still run on the bundled puzzles.
- **Secrets in the build.** Search all of `dist/`, including source maps, for the database password, connection string and any secret key. The browser-safe key is allowed.
- **Test time.** C6's committed test should stay under a minute.

## Final check

Use the built copy (`npm run build`, then `npm run preview -- --port 5180 --strictPort`), on a desktop size and at 375 px wide:

1. Solve one Lichess tactic and one from a real game. Both show a rating.
2. Play one racer run in each mode.
3. Play a shuffled Three-check game, a shuffled Wizard game and a Crazyhouse game against the bot.
4. Open the explainer for all six new pieces.
5. Play one opening, one voice coach game and one round in Creative modes.

## Hand over

- Collect the README wording from the wave 3 hand-off notes and update `web/README.md`.
- Tell Rahat what works, what was not tested, and any variant that looked lopsided.
- Ask Rahat before merging into `main`, pushing or publishing.
- After Rahat agrees, remove the worktrees with `git worktree remove`. It refuses when there are uncommitted changes; look at them instead of forcing it.
