import { Input } from './components/ui/input'
import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Target,
  Cpu,
  Crown,
  ExternalLink,
  Eye,
  Flag,
  History,
  Keyboard,
  Landmark,
  Lightbulb,
  Pause,
  Play,
  Puzzle,
  RotateCcw,
  SkipForward,
  Timer,
  Undo2,
} from 'lucide-react'
import { type Move } from 'chess.js'
import {
  followUp,
  label,
  matchLine,
  motifOf,
  parseMove,
  play,
  ratingOf,
  side,
  turn,
  words,
  type Attempt,
  type Drill,
} from './chess'
import { Board, IconButton } from './Board'
import { useApp } from './store'
import { usePuzzles } from './library'
import { analyze, evaluate, score, type Analysis } from './engine'
import { Emblem } from './Artwork'
import { names } from './Piece'

type Result = {
  attempt: Attempt
  line: string[]
  feedback: string
  actual?: Analysis
  best?: Analysis
  error?: boolean
}
type Props = {
  drill: Drill
  calculation?: boolean
  header?: ReactNode
  footer?: ReactNode
  daily?: boolean
  next: () => void
  skip?: () => void
  retry: () => void
  nextLabel?: string
}
const icons = { Opening: BookOpen, History: Landmark, Endgame: Crown, Tactics: Puzzle, Rematch: History }
const kinds = {
  Opening: 'Opening recall',
  History: 'Guess the move',
  Endgame: 'Endgame',
  Tactics: 'Tactical puzzle',
  Rematch: 'Rematch',
}

