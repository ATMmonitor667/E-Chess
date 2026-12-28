import { matchLine, parseMove, play, type Drill } from './chess'

// Rules for the tactics racer. No React, timers or network here: callers pass the time in.
export const modes = [
  { id: 'three', name: '3 minutes', limit: 180_000 },
  { id: 'five', name: '5 minutes', limit: 300_000 },
  { id: 'survival', name: 'Survival', limit: undefined },
] as const
export type ModeId = (typeof modes)[number]['id']
export const strikes = 3

export type Ending = 'strikes' | 'time' | 'quit' | 'empty'
export type Race = {
  mode: ModeId
  score: number
  missed: Drill[]
  streak: number
  bestStreak: number
  highest: number
  /** The puzzle being solved. Undefined between puzzles, when the clock stands still. */
  drill?: Drill
  /** Moves made in this puzzle, both sides, as from-to squares. */
  played: string[]
  /** Clock time from earlier puzzles, and when the current one was dealt. */
  spent: number
  since?: number
  over?: Ending
}
export type Outcome = 'right' | 'solved' | 'missed' | 'late' | 'ignored'

export const start = (mode: ModeId): Race => ({
  mode,
  score: 0,
  missed: [],
  streak: 0,
  bestStreak: 0,
  highest: 0,
  played: [],
  spent: 0,
})
export const limitOf = (race: Race): number | undefined => modes.find((m) => m.id === race.mode)!.limit
export function elapsed(race: Race, at: number) {
  const time = race.spent + (race.since === undefined ? 0 : Math.max(0, at - race.since))
  return Math.min(time, limitOf(race) ?? Infinity)
}
const rest = (race: Race, at: number): Race => ({
  ...race,
  spent: elapsed(race, at),
  since: undefined,
  drill: undefined,
  played: [],
})
export function finish(race: Race, over: Ending, at: number): Race {
  return race.over ? race : { ...rest(race, at), over }
}
/** Ends the run once its time is used up. */
export function expire(race: Race, at: number): Race {
  const limit = limitOf(race)
  return limit !== undefined && elapsed(race, at) >= limit ? finish(race, 'time', at) : race
}
/** Puts the next puzzle on the board and starts the clock. No puzzle left ends the run. */
export function deal(race: Race, drill: Drill | undefined, at: number): Race {
  if (race.over) return race
  return drill ? { ...rest(race, at), drill, since: at } : finish(race, 'empty', at)
}
export function attempt(race: Race, input: string, at: number): { race: Race; outcome: Outcome } {
  const { drill } = race
  if (race.over || !drill) return { race, outcome: 'ignored' }
  const timed = expire(race, at)
  if (timed.over) return { race: timed, outcome: 'late' }
  const move = parseMove(play(drill.fen, race.played).fen(), input)
  if (!move) return { race, outcome: 'ignored' }

  const played = [...race.played, move.lan]
  const { depth, full } = matchLine(drill.fen, drill.line, played)
  if (!full && depth < played.length) {
    const next: Race = { ...rest(race, at), missed: [...race.missed, drill], streak: 0 }
    return { race: next.missed.length < strikes ? next : finish(next, 'strikes', at), outcome: 'missed' }
  }
  // The opponent's reply is part of the solution, so it is played here.
  if (!full) return { race: { ...race, played: [...played, drill.line[played.length]] }, outcome: 'right' }
  const streak = race.streak + 1
  return {
    race: {
      ...rest(race, at),
      score: race.score + 1,
      streak,
      bestStreak: Math.max(race.bestStreak, streak),
      highest: Math.max(race.highest, drill.rating ?? 0),
    },
    outcome: 'solved',
  }
}
export const summary = (race: Race) => ({
  mode: race.mode,
  score: race.score,
  misses: race.missed.length,
  time: race.spent,
  highest: race.highest,
  bestStreak: race.bestStreak,
  missed: race.missed.map((d) => d.id),
})

// ---------- Saved results ----------
// Kept apart from training attempts, which set the daily difficulty.
export const storageKey = 'e-chess-racer-v1'
export type Run = ReturnType<typeof summary> & { at: number }
export type Records = { best: Partial<Record<ModeId, number>>; runs: Run[] }
const count = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0

