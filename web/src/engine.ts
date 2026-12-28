import { Chess, type Color } from 'chess.js'
import { play, words } from './chess'

export type Analysis = { line: string[]; cp: number; mate?: number; depth: number }
export function normalize(value: number, from: Color, to: Color) {
  return from === to ? value : -value
}
export function evaluate(result: Analysis) {
  return result.cp > 180
    ? 'Winning'
    : result.cp > 60
      ? 'Better'
      : result.cp < -180
        ? 'Losing'
        : result.cp < -60
          ? 'Worse'
          : 'Equal'
}
export function score(result: Analysis) {
  if (result.mate != null)
    return result.mate === 0
      ? 'Checkmate'
      : (result.mate > 0 ? 'Mate in ' : 'Mated in ') + Math.abs(result.mate)
  return (result.cp > 0 ? '+' : '') + (result.cp / 100).toFixed(2)
}

// A fresh worker per request isolates games and makes cancellation final, even mid-search.
export async function analyze(
  start: string,
  moves: string[],
  perspective: Color,
  signal: AbortSignal,
  skill = 20,
  nodes = 45000,
): Promise<Analysis> {
  signal.throwIfAborted()
  const board = play(start, moves)
  const sign = normalize(1, board.turn(), perspective)
  if (board.isGameOver())
    return {
      line: [],
      cp: board.isCheckmate() ? -sign * 100000 : 0,
      depth: 0,
      mate: board.isCheckmate() ? 0 : undefined,
    }
  const uci = board.history({ verbose: true }).map((m) => m.lan)
  return new Promise((resolve, reject) => {
    const worker = new Worker('/engine/stockfish-19-lite-single.js')
    const send = (s: string) => worker.postMessage(s)
    const close = () => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      worker.terminate()
    }
    const fail = () => {
      close()
      reject(Error('Stockfish is unavailable. Try again or reload this page.'))
    }
    const cancel = () => {
      send('stop')
      close()
      reject(signal.reason)
    }
    const timeout = setTimeout(fail, 15000)
    signal.addEventListener('abort', cancel, { once: true })
    let result: Analysis | undefined
    worker.onerror = fail
    worker.onmessage = ({ data }: MessageEvent<string>) => {
      if (signal.aborted) return
      if (data === 'uciok') {
        send('setoption name Hash value 16')
        send('setoption name Skill Level value ' + Math.max(0, Math.min(20, Math.round(skill))))
        send('ucinewgame')
        send('isready')
      } else if (data === 'readyok') {
        send('position fen ' + new Chess(start).fen() + (uci.length ? ' moves ' + uci.join(' ') : ''))
        send('go nodes ' + Math.max(1000, Math.min(150000, Math.round(nodes))))
      } else if (data.startsWith('info depth ') && !/multipv (?!1 )/.test(data)) {
        const match = data.match(/depth (\d+) .*score (cp|mate) (-?\d+).* pv (.+)/)
        if (!match) return
        const value = Number(match[3]) * sign
        const mate = match[2] === 'mate' ? value : undefined
        const cp = mate == null ? value : Math.sign(mate) * (100000 - Math.abs(mate))
        result = { depth: +match[1], cp, mate, line: words(match[4]).slice(0, 7) }
      } else if (data.startsWith('bestmove ')) {
        const best = words(data)[1]
        if (!result) return fail()
        try {
          const pv = result.line[0] === best ? result.line : [best]
          const line = play(board.fen(), pv).history()
          close()
          resolve({ ...result, line })
        } catch {
          fail()
        }
      }
    }
    send('uci')
  })
}
