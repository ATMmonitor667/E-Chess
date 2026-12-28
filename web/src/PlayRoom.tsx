import { useMemo, useState } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { ArrowRight, Bot, ChevronRight, Download, RotateCcw, Shuffle, Undo2, UsersRound } from 'lucide-react'
import { Emblem } from './Artwork'
import { Board } from './Board'
import { useApp } from './store'
import { play, side, day } from './chess'
import { Spar, type QuickGame } from './Spar'
import { Piece } from './Piece'
import { CoachToggle, useCoachPrefs } from './Coach'
import { Button } from './components/ui/button'
import { Badge } from './components/ui/badge'

const strengths = ['Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert']
const sides = ['White', 'Random', 'Black'] as const
type Side = (typeof sides)[number]

export function PlayRoom() {
  const { go, localMoves, save, attempts, settings } = useApp()
  const [computer, setComputer] = useState(!localMoves?.length)
  const [color, choose] = useState<Side>('White')
  const [level, setLevel] = useState(2)
  const [coach, setCoach] = useCoachPrefs()
  const [game, begin] = useState<QuickGame>()
  const completed = Math.min(5, attempts.filter((a) => a.daily && day(a.at) === day()).length)
  const [playing, start] = useState(false)
  const moves = !computer && localMoves ? localMoves : []
  const [index, seek] = useState(moves.length)
  const [confirming, confirmReset] = useState(false)
  const pos = useMemo(() => play(DEFAULT_POSITION, moves.slice(0, index)), [index, moves])
  const latest = index === moves.length
  const over = pos.isGameOver()
  function change(line: string[]) {
    save({ localMoves: line })
    seek(line.length)
    start(true)
    confirmReset(false)
  }
  function download() {
    const a = document.createElement('a')
    const game = play(DEFAULT_POSITION, moves)
    game.setHeader('Event', 'E-Chess local game')
    game.setHeader(
      'Result',
      game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : game.isDraw() ? '1/2-1/2' : '*',
    )
    a.download = 'e-chess.pgn'
    a.href = URL.createObjectURL(new Blob([game.pgn()], { type: 'application/x-chess-pgn' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  function launch() {
    if (!computer) {
      start(true)
      return
    }
    const black = color === 'Black' || (color === 'Random' && Math.random() < 0.5)
    begin({ color: black ? 'b' : 'w', level: level * 5 })
  }
  if (game) return <Spar quick={game} onExit={() => begin(undefined)} />
  return (
    <Board
      key={computer ? 'bot' : 'local'}
      player={computer && color === 'Black' ? 'b' : 'w'}
      fen={pos.fen()}
      last={pos.history({ verbose: true }).at(-1)?.lan}
      onMove={
        computer
          ? color === 'White'
            ? (m) => begin({ color: 'w', level: level * 5, opening: m.san })
            : undefined
          : !over && latest
            ? (m) => change([...moves, m.san])
            : undefined
      }
      first={!computer && index ? () => seek(0) : undefined}
      back={!computer && index ? () => seek(index - 1) : undefined}
      next={!computer && !latest ? () => seek(index + 1) : undefined}
      end={!computer && !latest ? () => seek(moves.length) : undefined}
    >
      {!playing ? (
        <>
          <section className="setup-panel">
            <div className="landscape">
              <h1>{!computer && moves.length ? 'Local game' : 'New game'}</h1>
            </div>
            <div className="setup-form">
              <div className="options">
                <h3 id="opponent">Opponent</h3>
                <div className="choice-row" role="group" aria-labelledby="opponent">
                  <Button aria-pressed={computer} onClick={() => setComputer(true)}>
                    <Bot />
                    Computer
                  </Button>
                  <Button
                    aria-pressed={!computer}
                    onClick={() => {
                      seek(localMoves?.length ?? 0)
                      setComputer(false)
                    }}
                  >
                    <UsersRound />
                    Two players
                  </Button>
                </div>
              </div>
              {computer ? (
                <>
                  <div className="options">
                    <div className="row between">
                      <h3 id="strength">Difficulty</h3>
                      <span className="level-name">{strengths[level]}</span>
                    </div>
                    <div role="group" aria-labelledby="strength" className="choice-row levels">
                      {strengths.map((title, i) => (
                        <Button
                          key={title}
                          aria-pressed={i === level}
                          aria-label={'Level ' + (i + 1) + ' · ' + title}
                          title={title}
                          onClick={() => setLevel(i)}
                        >
                          {i + 1}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="options">
                    <h3 id="color">Play as</h3>
                    <div className="choice-row color-choice" role="group" aria-labelledby="color">
                      {sides.map((c) => (
                        <Button key={c} aria-pressed={color === c} onClick={() => choose(c)}>
                          {c === 'Random' ? (
                            <Shuffle />
                          ) : (
                            <Piece type="k" color={c === 'White' ? 'w' : 'b'} style={settings.pieces} />
                          )}
                          {c}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <CoachToggle on={coach.on} change={(on) => setCoach({ on })} />
                </>
              ) : (
                <div className="local-intro">
                  <div className="local-pair">
                    <Piece type="k" color="w" />
                    <Piece type="k" color="b" />
                  </div>
                  <h2>{moves.length ? 'Continue where you left off' : 'Share the board'}</h2>
                  <p>
                    {moves.length
                      ? over
                        ? 'Review the moves or download the finished game.'
                        : side(pos.turn()) + ' to move. Your game is saved on this device.'
                      : 'Take turns playing on this device. Use the flip button to see the other side.'}
                  </p>
                </div>
              )}
              <Button variant="default" className="launch" onClick={launch}>
                {!computer && moves.length ? (over ? 'Review game' : 'Resume game') : 'Start game'}
                <ArrowRight />
              </Button>
            </div>
          </section>
          <Button className="practice-link" onClick={() => go('today')}>
            <span className="practice-art" aria-hidden="true">
              <Emblem name="today" />
            </span>
            <span className="practice-copy">
              <strong>Daily training</strong>
              <small>{completed === 5 ? 'Daily goal complete' : completed + ' of 5 exercises'}</small>
            </span>
            <span className="practice-meter">
              {[1, 2, 3, 4, 5].map((i) => (
                <i key={i} className={i <= completed ? 'filled' : ''} />
              ))}
            </span>
            <ChevronRight />
          </Button>
        </>
      ) : (
        <section className="card stack">
          <Badge className="tag">
            <Emblem name="friend" />
            Two players
          </Badge>
          <h2>
            {pos.isCheckmate()
              ? side(pos.turn() === 'w' ? 'b' : 'w') + ' wins by checkmate'
              : pos.isStalemate()
                ? 'Stalemate'
                : pos.isDraw()
                  ? 'Draw'
                  : side(pos.turn()) + ' to move' + (pos.isCheck() ? ' · Check' : '')}
          </h2>
          {!moves.length ? (
            <p>Take turns moving pieces on the same board.</p>
          ) : (
            <div className="moves scroll">
              {moves.map((move, i) => (
                <Button key={i} className={index === i + 1 ? 'active' : ''} onClick={() => seek(i + 1)}>
                  {i % 2 === 0 ? i / 2 + 1 + '. ' : ''}
                  {move}
                </Button>
              ))}
            </div>
          )}
          {!latest ? (
            <Button variant="default" onClick={() => seek(moves.length)}>
              Return to game
            </Button>
          ) : (
            moves.length > 0 && (
              <Button variant="secondary" onClick={() => change(moves.slice(0, -1))}>
                <Undo2 />
                Take back
              </Button>
            )
          )}
          {!!moves.length && (
            <>
              <Button variant="secondary" onClick={download}>
                <Download />
                Download PGN
              </Button>
              {confirming ? (
                <>
                  <p>Clear this game and return to Play?</p>
                  <div className="row">
                    <Button variant="secondary" onClick={() => confirmReset(false)}>
                      Cancel
                    </Button>
                    <Button
                      variant="default"
                      onClick={() => {
                        change([])
                        start(false)
                      }}
                    >
                      Clear game
                    </Button>
                  </div>
                </>
              ) : (
                <Button className="plain" onClick={() => confirmReset(true)}>
                  <RotateCcw />
                  New game
                </Button>
              )}
            </>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              seek(moves.length)
              confirmReset(false)
              start(false)
            }}
          >
            Game setup
          </Button>
        </section>
      )}
    </Board>
  )
}
