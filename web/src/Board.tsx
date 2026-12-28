import { Button } from './components/ui/button'
import { Chess, type Color, type Move, type Square, type PieceSymbol } from 'chess.js'
import { useEffect, useMemo, useState, useRef, type ReactNode, type PointerEvent } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FlipVertical2,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  X,
} from 'lucide-react'
import { useApp } from './store'
import { usePieceDrag } from './drag'
import { Piece, names } from './Piece'
import { BoardPlane } from './BoardPlane'
import { useDrawing } from './Drawing'
import { side } from './chess'
import { EvalBar, type Evaluation } from './EvalBar'

let audio: AudioContext | undefined
export function clickSound() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
    const osc = audio.createOscillator(),
      gain = audio.createGain()
    osc.connect(gain).connect(audio.destination)
    const t = audio.currentTime
    osc.frequency.setValueAtTime(540, t)
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.075)
    gain.gain.setValueAtTime(0.16, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09)
    osc.start()
    osc.stop(t + 0.1)
  } catch {
    /* Sound is optional. */
  }
}

export function IconButton({
  label,
  children,
  onClick,
  active,
}: {
  label: string
  children: ReactNode
  onClick?(): void
  active?: boolean
}) {
  return (
    <Button
      className={'icon ' + (active ? 'on' : '')}
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={!onClick}
    >
      {children}
    </Button>
  )
}

