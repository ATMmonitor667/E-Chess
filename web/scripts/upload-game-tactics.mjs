// Load tactics from game-tactics.mjs, with estimated ratings, into Supabase:
//   node --env-file=<Master Leeter env file> scripts/upload-game-tactics.mjs tactics.json [--write]
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { connect, databaseSize, maxDatabase, schema } from './supabase.mjs'
import { toRow } from './tactic-rules.mjs'

// Every row must be what the finder would write: legal, with a matching id and themes, and with a rating.
export function check(row) {
  const [setup, ...line] = row.moves.split(' ')
  const board = new Chess(row.fen)
  for (const lan of [setup, ...line]) board.move(lan)
  const made = toRow(row.fen, setup, line)
  if (row.id !== made.id || row.themes !== made.themes) throw Error('Row does not match its moves: ' + row.id)
  if (!Number.isInteger(row.rating) || !Number.isInteger(row.deviation))
    throw Error('No rating on ' + row.id + '. Run estimate-rating.mjs apply first.')
  if (row.rating < 400 || row.rating > 3000) throw Error('Rating out of range on ' + row.id)
  if (row.url && !/^https:\/\/\S+$/.test(row.url)) throw Error('Bad link on ' + row.id)
  return { ...row, themes: row.themes.split(' ') }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , path, flag] = process.argv
  if (!path) throw Error('Pass a tactics JSON file')
  const rows = JSON.parse(readFileSync(path, 'utf8')).map(check)
  const counts = {}
  for (const r of rows)
    counts[Math.floor(r.rating / 100) * 100] = (counts[Math.floor(r.rating / 100) * 100] ?? 0) + 1
  console.log(counts, { tactics: rows.length })
  if (flag !== '--write') console.log('Dry run. Add --write to load them.')
  else {
    const db = await connect()
    try {
      const count = async () =>
        Object.fromEntries(
          (
            await db.query('SELECT source, count(*)::int AS n FROM public.chess_puzzles GROUP BY source')
          ).rows.map((r) => [r.source, r.n]),
        )
      const before = { bytes: await databaseSize(db), ...(await count()) }
      // One transaction, so a failure leaves the database as it was.
      await db.query('BEGIN')
      await db.query(schema())
      // Positions that are already Lichess puzzles are left out.
      const { rowCount } = await db.query(
        `INSERT INTO public.chess_puzzles AS old (id, source, fen, moves, rating, deviation, themes, url, opening)
         SELECT r.id, 'game', r.fen, r.moves, r.rating, r.deviation, r.themes, r.url, r.opening
         FROM jsonb_to_recordset($1::jsonb) AS r(id text, fen text, moves text, rating smallint,
           deviation smallint, themes text[], url text, opening text)
         WHERE NOT EXISTS (SELECT 1 FROM public.chess_puzzles p WHERE p.source = 'lichess' AND p.fen = r.fen
           AND split_part(p.moves, ' ', 1) = split_part(r.moves, ' ', 1))
         ON CONFLICT (id) DO UPDATE SET moves = excluded.moves, rating = excluded.rating,
           deviation = excluded.deviation, themes = excluded.themes WHERE old.source = 'game'`,
        [JSON.stringify(rows)],
      )
      if ((await databaseSize(db)) > maxDatabase)
        throw Error('The database would pass 250 MB. Nothing was saved.')
      await db.query('COMMIT')
      await db.query('ANALYZE public.chess_puzzles')
      console.log({
        writtenOrUpdated: rowCount,
        before,
        after: { bytes: await databaseSize(db), ...(await count()) },
      })
    } catch (e) {
      await db.query('ROLLBACK').catch(() => {})
      throw e
    } finally {
      await db.end()
    }
  }
}
