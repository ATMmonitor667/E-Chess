// Read-only puzzle queries for the local dev and preview servers.
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { IncomingMessage, ServerResponse } from 'node:http'

export type PuzzleRow = {
  id: string
  fen: string
  moves: string
  rating: number
  deviation: number
  popularity: number
  plays: number
  themes: string
  url: string
  opening: string
}
export type PuzzleQuery = {
  min?: number
  max?: number
  motif?: string
  seen?: string[]
  limit?: number
  source?: string
}
export type PuzzleResult = { total: number; unseen: number; rows: PuzzleRow[] }

export const defaultPath = process.env.PUZZLE_DB ?? 'data/puzzles.sqlite'
const maxBody = 1_000_000

export function parseQuery(value: unknown): Required<PuzzleQuery> {
  const q = (value ?? {}) as PuzzleQuery
  if (typeof q !== 'object' || Array.isArray(q)) throw Error('Expected an object')
  const { min = 0, max = 9999, motif = '', seen = [], limit = 20, source = '' } = q
  if (![min, max, limit].every(Number.isInteger)) throw Error('Expected whole numbers')
  if (typeof motif !== 'string') throw Error('Expected a theme name')
  if (!['', 'lichess', 'game'].includes(source)) throw Error('Expected a puzzle source')
  if (!Array.isArray(seen) || !seen.every((s) => typeof s === 'string')) throw Error('Expected puzzle ids')
  return { min, max, motif, seen, source, limit: Math.max(1, Math.min(50, limit)) }
}

export function openPuzzles(path = defaultPath) {
  const db = new DatabaseSync(path, { readOnly: true })
  const from = `FROM puzzle p WHERE p.rating >= :min AND p.rating < :max
    AND (:motif = '' OR EXISTS (SELECT 1 FROM puzzle_theme t WHERE t.theme = :motif AND t.id = p.id))`
  const fresh = 'p.id NOT IN (SELECT value FROM json_each(:seen))'
  const count = db.prepare(`SELECT count(*) AS total, coalesce(sum(${fresh}), 0) AS unseen ${from}`)
  const select = db.prepare(
    `SELECT id, fen, moves, rating, deviation, popularity, plays, themes, url, opening FROM puzzle
     WHERE id IN (SELECT p.id ${from} AND ${fresh} ORDER BY random() LIMIT :limit) ORDER BY random()`,
  )
  return {
    query(q: PuzzleQuery): PuzzleResult {
      const { limit, seen, source, ...rest } = parseQuery(q)
      // The local database holds only Lichess puzzles.
      if (source === 'game') return { total: 0, unseen: 0, rows: [] }
      const filter = { ...rest, seen: JSON.stringify(seen) }
      const { total, unseen } = count.get(filter) as { total: number; unseen: number }
      return { total, unseen, rows: select.all({ ...filter, limit }) as unknown as PuzzleRow[] }
    },
    close: () => db.close(),
  }
}

export function puzzleApi(path = defaultPath) {
  let db: ReturnType<typeof openPuzzles> | undefined
  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (status: number, body: unknown) => {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify(body))
    }
    if (req.method !== 'POST') return send(405, { error: 'Use POST' })
    let query: PuzzleQuery
    try {
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > maxBody) return send(413, { error: 'Request too large' })
        chunks.push(chunk)
      }
      query = parseQuery(JSON.parse(Buffer.concat(chunks).toString() || '{}'))
    } catch {
      return send(400, { error: 'Invalid puzzle query' })
    }
    try {
      if (!db) {
        if (!existsSync(path)) return send(503, { error: 'No puzzle database. See README.md.' })
        db = openPuzzles(path)
      }
      send(200, db.query(query))
    } catch (e) {
      console.error('Puzzle database:', e)
      send(503, { error: 'Puzzle database unavailable' })
    }
  }
}
