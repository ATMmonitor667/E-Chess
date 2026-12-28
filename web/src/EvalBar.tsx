import { useEffect, useRef, useState } from 'react'
import type { Color } from 'chess.js'
import { analyze, normalize, type Analysis } from './engine'
import { chances } from './explain'

// Always from White's side, as is usual for evaluation bars.
export type Evaluation = { cp: number; mate?: number }

function label({ cp, mate }: Evaluation) {
  if (mate === 0) return '#'
  if (mate != null) return 'M' + Math.abs(mate)
  return (Math.abs(cp) / 100).toFixed(1)
}
function describe(value: Evaluation | null) {
  if (!value) return 'Evaluation: calculating'
  const { cp, mate } = value
  const leader = cp > 0 ? 'White' : 'Black'
  if (mate === 0) return 'Checkmate, ' + leader + ' wins'
  if (mate != null) return leader + ' has checkmate in ' + Math.abs(mate)
  return Math.abs(cp) < 5 ? 'Evaluation: level' : leader + ' is ahead by ' + label(value) + ' pawns'
}

// `white` is true when White plays from the bottom of the board.
export function EvalBar({ value, white }: { value: Evaluation | null; white: boolean }) {
  const share = !value
    ? 50
    : value.mate != null
      ? value.cp > 0
        ? 100
        : 0
      : Math.max(3, Math.min(97, chances(value.cp)))
  const ahead = !value || value.cp >= 0
  return (
    <div
      className={'eval-bar' + (white ? '' : ' turned')}
      role="img"
      aria-label={describe(value)}
      title={describe(value)}
    >
      <i style={{ height: share + '%' }} />
      {value && <span className={ahead ? 'for-white' : 'for-black'}>{label(value)}</span>}
    </div>
  )
}

// The engine's score for the position on the board. Keeps the last one while a new one is found.
export function useEvaluation({
  start,
  moves,
  player,
  known,
  idle,
}: {
  start: string
  moves: string[]
  player: Color
  known?: Analysis
  idle: boolean
}): Evaluation | null {
  const [scores, record] = useState<Record<string, Analysis>>({})
  const last = useRef<Evaluation | null>(null)
  const id = moves.join(' ')
  const found = known ?? scores[id]
  useEffect(() => {
    if (idle || scores[id]) return
    const request = new AbortController()
    analyze(start, moves, player, request.signal, 20, 80000)
      .then((result) => {
        if (!request.signal.aborted) record((all) => ({ ...all, [id]: result }))
      })
      .catch(() => {
        /* The bar keeps its last value when the engine is unavailable. */
      })
    return () => request.abort()
  }, [idle, id, start, player])
  if (found)
    last.current = {
      cp: normalize(found.cp, player, 'w'),
      mate: found.mate == null ? undefined : normalize(found.mate, player, 'w'),
    }
  return last.current
}
