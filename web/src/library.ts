import { useEffect, useState } from 'react'
import { addPuzzles, range, type Origin, type PuzzleRow } from './chess'

// Counts come from the database. They are undefined when only the bundled pack is available.
export type Counts = { total: number; unseen: number }
// After a failure the bundled pack takes over, and the database is tried again a little later.
const retryAfter = 30000
let failedAt = -Infinity
const offline = () => performance.now() - failedAt < retryAfter

// Supabase serves the puzzles when web/.env.local names it. The key is the public, read-only one.
const env = (import.meta.env ?? {}) as Record<string, string | undefined>
const remote = env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY

type Batch = Counts & { rows: PuzzleRow[] }
async function post(url: string, body: unknown, headers = {}): Promise<Batch> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
  })
  if (!response.ok) throw Error('Puzzle database unavailable')
  return response.json()
}

export type PuzzleRequest = {
  min: number
  max: number
  motif?: string
  seen?: string[]
  limit?: number
  source?: Origin | ''
}
// Random unseen puzzles, from Supabase first and then from the local SQLite server.
export async function fetchPuzzles({
  min,
  max,
  motif = '',
  seen = [],
  limit = 20,
  source = '',
}: PuzzleRequest) {
  const ids = [...new Set(seen)]
  if (remote)
    try {
      return await post(
        env.VITE_SUPABASE_URL + '/rest/v1/rpc/chess_puzzles_pick',
        {
          min_rating: min,
          max_rating: max,
          motif,
          seen: ids,
          max_rows: limit,
          ...(source && { origin: source }),
        },
        { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY },
      )
    } catch {
      /* The local database may still answer. */
    }
  return post('/api/puzzles', { min, max, motif, seen: ids, limit, source })
}

// Answers already received or on their way. The trainer and its hooks ask for the same batch at the same time.
const batches = new Map<string, Promise<Counts | undefined>>()

// Adds a batch of unseen puzzles to the pool. Copies without a database keep the bundled pack.
export function loadPuzzles(
  band: number,
  motif: string,
  seen: string[],
  source: Origin | '' = '',
): Promise<Counts | undefined> {
  if (offline()) return Promise.resolve(undefined)
  const id = JSON.stringify([band, motif, source, [...new Set(seen)].sort()])
  const known = batches.get(id)
  if (known) return known
  const [min, max] = range(band)
  const batch = fetchPuzzles({ min, max, motif, seen, source }).then(
    ({ total, unseen, rows }) => {
      addPuzzles(rows)
      return { total, unseen }
    },
    () => {
      failedAt = performance.now()
      batches.delete(id)
      return undefined
    },
  )
  // A new attempt or skip changes the question, so old answers are soon useless.
  if (batches.size >= 20) batches.delete(batches.keys().next().value!)
  batches.set(id, batch)
  return batch
}

// Refills the pool when the filters or attempts change. `ready` turns true after the first load settles.
export function usePuzzles(
  band: number,
  motif: string,
  seen: string[],
  enabled = true,
  source: Origin | '' = '',
) {
  const [state, set] = useState<{ ready: boolean; counts?: Counts }>({ ready: !enabled || offline() })
  useEffect(() => {
    if (!enabled) return
    let current = true
    void loadPuzzles(band, motif, seen, source).then((counts) => {
      if (current) set({ ready: true, counts })
    })
    return () => {
      current = false
    }
  }, [band, motif, seen.length, enabled, source])
  return state
}