/** Reads saved results, dropping anything damaged. */
export function readRecords(text: string | null): Records {
  const records: Records = { best: {}, runs: [] }
  try {
    const saved = JSON.parse(text ?? 'null')
    for (const { id } of modes) if (count(saved?.best?.[id])) records.best[id] = saved.best[id]
    if (Array.isArray(saved?.runs))
      records.runs = saved.runs.filter(
        (r: Run | null) => r && count(r.at) && count(r.score) && modes.some((m) => m.id === r.mode),
      )
  } catch {
    /* Damaged results start over. */
  }
  return records
}
/** Adds a finished run and keeps the last 50. A run with no answers is not a result. */
export function addRun(records: Records, race: Race, at: number): { records: Records; best: boolean } {
  if (!race.over || (!race.score && !race.missed.length)) return { records, best: false }
  const best = race.score > (records.best[race.mode] ?? 0)
  return {
    records: {
      best: best ? { ...records.best, [race.mode]: race.score } : records.best,
      runs: [...records.runs, { ...summary(race), at }].slice(-50),
    },
    best,
  }
}

// ---------- Difficulty ladder ----------
// Puzzle 35 is then about 1760 and puzzle 56 about 2600. Kept after a simulation with the Elo formula: in
// Survival a player rated 1800 typically solves 33, 2200 solves 43 and 2600 solves 53.
export const firstRating = 400
export const ratingStep = 40
// Few puzzles are rated higher and none 3000, so the climb levels off here. Easier ones are used up first.
export const topRating = 2800
export const target = (score: number) => Math.min(topRating, firstRating + ratingStep * score)
/** Returns unseen puzzles rated from `min` up to but not including `max`. Must reject on failure or timeout. */
export type Source = (min: number, max: number, seen: string[], limit: number) => Promise<Drill[]>

// How far past the wanted rating to look, on both sides, when a step has no puzzle.
const widths = [0, 40, 160, 640, 10_000]
const batch = 20
// Searches made without the source after it fails. Doubles while it keeps failing.
const pause = 4

export function ladder(source: Source, bundled: Drill[]) {
  const used = new Set<string>()
  const ready = new Map<number, Promise<Drill[]>>()
  // Fetched but not yet played. After a failure these keep the climb smooth where the bundled pack has gaps.
  const spare = new Map<string, Drill>()
  let floor = 0
  let skip = 0
  let failures = 0
  const usable = (d: Drill) => !used.has(d.id) && (d.rating ?? 0) >= floor

  async function ask(min: number, max: number) {
    const within = (d: Drill) => usable(d) && d.rating! >= min && d.rating! < max
    if (!skip)
      try {
        const found = await source(min, max, [...used], batch)
        failures = 0
        for (const drill of found) spare.set(drill.id, drill)
        return found.filter(within)
      } catch {
        skip = pause * 2 ** failures++
      }
    return [...spare.values(), ...bundled.filter((d) => !spare.has(d.id))].filter(within)
  }
  async function find(score: number) {
    if (skip) skip--
    const goal = target(score)
    for (const width of widths) {
      const min = Math.max(floor, goal - width)
      const max = goal + ratingStep + width
      if (min >= max) continue
      const found = await ask(min, max)
      if (found.length) return found.sort((a, b) => Math.abs(a.rating! - goal) - Math.abs(b.rating! - goal))
    }
    return []
  }
  function prepare(score: number) {
    if (!ready.has(score)) ready.set(score, find(score))
    return ready.get(score)!
  }
  return {
    /** The next puzzle for this score, or undefined when none is hard enough. Call one at a time. */
    async next(score: number): Promise<Drill | undefined> {
      const drill = (await prepare(score)).find(usable) ?? (await find(score)).find(usable)
      if (!drill) return
      used.add(drill.id)
      floor = Math.max(floor, drill.rating! - ratingStep)
      for (const old of ready.keys()) if (old < score) ready.delete(old)
      // Whether this puzzle is missed or solved, the one after it is then already here.
      void prepare(score)
      void prepare(score + 1)
      return drill
    },
  }
}
