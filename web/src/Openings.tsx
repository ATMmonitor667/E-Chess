import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_POSITION, type Move } from 'chess.js'
import {
  ArrowLeftRight,
  BookOpen,
  CalendarClock,
  Check,
  CircleAlert,
  CircleCheck,
  Compass,
  Cpu,
  Download,
  Eye,
  GraduationCap,
  Keyboard,
  Lightbulb,
  PencilLine,
  Play,
  RotateCcw,
  SkipForward,
  Target,
  Undo2,
} from 'lucide-react'
import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Board } from './Board'
import { names } from './Piece'
import { exportStudy, key, parseMove, play, side, turn, type Attempt } from './chess'
import { analyze } from './engine'
import { nameOf } from './openingNames'
import {
  entries,
  nextLine,
  openings,
  repertoireMoves,
  schedule,
  swapsOrder,
  transpositions,
  when,
  type Line,
  type Mistake,
} from './repertoire'
import { useApp } from './store'

type Mode = 'learn' | 'drill' | 'explore'
const families = [...new Set(openings.map((l) => l.family))]
const numbered = (moves: string[], from = 0) =>
  moves
    .map((m, i) => {
      const ply = from + i
      return (ply % 2 ? (i ? '' : Math.floor(ply / 2) + 1 + '…') : ply / 2 + 1 + '.') + m
    })
    .join(' ')

