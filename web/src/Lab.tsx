import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import { lazy, Suspense, useState } from 'react'
import { useApp } from './store'
import { Piece } from './Piece'
import { BoardPlane } from './BoardPlane'
import { useDrawing } from './Drawing'
import { labPieces, reachable } from './guide'
// Loaded on demand so Lab stays importable without a stylesheet (tests import reachable from here).
const PieceCard = lazy(() => import('./PieceGuide').then((m) => ({ default: m.PieceCard })))
export { reachable }

export function Lab() {
  const { settings } = useApp()
  const [piece, choose] = useState(0)
  const [type, title, description] = labPieces[piece]
  const size = piece === 0 ? 10 : piece === 1 ? 12 : 8
  const height = Math.min(size, 10)
  const [[x, y], place] = useState([4, 4])
  const [free, mode] = useState(false)
  const [hint, toggle] = useState(true)
  const [error, warn] = useState('')
  const [count, track] = useState(0)
  const draw = useDrawing([piece, x, y].join('-'))
  return (
    <div className="workspace">
      <section className="playarea">
        <div
          className={'board lab ' + settings.palette}
          style={{
            gridTemplateColumns: 'repeat(' + size + ',1fr)',
            gridTemplateRows: 'repeat(' + height + ',1fr)',
            aspectRatio: size + '/' + height,
          }}
        >
          <BoardPlane
            draw={draw}
            cols={size}
            rows={height}
            cells={Array.from({ length: size * height }, (_, i) =>
              i === x + y * size ? { type, color: 'w' } : null,
            )}
          >
            {Array.from({ length: size * height }, (_, i) => {
              const a = i % size,
                b = Math.floor(i / size)
              const square = String.fromCharCode(97 + a) + (height - b)
              const target = reachable(type, x, y, a, b)
              return (
                <button
                  key={i}
                  data-square={square}
                  className={'sq ' + ((a + b) % 2 ? 'dark' : 'light')}
                  aria-label={square}
                  onClick={() => {
                    if (!free && !target) {
                      warn('That square is out of reach.')
                      return
                    }
                    place([a, b])
                    warn('')
                    if (!free) track(count + 1)
                  }}
                >
                  {settings.coordinates && a === 0 && <span className="rank">{height - b}</span>}
                  {settings.coordinates && b === height - 1 && <span className="file">{square[0]}</span>}
                  {x === a && y === b && (
                    <Piece
                      style={settings.pieces}
                      type={({ t: 'r', c: 'b', a: 'b', e: 'r' } as Record<string, string>)[type] ?? type}
                      color="w"
                    />
                  )}
                  {hint && target && <i className="dot" />}
                </button>
              )
            })}
          </BoardPlane>
        </div>
        <div className="controls">{draw.tools}</div>
      </section>
      <section className="card stack">
        <Badge className="tag">
          Piece forge · {size} × {height}
        </Badge>
        <h2>{title}</h2>
        <p>{description}</p>
        <select
          aria-label="Choose piece"
          value={piece}
          onChange={(e) => {
            choose(+e.target.value)
            place([4, 4])
            track(0)
            warn('')
          }}
        >
          {labPieces.map((p, i) => (
            <option value={i} key={i}>
              {p[1]}
            </option>
          ))}
        </select>
        <label className="row">
          <input type="checkbox" checked={hint} onChange={() => toggle(!hint)} />
          Show destinations
        </label>
        <label className="row">
          <input type="checkbox" checked={free} onChange={() => mode(!free)} />
          Place on any square
        </label>
        <p>Moves played · {count}</p>
        {error && <div className="error">{error}</div>}
        <Button
          variant="secondary"
          onClick={() => {
            place([4, 4])
            track(0)
            warn('')
          }}
        >
          Reset board
        </Button>
        <details className="pg-forge">
          <summary>How the {title} plays</summary>
          <Suspense fallback={null}>
            <PieceCard key={type} type={type} />
          </Suspense>
        </details>
        <p className="meta">
          Empty-board movement preview. This sandbox runs separately from training and engine analysis.
        </p>
      </section>
    </div>
  )
}