type Props = {
  fen: string
  player: Color
  last?: string
  hint?: string
  marks?: string[]
  mark?: (sq: string) => void
  clearMarks?: () => void
  onMove?: (move: Move) => void
  back?: () => void
  next?: () => void
  first?: () => void
  end?: () => void
  children: ReactNode
  paused?: boolean
  resume?: () => void
  under?: ReactNode
  // Shows the evaluation bar. null means the engine has not answered yet.
  evaluation?: Evaluation | null
}
export function Board({
  fen,
  player,
  last = '',
  hint = '',
  marks = [],
  mark,
  clearMarks,
  onMove,
  back,
  next,
  first,
  end,
  children,
  paused,
  resume,
  under,
  evaluation,
}: Props) {
  const { settings, configure } = useApp()
  const draw = useDrawing(fen, mark, clearMarks)
  const board = useMemo(() => new Chess(fen), [fen])
  const [flipped, flip] = useState(false)
  const [large, expand] = useState(false)
  const [source, select] = useState<Square>()
  const [promote, promotion] = useState<Move[]>()
  const [error, warn] = useState('')
  const pressed = useRef<Square | undefined>(undefined)
  const { begin, handlers, ghost, lifted, over } = usePieceDrag((from, to) => {
    if (!to) return
    const start = from as Square
    choose(to as Square, to !== start && board.get(start)?.color === board.turn() ? start : pressed.current)
  })
  const white = (player === 'w') !== flipped
  const cells = board.board().flat()
  if (!white) cells.reverse()
  const legal = source && onMove ? board.moves({ square: source, verbose: true }) : []
  function clear() {
    select(undefined)
    promotion(undefined)
    warn('')
  }
  function submit(move: Move) {
    clear()
    if (settings.sound) clickSound()
    onMove?.(move)
  }
  function choose(sq: Square, from: Square | undefined) {
    if (!onMove || paused) return
    warn('')
    if (from === sq) {
      select(undefined)
      return
    }
    if (from) {
      const moves = board.moves({ square: from, verbose: true }).filter((m) => m.to === sq)
      if (moves.length > 1) {
        promotion(moves)
        return
      }
      if (moves[0]) {
        submit(moves[0])
        return
      }
    }
    if (board.get(sq)?.color === board.turn()) select(sq)
    else {
      select(undefined)
      warn(from ? 'Illegal move. Try again.' : 'Select a ' + side(board.turn()).toLowerCase() + ' piece.')
    }
  }
  function down(e: PointerEvent<HTMLButtonElement>, sq: Square) {
    if (!onMove || e.button !== 0 || paused) return
    pressed.current = source
    const mine = board.get(sq)?.color === board.turn()
    begin(e, sq, mine)
    if (mine) select(sq)
  }
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector('dialog[open],.mast .flyout') ||
        (e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')
      )
        return
      switch (e.key) {
        case 'Escape':
          expand(false)
          select(undefined)
          promotion(undefined)
          warn('')
          return
        case 'f':
          flip((v) => !v)
          break
        case 'ArrowLeft':
          if (!back) return
          back()
          break
        case 'ArrowRight':
          if (!next) return
          next()
          break
        default:
          return
      }
      e.preventDefault()
      select(undefined)
      promotion(undefined)
      warn('')
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [back, next])
  const held = source && board.get(source)
  return (
    <div className={'workspace ' + (large ? 'large' : '')}>
      <section className={evaluation === undefined ? 'playarea' : 'playarea scored'} aria-label="Chessboard">
        {evaluation !== undefined && <EvalBar value={evaluation} white={white} />}
        <div
          className={'board ' + settings.palette + (onMove ? ' interactive' : '')}
          {...handlers}
        >
          <BoardPlane cells={cells} draw={draw} flipped={!white}>
            {cells.map((piece, i) => {
              const row = Math.floor(i / 8),
                col = i % 8
              const file = 'abcdefgh'[white ? col : 7 - col],
                rank = white ? 8 - row : row + 1
              const sq = (file + rank) as Square
              const target = legal.some((m) => m.to === sq)
              const checked = piece?.type === 'k' && piece.color === board.turn() && board.isCheck()
              const classes = [
                'sq',
                (row + col) % 2 ? 'dark' : 'light',
                last.includes(sq) ? 'last' : '',
                sq === source ? 'selected' : '',
                sq === lifted ? 'lifted' : '',
                sq === over ? 'drop-over' : '',
                checked ? 'checked' : '',
                hint.includes(sq) ? 'hinted' : '',
                marks.includes(sq) ? 'marked' : '',
              ].join(' ')
              return (
                <button
                  key={sq}
                  className={classes}
                  data-square={sq}
                  onPointerDown={(e) => down(e, sq)}
                  onClick={(e) => {
                    if (e.detail === 0) choose(sq, source)
                  }}
                  aria-label={
                    sq +
                    (piece ? ' ' + side(piece.color) + ' ' + names[piece.type] : ' empty') +
                    (target ? ' legal destination' : '')
                  }
                  aria-pressed={sq === source}
                >
                  {settings.coordinates && col === 0 && <span className="rank">{rank}</span>}
                  {settings.coordinates && row === 7 && <span className="file">{file}</span>}
                  {piece && <Piece style={settings.pieces} {...piece} />}
                  {settings.dots && target && <i className={piece ? 'capture' : 'dot'} />}
                </button>
              )
            })}
          </BoardPlane>
          <div className="ghost" ref={ghost}>
            {held && <Piece style={settings.pieces} {...held} />}
          </div>
          {promote && (
            <div className="overlay">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((type) => (
                <Button
                  key={type}
                  aria-label={'Promote to ' + names[type]}
                  onClick={() => submit(promote.find((m) => m.promotion === type)!)}
                >
                  <Piece style={settings.pieces} type={type} color={board.turn()} />
                </Button>
              ))}
              <IconButton label="Cancel promotion" onClick={clear}>
                <X />
              </IconButton>
            </div>
          )}
          {paused && (
            <div className="overlay pause">
              <Button variant="default" onClick={resume}>
                Resume session
              </Button>
            </div>
          )}
          {error && (
            <Button className="board-error" onClick={clear}>
              {error} <X size={14} />
            </Button>
          )}
        </div>
        <div className="controls">
          <IconButton
            label="Flip board"
            onClick={() => {
              clear()
              flip(!flipped)
            }}
          >
            <FlipVertical2 />
          </IconButton>
          <IconButton
            label={settings.sound ? 'Mute sound' : 'Enable sound'}
            onClick={() => {
              configure({ sound: !settings.sound })
              if (!settings.sound) clickSound()
            }}
          >
            {settings.sound ? <Volume2 /> : <VolumeX />}
          </IconButton>
          <span className="transport">
            <IconButton
              label="First position"
              onClick={
                first &&
                (() => {
                  clear()
                  first()
                })
              }
            >
              <ChevronsLeft />
            </IconButton>
            <IconButton
              label="Previous move"
              onClick={
                back &&
                (() => {
                  clear()
                  back()
                })
              }
            >
              <ChevronLeft />
            </IconButton>
            <IconButton
              label="Next move"
              onClick={
                next &&
                (() => {
                  clear()
                  next()
                })
              }
            >
              <ChevronRight />
            </IconButton>
            <IconButton
              label="Last position"
              onClick={
                end &&
                (() => {
                  clear()
                  end()
                })
              }
            >
              <ChevronsRight />
            </IconButton>
          </span>
          {draw.tools}
          <IconButton label={large ? 'Restore board' : 'Enlarge board'} onClick={() => expand(!large)}>
            {large ? <Minimize /> : <Maximize />}
          </IconButton>
        </div>
        {settings.descriptions && (
          <p className="description">
            {side(board.turn())} to move.{' '}
            {cells
              .map((p) => p && side(p.color) + ' ' + names[p.type] + ' on ' + p.square)
              .filter(Boolean)
              .join(', ')}
          </p>
        )}
        {under}
      </section>
      <aside className="panel">{children}</aside>
    </div>
  )
}
