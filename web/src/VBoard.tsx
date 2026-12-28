import type { ReactNode } from 'react'
import { Piece } from './Piece'
import { BoardPlane } from './BoardPlane'
import { useDrawing } from './Drawing'
import { useApp } from './store'
import { usePieceDrag } from './drag'
import { fileName, pieceNames, type Man } from './fairy'

// Any-size board for variants and creative modes. Index 0 is a1, rank 1 at the bottom for White.
export type Mark =
  | 'dot'
  | 'capture'
  | 'selected'
  | 'last'
  | 'checked'
  | 'good'
  | 'bad'
  | 'target'
  | 'danger'
  | 'path'
  | 'hint'
const base: Record<string, string> = { t: 'r', c: 'b', a: 'b', e: 'r' }
const badges: Record<string, string> = { t: 'T', c: 'Co', a: 'A', e: 'C' }
export function VBoard({
  width,
  height,
  cells,
  flipped = false,
  marks = {},
  onSquare,
  overlay,
  controls,
  label = 'Board',
  canDrag,
  onDrop,
  onLift,
}: {
  width: number
  height: number
  cells: (Man | null)[]
  flipped?: boolean
  marks?: Record<number, Mark[]>
  onSquare?: (i: number) => void
  overlay?: ReactNode
  controls?: ReactNode
  label?: string
  /** With onDrop, pieces on squares where canDrag is true can be dragged; taps still call onSquare. */
  canDrag?: (i: number) => boolean
  onDrop?: (from: number, to: number) => void
  onLift?: (i: number) => void
}) {
  const { settings } = useApp()
  const draw = useDrawing(width + '-' + cells.map((p) => (p ? p.color + p.type : '-')).join(''))
  const dragging = !!onDrop
  const index = (name: string) => (+name.slice(1) - 1) * width + name.charCodeAt(0) - 97
  const { begin, handlers, ghost, lifted, over } = usePieceDrag(
    (from, to, dragged) => {
      if (!dragged) onSquare?.(index(to ?? from))
      else if (to && to !== from) onDrop?.(index(from), index(to))
    },
    (key) => onLift?.(index(key)),
  )
  const held = lifted ? cells[index(lifted)] : undefined
  const order: number[] = []
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++) {
      const y = flipped ? r : height - 1 - r
      const x = flipped ? width - 1 - c : c
      order.push(y * width + x)
    }
  // Compound pieces borrow the closest standard silhouette and wear a letter badge.
  const visual = (p: Man) => base[p.type] ?? p.type
  return (
    <>
      <div
        className={'board vboard lab ' + settings.palette + (onSquare ? ' interactive' : '')}
        aria-label={label}
        {...(dragging ? handlers : {})}
        style={{
          gridTemplateColumns: 'repeat(' + width + ',1fr)',
          gridTemplateRows: 'repeat(' + height + ',1fr)',
          aspectRatio: width + '/' + height,
        }}
      >
        <BoardPlane
          draw={draw}
          flipped={flipped}
          cells={order.map((i) => cells[i] && { ...cells[i]!, type: visual(cells[i]!) })}
          cols={width}
          rows={height}
        >
          {order.map((i, n) => {
            const x = i % width,
              y = Math.floor(i / width)
            const p = cells[i]
            const m = marks[i] ?? []
            const name = fileName(x) + (y + 1)
            return (
              <button
                key={i}
                type="button"
                data-square={name}
                className={[
                  'sq',
                  (x + y) % 2 ? 'light' : 'dark',
                  ...m.filter((k) => k !== 'dot' && k !== 'capture'),
                  lifted === name ? 'lifted' : '',
                  over === name ? 'drop-over' : '',
                ].join(' ')}
                aria-label={
                  name +
                  (p ? ' ' + (p.color === 'w' ? 'White' : 'Black') + ' ' + pieceNames[p.type] : ' empty')
                }
                onPointerDown={dragging ? (e) => begin(e, name, !!canDrag?.(i)) : undefined}
                onClick={(e) => {
                  // With dragging on, mouse and touch go through the pointer handlers; keep keyboard clicks.
                  if (!dragging || e.detail === 0) onSquare?.(i)
                }}
              >
                {settings.coordinates && n % width === 0 && <span className="rank">{y + 1}</span>}
                {settings.coordinates && n >= width * (height - 1) && (
                  <span className="file">{fileName(x)}</span>
                )}
                {p && <Piece style={settings.pieces} type={visual(p)} color={p.color} />}
                {p && badges[p.type] && <b className="badge">{badges[p.type]}</b>}
                {settings.dots && m.includes('dot') && <i className={p ? 'capture' : 'dot'} />}
                {settings.dots && m.includes('capture') && <i className="capture" />}
              </button>
            )
          })}
        </BoardPlane>
        {dragging && (
          <div
            className="ghost"
            ref={ghost}
            style={{ width: 100 / width + '%', height: 100 / height + '%', aspectRatio: 'auto' }}
          >
            {held && <Piece style={settings.pieces} type={visual(held)} color={held.color} />}
          </div>
        )}
        {overlay}
      </div>
      <div className="controls">
        {controls}
        {draw.tools}
      </div>
    </>
  )
}