export function Openings() {
  const { attempts } = useApp()
  const [line, choose] = useState(() => nextLine(attempts))
  const [mode, setMode] = useState<Mode>(() => (schedule(attempts, line.id).seen ? 'drill' : 'learn'))
  const [visit, reset] = useState(0)
  function open(next: Line, how: Mode = mode) {
    choose(next)
    setMode(how)
    reset((v) => v + 1)
  }
  const tabs = (
    <div className="switch" role="group" aria-label="Opening study mode">
      {(
        [
          ['learn', 'Learn', <GraduationCap key="l" />],
          ['drill', 'Drill', <Target key="d" />],
          ['explore', 'Explore', <Compass key="e" />],
        ] as const
      ).map(([id, text, icon]) => (
        <Button
          key={id}
          className={mode === id ? 'active' : ''}
          aria-pressed={mode === id}
          onClick={() => open(line, id)}
        >
          {icon}
          {text}
        </Button>
      ))}
    </div>
  )
  if (mode === 'explore')
    return (
      <Explore key={visit} open={open}>
        <section className="card stack compact">{tabs}</section>
      </Explore>
    )
  const plans = openings.map((l) => ({ l, s: schedule(attempts, l.id) }))
  const due = plans.filter(({ s }) => s.seen && s.due <= Date.now()).length
  const fresh = plans.filter(({ s }) => !s.seen).length
  const header = (
    <section className="card stack compact">
      {tabs}
      <select
        value={line.id}
        aria-label="Choose a line"
        onChange={(e) => open(openings.find((l) => l.id === e.target.value)!)}
      >
        {families.map((family) => (
          <optgroup key={family} label={family}>
            {plans
              .filter(({ l }) => l.family === family)
              .map(({ l, s }) => (
                <option key={l.id} value={l.id}>
                  {l.title} · {s.seen ? when(s.due) : 'new'}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <span className="meta review-state">
        <CalendarClock />
        {due} due for review · {fresh} new
      </span>
    </section>
  )
  if (mode === 'learn')
    return <Learn key={visit} line={line} header={header} drill={() => open(line, 'drill')} />
  return (
    <OpeningDrill
      key={visit}
      line={line}
      header={header}
      footer={<Extras line={line} />}
      next={() => open(nextLine(attempts, line.id), 'drill')}
      skip={() => open(openings[(openings.indexOf(line) + 1) % openings.length], 'drill')}
      learn={() => open(line, 'learn')}
      again={() => open(line, 'drill')}
    />
  )
}

// The name follows the position, so a transposition is recognized as soon as it happens.
function OpeningName({ moves, line }: { moves: string[]; line?: Line }) {
  const name = nameOf(moves)
  const fen = play(DEFAULT_POSITION, moves).fen()
  const others = transpositions(fen, moves).filter((e) => e.line.id !== line?.id)
  return (
    <div className="opening-name">
      <div>
        {name && <Badge variant="secondary">{name.eco}</Badge>}
        <strong>{name?.name ?? (moves.length ? 'No opening name yet' : 'Starting position')}</strong>
      </div>
      {others.length > 0 && (
        <p className="transposition">
          <ArrowLeftRight />
          <span>
            Same position as {others[0].line.title}, there reached by {numbered(others[0].path.split(' '))}
          </span>
        </p>
      )}
    </div>
  )
}

function Extras({ line }: { line: Line }) {
  const { notes, save, spar } = useApp()
  const [editing, edit] = useState(false)
  const id = key(line.fen)
  return (
    <section className="card stack compact">
      <div className="row between">
        <Button className="plain" onClick={() => edit(!editing)}>
          <PencilLine />
          Plan notes
        </Button>
        <a
          className="plain"
          download={line.id + '.pgn'}
          href={'data:application/x-chess-pgn;charset=utf-8,' + encodeURIComponent(exportStudy(line))}
        >
          <Download />
          Study PGN
        </a>
      </div>
      {editing && (
        <textarea
          aria-label="Plan notes"
          value={notes[id] ?? ''}
          placeholder="Write a plan for this position…"
          onChange={(e) => save({ notes: { ...notes, [id]: e.target.value } })}
        />
      )}
      <Button variant="secondary" onClick={() => spar(play(line.fen, line.line).fen(), line.color)}>
        <Cpu />
        Play the middlegame
      </Button>
      <Button className="plain" onClick={() => spar(line.fen, line.color)}>
        <Cpu />
        Explore a deviation
      </Button>
    </section>
  )
}

function Plans({ line }: { line: Line }) {
  return (
    <dl className="plans">
      <dt>Your plan</dt>
      <dd>{line.plan}</dd>
      <dt>{side(line.color === 'w' ? 'b' : 'w')}’s plan</dt>
      <dd>{line.rival}</dd>
      <dt>Watch for</dt>
      <dd>{line.watch}</dd>
    </dl>
  )
}

// Steps through the moves that punish a mistake, from the position before it.
function Refutation({
  line,
  mistake,
  header,
  close,
}: {
  line: Line
  mistake: Mistake
  header: ReactNode
  close: () => void
}) {
  const [index, seek] = useState(1)
  const before = line.line.slice(0, mistake.at)
  const seq = [mistake.move, ...mistake.line]
  const board = play(line.fen, [...before, ...seq.slice(0, index)])
  const ply = line.setup.length + mistake.at
  return (
    <Board
      fen={board.fen()}
      player={line.color}
      last={board.history({ verbose: true }).at(-1)?.lan ?? line.last}
      first={index ? () => seek(0) : undefined}
      back={index ? () => seek(index - 1) : undefined}
      next={index < seq.length ? () => seek(index + 1) : undefined}
      end={index < seq.length ? () => seek(seq.length) : undefined}
    >
      {header}
      <section className="card stack">
        <Badge className="tag">
          <CircleAlert size={17} />
          Why not {numbered([mistake.move], ply)}?
        </Badge>
        <p>{mistake.why}</p>
        <div className="moves">
          {seq.map((m, i) => (
            <Button key={i} className={index === i + 1 ? 'active' : ''} onClick={() => seek(i + 1)}>
              {m}
            </Button>
          ))}
        </div>
        <Button variant="default" onClick={close}>
          <Undo2 />
          Back to the line
        </Button>
      </section>
    </Board>
  )
}

function Learn({ line, header, drill }: { line: Line; header: ReactNode; drill: () => void }) {
  const [index, seek] = useState(0)
  const [error, warn] = useState('')
  const [shown, show] = useState<Mistake>()
  const played = line.line.slice(0, index)
  const board = play(line.fen, played)
  const done = index === line.line.length
  const traps = line.mistakes.filter((m) => m.at === index - 1)
  function go(i: number) {
    seek(i)
    warn('')
  }
  function tried(move: Move) {
    if (move.san === line.line[index]) return go(index + 1)
    const known = line.mistakes.find((m) => m.at === index && m.move === move.san)
    if (known) return show(known)
    warn(move.san + ' is not part of this line. Continue with ' + line.line[index] + '.')
  }
  if (shown) return <Refutation line={line} mistake={shown} header={header} close={() => show(undefined)} />
  return (
    <Board
      fen={board.fen()}
      player={line.color}
      last={board.history({ verbose: true }).at(-1)?.lan ?? line.last}
      onMove={done ? undefined : tried}
      first={index ? () => go(0) : undefined}
      back={index ? () => go(index - 1) : undefined}
      next={done ? undefined : () => go(index + 1)}
      end={done ? undefined : () => go(line.line.length)}
    >
      {header}
      <section className="card stack lesson">
        <OpeningName moves={[...line.setup, ...played]} line={line} />
        <div aria-live="polite" className="stack explanation">
          {index ? (
            <>
              <h2>
                <i className={'turn-disc ' + (turn(board.fen()) === 'w' ? 'b' : 'w')} />
                {numbered([line.line[index - 1]], line.setup.length + index - 1)}
              </h2>
              <p>{line.notes[index - 1]}</p>
            </>
          ) : (
            <>
              <h2>{line.title}</h2>
              <p>{line.intro}</p>
              <p className="meta">{numbered(line.setup)}</p>
            </>
          )}
          {error && <div className="tip">{error}</div>}
        </div>
        {traps.map((m) => (
          <Button key={m.move} className="link" onClick={() => show(m)}>
            <CircleAlert />
            Why not {m.move}?
          </Button>
        ))}
        <Button variant="default" onClick={() => (done ? drill() : go(index + 1))}>
          {done ? <Target /> : <Play />}
          {done ? 'Drill this line' : index ? 'Next move' : 'Start the lesson'}
        </Button>
        <div className="moves">
          {line.line.map((m, i) => (
            <Button key={i} className={index === i + 1 ? 'active' : ''} onClick={() => go(i + 1)}>
              {m}
            </Button>
          ))}
        </div>
        {done && <Plans line={line} />}
      </section>
      <Extras line={line} />
    </Board>
  )
}

type Feedback = { tone: 'good' | 'info' | 'bad'; text: string; mistake?: Mistake }
export function OpeningDrill({
  line,
  header,
  footer,
  next,
  nextLabel,
  skip,
  learn,
  again,
  daily,
}: {
  line: Line
  header?: ReactNode
  footer?: ReactNode
  next: () => void
  nextLabel?: string
  skip: () => void
  learn?: () => void
  again: () => void
  daily?: boolean
}) {
  const { attempts, save, notes } = useApp()
  const [ply, advance] = useState(0)
  const [missed, miss] = useState<number[]>([])
  const [hints, setHints] = useState(0)
  const [used, setUsed] = useState(0)
  const [feedback, tell] = useState<Feedback>()
  const [wrong, show] = useState<Move>()
  const [trap, study] = useState<Mistake>()
  const [input, write] = useState('')
  const [index, seek] = useState<number>()
  const check = useRef<AbortController | null>(null)
  const board = play(line.fen, line.line.slice(0, ply))
  const done = ply === line.line.length
  const yours = !done && board.turn() === line.color
  const expected = done ? undefined : play(line.fen, line.line).history({ verbose: true })[ply]

  // The opponent answers after a short pause, so each move can be followed on the board.
  useEffect(() => {
    if (done || yours) return
    const id = setTimeout(() => advance(ply + 1), 550)
    return () => clearTimeout(id)
  }, [ply, done, yours])
  // A wrong move stays visible for a moment and is then taken back.
  useEffect(() => {
    if (!wrong) return
    const id = setTimeout(() => show(undefined), 900)
    return () => clearTimeout(id)
  }, [wrong])
  useEffect(() => () => check.current?.abort(), [])

  function finish(plies: number[]) {
    const attempt: Attempt = {
      id: line.id,
      at: Date.now(),
      kind: 'Opening',
      correct: !plies.length,
      hints: used,
      depth: plies.length ? Math.min(...plies) : line.line.length,
      input: line.line.join(' '),
      missed: plies,
      daily,
    }
    save({ attempts: [...attempts, attempt] })
  }
  function fail() {
    const plies = missed.includes(ply) ? missed : [...missed, ply]
    miss(plies)
    return plies
  }
  function judge(move: Move) {
    if (!yours || wrong || !expected) return
    check.current?.abort()
    write('')
    if (move.san === expected.san) {
      tell({ tone: 'good', text: line.notes[ply] })
      setHints(0)
      advance(ply + 1)
      if (ply + 1 === line.line.length) finish(missed)
      return
    }
    show(move)
    const other = repertoireMoves(board.fen()).find((r) => r.move === move.san)
    if (other)
      return tell({
        tone: 'info',
        text:
          move.san +
          ' is your move in ' +
          other.lines[0].title +
          '. Here, find the one for ' +
          line.title +
          '.',
      })
    if (swapsOrder(line, ply, move.san))
      return tell({
        tone: 'info',
        text: move.san + ' belongs to this line and can transpose, but another move comes first.',
      })
    fail()
    const mistake = line.mistakes.find((m) => m.at === ply && m.move === move.san)
    if (mistake) return tell({ tone: 'bad', text: mistake.why, mistake })
    tell({ tone: 'bad', text: move.san + ' is not your repertoire move. Checking what it does…' })
    void compare(move)
  }
  // For moves without a written explanation, Stockfish shows the best reply and the cost.
  async function compare(move: Move) {
    const request = new AbortController()
    check.current = request
    const before = line.line.slice(0, ply)
    try {
      const [book, tried] = await Promise.all([
        analyze(line.fen, [...before, expected!.san], line.color, request.signal),
        analyze(line.fen, [...before, move.san], line.color, request.signal),
      ])
      if (request.signal.aborted) return
      const loss = book.cp - tried.cp
      const reply = tried.line.slice(0, 3).join(' ')
      tell({
        tone: 'bad',
        text:
          loss < 45
            ? move.san + ' is playable, but it is not the move you are learning here. Try again.'
            : move.san +
              (loss < 120 ? ' gives up some of your position.' : ' is a serious mistake.') +
              (reply ? ' Stockfish answers ' + reply + '.' : ''),
      })
    } catch {
      if (!request.signal.aborted)
        tell({ tone: 'bad', text: move.san + ' is not your repertoire move. Try again.' })
    }
  }
  function hint() {
    fail()
    setUsed(used + 1)
    setHints(Math.min(2, hints + 1))
  }

  if (trap) return <Refutation line={line} mistake={trap} header={header} close={() => study(undefined)} />
  const at = done ? (index ?? ply) : ply
  const shown = play(line.fen, [...line.line.slice(0, at), ...(wrong ? [wrong.san] : [])])
  const total = line.line.filter((_, i) => i % 2 === 0).length
  const s = schedule(attempts, line.id)
  return (
    <Board
      fen={shown.fen()}
      player={line.color}
      last={shown.history({ verbose: true }).at(-1)?.lan ?? line.last}
      hint={hints && expected && yours && !wrong ? (hints > 1 ? expected.lan : expected.from) : ''}
      onMove={yours && !wrong ? judge : undefined}
      first={done && at ? () => seek(0) : undefined}
      back={done && at ? () => seek(at - 1) : undefined}
      next={done && at < ply ? () => seek(at + 1) : undefined}
      end={done && at < ply ? () => seek(ply) : undefined}
    >
      {header}
      <section className="card stack lesson">
        {daily && (
          <Badge className="tag">
            <BookOpen size={17} />
            Opening recall
          </Badge>
        )}
        <OpeningName moves={[...line.setup, ...line.line.slice(0, at)]} line={line} />
        {done ? (
          <div className="stack" aria-live="polite">
            <h2 className={'verdict ' + (missed.length ? 'partial' : 'positive')}>
              {missed.length ? <Check /> : <CircleCheck />}
              {missed.length ? 'Line finished' : 'Clean recall!'}
            </h2>
            <p>
              You found {total - missed.length} of {total} moves without help.{' '}
              {s.seen > 0 && 'This line comes back ' + when(s.due) + '.'}
            </p>
            <div className="moves">
              {line.line.map((m, i) => (
                <Button
                  key={i}
                  className={(at === i + 1 ? 'active ' : '') + (missed.includes(i) ? 'slip' : '')}
                  title={missed.includes(i) ? 'Missed this time' : undefined}
                  onClick={() => seek(i + 1)}
                >
                  {m}
                </Button>
              ))}
            </div>
            {at > 0 && <p>{line.notes[at - 1]}</p>}
            <Button variant="default" onClick={next}>
              {nextLabel ?? 'Next line'}
            </Button>
            <div className="row between">
              <Button className="plain" onClick={again}>
                <RotateCcw />
                Repeat
              </Button>
              {learn && (
                <Button className="plain" onClick={learn}>
                  <GraduationCap />
                  Study the line
                </Button>
              )}
            </div>
            <Plans line={line} />
            {notes[key(line.fen)] && <p>Your notes · {notes[key(line.fen)]}</p>}
          </div>
        ) : (
          <>
            <div className="explanation stack">
              <h2>
                <i className={'turn-disc ' + board.turn()} />
                {yours ? 'Your move' : side(board.turn()) + ' replies…'}
              </h2>
              {!ply && !feedback && <p>{line.intro}</p>}
              {ply > 0 && yours && !feedback && <p>{line.notes[ply - 1]}</p>}
              <div aria-live="polite">
                {feedback && (
                  <p className={'judgment ' + feedback.tone}>
                    {feedback.tone === 'good' ? (
                      <CircleCheck />
                    ) : feedback.tone === 'info' ? (
                      <ArrowLeftRight />
                    ) : (
                      <CircleAlert />
                    )}
                    <span>{feedback.text}</span>
                  </p>
                )}
              </div>
              {feedback?.mistake && (
                <Button className="link" onClick={() => study(feedback.mistake)}>
                  <Eye />
                  See it on the board
                </Button>
              )}
              {feedback?.tone === 'good' && yours && ply > 0 && (
                <p className="meta">
                  {numbered([line.line[ply - 1]], line.setup.length + ply - 1)} · {line.notes[ply - 1]}
                </p>
              )}
            </div>
            <form
              className="movebox"
              onSubmit={(e) => {
                e.preventDefault()
                const move = parseMove(board.fen(), input)
                if (move) judge(move)
                else if (input.trim()) tell({ tone: 'info', text: 'Type a legal move such as Nf3.' })
              }}
            >
              <Keyboard size={20} />
              <Input
                aria-label="Type a move and press Enter"
                autoComplete="off"
                placeholder="Or type a move and press Enter"
                value={input}
                disabled={!yours}
                onChange={(e) => write(e.target.value)}
              />
            </form>
            {hints > 0 && expected && yours && (
              <div className="tip">
                <Lightbulb size={16} />{' '}
                {hints === 1
                  ? 'Look at the ' + names[expected.piece] + ' on ' + expected.from + '.'
                  : 'Play ' + expected.san + '.'}
              </div>
            )}
            <div className="actions">
              <Button type="button" disabled={!yours || hints === 2} onClick={hint}>
                {hints ? <Eye /> : <Lightbulb />}
                {hints ? 'Show move' : 'Hint'}
              </Button>
              <Button type="button" onClick={skip}>
                <SkipForward />
                Skip
              </Button>
            </div>
          </>
        )}
      </section>
      {footer}
    </Board>
  )
}

// A free board that names any position and says what your repertoire plays there.
function Explore({ children, open }: { children: ReactNode; open: (line: Line, mode: Mode) => void }) {
  const [moves, set] = useState<string[]>([])
  const [index, seek] = useState(0)
  const [flipped, flip] = useState(false)
  const path = moves.slice(0, index)
  const board = play(DEFAULT_POSITION, path)
  const known = entries(board.fen())
  const answers = repertoireMoves(board.fen())
  const replies = [
    ...new Set(known.map(({ line, ply }) => [...line.setup, ...line.line][ply + line.setup.length])),
  ].filter(Boolean)
  const lines = [...new Set(known.map((e) => e.line))]
  function add(move: string) {
    set([...path, move])
    seek(index + 1)
  }
  return (
    <Board
      fen={board.fen()}
      player={flipped ? 'b' : 'w'}
      last={board.history({ verbose: true }).at(-1)?.lan}
      onMove={(m) => add(m.san)}
      first={index ? () => seek(0) : undefined}
      back={index ? () => seek(index - 1) : undefined}
      next={index < moves.length ? () => seek(index + 1) : undefined}
      end={index < moves.length ? () => seek(moves.length) : undefined}
    >
      {children}
      <section className="card stack lesson">
        <OpeningName moves={path} />
        <p>{path.length ? numbered(path) : 'Play moves for both sides in any order.'}</p>
        {answers.map(({ move, lines }) => (
          <Button key={move} variant="secondary" onClick={() => add(move)}>
            <BookOpen />
            Your move: {move} · {lines.length > 1 ? lines.length + ' lines' : lines[0].title}
          </Button>
        ))}
        {!answers.length && replies.length > 0 && (
          <>
            <p className="meta">{side(board.turn())} moves you have prepared for</p>
            <div className="moves">
              {replies.map((m) => (
                <Button key={m} onClick={() => add(m)}>
                  {m}
                </Button>
              ))}
            </div>
          </>
        )}
        {!known.length && <p>This position is outside your repertoire. Step back to return to it.</p>}
        {path.length > 1 && lines.length > 0 && lines.length <= 4 && (
          <div className="stack">
            {lines.map((l) => (
              <Button key={l.id} className="link" onClick={() => open(l, 'learn')}>
                <GraduationCap />
                Study {l.title}
              </Button>
            ))}
          </div>
        )}
        <div className="row between">
          <Button
            className="plain"
            disabled={!moves.length}
            onClick={() => {
              set([])
              seek(0)
            }}
          >
            <RotateCcw />
            Clear
          </Button>
          <Button className="plain" onClick={() => flip(!flipped)}>
            View as {flipped ? 'White' : 'Black'}
          </Button>
        </div>
      </section>
    </Board>
  )
}
