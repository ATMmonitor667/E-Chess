import { Input } from './components/ui/input'
import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import { useEffect, useState, useRef } from 'react'
import { type Color, DEFAULT_POSITION } from 'chess.js'
import { Cpu, Flag, Keyboard, Play, RotateCcw, Undo2 } from 'lucide-react'
import { Board, clickSound } from './Board'
import { parseMove, play, side, turn } from './chess'
import { analyze, score, type Analysis } from './engine'
import { useApp } from './store'
import { CoachPanel, useCoach } from './Coach'
import { useEvaluation } from './EvalBar'

export type QuickGame = { color: Color; level: number; opening?: string }
export function Spar({
  start = DEFAULT_POSITION,
  color,
  quick,
  onExit,
}: {
  start?: string
  color?: Color
  quick?: QuickGame
  onExit?: () => void
}) {
  const { settings } = useApp()
  const [moves, set] = useState<string[]>(quick?.opening ? [quick.opening] : [])
  const [player, choose] = useState(quick?.color ?? color ?? turn(start))
  const [level, setLevel] = useState(quick?.level ?? 5)
  const [goal, setGoal] = useState(quick ? 0 : 12)
  const [phase, phaseTo] = useState<'setup' | 'play' | 'review'>(quick ? 'play' : 'setup')
  const [error, warn] = useState('')
  const [input, write] = useState('')
  const [revision, refresh] = useState(0)
  const [index, seek] = useState(0)
  const [review, show] = useState<Analysis>()
  const [checking, wait] = useState(false)
  const pos = play(start, moves)
  const ended = pos.isGameOver()
  const yours = pos.turn() === player
  const count = pos.history({ verbose: true }).filter((m) => m.color === player).length
  const playing = phase === 'play'
  const reviewing = phase === 'review'
  const current = reviewing ? index : moves.length
  const board = play(start, moves.slice(0, current))
  const coach = useCoach({ start, moves, player, playing })
  const { hold, paused } = coach
  const seen = coach.at(current)
  const evaluation = useEvaluation({
    start,
    moves: moves.slice(0, current),
    player,
    // The coach and the review already analyze the position on the board.
    known: reviewing ? review : coach.score,
    idle: phase === 'setup' || reviewing || coach.prefs.on,
  })
  // The start of the player's latest turn: their last move and any reply to it are undone.
  const turnStart = moves.findLastIndex((_, i) => (i % 2 === 0) === (turn(start) === player))
  const sound = useRef(settings.sound)
  sound.current = settings.sound

  useEffect(() => {
    if (!playing) return
    if (ended || (goal && count >= goal && yours)) {
      phaseTo('review')
      seek(moves.length)
      return
    }
    if (yours || hold) return
    const request = new AbortController()
    analyze(start, moves, player, request.signal, level, level === 20 ? 65000 : 15000)
      .then((r) => {
        if (request.signal.aborted) return
        if (sound.current) clickSound()
        set([...moves, r.line[0]])
      })
      .catch(() => {
        if (!request.signal.aborted) warn('Engine unavailable. Retry or end the session.')
      })
    return () => request.abort()
  }, [playing, yours, hold, ended, count, moves, start, player, goal, level, revision])
  useEffect(() => {
    if (!reviewing) return
    const request = new AbortController()
    const id = setTimeout(() => {
      show(undefined)
      wait(true)
      analyze(start, moves.slice(0, index), player, request.signal, 20, 80000)
        .then((r) => {
          if (!request.signal.aborted) {
            show(r)
            wait(false)
          }
        })
        .catch(() => {
          if (!request.signal.aborted) {
            warn('Analysis unavailable.')
            wait(false)
          }
        })
    }, 160)
    return () => {
      clearTimeout(id)
      request.abort()
    }
  }, [reviewing, index, moves, player, start, revision])
  function jump(i: number) {
    seek(i)
    show(undefined)
    warn('')
  }
  function resume(i: number) {
    set(moves.slice(0, i))
    phaseTo('play')
    jump(i)
    write('')
  }
  function takeBack() {
    coach.forget(turnStart)
    resume(turnStart)
  }
  function submit(s: string) {
    const move = parseMove(pos.fen(), s)
    if (!move) return warn('Enter a legal move.')
    set([...moves, move.san])
    write('')
    warn('')
  }
  return (
    <Board
      player={player}
      evaluation={phase === 'setup' ? undefined : evaluation}
      fen={board.fen()}
      hint={(reviewing || paused) && seen?.better ? seen.better.lan : undefined}
      last={board.history({ verbose: true }).at(-1)?.lan}
      onMove={playing && yours && !ended ? (m) => submit(m.san) : undefined}
      first={reviewing && index ? () => jump(0) : undefined}
      back={reviewing && index ? () => jump(index - 1) : undefined}
      next={reviewing && index < moves.length ? () => jump(index + 1) : undefined}
      end={reviewing && index < moves.length ? () => jump(moves.length) : undefined}
    >
      <section className="card stack">
        <Badge className="tag">
          <Cpu />
          Stockfish 19 · Lite
        </Badge>
        {phase === 'setup' ? (
          <>
            <h2>Set up a game</h2>
            <label>
              Play as
              <select value={player} onChange={(e) => choose(e.target.value as Color)}>
                <option value="w">White</option>
                <option value="b">Black</option>
              </select>
            </label>
            <label>
              Engine skill
              <select value={level} onChange={(e) => setLevel(+e.target.value)}>
                {[0, 5, 10, 15, 20].map((i) => (
                  <option key={i} value={i}>
                    Level {i} / 20
                  </option>
                ))}
              </select>
            </label>
            <label>
              Goal
              <select value={goal} onChange={(e) => setGoal(+e.target.value)}>
                <option value={12}>Hold for 12 moves</option>
                <option value={8}>Hold for 8 moves</option>
                <option value={0}>Play to the end</option>
              </select>
            </label>
            <Button variant="default" onClick={() => resume(0)}>
              <Play />
              Start sparring
            </Button>
          </>
        ) : (
          <>
            <h2>
              {pos.isCheckmate()
                ? side(pos.turn()) + ' is checkmated'
                : pos.isDraw()
                  ? 'Draw'
                  : reviewing
                    ? 'Session review'
                    : yours
                      ? 'Your move'
                      : paused
                        ? 'Look again'
                        : 'Thinking…'}
            </h2>
            <p>
              {side(player)} · {count}
              {goal ? ' / ' + goal : ''} {count === 1 && !goal ? 'move' : 'moves'} · Level{' '}
              {quick ? level / 5 + 1 : level}
            </p>
            {(playing || ended) && !paused && (
              <Button variant="secondary" disabled={turnStart < 0} onClick={takeBack}>
                <Undo2 />
                Take back
              </Button>
            )}
            <CoachPanel
              coach={coach}
              count={current}
              yours={board.turn() === player}
              reviewing={reviewing}
              retry={takeBack}
            />
            <div className="moves scroll">
              {moves.map((m, i) => (
                <Button
                  key={i}
                  disabled={playing}
                  className={i + 1 === current ? 'active' : ''}
                  onClick={() => jump(i + 1)}
                >
                  {m}
                </Button>
              ))}
            </div>
            {playing ? (
              <>
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault()
                    submit(input)
                  }}
                >
                  <div className="movebox">
                    <Keyboard />
                    <Input
                      value={input}
                      onChange={(e) => write(e.target.value)}
                      disabled={!yours}
                      aria-label="Type a move and press Enter"
                      placeholder="Or type a move and press Enter"
                    />
                  </div>
                </form>
                <Button
                  variant="secondary"
                  onClick={() => {
                    jump(moves.length)
                    phaseTo('review')
                  }}
                >
                  <Flag />
                  End and review
                </Button>
              </>
            ) : (
              <>
                <p>Step through the moves to review each position.</p>
                {review && !checking ? (
                  <div className="well">
                    {score(review)} for {side(player)} · depth {review.depth}
                    <p>{review.line.join(' ')}</p>
                  </div>
                ) : (
                  !error && <p>Analyzing…</p>
                )}
                <Button
                  variant="default"
                  disabled={
                    board.isGameOver() ||
                    (!!goal &&
                      board.history({ verbose: true }).filter((m) => m.color === player).length >= goal)
                  }
                  onClick={() => resume(index)}
                >
                  Resume from here
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (onExit) return onExit()
                    set([])
                    phaseTo('setup')
                    jump(0)
                  }}
                >
                  <RotateCcw />
                  New game
                </Button>
              </>
            )}
          </>
        )}
        {error && (
          <div className="error">
            {error}{' '}
            <Button
              className="link"
              onClick={() => {
                warn('')
                refresh(revision + 1)
              }}
            >
              Retry
            </Button>
          </div>
        )}
      </section>
    </Board>
  )
}
