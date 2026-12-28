import { memo, useEffect, useRef, type ReactNode } from 'react'
import { useApp } from './store'
import { Annotations, type useDrawing } from './Drawing'

type Cell = { type: string; color: 'w' | 'b' } | null
type SceneProps = { cols: number; rows: number; position: string; tilt: number; scale: number }
const Scene = memo(function Scene({ cols, rows, position, tilt, scale }: SceneProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = ref.current!
    let disposed = false,
      frame = 0
    let observer: ResizeObserver | undefined
    import('./render3d')
      .then(({ render3d }) => {
        if (disposed) return
        const ctx = element.getContext('2d')
        if (!ctx) return
        let previous = 0
        function paint() {
          const width = Math.min(1800, Math.round(element.clientWidth * 2))
          if (width === previous || !width || disposed) return
          const height = Math.round((width * rows) / cols)
          const data = render3d(width, height, cols, rows, tilt, scale, position)
          element.width = previous = width
          element.height = height
          ctx!.putImageData(new ImageData(data, width, height), 0, 0)
          element.dataset.ready = 'true'
        }
        paint()
        observer = new ResizeObserver(() => {
          cancelAnimationFrame(frame)
          frame = requestAnimationFrame(paint)
        })
        observer.observe(element)
      })
      .catch(() => {
        if (!disposed) delete element.dataset.ready
      })
    return () => {
      disposed = true
      observer?.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [cols, rows, position, tilt, scale])
  return <canvas ref={ref} className="sculptures" aria-hidden="true" />
})

export function BoardPlane({
  children,
  cells,
  cols = 8,
  rows = 8,
  flipped = false,
  draw,
}: {
  children: ReactNode
  cells: Cell[]
  cols?: number
  rows?: number
  flipped?: boolean
  draw: ReturnType<typeof useDrawing>
}) {
  const {
    settings: { tilt, threeD },
  } = useApp()
  const scale = 0.977 / (1 + (Math.sin((tilt * Math.PI) / 180) * rows) / (6 * cols))
  const position = cells.map((p) => (!p ? '-' : p.color === 'w' ? p.type.toUpperCase() : p.type)).join('')
  const transform = threeD ? 'perspective(300cqw) rotateX(' + tilt + 'deg) scale(' + scale + ')' : undefined
  return (
    <>
      <div
        className={'plane' + (draw.drawing ? ' annotating' : '')}
        {...draw.handlers}
        style={
          threeD
            ? ({ transform, '--rise': Math.tan((tilt * Math.PI) / 180) } as React.CSSProperties)
            : undefined
        }
      >
        {children}
      </div>
      {threeD && <Scene position={position} cols={cols} rows={rows} tilt={tilt} scale={scale} />}
      <Annotations arrows={draw.visible} width={cols} height={rows} flipped={flipped} transform={transform} />
    </>
  )
}