export function Exercise({
  drill: d,
  calculation = false,
  header,
  footer,
  daily,
  next,
  skip,
  retry,
  nextLabel,
}: Props) {
  const { attempts, save, spar, go } = useApp()
  const Icon = icons[d.kind]
  const isGame = d.kind === 'Rematch'
  const planning = calculation || isGame
  const [input, setInput] = useState('')
  const [moves, setMoves] = useState<string[]>([])
  const [candidate, setCandidate] = useState('')
  const [prediction, setPrediction] = useState('')
  const [note, setNote] = useState('')
  const [marks, setMarks] = useState<string[]>([])
  const [hidden, hide] = useState(false)
  const [hints, setHints] = useState(0)
  const [error, warn] = useState('')
  const [paused, pause] = useState(false)
  const [seconds, tick] = useState(0)
  const [busy, wait] = useState(false)
  const [result, finish] = useState<Result>()
  const [index, seek] = useState(0)
  const [replay, show] = useState<string[]>([])
  const [redo, setRedo] = useState<string[]>([])
  const controller = useRef<AbortController | null>(null)
  const player = turn(d.fen)
  const expected = play(d.fen, d.line).history({ verbose: true })
  const position = play(d.fen, moves)
  const staged = parseMove(position.fen(), input)
  const preview = result ? replay.slice(0, index) : hidden ? [] : [...moves, ...(staged ? [staged.san] : [])]
  const displayed = play(d.fen, preview)
  const last = displayed.history({ verbose: true }).at(-1)?.lan ?? d.last
  const limit = isGame ? 2 : d.line.length
  const step = expected[moves.length]
  const hint = !result && !planning && hints && step ? (hints > 1 ? step.lan : step.from) : ''
  const tried = attempts.map((a) => a.id)
  const theme = motifOf(d)
  usePuzzles(0, theme ?? '', tried, !!theme)
  const follow = result && followUp(d, tried)
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (result || paused || busy) return
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [result, paused, busy])
  function stage(move: Move) {
    setInput(move.san)
    warn('')
    setRedo([])
    void submit(false, move.san)
  }
  function undo() {
    if (input) {
      setInput('')
      setRedo([input, ...redo])
    } else if (moves.length && planning) {
      setRedo([moves.at(-1)!, ...redo])
      setMoves(moves.slice(0, -1))
    }
    warn('')
  }
  function record(r: Result, chosen: string[]) {
    const a = r.attempt
    save({
      attempts: [...attempts, a],
    })
    finish(r)
    const seq = r.actual ? [...chosen.slice(0, a.depth + 1), ...r.actual.line] : r.line
    show(seq)
    seek(Math.min(seq.length, r.actual ? a.depth + 2 : 1))
    wait(false)
  }

  // Moves are judged as soon as they are played. Calculation also needs an evaluation of the final position.
  async function submit(giveUp = false, san = staged?.san, verdict = prediction) {
    if (busy || result) return
    if (!giveUp && !san) return warn('Choose a legal move on the board or enter SAN such as Nf3.')
    const chosen = giveUp ? moves : [...moves, san!]
    const after = play(d.fen, chosen)
    if (planning && !giveUp && chosen.length < limit && !after.isGameOver()) {
      setMoves(chosen)
      setInput('')
      warn('')
      return
    }
    if (calculation && !giveUp) {
      if (!verdict) return
      const other = parseMove(d.fen, candidate)
      if (!other || other.san === chosen[0])
        return warn('Enter a different legal candidate from the starting position.')
    }
    const known = expected.map((m) => m.san)
    const match = matchLine(d.fen, known, chosen)
    if (!planning && !giveUp && d.kind === 'Tactics' && match.depth === chosen.length && !match.full) {
      setMoves([...chosen, known[chosen.length]])
      setInput('')
      setRedo([])
      warn('')
      return
    }
    const attempt: Attempt = {
      id: d.id,
      kind: d.kind,
      at: Date.now(),
      correct: !giveUp && match.first,
      depth: match.depth,
      hints,
      input: chosen.join(' '),
      daily,
      candidates: candidate,
      note,
      marks,
    }
    if (d.kind === 'Tactics') attempt.line = !giveUp && match.full
    if (calculation && chosen.length > 1) attempt.reply = match.reply
    if (giveUp)
      return record(
        { attempt, line: known, feedback: 'Review the line, then try the position again.' },
        chosen,
      )
    if (d.kind === 'Endgame') {
      attempt.correct = match.first || !!d.alternatives?.includes(chosen[0]) || after.isCheckmate()
      return record(
        {
          attempt,
          line: attempt.correct ? chosen : known,
          feedback: attempt.correct ? 'Goal reached.' : 'That move misses the goal.',
        },
        chosen,
      )
    }
    if (d.kind === 'History') {
      const feedback = match.first ? 'You matched the game.' : 'The player chose a different move.'
      return record({ attempt, line: known, feedback }, chosen)
    }
    if (!isGame && !calculation && match.full)
      return record({ attempt, line: chosen, feedback: 'You found the full combination.' }, chosen)
    wait(true)
    warn('')
    const request = new AbortController()
    controller.current = request
    const check = (line: string[]) => analyze(d.fen, line, player, request.signal)
    try {
      const best = isGame ? await check([]) : undefined
      const line = best?.line ?? known
      const comparison = matchLine(d.fen, line, chosen)
      const depth = comparison.depth
      attempt.depth = depth
      attempt.correct = comparison.first
      if (chosen.length > 1 && planning) attempt.reply = comparison.reply
      let actual: Analysis | undefined
      let feedback = 'Your line matches the reference.'
      if (depth < chosen.length && !comparison.full) {
        const before = best && !depth ? best : await check(chosen.slice(0, depth))
        actual = await check(chosen.slice(0, depth + 1))
        const loss = (depth % 2 === 0 ? 1 : -1) * (before.cp - actual.cp)
        const accepted =
          loss < 45 ||
          (Math.abs(before.cp) > 50000 &&
            Math.abs(actual.cp) > 50000 &&
            Math.sign(before.cp) === Math.sign(actual.cp))
        const uncertain = loss < 100 && !accepted
        if (!depth) attempt.correct = accepted ? true : uncertain ? null : false
        if (depth === 1) attempt.reply = accepted
        if (isGame && !depth && chosen.length > 1) attempt.reply = actual.line[0] === chosen[1]
        if (accepted && depth === chosen.length - 1 && !isGame) attempt.line = true
        feedback =
          chosen[depth] +
          ' differs at ply ' +
          (depth + 1) +
          '. ' +
          (accepted
            ? 'The engine finds a comparable continuation.'
            : uncertain
              ? 'This line needs further review.'
              : 'Compare the reply with the reference line.')
      } else if (isGame) feedback = 'You anticipated the engine line.'
      if (calculation) attempt.judgment = verdict === evaluate(await check(chosen))
      if (!request.signal.aborted) record({ attempt, line, actual, best, feedback }, chosen)
    } catch {
      if (request.signal.aborted) return
      if (isGame) {
        wait(false)
        warn('Stockfish did not respond. Retry to grade this position.')
        return
      }
      if (!match.first) attempt.correct = null
      record(
        { attempt, line: known, error: true, feedback: 'Engine unavailable. A different line needs review.' },
        chosen,
      )
    }
  }

  const a = result?.attempt
  const successful = a?.correct && a.line !== false && a.reply !== false
  const heading =
    a?.correct === null
      ? 'Needs review'
      : successful
        ? 'Well played!'
        : a?.correct
          ? 'Right first move'
          : 'Review the position'
  const current = side(position.turn())
  const description = planning
    ? moves.length % 2
      ? 'Predict the strongest reply.'
      : moves.length
        ? 'Continue your calculated line.'
        : 'Choose your first move and predict the reply.'
    : moves.length
      ? 'Correct so far. Find the continuation.'
      : (d.prompt ?? 'Find the best move in this position.')
  const add = planning && moves.length + 1 < limit && !staged?.san.endsWith('#')
  const canUndo = !busy && !!(input || (planning && moves.length))
  function review(seq: string[], ply: number) {
    show(seq)
    seek(ply)
  }
  return (
    <Board
      fen={displayed.fen()}
      player={player}
      last={last}
      hint={hint}
      marks={marks}
      clearMarks={result || paused ? undefined : () => setMarks([])}
      mark={
        result || paused
          ? undefined
          : (sq) => setMarks((prev) => (prev.includes(sq) ? prev.filter((s) => s !== sq) : [...prev, sq]))
      }
      paused={paused}
      resume={() => pause(false)}
      onMove={busy || result || paused || staged ? undefined : stage}
      back={result ? (index ? () => seek(index - 1) : undefined) : canUndo ? undo : undefined}
      first={
        result
          ? index
            ? () => seek(0)
            : undefined
          : canUndo
            ? () => {
                setRedo([...moves, ...(input ? [input] : [])])
                if (planning) setMoves([])
                else setRedo(input ? [input] : [])
                setInput('')
              }
            : undefined
      }
      next={
        result
          ? index < replay.length
            ? () => seek(index + 1)
            : undefined
          : redo.length
            ? () => {
                setInput(redo[0])
                setRedo(redo.slice(1))
              }
            : undefined
      }
      end={result && index < replay.length ? () => seek(replay.length) : undefined}
    >
      {header}
      <section className="card task">
        <div className="row between">
          <Badge className="tag">
            {d.kind === 'Tactics' ? <Emblem name="tactics" /> : <Icon size={17} />}
            {calculation ? 'Calculate' : kinds[d.kind]}
          </Badge>
          <span className="timer">
            <Timer size={16} />
            {[Math.floor(seconds / 60), seconds % 60].map((t) => String(t).padStart(2, '0')).join(':')}
            {!result && (
              <IconButton label={paused ? 'Resume' : 'Pause'} onClick={() => pause(!paused)}>
                {paused ? <Play /> : <Pause />}
              </IconButton>
            )}
          </span>
        </div>
        {paused ? (
          <>
            <h2>Session paused</h2>
            <Button variant="default" onClick={() => pause(false)}>
              <Play />
              Resume
            </Button>
          </>
        ) : result && a ? (
          <div className="stack feedback" aria-live="polite">
            <h2
              className={
                'verdict ' +
                (successful ? 'positive' : a.correct === null ? 'pending' : a.correct ? 'partial' : 'missed')
              }
            >
              {successful ? (
                <CircleCheck />
              ) : a.correct === null ? (
                <CircleHelp />
              ) : a.correct ? (
                <Check />
              ) : (
                <CircleAlert />
              )}
              {heading}
            </h2>
            <p>{result.feedback}</p>
            {a.input && (
              <div className="mini">
                Your line <b>{a.input}</b>
              </div>
            )}
            {result.actual && (
              <div className="well">
                After {words(a.input)[a.depth]} · {score(result.actual)} for {side(player)}
                <Button
                  className="link"
                  onClick={() =>
                    review(
                      [...words(a.input).slice(0, a.depth + 1), ...result.actual!.line],
                      a.depth + 1 + Number(!!result.actual!.line.length),
                    )
                  }
                >
                  {result.actual.line.slice(0, 4).join(' ') || 'Game over'}
                </Button>
              </div>
            )}
            <div className="moves">
              <span>{isGame ? 'Stockfish' : d.kind === 'History' ? 'Played' : 'Reference'}</span>
              {result.line.map((m, i) => (
                <Button
                  key={i}
                  className={index === i + 1 && replay === result.line ? 'active' : ''}
                  onClick={() => review(result.line, i + 1)}
                >
                  {m}
                </Button>
              ))}
            </div>
            {isGame && (
              <p>
                In your game <b>{d.line.join(' ')}</b>
              </p>
            )}
            {a.reply !== undefined && (
              <p>
                Reply {a.reply ? 'predicted' : 'missed'} · {a.depth} matching plies
              </p>
            )}
            {a.judgment !== undefined && (
              <p>Evaluation {a.judgment ? 'matched' : 'differed from'} Stockfish.</p>
            )}
            {d.idea && <p>{d.idea}</p>}
            {d.origin === 'game' && !d.url && (
              <span className="meta">
                {'From a real game · ' + ratingOf(d) + ' · ' + words(d.theme!).map(label).join(', ')}
              </span>
            )}
            {d.url && (
              <a className="meta" href={d.url} target="_blank" rel="noreferrer">
                {d.source ??
                  (d.origin === 'game' ? 'Game on ' + new URL(d.url).host : 'Lichess #' + d.id) +
                    ' · ' +
                    ratingOf(d) +
                    ' · ' +
                    words(d.theme!).map(label).join(', ')}{' '}
                <ExternalLink size={14} />
              </a>
            )}
            <Button variant="default" onClick={next}>
              {nextLabel ?? 'Next exercise'}
            </Button>
            {follow && (
              <Button variant="secondary" onClick={() => go('tactics', follow)}>
                <Puzzle />
                Try a new position with this idea
              </Button>
            )}
            <div className="row between">
              <Button className="plain" onClick={retry}>
                <RotateCcw />
                Retry
              </Button>
              <Button
                className="plain"
                onClick={() => spar(displayed.fen(), player)}
                disabled={displayed.isGameOver()}
              >
                <Cpu />
                Play from here
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            <div className="question">
              <h2>
                <i className={'turn-disc ' + position.turn()} />
                {current} to move
              </h2>
              <p>{description}</p>
              {d.intro && <p>{d.intro}</p>}
              {d.kind === 'Tactics' && d.rating && (
                <span className="meta">
                  Puzzle rating {ratingOf(d)}
                  {d.origin === 'game' && ' (estimate)'}
                </span>
              )}
            </div>
            {planning && (
              <div className="stack detail">
                {calculation && (
                  <>
                    <label>
                      Other candidate
                      <Input
                        value={candidate}
                        onChange={(e) => setCandidate(e.target.value)}
                        placeholder="Alternative first move"
                      />
                    </label>
                    <label className="row">
                      <input type="checkbox" checked={hidden} onChange={(e) => hide(e.target.checked)} />
                      Visualize without moving pieces
                    </label>
                  </>
                )}
                <div className="mini">
                  Ply {moves.length + 1} of {limit} · Right-click to mark threats
                </div>
                {calculation && !add && (
                  <div className="stack compact-gap">
                    {staged
                      ? 'How does ' + side(player) + ' stand now?'
                      : 'Play the last move, then judge it.'}
                    <div className="moves" role="group" aria-label="Endpoint evaluation">
                      {['Winning', 'Better', 'Equal', 'Worse', 'Losing'].map((s) => (
                        <Button
                          key={s}
                          type="button"
                          disabled={!staged || busy}
                          className={prediction === s ? 'active' : ''}
                          onClick={() => {
                            setPrediction(s)
                            void submit(false, staged?.san, s)
                          }}
                        >
                          {s}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {moves.length > 0 && <div className="moves">{moves.join(' ')}</div>}
            {planning && (
              <Input
                className="note"
                placeholder="Reasoning (optional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
            <div className="movebox">
              <Keyboard size={20} />
              <Input
                aria-label="Type a move and press Enter"
                autoComplete="off"
                placeholder="Or type a move and press Enter"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  warn('')
                  setRedo([])
                }}
                disabled={busy}
              />
              {canUndo && (
                <IconButton label="Undo move" onClick={undo}>
                  <Undo2 />
                </IconButton>
              )}
            </div>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            {hint && (
              <div className="tip">
                <Lightbulb size={16} />{' '}
                {hints === 1
                  ? 'Look at the ' + names[step.piece] + ' on ' + step.from + '.'
                  : 'Try moving to ' + step.to + '.'}
              </div>
            )}
            {isGame && error && staged && !busy && (
              <Button variant="secondary" type="submit">
                <RotateCcw />
                Check again
              </Button>
            )}
            {busy && (
              <div className="tip" role="status">
                <Cpu size={16} />
                Checking your line…
              </div>
            )}
            <div className="actions">
              {!planning && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => (hints < 2 ? setHints(hints + 1) : void submit(true))}
                >
                  {hints === 2 ? <Eye /> : <Lightbulb />}
                  {hints === 0 ? 'Hint' : hints === 1 ? 'Next hint' : 'Reveal'}
                </Button>
              )}
              {planning && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMoves([])
                    setInput('')
                    setRedo([])
                    warn('')
                  }}
                >
                  <RotateCcw />
                  Reset
                </Button>
              )}
              {skip ? (
                <Button type="button" disabled={busy} onClick={skip}>
                  <SkipForward />
                  Skip
                </Button>
              ) : (
                <Button type="button" onClick={() => go('queue')}>
                  <Flag />
                  Queue
                </Button>
              )}
            </div>
          </form>
        )}
      </section>
      {footer}
    </Board>
  )
}

export function DailySummary({ count }: { count: number }) {
  return (
    <section className="daily">
      <div className="row">
        <Target size={18} />
        Daily goal
      </div>
      <div className="goal">
        <b>{Math.min(count, 5)}</b> / 5 <span>exercises</span>
      </div>
      <div
        className="segments"
        role="progressbar"
        aria-label="Daily exercises"
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={Math.min(count, 5)}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <i className={count > i ? 'filled' : ''} key={i} />
        ))}
      </div>
    </section>
  )
}
