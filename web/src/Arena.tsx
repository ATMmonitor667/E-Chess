import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Crown, Eye, Footprints, RotateCcw, Sparkles, Swords, Timer, Trash2 } from 'lucide-react'
import { Piece } from './Piece'
import { useApp } from './store'
import { VBoard, type Mark } from './VBoard'
import { puzzles } from './chess'
import {
  bestFork,
  briefs,
  forcing,
  forgePieces,
  forkScore,
  fromFen,
  judge,
  loose,
  makeForge,
  makeRoute,
  place,
  steps,
  empty,
  type Verdict,
} from './creative'
import { kingOf, legal, pieceNames, squareName, standard, type Man, type Position } from './fairy'

type Score = { plays: number; best: number; last: number }
const storage = 'e-chess-arena-v1'
function useScores() {
  const [scores, set] = useState<Record<string, Score>>(() => {
    try {
      return JSON.parse(localStorage.getItem(storage) ?? '{}')
    } catch {
      return {}
    }
  })
  function record(mode: string, value: number) {
    set((old) => {
      const prev = old[mode] ?? { plays: 0, best: 0, last: 0 }
      const next = {
        ...old,
        [mode]: { plays: prev.plays + 1, best: Math.max(prev.best, value), last: value },
      }
      try {
        localStorage.setItem(storage, JSON.stringify(next))
      } catch {
        /* Session only. */
      }
      return next
    })
  }
  return { scores, record }
}
const modes = [
  {
    id: 'architect',
    name: 'Mate Architect',
    skill: 'Creativity',
    icon: <Crown />,
    line: 'Compose a mate in one from a box of pieces.',
  },
  {
    id: 'forge',
    name: 'Fork Forge',
    skill: 'Creativity',
    icon: <Sparkles />,
    line: 'Find the one square that hits the most.',
  },
  {
    id: 'route',
    name: 'Safe Route',
    skill: 'Vision',
    icon: <Footprints />,
    line: 'Walk a piece home without stepping on a guarded square.',
  },
  {
    id: 'sweep',
    name: 'Check Sweep',
    skill: 'Vision',
    icon: <Swords />,
    line: 'Find every check or capture before the clock runs out.',
  },
  {
    id: 'loose',
    name: 'Loose Pieces',
    skill: 'Vision',
    icon: <Eye />,
    line: 'Spot every undefended piece under attack, both colors.',
  },
] as const
type ModeId = (typeof modes)[number]['id']
const shuffled = <T,>(list: T[]) =>
  list
    .map((x) => [Math.random(), x] as const)
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1])

function Panel({ mode, children, score }: { mode: ModeId; children: ReactNode; score?: Score }) {
  const m = modes.find((x) => x.id === mode)!
  return (
    <aside className="panel">
      <section className="card stack">
        <Badge className="tag row">
          {m.icon} {m.skill}
        </Badge>
        <h2>{m.name}</h2>
        {children}
        {score && (
          <p className="meta">
            Played {score.plays} · best {score.best} · last {score.last}. Creative scores stay out of the
            training dashboard.
          </p>
        )}
      </section>
    </aside>
  )
}

export function Arena() {
  const [mode, choose] = useState<ModeId>('architect')
  const { scores, record } = useScores()
  return (
    <div className="arena stack">
      <div className="modes" role="tablist" aria-label="Creative modes">
        {modes.map((m) => (
          <Button
            key={m.id}
            role="tab"
            aria-selected={mode === m.id}
            className={mode === m.id ? 'active' : ''}
            onClick={() => choose(m.id)}
          >
            {m.icon}
            <span>
              <b>{m.name}</b>
              <small>{m.line}</small>
            </span>
          </Button>
        ))}
      </div>
      {mode === 'architect' && <Architect score={scores.architect} record={(v) => record('architect', v)} />}
      {mode === 'forge' && <ForgeMode score={scores.forge} record={(v) => record('forge', v)} />}
      {mode === 'route' && <RouteMode score={scores.route} record={(v) => record('route', v)} />}
      {mode === 'sweep' && <Sweep score={scores.sweep} record={(v) => record('sweep', v)} />}
      {mode === 'loose' && <Loose score={scores.loose} record={(v) => record('loose', v)} />}
    </div>
  )
}
type ModeProps = { score?: Score; record: (v: number) => void }

