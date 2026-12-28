// Connection to the Supabase project shared with Master Leeter. E-Chess may touch only chess_* objects.
import { readFileSync } from 'node:fs'
import pg from 'pg'

export const maxDatabase = 250_000_000 // bytes, half of the 500 MB in Supabase's free plan
export const schema = () => readFileSync(new URL('../supabase/chess-puzzles.sql', import.meta.url), 'utf8')

export async function connect() {
  const url = new URL(process.env.DATABASE_URL ?? '')
  if (!/\.supabase\.(co|com)$/.test(url.hostname)) throw Error('DATABASE_URL is not a Supabase database')
  const db = new pg.Client({
    host: url.hostname,
    port: +url.port || 5432,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    ssl: { ca: readFileSync(new URL('../supabase/ca.crt', import.meta.url), 'utf8') },
  })
  await db.connect()
  return db
}
export const databaseSize = async (db) =>
  +(await db.query('SELECT pg_database_size(current_database()) AS n')).rows[0].n
