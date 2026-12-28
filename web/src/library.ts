import { useEffect, useState } from 'react'
import { addPuzzles, range, type PuzzleRow } from './chess'

// Counts come from the database. They are undefined when only the bundled pack is available.
export type Counts = { total: number; unseen: number }
let offline = false

// Adds a batch of unseen puzzles to the pool. Hosted copies without the API keep the bundled pack.
export async function loadPuzzles(band: number, motif: string, seen: string[]): Promise<Counts | undefined> {
  if (offline) return
  const [min, max] = range(band)
  try {
    const response = await fetch('/api/puzzles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ min, max, motif, seen: [...new Set(seen)] }),
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) throw Error('Puzzle database unavailable')
    const { total, unseen, rows } = (await response.json()) as Counts & { rows: PuzzleRow[] }
    addPuzzles(rows)
    return { total, unseen }
  } catch {
    offline = true
  }
}

// Refills the pool when the filters or attempts change. `ready` turns true after the first load settles.
export function usePuzzles(band: number, motif: string, seen: string[], enabled = true) {
  const [state, set] = useState<{ ready: boolean; counts?: Counts }>({ ready: !enabled || offline })
  useEffect(() => {
    if (!enabled) return
    let current = true
    void loadPuzzles(band, motif, seen).then((counts) => {
      if (current) set({ ready: true, counts })
    })
    return () => {
      current = false
    }
  }, [band, motif, seen.length, enabled])
  return state
}
