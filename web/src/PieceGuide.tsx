import { useState } from 'react'
import { Piece } from './Piece'
import { useApp } from './store'
import { fileName, type Position, type Rules } from './fairy'
import { demoPosition, demoSquares, guideName, pieceGuide, valueOf, variantCard } from './guide'
import './guide.css'

// Compound pieces borrow the closest standard silhouette and wear a letter badge, as on VBoard.
const base: Record<string, string> = { t: 'r', c: 'b', a: 'b', e: 'r' }
const badges: Record<string, string> = { t: 'T', c: 'Co', a: 'A', e: 'C' }

/** A 7 x 7 board where the reader taps a highlighted square to move the piece there. */
function TryBoard({ type }: { type: string }) {
  const { settings } = useApp()
  const [pos, setPos] = useState<Position>(() => demoPosition(type))
  const [note, setNote] = useState('')
  const w = pos.rules.width,
    h = pos.rules.height
  const from = pos.board.findIndex((p) => p?.type === type)
  const { moves, captures, blocked } = demoSquares(pos, from)
  const order: number[] = []
  for (let y = h - 1; y >= 0; y--) for (let x = 0; x < w; x++) order.push(y * w + x)
  const tap = (i: number) => {
    if (!moves.includes(i) && !captures.includes(i)) {
      setNote(i === from ? 'Tap a marked square to move.' : 'Out of reach from here.')
      return
    }
    const board = [...pos.board]
    board[i] = board[from]
    board[from] = null
    setPos({ ...pos, board })
    setNote(captures.includes(i) ? 'Captured.' : '')
  }
  return (
    <div className="pg-try">
      <div className={'board pg-board ' + settings.palette} role="grid" aria-label={pieceGuide[type].name + ' practice board'}>
        {order.map((i) => {
          const x = i % w,
            y = Math.floor(i / w)
          const p = pos.board[i]
          const kind = moves.includes(i) ? 'move' : captures.includes(i) ? 'take' : blocked.includes(i) ? 'blocked' : ''
          const name = fileName(x) + (y + 1)
          return (
            <button
              key={i}
              type="button"
              className={'pg-sq ' + ((x + y) % 2 ? 'light' : 'dark') + (kind ? ' ' + kind : '')}
              aria-label={name + (p ? (p.color === 'w' ? ' white ' : ' black ') + guideName(p.type) : '') + (kind ? ', ' + kind : '')}
              onClick={() => tap(i)}
            >
              {p && <Piece style={settings.pieces} type={base[p.type] ?? p.type} color={p.color} />}
              {p && badges[p.type] && <b className="pg-badge">{badges[p.type]}</b>}
            </button>
          )
        })}
      </div>
      <div className="pg-legend">
        <span>
          <i className="pg-key move" /> move
        </span>
        <span>
          <i className="pg-key take" /> capture
        </span>
        <span>
          <i className="pg-key blocked" /> blocked
        </span>
        <button
          type="button"
          className="pg-reset"
          onClick={() => {
            setPos(demoPosition(type))
            setNote('')
          }}
        >
          Reset
        </button>
      </div>
      {note && <p className="meta">{note}</p>}
    </div>
  )
}

export function PieceCard({ type }: { type: string }) {
  const g = pieceGuide[type]
  if (!g) return null
  return (
    <article className="pg-card">
      <h3>
        {g.name} <span className="pg-value">about {valueOf(type)} pawns</span>
      </h3>
      <p>{g.moves}</p>
      <p>{g.jumps}</p>
      {g.twin && <p className="pg-twin">{g.twin}</p>}
      <p>
        <strong>Good at:</strong> {g.good} <em>Example:</em> {g.example.text}
      </p>
      <p>
        <strong>Weakness:</strong> {g.weak}
      </p>
      <TryBoard type={type} />
    </article>
  )
}

/** Explains a variant: each new piece with a board to try, or the rules that change. */
export function PieceGuide({ rules }: { rules: Rules }) {
  const card = variantCard(rules)
  return (
    <div className="pg">
      <h3 className="pg-title">{card.title}</h3>
      {card.pieces.map((t) => (
        <PieceCard key={rules.id + t} type={t} />
      ))}
      {!card.pieces.length && (
        <ul className="pg-changes">
          {card.changes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
