import { useRef, useState, type PointerEvent } from 'react'

// Smooth piece dragging shared by every board: the ghost follows the pointer with a GPU transform
// once per animation frame, the board re-renders only when the pointer enters a new square,
// and the lifted piece fades on its home square so it never appears twice.
type Drag = {
  key: string
  x: number
  y: number
  box: DOMRect
  draggable: boolean
  moved: boolean
  frame: number
  px: number
  py: number
  over?: string
}
const squareAt = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-square]') ?? undefined

export function usePieceDrag(
  drop: (from: string, to: string | undefined, dragged: boolean) => void,
  onLift?: (key: string) => void,
) {
  const drag = useRef<Drag | undefined>(undefined)
  const ghost = useRef<HTMLDivElement>(null)
  const [lifted, lift] = useState<string>()
  const [over, hover] = useState<string>()

  function paint() {
    const d = drag.current
    if (!d) return
    d.frame = 0
    const g = ghost.current
    if (g) {
      g.style.display = 'block'
      g.style.transform =
        'translate3d(' + (d.px - d.box.left) + 'px,' + (d.py - d.box.top) + 'px,0) translate(-50%,-50%) scale(1.08)'
    }
    // Re-render only when the pointer crosses into another square.
    const next = squareAt(d.px, d.py)?.dataset.square
    if (next !== d.over) {
      d.over = next
      hover(next === d.key ? undefined : next)
    }
  }
  function finish() {
    const d = drag.current
    drag.current = undefined
    if (d?.frame) cancelAnimationFrame(d.frame)
    hover(undefined)
    if (ghost.current) ghost.current.style.display = 'none'
    lift(undefined)
    return d
  }
  /** Call from a square's pointerdown. `draggable` says whether this square holds a movable piece. */
  function begin(e: PointerEvent<HTMLElement>, key: string, draggable: boolean) {
    if (e.button !== 0) return
    const board = e.currentTarget.closest<HTMLElement>('.board')
    if (!board) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* Synthetic or already-released pointers can't be captured; dragging still works inside the board. */
    }
    drag.current = {
      key,
      x: e.clientX,
      y: e.clientY,
      box: board.getBoundingClientRect(),
      draggable,
      moved: false,
      frame: 0,
      px: e.clientX,
      py: e.clientY,
    }
  }
  const handlers = {
    onPointerMove(e: PointerEvent) {
      const d = drag.current
      if (!d || !d.draggable) return
      d.px = e.clientX
      d.py = e.clientY
      if (!d.moved) {
        // A small dead zone keeps taps as clicks.
        if (Math.hypot(d.x - e.clientX, d.y - e.clientY) < 5) return
        d.moved = true
        lift(d.key)
        onLift?.(d.key)
      }
      if (!d.frame) d.frame = requestAnimationFrame(paint)
    },
    onPointerUp(e: PointerEvent) {
      const d = finish()
      if (!d) return
      drop(d.key, squareAt(e.clientX, e.clientY)?.dataset.square, d.moved)
    },
    onPointerCancel() {
      finish()
    },
    onLostPointerCapture() {
      // Some browsers drop capture when the page scrolls or a dialog opens.
      if (drag.current) finish()
    },
  }
  return { begin, handlers, ghost, lifted, over }
}
