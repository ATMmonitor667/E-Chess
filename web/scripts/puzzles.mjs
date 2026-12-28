// Import a plain Lichess CSV or the pinned first chunk of a parallel-zstd dump.
import { createReadStream, mkdirSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { createZstdDecompress, constants } from 'node:zlib'
import { DatabaseSync } from 'node:sqlite'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'

const [, , path, output = 'data/puzzles.sqlite'] = process.argv
if (!path) throw Error('Pass a Lichess CSV or the documented .zst sample')
const hash = createHash('sha256')
for await (const chunk of createReadStream(path)) hash.update(chunk)
const sha = hash.digest('hex')
const sample = path.endsWith('.zst')
if (sample && sha !== '020fc5041cb06bc96e02a17f994d41189b237b41683d5dbc104ff54c11d06936')
  throw Error('Unrecognized compressed sample. Decompress the updated dump first and pass the .csv.')
// pzstd writes a 12-byte skippable frame before the first compressed frame.
const fd = openSync(path, 'r')
const header = Buffer.alloc(12)
readSync(fd, header)
closeSync(fd)
const stream = createReadStream(path, { start: sample && header.readUInt32LE() === 0x184d2a50 ? 12 : 0 })
const csv = sample ? stream.pipe(createZstdDecompress({ finishFlush: constants.ZSTD_e_flush })) : stream
mkdirSync(dirname(output), { recursive: true })
const db = new DatabaseSync(output)
db.exec(
  'BEGIN; CREATE TABLE IF NOT EXISTS puzzle(id TEXT PRIMARY KEY, fen TEXT, moves TEXT, rating INTEGER, deviation INTEGER, popularity INTEGER, plays INTEGER, themes TEXT, url TEXT, opening TEXT, position TEXT UNIQUE, game TEXT UNIQUE); DELETE FROM puzzle; DROP TABLE IF EXISTS puzzle_theme; CREATE TABLE puzzle_theme(theme TEXT, id TEXT, PRIMARY KEY (theme, id)) WITHOUT ROWID; CREATE INDEX IF NOT EXISTS puzzle_rating ON puzzle(rating);',
)
const insert = db.prepare('INSERT OR IGNORE INTO puzzle VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
const tag = db.prepare('INSERT OR IGNORE INTO puzzle_theme VALUES (?,?)')
let invalid = 0
for await (const row of createInterface({ input: csv, crlfDelay: Infinity })) {
  const [id, fen, moves, rating, deviation, pop, plays, themes, url, opening] = row.split(',')
  if (
    opening == null ||
    !/^https:\/\/lichess\.org\//.test(url) ||
    +rating < 1000 ||
    +deviation > 95 ||
    +pop < 70 ||
    +plays < 50 ||
    ![4, 6, 8].includes(moves.split(' ').length)
  )
    continue
  try {
    const board = new Chess(fen)
    const [setup, ...solution] = moves.split(' ')
    board.move(setup, { strict: false })
    const position = board.fen().split(' ').slice(0, 4).join(' ')
    for (const move of solution) board.move(move)
    const { changes } = insert.run(
      id,
      fen,
      moves,
      +rating,
      +deviation,
      +pop,
      +plays,
      themes,
      url,
      opening,
      position,
      url.split('#')[0].replace('/black', ''),
    )
    if (changes) for (const theme of themes.split(' ')) tag.run(theme, id)
  } catch {
    invalid++
  }
}
db.exec('COMMIT')
const pack = new Map()
function take(filter, count) {
  const rows = db
    .prepare(
      'SELECT id,fen,moves,rating,deviation,popularity,plays,themes,url,opening FROM puzzle WHERE ' +
        filter +
        ' ORDER BY popularity DESC, plays DESC, id LIMIT ?',
    )
    .all(count + pack.size)
  let added = 0
  for (const row of rows) {
    if (pack.has(row.id)) continue
    pack.set(row.id, row)
    if (++added === count) break
  }
}
take(
  "rating BETWEEN 1900 AND 2199 AND fen LIKE '% b %' AND length(moves)=19 AND themes LIKE '%middlegame%'",
  12,
)
take("themes LIKE '%defensiveMove%' OR themes LIKE '%quietMove%'", 20)
for (const theme of ['fork', 'pin', 'sacrifice', 'mateIn2', 'deflection', 'discoveredAttack'])
  take("themes LIKE '%" + theme + "%' AND rating BETWEEN 1400 AND 2199", 6)
for (const range of ['1000 AND 1599', '1600 AND 1899', '1900 AND 2199', '2200 AND 2599', '2600 AND 3500'])
  take('rating BETWEEN ' + range, 12)
console.log({
  sha,
  invalid,
  selected: pack.size,
  ...db.prepare('SELECT count(*) AS validated FROM puzzle').get(),
})
if (!pack.size) throw Error('No valid puzzles found')
writeFileSync(
  'src/puzzles.json',
  '[\n' + [...pack.values()].map((row) => JSON.stringify(row)).join(',\n') + '\n]\n',
)
db.close()
