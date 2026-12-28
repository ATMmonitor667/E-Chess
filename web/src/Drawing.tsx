import { useEffect, useRef, useState, type HTMLAttributes, type PointerEvent } from 'react'
import { ArrowUpRight, Check, Eraser } from 'lucide-react'
import { Button } from './components/ui/button'
import { arrowPath, colors, squarePoint, toggleArrow, type Arrow } from './arrows'

function square(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLElement>('[data-square]')?.dataset.square : undefined
}

export function useDrawing(position: string, mark?: (sq: string) => void, clearMarks?: () => void) {
  const [lines, setLines] = useState<Arrow[]>([])
  const [drawing, enable] = useState(false)
  const [color, pick] = useState<Arrow['color']>('Orange')
  const [start, select] = useState<string>()
  const [preview, show] = useState<Arrow>()
  const gesture = useRef<{ from: string; pointer: number; right: boolean } | null>(null)
  function reset() {
    gesture.current = null
    show(undefined)
    select(undefined)
  }
  function close() {
    reset()
    enable(false)
  }
  useEffect(() => {
    reset()
    setLines([])
  }, [position])
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  function add(arrow: Arrow) {
    if (arrow.from === arrow.to && mark) mark(arrow.from)
    else setLines((prev) => toggleArrow(prev, arrow))
  }
  function destination(e: PointerEvent) {
    const el = document.elementFromPoint(e.clientX, e.clientY)
    return e.currentTarget.contains(el) ? square(el) : undefined
  }
  function tint(e: PointerEvent): Arrow['color'] {
    return e.shiftKey ? 'Green' : e.ctrlKey || e.metaKey ? 'Red' : e.altKey ? 'Blue' : color
  }
  const handlers: HTMLAttributes<HTMLDivElement> = {
    onContextMenu: (e) => e.preventDefault(),
    onPointerDownCapture(e) {
      const from = square(e.target)
      if (!from || !e.isPrimary) return
      if (e.button !== 2 && !drawing) {
        if (e.button === 0 && lines.length) setLines([])
        return
      }
      if (e.button !== 0 && e.button !== 2) return
      e.preventDefault()
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      gesture.current = { from, pointer: e.pointerId, right: e.button === 2 }
      if (e.button === 2) select(undefined)
      show({ from: start && e.button === 0 ? start : from, to: from, color: tint(e) })
    },
    onPointerMoveCapture(e) {
      const g = gesture.current
      if (!g || g.pointer !== e.pointerId) return
      e.stopPropagation()
      const to = destination(e)
      if (to && (!preview || to !== preview.to || preview.color !== tint(e)))
        show({ from: start ?? g.from, to, color: tint(e) })
    },
    onPointerUpCapture(e) {
      const g = gesture.current
      if (!g || g.pointer !== e.pointerId) return
      e.stopPropagation()
      const to = destination(e)
      reset()
      if (!to) return
      if (!g.right && !start && to === g.from) select(to)
      else add({ from: start ?? g.from, to, color: tint(e) })
    },
    onPointerCancelCapture: reset,
    onClickCapture(e) {
      if (!drawing) return
      e.stopPropagation()
      if (e.detail !== 0) return
      const sq = square(e.target)
      if (!sq) return
      if (!start) select(sq)
      else {
        add({ from: start, to: sq, color })
        reset()
      }
    },
  }
  const tools = drawing ? (
    <div className="drawing" role="group" aria-label="Arrow tools">
      {(Object.keys(colors) as Arrow['color'][]).map((c) => (
        <Button
          key={c}
          className="icon"
          title={c + ' arrows'}
          aria-label={c + ' arrows'}
          aria-pressed={color === c}
          onClick={() => pick(c)}
        >
          <i style={{ background: colors[c] }} />
        </Button>
      ))}
      <Button
        className="icon"
        aria-label="Clear arrows and marks"
        title="Clear arrows and marks"
        onClick={() => {
          setLines([])
          reset()
          clearMarks?.()
        }}
      >
        <Eraser />
      </Button>
      <Button className="row positive" onClick={close}>
        <Check />
        Done
      </Button>
      <span className="sr-only" aria-live="polite">
        {start ? 'Arrow from ' + start + '. Choose a destination.' : 'Select the start and end squares.'}
      </span>
    </div>
  ) : (
    <Button
      className={'icon draw-toggle' + (lines.length ? ' on' : '')}
      title="Draw arrows · right-drag or tap two squares"
      aria-label="Draw arrows"
      onClick={() => enable(true)}
    >
      <ArrowUpRight />
    </Button>
  )
  const visible = preview
    ? [...lines, preview]
    : start
      ? [...lines, { from: start, to: start, color }]
      : lines
  return { handlers, tools, visible, drawing }
}

export function Annotations({
  arrows,
  width,
  height,
  flipped,
  transform,
}: {
  arrows: Arrow[]
  width: number
  height: number
  flipped: boolean
  transform?: string
}) {
  if (!arrows.length) return null
  const point = (s: string) => squarePoint(s, width, height, flipped)
  return (
    <svg
      className="annotations"
      viewBox={'0 0 ' + width + ' ' + height}
      style={{ transform }}
      aria-hidden="true"
    >
      {arrows.map(({ from, to, color }, i) => {
        const end = point(to)
        const [x, y] = end
        const ink = colors[color]
        if (from === to)
          return (
            <circle key={i} cx={x} cy={y} r=".406" fill="none" stroke={ink} opacity=".9" strokeWidth=".083" />
          )
        const { line, angle } = arrowPath(point(from), end)
        return (
          <g key={i} opacity=".87">
            <path
              d={line}
              stroke={ink}
              strokeWidth=".158"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              transform={'translate(' + x + ' ' + y + ') rotate(' + angle + ')'}
              d="M.075 0L-.4 .268V-.268Z"
              fill={ink}
            />
          </g>
        )
      })}
    </svg>
  )
}
