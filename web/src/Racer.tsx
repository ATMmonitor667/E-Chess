import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Infinity as Endless, RotateCcw, Timer, Trophy, X } from 'lucide-react'
import { DEFAULT_POSITION, type Color } from 'chess.js'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Board } from './Board'
import { parseMove, play, puzzle, puzzles, side, turn, type Drill } from './chess'
import { fetchPuzzles } from './library'
import {
  addRun,
  attempt,
  deal,
  elapsed,
  expire,
  finish,
  ladder,
  limitOf,
  modes,
  readRecords,
  start,
  storageKey,
  strikes,
  summary,
  type Ending,
  type ModeId,
  type Race,
  type Source,
} from './race'
import './racer.css'

// Tactics from other games have only estimated ratings, which would make the climb uneven.
const source: Source = async (min, max, seen, limit) =>
  (await fetchPuzzles({ min, max, seen, limit, source: 'lichess' })).rows.map(puzzle)

const replyDelay = 280
const nextDelay = 550
const details: Record<ModeId, string> = {
  three: 'A quick sprint',
  five: 'More time to think',
  survival: 'No clock, just three misses',
}
const endings: Record<Ending, string> = {
  strikes: 'Three misses',
  time: 'Time is up',
  quit: 'Run ended',
  empty: 'No harder puzzles left',
}
const clock = (ms: number) =>
  Math.floor(ms / 60_000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')
// Moves keyboard users to the result, but not onto a button that a late Enter would press.
const focus = (element: HTMLElement | null) => element?.focus({ preventScroll: true })

/** What the board shows. It trails the race briefly, so replies and verdicts can be seen. */
type View = { fen: string; last?: string; player: Color }
/** A missed puzzle being stepped through after the run. */
type Review = { drill: Drill; index: number }
type Signal = { good: boolean; id: number }

function load() {
  try {
    return readRecords(localStorage.getItem(storageKey))
  } catch {
    return readRecords(null)
  }
}

export function Racer() {
  const [race, setRace] = useState<Race>()
  const [view, show] = useState<View>({ fen: DEFAULT_POSITION, player: 'w' })
  const [open, unlock] = useState(false)
  const [signal, flash] = useState<Signal>()
  const [text, type] = useState('')
  const [error, warn] = useState('')
  const [, tick] = useState(0)
  const [records, setRecords] = useState(load)
  const [isBest, celebrate] = useState(false)
  const [review, setReview] = useState<Review>()
  // The latest race for timers and awaited fetches, which outlive the render that started them.
  const current = useRef<Race | undefined>(undefined)
  const steps = useRef<ReturnType<typeof ladder> | undefined>(undefined)
  const saved = useRef(records)
  const run = useRef(0)
  const entry = useRef<HTMLInputElement>(null)
  // Set when a run is started from the keyboard, so typing works at once. Touch would open the phone keyboard.
  const typing = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(
    () => () => {
      run.current++
      clearTimeout(timer.current)
      // Leaving the page ends the run, so its score still counts.
      if (current.current && !current.current.over) record(finish(current.current, 'quit', Date.now()))
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const running = !!race && !race.over
  useEffect(() => {
    if (running && typing.current) entry.current?.focus({ preventScroll: true })
  }, [running])
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      const now = expire(current.current!, Date.now())
      if (now.over) stop(now)
      else tick((n) => n + 1)
    }, 200)
    return () => clearInterval(id)
  }, [running])

  // On a phone the board can be far from the list of missed puzzles.
  const reviewed = review?.drill
  useEffect(() => {
    if (reviewed) document.querySelector('.racer .board')?.scrollIntoView({ block: 'nearest' })
  }, [reviewed])

  function keep(next: Race) {
    current.current = next
    setRace(next)
  }
  function record(next: Race) {
    const added = addRun(saved.current, next, Date.now())
    saved.current = added.records
    try {
      localStorage.setItem(storageKey, JSON.stringify(added.records))
    } catch {
      /* Session only. */
    }
    return added
  }
  function stop(next: Race) {
    const added = record(next)
    setRecords(added.records)
    celebrate(added.best)
    run.current++
    clearTimeout(timer.current)
    unlock(false)
    type('')
    warn('')
    keep(next)
  }
  function later(ms: number, action: () => void) {
    clearTimeout(timer.current)
    timer.current = setTimeout(action, ms)
  }
  async function advance() {
    const mine = run.current
    flash(undefined)
    const drill = await steps.current!.next(current.current!.score)
    if (mine !== run.current) return
    const next = deal(current.current!, drill, Date.now())
    if (!drill) return stop(next)
    keep(next)
    show({ fen: drill.fen, last: drill.last, player: turn(drill.fen) })
    unlock(true)
  }
  function begin(mode: ModeId, keyboard: boolean) {
    typing.current = keyboard
    run.current++
    clearTimeout(timer.current)
    setReview(undefined)
    steps.current = ladder(source, puzzles)
    flash(undefined)
    unlock(false)
    keep(start(mode))
    void advance()
  }
  function answer(input: string) {
    const before = current.current
    const drill = before?.drill
    if (!open || !drill) return
    const { race: next, outcome } = attempt(before, input, Date.now())
    if (outcome === 'ignored') return
    if (outcome === 'late') return stop(next)
    const position = play(drill.fen, before.played)
    const last = position.move(input).lan
    show({ ...view, fen: position.fen(), last })
    unlock(false)
    if (outcome === 'right') {
      keep(next)
      later(replyDelay, () => {
        show({ ...view, fen: play(drill.fen, next.played).fen(), last: next.played.at(-1) })
        unlock(true)
      })
      return
    }
    flash((old) => ({ good: outcome === 'solved', id: (old?.id ?? 0) + 1 }))
    if (next.over) {
      stop(next)
      later(nextDelay, () => flash(undefined))
      return
    }
    keep(next)
    later(nextDelay, () => void advance())
  }
  function enter(e: FormEvent) {
    e.preventDefault()
    if (!open) return
    const move = parseMove(view.fen, text)
    if (!move) {
      entry.current?.select()
      return warn(text.trim() ? 'Not a legal move here.' : 'Type a move such as Nf3.')
    }
    warn('')
    type('')
    answer(move.lan)
  }

  if (!race)
    return (
      <div className="racer stack">
        <section className="card stack">
          <h2>How many can you solve?</h2>
          <p>
            Each puzzle you solve makes the next one harder. Your score is the number solved, and the third
            miss ends the run. One wrong move counts as a miss.
          </p>
          <div className="racer-modes">
            {modes.map((m, i) => (
              <Button
                key={m.id}
                autoFocus={typing.current && i === 0}
                onClick={(e) => begin(m.id, e.detail === 0)}
              >
                {m.limit ? <Timer /> : <Endless />}
                <span>
                  <b>{m.name}</b>
                  <small>{details[m.id]}</small>
                  {records.best[m.id] !== undefined && <small>Best: {records.best[m.id]}</small>}
                </span>
              </Button>
            ))}
          </div>
        </section>
      </div>
    )

  const result = summary(race)
  const limit = limitOf(race)
  const time = elapsed(race, Date.now())
  // Round up, so the clock reads 0:00 only when the run is over.
  const left = limit === undefined ? undefined : Math.ceil((limit - time) / 1000) * 1000
  const low = running && left !== undefined && left <= 10_000
  const waiting = running && !race.drill && !signal
  const step = (index: number) => () => setReview({ ...review!, index })
  const line = review ? play(review.drill.fen, review.drill.line).history({ verbose: true }) : []
  const shown = review
    ? {
        fen: play(review.drill.fen, review.drill.line.slice(0, review.index)).fen(),
        last: line[review.index - 1]?.lan ?? review.drill.last,
        player: turn(review.drill.fen),
      }
    : view
  return (
    <div className={'racer' + (review ? ' reviewing' : '')}>
      <Board
        {...shown}
        first={review?.index ? step(0) : undefined}
        back={review?.index ? step(review.index - 1) : undefined}
        next={review && review.index < line.length ? step(review.index + 1) : undefined}
        end={review && review.index < line.length ? step(line.length) : undefined}
        onMove={open ? (move) => answer(move.lan) : undefined}
        under={
          <>
            {signal && (
              <div
                key={signal.id}
                className={'racer-signal ' + (signal.good ? 'good' : 'bad')}
                aria-hidden="true"
              >
                {signal.good ? <Check /> : <X />}
                <b>{signal.good ? 'Solved' : 'Missed'}</b>
              </div>
            )}
            {running && (
              <form className="racer-entry" onSubmit={enter}>
                <Input
                  ref={entry}
                  aria-label="Type your move"
                  placeholder="Or type a move, such as Nf3"
                  autoComplete="off"
                  spellCheck={false}
                  value={text}
                  onChange={(e) => {
                    type(e.target.value)
                    warn('')
                  }}
                />
                <span role="alert">{error}</span>
              </form>
            )}
          </>
        }
      >
        <section className="card racer-status">
          <div className="racer-score">
            <strong>{race.score}</strong>
            <span>solved</span>
          </div>
          <div className={'racer-clock' + (low ? ' low' : '')} role="timer">
            <Timer /> {clock(left ?? time)}
          </div>
          <div
            className="racer-strikes"
            role="img"
            aria-label={race.missed.length + ' of ' + strikes + ' misses'}
          >
            {Array.from({ length: strikes }, (_, i) => (
              <i key={i} className={i < race.missed.length ? 'used' : ''}>
                {i < race.missed.length && <X />}
              </i>
            ))}
          </div>
          <p className="racer-live" role="status">
            {signal ? (signal.good ? 'Solved. ' : 'Missed. ') : ''}
            {waiting && 'Loading a puzzle…'}
            {race.drill && (
              <>
                <b>{side(view.player)} to move</b>
                {race.drill.rating && <span> · rated {race.drill.rating}</span>}
              </>
            )}
          </p>
          {running && (
            <Button variant="secondary" onClick={() => stop(finish(current.current!, 'quit', Date.now()))}>
              End run
            </Button>
          )}
        </section>
        {race.over && (
          <section className="card stack" aria-label="Result" tabIndex={-1} ref={focus}>
            <h2>{endings[race.over]}</h2>
            <p className="racer-total">
              <b>{result.score}</b> {result.score === 1 ? 'tactic' : 'tactics'} solved
            </p>
            {isBest && (
              <p className="racer-best">
                <Trophy /> New best
              </p>
            )}
            <dl className="racer-facts">
              <dt>Misses</dt>
              <dd>{result.misses}</dd>
              <dt>Time</dt>
              <dd>{clock(result.time)}</dd>
              <dt>Best streak</dt>
              <dd>{result.bestStreak}</dd>
              <dt>Best score, {modes.find((m) => m.id === race.mode)!.name}</dt>
              <dd>{records.best[race.mode] ?? 0}</dd>
              {result.highest > 0 && (
                <>
                  <dt>Hardest solved</dt>
                  <dd>{result.highest}</dd>
                </>
              )}
            </dl>
            <Button variant="default" onClick={(e) => begin(race.mode, e.detail === 0)}>
              <RotateCcw /> Play again
            </Button>
            <Button
              variant="secondary"
              onClick={(e) => {
                typing.current = e.detail === 0
                flash(undefined)
                setReview(undefined)
                setRace(undefined)
              }}
            >
              Change mode
            </Button>
          </section>
        )}
        {race.over && race.missed.length > 0 && (
          <section className="card stack" aria-label="Missed puzzles">
            <h2>Missed puzzles</h2>
            <div className="racer-missed">
              {race.missed.map((drill, i) => (
                <Button
                  key={drill.id}
                  variant="secondary"
                  aria-pressed={review?.drill === drill}
                  onClick={() => {
                    clearTimeout(timer.current)
                    flash(undefined)
                    setReview({ drill, index: 0 })
                  }}
                >
                  Puzzle {i + 1}
                  {drill.rating && <small>Rated {drill.rating}</small>}
                </Button>
              ))}
            </div>
            {review ? (
              <>
                <p>
                  <b>{side(turn(review.drill.fen))} to move.</b> Step through the solution with the arrows
                  under the board or the ← and → keys.
                </p>
                <ol className="racer-line" aria-label="Solution">
                  {line.map((move, i) => (
                    <li key={i}>
                      <Button
                        aria-current={review.index === i + 1 ? 'step' : undefined}
                        onClick={step(i + 1)}
                      >
                        {move.san}
                      </Button>
                    </li>
                  ))}
                </ol>
                {review.drill.url && (
                  <a className="link" href={review.drill.url} target="_blank" rel="noreferrer">
                    Open on Lichess
                  </a>
                )}
              </>
            ) : (
              <p className="meta">Choose one to see its solution.</p>
            )}
          </section>
        )}
      </Board>
    </div>
  )
}
