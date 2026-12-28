// Lichess dumps are a series of zstd frames, each after a 12-byte header holding its size.
import { readFileSync } from 'node:fs'
import { constants, zstdDecompressSync } from 'node:zlib'

export function* zstLines(path) {
  const file = readFileSync(path)
  const text = new TextDecoder()
  let rest = ''
  for (let at = 0; at + 12 < file.length; ) {
    if (file.readUInt32LE(at) !== 0x184d2a50) throw Error('Unrecognized file. Decompress it first.')
    const end = at + 12 + file.readUInt32LE(at + 8)
    const frame = zstdDecompressSync(file.subarray(at + 12, end), { finishFlush: constants.ZSTD_e_flush })
    const lines = (rest + text.decode(frame, { stream: true })).split('\n')
    rest = lines.pop()
    yield* lines
    at = end
  }
  if (rest) yield rest
}