// ---------- Mate Architect ----------
function Architect({ score, record }: ModeProps) {
  const { settings } = useApp()
  const [index, setIndex] = useState(0)
  const brief = briefs[index]
  const base = useMemo(() => place(empty(), brief.fixed), [brief])
  const [placed, setPlaced] = useState<Record<number, string>>({})
  const [hand, take] = useState<number>()
  const [verdict, setVerdict] = useState<Verdict>()
  const [gallery, setGallery] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem('e-chess-architect-v1') ?? '{}')
    } catch {
      return {}
    }
  })
  const used = Object.values(placed)
  const tray = [...brief.tray]
  for (const t of used) tray.splice(tray.indexOf(t), 1)
  const pos: Position = {
    ...base,
    board: base.board.map((p, i) => (placed[i] ? { type: placed[i], color: 'w' } : p)),
  }
  function reset(i = index) {
    setIndex(i)
    setPlaced({})
    take(undefined)
    setVerdict(undefined)
  }
  function click(i: number) {
    setVerdict(undefined)
    if (placed[i]) {
      const next = { ...placed }
      delete next[i]
      setPlaced(next)
      return
    }
    if (hand === undefined || base.board[i]) return
    setPlaced({ ...placed, [i]: tray[hand] })
    take(tray.length > 1 ? Math.min(hand, tray.length - 2) : undefined)
  }
  function check() {
    const v = judge(pos)
    setVerdict(v)
    if (v.ok) {
      record(v.stars)
      const next = { ...gallery, [brief.id]: Math.max(gallery[brief.id] ?? 0, v.stars) }
      setGallery(next)
      try {
        localStorage.setItem('e-chess-architect-v1', JSON.stringify(next))
      } catch {
        /* Session only. */
      }
    }
  }
  const marks: Record<number, Mark[]> = {}
  Object.keys(placed).forEach((i) => (marks[+i] = ['hint']))
  return (
    <div className="workspace">
      <section className="playarea">
        <VBoard
          width={8}
          height={8}
          cells={pos.board}
          marks={marks}
          onSquare={click}
          label="Composition board"
        />
        <div className="controls tray" aria-label="Pieces to place">
          {tray.map((t, i) => (
            <Button
              key={i}
              className={'traypiece ' + (hand === i ? 'on' : '')}
              aria-label={'Place white ' + pieceNames[t]}
              onClick={() => take(hand === i ? undefined : i)}
            >
              <Piece style={settings.pieces} type={t} color="w" />
            </Button>
          ))}
          {!tray.length && (
            <span className="status">All pieces placed. Click a piece on the board to lift it.</span>
          )}
        </div>
      </section>
      <Panel mode="architect" score={score}>
        <label>
          Brief
          <select value={index} onChange={(e) => reset(+e.target.value)}>
            {briefs.map((b, i) => (
              <option key={b.id} value={i}>
                {b.title} {gallery[b.id] ? '★'.repeat(gallery[b.id]) : ''}
              </option>
            ))}
          </select>
        </label>
        <p>
          <b>{brief.prompt}</b> White to move and mate in one. Pick a piece from the tray, then a square. You
          do not have to use every piece.
        </p>
        <ul className="criteria">
          <li>★ A legal mate in one</li>
          <li>★ Unique: only one mating move</li>
          <li>★ Economy: every piece you placed is needed</li>
        </ul>
        <Button variant="default" onClick={check} disabled={!used.length}>
          Check composition
        </Button>
        <Button className="secondary row" onClick={() => reset()}>
          <Trash2 size={17} /> Clear board
        </Button>
        {verdict && !verdict.ok && <div className="error">{verdict.reason}</div>}
        {verdict?.ok && (
          <div className="result stack">
            <strong className="stars">{'★'.repeat(verdict.stars) + '☆'.repeat(3 - verdict.stars)}</strong>
            <span>
              Mating move{verdict.mates.length > 1 ? 's' : ''}: {verdict.mates.join(', ')}
            </span>
            <span className="meta">
              {verdict.unique ? 'Unique key. ' : 'Several keys: move or remove a piece to leave just one. '}
              {verdict.economy ? 'Every piece works. ' : 'A spare piece is doing nothing. '}
              {verdict.quiet ? 'A quiet mate is possible.' : 'Every mate captures.'}
            </span>
            {index < briefs.length - 1 && (
              <Button variant="secondary" onClick={() => reset(index + 1)}>
                Next brief
              </Button>
            )}
          </div>
        )}
      </Panel>
    </div>
  )
}

