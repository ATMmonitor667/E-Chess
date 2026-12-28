// Pick well-played games from a monthly dump at database.lichess.org (CC0):
//   node scripts/sample-games.mjs lichess_db_standard_rated_2013-01.pgn.zst games.pgn [lowest rating] [most games]
// Keeps games that Lichess has already analysed, because game-tactics.mjs can then skip the slow first pass.
import { createReadStream, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { splitGames } from './game-tactics.mjs'
import { zstLines } from './zst.mjs'

const [, , path, output, lowest = '1700', most = '5000'] = process.argv
if (!path || !output) throw Error('Pass a Lichess dump and an output file')
const lines = path.endsWith('.zst') ? zstLines(path) : createInterface({ input: createReadStream(path) })
const kept = []
let read = 0
for await (const game of splitGames(lines)) {
  read++
  const tag = (name) => game.match(new RegExp('^\\[' + name + ' "(.*)"\\]$', 'm'))?.[1] ?? ''
  if (!game.includes('[%eval') || /bullet/i.test(tag('Event')) || tag('Termination') === 'Abandoned') continue
  if (!(+tag('WhiteElo') >= +lowest && +tag('BlackElo') >= +lowest)) continue
  // Only what the puzzles need. Player names are left out.
  const tags = ['Event', 'Site', 'Result', 'ECO', 'Opening'].map((t) => `[${t} "${tag(t)}"]`)
  kept.push(tags.join('\n') + '\n\n' + game.replace(/^\[\w+ ".*$/gm, '').trim() + '\n')
  if (kept.length === +most) break
}
writeFileSync(output, kept.join('\n'))
console.log({ read, kept: kept.length })