// ---------- Fork Forge ----------
function ForgeMode({ score, record }: ModeProps) {
  const [round, setRound] = useState(0)
  const [total, setTotal] = useState({ yours: 0, best: 0 })
  const [puzzle, setPuzzle] = useState(() => makeForge(forgePieces[0]))
  const [choice, setChoice] = useState<number>()
  const best = useMemo(() => bestFork(puzzle.pos, puzzle.piece), [puzzle])
  const done = round >= forgePieces.length
  const result = choice !== undefined ? forkScore(puzzle.pos, puzzle.piece, choice) : undefined
  function click(i: number) {
    if (choice !== undefined || puzzle.pos.board[i] || done) return
    setChoice(i)
    const r = forkScore(puzzle.pos, puzzle.piece, i)
    const t = { yours: total.yours + r.value, best: total.best + best.best }
    setTotal(t)
    if (round === forgePieces.length - 1) record(Math.round((100 * t.yours) / t.best))
  }
  function next() {
    const r = round + 1
    setRound(r)
    setChoice(undefined)
    if (r < forgePieces.length) setPuzzle(makeForge(forgePieces[r]))
  }
  function restart() {
    setRound(0)
    setTotal({ yours: 0, best: 0 })
    setChoice(undefined)
    setPuzzle(makeForge(forgePieces[0]))
  }
  const cells = puzzle.pos.board.map((p, i) =>
    i === choice ? ({ type: puzzle.piece, color: 'w' } as Man) : p,
  )
  const marks: Record<number, Mark[]> = {}
  if (result && choice !== undefined) {
    marks[choice] = [result.value ? 'good' : 'bad']
    result.hits.forEach((h) => (marks[h] = ['target']))
    best.squares.forEach((s) => s !== choice && (marks[s] = ['hint']))
  }
  return (
    <div className="workspace">
      <section className="playarea">
        <VBoard width={8} height={8} cells={cells} marks={marks} onSquare={click} label="Fork forge board" />
      </section>
      <Panel mode="forge" score={score}>
        {done ? (
          <>
            <p className="goal">
              <b>{Math.round((100 * total.yours) / Math.max(1, total.best))}%</b> of the best forks
            </p>
            <Button variant="default" onClick={restart}>
              Forge again
            </Button>
          </>
        ) : (
          <>
            <p>
              Round {round + 1} of {forgePieces.length}. Drop a white <b>{pieceNames[puzzle.piece]}</b> on the
              square that attacks the most black value. The square must be empty and not attacked by Black,
              and you need at least two targets. The king counts as 10.
            </p>
            <p className="meta">
              {puzzle.piece === 'w'
                ? 'Wizard: one diagonal step or a (1,3) leap over anything.'
                : puzzle.piece === 'd'
                  ? 'Dragon: bishop slides plus knight jumps.'
                  : 'Knight: the standard fork.'}
            </p>
            {result && (
              <div className={result.value ? 'result' : 'error'}>
                {!result.safe
                  ? 'That square is guarded: your piece would be taken.'
                  : result.hits.length < 2
                    ? 'Only ' + result.hits.length + ' target. A fork needs two.'
                    : 'Fork worth ' +
                      result.value +
                      '. Best possible: ' +
                      best.best +
                      (result.value >= best.best ? '. Perfect.' : '. The best squares are outlined.')}
              </div>
            )}
            {choice !== undefined && (
              <Button variant="default" onClick={next}>
                {round === forgePieces.length - 1 ? 'See score' : 'Next round'}
              </Button>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}

// ---------- Safe Route ----------
const routePieces = ['n', 'w', 'n', 'd', 'w']
function RouteMode({ score, record }: ModeProps) {
  const [round, setRound] = useState(0)
  const [puzzle, setPuzzle] = useState(() => makeRoute(routePieces[0]))
  const [path, setPath] = useState<number[]>([puzzle.start])
  const [lost, setLost] = useState<number>()
  const [points, setPoints] = useState(0)
  const [reveal, show] = useState(false)
  const at = path.at(-1)!
  const home = at === puzzle.goal
  const done = round >= routePieces.length
  function click(i: number) {
    if (home || lost !== undefined || done) return
    if (!steps(puzzle.pos, puzzle.piece, at).includes(i) || puzzle.pos.board[i]) return
    if (puzzle.danger.has(i)) {
      setLost(i)
      return
    }
    const next = [...path, i]
    setPath(next)
    if (i === puzzle.goal) setPoints(points + Math.max(0, 3 - (next.length - 1 - puzzle.par)))
  }
  function next() {
    const r = round + 1
    setRound(r)
    if (r >= routePieces.length) {
      record(points)
      return
    }
    const p = makeRoute(routePieces[r])
    setPuzzle(p)
    setPath([p.start])
    setLost(undefined)
    show(false)
  }
  function restart() {
    const p = makeRoute(routePieces[0])
    setRound(0)
    setPoints(0)
    setPuzzle(p)
    setPath([p.start])
    setLost(undefined)
    show(false)
  }
  const cells = puzzle.pos.board.map((p, i) =>
    i === at && lost === undefined ? ({ type: puzzle.piece, color: 'w' } as Man) : p,
  )
  const marks: Record<number, Mark[]> = { [puzzle.goal]: ['target'] }
  path.slice(0, -1).forEach((i) => (marks[i] = ['path']))
  if (lost !== undefined) marks[lost] = ['bad']
  if (reveal || lost !== undefined)
    puzzle.danger.forEach((i) => !puzzle.pos.board[i] && (marks[i] = [...(marks[i] ?? []), 'danger']))
  return (
    <div className="workspace">
      <section className="playarea">
        <VBoard width={8} height={8} cells={cells} marks={marks} onSquare={click} label="Safe route board" />
      </section>
      <Panel mode="route" score={score}>
        {done ? (
          <>
            <p className="goal">
              <b>{points}</b> of {routePieces.length * 3} points
            </p>
            <Button variant="default" onClick={restart}>
              Play again
            </Button>
          </>
        ) : (
          <>
            <p>
              Round {round + 1} of {routePieces.length}. Move your <b>{pieceNames[puzzle.piece]}</b> to the
              outlined square. Never land on a square a black piece attacks, and you cannot capture. No move
              hints: scan before each hop.
            </p>
            <p className="goal">
              Par <b>{puzzle.par}</b> <span>· moves {path.length - 1}</span>
            </p>
            {lost !== undefined && (
              <div className="error">
                Captured on {squareName(standard, lost)}. The shaded squares were guarded.
              </div>
            )}
            {home && (
              <div className="result">
                Home in {path.length - 1}.{' '}
                {path.length - 1 === puzzle.par ? 'Par. Three points.' : 'Par was ' + puzzle.par + '.'}
              </div>
            )}
            {!home && lost === undefined && (
              <Button variant="secondary" onClick={() => show(!reveal)}>
                {reveal ? 'Hide guarded squares' : 'Show guarded squares (practice)'}
              </Button>
            )}
            {(home || lost !== undefined) && (
              <Button variant="default" onClick={next}>
                {round === routePieces.length - 1 ? 'See score' : 'Next route'}
              </Button>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}

// ---------- Check Sweep ----------
function pickPosition(test: (p: Position) => boolean) {
  for (const d of shuffled(puzzles)) {
    const p = fromFen(d.fen)
    if (test(p)) return p
  }
  return fromFen(puzzles[0].fen)
}
function Sweep({ score, record }: ModeProps) {
  const [kind, setKind] = useState<'checks' | 'captures'>('checks')
  const [pos, setPos] = useState(() => pickPosition((p) => forcing(p, 'checks').size >= 3))
  const answers = useMemo(() => forcing(pos, kind), [pos, kind])
  const [found, setFound] = useState<string[]>([])
  const [misses, setMisses] = useState(0)
  const [from, setFrom] = useState<number>()
  const [left, tick] = useState(60)
  const over = left <= 0 || found.length === answers.size
  useEffect(() => {
    if (over) return
    const t = setTimeout(() => tick(left - 1), 1000)
    return () => clearTimeout(t)
  }, [left, over])
  useEffect(() => {
    if (over) record(Math.max(0, found.length * 10 - misses * 5))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])
  function restart(k = kind) {
    setKind(k)
    setPos(pickPosition((p) => forcing(p, k).size >= 3))
    setFound([])
    setMisses(0)
    setFrom(undefined)
    tick(60)
  }
  function click(i: number) {
    if (over) return
    if (from !== undefined && from !== i && pos.board[i]?.color !== pos.turn) {
      const id = from + '-' + i
      if (!legal(pos, from).some((m) => m.to === i)) setMisses(misses + 1)
      else if (answers.has(id) && !found.includes(id)) setFound([...found, id])
      else if (!answers.has(id)) setMisses(misses + 1)
      setFrom(undefined)
      return
    }
    setFrom(pos.board[i]?.color === pos.turn && from !== i ? i : undefined)
  }
  const marks: Record<number, Mark[]> = {}
  const name = (id: string) => {
    const [a, b] = id.split('-').map(Number)
    return (
      (pos.board[a]!.type === 'p' ? '' : pos.board[a]!.type.toUpperCase()) +
      squareName(standard, a) +
      '–' +
      squareName(standard, b)
    )
  }
  ;(over ? [...answers] : found).forEach((id) => {
    const [, b] = id.split('-').map(Number)
    marks[b] = [found.includes(id) ? 'good' : 'hint']
  })
  if (from !== undefined) marks[from] = ['selected']
  return (
    <div className="workspace">
      <section className="playarea">
        <VBoard
          width={8}
          height={8}
          cells={pos.board}
          flipped={pos.turn === 'b'}
          marks={marks}
          onSquare={click}
          label="Check sweep board"
        />
      </section>
      <Panel mode="sweep" score={score}>
        <div className="switch row">
          {(['checks', 'captures'] as const).map((k) => (
            <Button key={k} className={kind === k ? 'active' : ''} onClick={() => restart(k)}>
              All {k}
            </Button>
          ))}
        </div>
        <p>
          {pos.turn === 'w' ? 'White' : 'Black'} to move. Enter every legal{' '}
          {kind === 'checks' ? 'check' : 'capture'} by clicking a piece and then its target square. Wrong
          moves cost 5 points.
        </p>
        <p className="goal row">
          <Timer size={20} /> <b>{left}s</b>
          <span>
            · found {found.length} of {over ? answers.size : '?'} · misses {misses}
          </span>
        </p>
        {found.length > 0 && <p className="meta">{found.map(name).join(', ')}</p>}
        {over && (
          <div className="result stack">
            <span>
              {found.length === answers.size
                ? 'Clean sweep.'
                : 'Missed: ' +
                  [...answers]
                    .filter((a) => !found.includes(a))
                    .map(name)
                    .join(', ')}
            </span>
            <span>Score {Math.max(0, found.length * 10 - misses * 5)}</span>
          </div>
        )}
        <Button className="primary row" onClick={() => restart()}>
          <RotateCcw size={18} /> New position
        </Button>
      </Panel>
    </div>
  )
}

// ---------- Loose Pieces ----------
function Loose({ score, record }: ModeProps) {
  const [pos, setPos] = useState(() => pickPosition((p) => loose(p).length >= 2))
  const answer = useMemo(() => loose(pos), [pos])
  const [picked, setPicked] = useState<number[]>([])
  const [checked, setChecked] = useState(false)
  const [started, setStarted] = useState(() => Date.now())
  const [time, setTime] = useState(0)
  function click(i: number) {
    if (checked || !pos.board[i] || pos.board[i]!.type === 'k') return
    setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])
  }
  const hits = picked.filter((i) => answer.includes(i))
  const wrong = picked.filter((i) => !answer.includes(i))
  const points = Math.max(0, hits.length * 10 - wrong.length * 5 - (answer.length - hits.length) * 5)
  function submit() {
    setChecked(true)
    setTime(Math.round((Date.now() - started) / 1000))
    record(points)
  }
  function restart() {
    setPos(pickPosition((p) => loose(p).length >= 2))
    setPicked([])
    setChecked(false)
    setStarted(Date.now())
  }
  const marks: Record<number, Mark[]> = {}
  picked.forEach((i) => (marks[i] = [checked ? (answer.includes(i) ? 'good' : 'bad') : 'selected']))
  if (checked) answer.filter((i) => !picked.includes(i)).forEach((i) => (marks[i] = ['hint']))
  const whiteKing = kingOf(pos, 'w')
  return (
    <div className="workspace">
      <section className="playarea">
        <VBoard
          width={8}
          height={8}
          cells={pos.board}
          flipped={pos.turn === 'b'}
          marks={marks}
          onSquare={click}
          label="Loose pieces board"
        />
      </section>
      <Panel mode="loose" score={score}>
        <p>
          Loose pieces drop off. Click every piece, of either color, that is attacked and has no defender.
          Kings do not count. Pins are ignored, so count raw attacks.
        </p>
        <p className="goal">
          <b>{picked.length}</b> <span>marked</span>
        </p>
        {!checked ? (
          <Button variant="default" onClick={submit}>
            Check
          </Button>
        ) : (
          <>
            <div className="result stack">
              <span>
                {hits.length} of {answer.length} found
                {wrong.length ? ', ' + wrong.length + ' marked by mistake' : ''} in {time}s.
              </span>
              <span>Score {points}</span>
              <span className="meta">Outlined squares were loose pieces you missed.</span>
            </div>
            <Button variant="default" onClick={restart}>
              Next position
            </Button>
          </>
        )}
        {whiteKing < 0 && <p className="meta">Position has no white king.</p>}
      </Panel>
    </div>
  )
}
