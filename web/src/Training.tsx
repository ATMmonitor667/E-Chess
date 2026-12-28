import { Button } from './components/ui/button'
import { useRef, useState } from 'react'
import { Emblem } from './Artwork'
import { Brain, Cpu, Lightbulb, Play, Repeat, RotateCcw, Sparkles, Target } from 'lucide-react'
import {
  bands,
  dailyBand,
  day,
  followUp,
  label,
  motifs,
  pick,
  pool,
  reviewAt,
  startBand,
  type Drill,
  type Origin,
  type Page,
} from './chess'
import { endings, historyPack } from './study'
import { nextLine, openings } from './repertoire'
import { OpeningDrill, Openings } from './Openings'
import { useApp } from './store'
import { loadPuzzles, usePuzzles } from './library'
import { DailySummary, Exercise } from './Exercise'

type Props = { page: Page; initial?: Drill }
// Tactics and daily training wait for the first database batch, or for the bundled pack to take over.
export function Training(props: Props) {
  const { attempts } = useApp()
  const study = props.page === 'openings'
  const needed = !props.initial && (props.page === 'today' || props.page === 'tactics')
  const band = props.page === 'today' ? dailyBand(attempts) : startBand
  const { ready } = usePuzzles(
    band,
    '',
    attempts.map((a) => a.id),
    needed,
  )
  const [open, show] = useState(ready)
  if (!open && ready) show(true)
  if (study) return <Openings />
  return open || ready ? <Session {...props} /> : <p className="meta">Loading puzzles…</p>
}

function Session({ page, initial }: Props) {
  const { go, queue, attempts, spar } = useApp()
  const today = page === 'today'
  const seen = attempts.map((a) => a.id)
  const completed = attempts.filter((a) => a.daily && day(a.at) === day())
  const [band, setBand] = useState(initial ? 0 : startBand)
  const [motif, filter] = useState('')
  const [source, setSource] = useState<Origin | ''>('')
  const [calculate, setCalc] = useState(false)
  const [revision, reset] = useState(0)
  const [skips, setSkips] = useState<string[]>([])
  const request = useRef(0)
  const { counts } = usePuzzles(
    today ? dailyBand(attempts) : band,
    today ? '' : motif,
    [...seen, ...skips],
    today || page === 'tactics',
    today ? '' : source,
  )
  const catalog = page === 'endgames' ? endings : page === 'history' ? historyPack : pool(band, motif, source)

  function daily(avoid?: string) {
    const due = queue.filter(
      (q) => reviewAt(attempts, q.id) <= Date.now() && q.id !== avoid && !skips.includes(q.id),
    )
    const slot = completed.length % 5
    if (slot < 2 && due.length) return due[0]
    if (slot === 3) return nextLine(attempts, avoid)
    if (slot === 4) return pick(endings, seen, avoid)
    const target = queue.find((q) => completed.some((a) => a.id === q.id))
    const related = target && followUp(target, [...seen, ...skips, avoid ?? ''])
    if (related) return related
    const preferred = pool(dailyBand(attempts))
    return pick(preferred.some((p) => !seen.includes(p.id)) ? preferred : pool(0), [...seen, ...skips], avoid)
  }
  const [d, choose] = useState<Drill>(() => initial ?? (today ? daily() : pick(catalog, seen)))
  const [done, complete] = useState(false)
  function change(next: Drill) {
    choose(next)
    reset((r) => r + 1)
  }
  function advance(skip = false) {
    if (skip) setSkips((prev) => [...prev, d.id])
    if (today && !skip && completed.length === 5) {
      complete(true)
      return
    }
    if (d.kind === 'Rematch' && !today) {
      go('queue')
      return
    }
    const following = catalog[(catalog.indexOf(d) + 1) % catalog.length]
    change(today ? daily(d.id) : page === 'tactics' ? pick(catalog, [...seen, ...skips], d.id) : following)
  }
  async function setPack(nextBand: number, nextMotif: string, nextSource = source) {
    const id = ++request.current
    setBand(nextBand)
    filter(nextMotif)
    setSource(nextSource)
    await loadPuzzles(nextBand, nextMotif, [...seen, ...skips], nextSource)
    if (id !== request.current) return
    const list = pool(nextBand, nextMotif, nextSource)
    if (list.length) change(pick(list, [...seen, ...skips]))
  }
  const filters = (
    <section className="card stack compact">
      <div className="switch">
        <Button
          className={!calculate ? 'active' : ''}
          onClick={() => {
            setCalc(false)
            change(d)
          }}
        >
          <Target />
          Practice
        </Button>
        <Button
          className={calculate ? 'active' : ''}
          onClick={() => {
            setCalc(true)
            change(d)
          }}
        >
          <Brain />
          Calculate
        </Button>
      </div>
      <select
        aria-label="Puzzle source"
        value={source}
        onChange={(e) => {
          const next = e.target.value as Origin | ''
          // Real games are few and mostly between 1000 and 1800, so start with all of them.
          void setPack(next === 'game' ? 0 : band, motif, next)
        }}
      >
        <option value="">Lichess puzzles and real games</option>
        <option value="lichess">Lichess puzzles</option>
        <option value="game">Real games</option>
      </select>
      <div className="row filters">
        <select
          aria-label="Puzzle difficulty"
          value={band}
          onChange={(e) => void setPack(+e.target.value, motif)}
        >
          {bands.map((b, i) => (
            <option key={b} value={i}>
              {b}
            </option>
          ))}
        </select>
        <select aria-label="Puzzle theme" value={motif} onChange={(e) => void setPack(band, e.target.value)}>
          <option value="">All themes</option>
          {motifs.map((m) => (
            <option key={m} value={m}>
              {label(m)}
            </option>
          ))}
        </select>
      </div>
      <span className="meta">
        {(counts?.total ?? catalog.length).toLocaleString()} positions ·{' '}
        {(counts?.unseen ?? catalog.filter((p) => !seen.includes(p.id)).length).toLocaleString()} unseen
      </span>
    </section>
  )
  if (page === 'tactics' && !catalog.length)
    return (
      <div className="stack">
        {filters}
        <p>There are no puzzles in this combination. Choose another source, theme or difficulty.</p>
      </div>
    )
  const study = (
    <section className="card stack compact">
      <select
        value={d.id}
        aria-label="Choose a lesson"
        onChange={(e) => change(catalog.find((p) => p.id === e.target.value)!)}
      >
        {catalog.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </select>
      {d.kind === 'History' && (
        <p>Guess the move from a historic game. The players and result appear after you commit.</p>
      )}
    </section>
  )
  const extras = (
    <section className="card stack compact">
      <Button className="plain" onClick={() => spar(d.fen)}>
        <Cpu />
        Spar from this position
      </Button>
    </section>
  )
  if (done)
    return (
      <section className="card stack summary">
        <Target size={40} />
        <h2>Daily goal complete</h2>
        <p>You found the first move in {completed.filter((a) => a.correct).length} of 5 exercises.</p>
        <Button variant="default" onClick={() => go('progress')}>
          View progress
        </Button>
        <Button variant="secondary" onClick={() => go('tactics')}>
          Keep practicing
        </Button>
      </section>
    )
  const shortcuts = (
    <div className="shortcuts">
      <Button onClick={() => go('openings')}>
        <Emblem name="openings" />
        <span>
          Openings<small>Study a line</small>
        </span>
      </Button>
      <Button onClick={() => go('queue')}>
        <Emblem name="queue" />
        <span>
          Game review<small>Import PGN</small>
        </span>
      </Button>
    </div>
  )
  const finishing = today && completed.length === 5 ? 'Finish session' : undefined
  const opening = openings.find((l) => l.id === d.id)
  if (opening)
    return (
      <OpeningDrill
        key={d.id + revision}
        line={opening}
        daily={today}
        header={<DailySummary count={completed.length} />}
        footer={shortcuts}
        next={() => advance()}
        nextLabel={finishing ?? 'Next exercise'}
        skip={() => advance(true)}
        again={() => change(d)}
      />
    )
  return (
    <Exercise
      drill={d}
      key={d.id + revision}
      calculation={calculate}
      retry={() => change(d)}
      daily={today}
      next={() => advance()}
      nextLabel={finishing ?? (page === 'queue' ? 'Back to queue' : undefined)}
      skip={page === 'queue' ? undefined : () => advance(true)}
      header={
        today ? (
          <DailySummary count={completed.length} />
        ) : page === 'tactics' ? (
          filters
        ) : page === 'queue' ? undefined : (
          study
        )
      }
      footer={today ? shortcuts : page === 'tactics' || page === 'queue' ? undefined : extras}
    />
  )
}

export function Progress() {
  const { attempts, go, queue } = useApp()
  const unique = new Set<string>()
  const first = attempts.filter((a) => {
    if (unique.has(a.id)) return false
    unique.add(a.id)
    return true
  })
  const due = queue.filter((d) => reviewAt(attempts, d.id) <= Date.now())
  const tiles = [
    ['Attempts', attempts.length, <Target key="t" />, 'green'],
    ['New positions', first.length, <Sparkles key="s" />, 'blue'],
    ['Repeats', attempts.length - first.length, <Repeat key="r" />, 'violet'],
    ['Hints used', attempts.reduce((s, a) => s + a.hints, 0), <Lightbulb key="l" />, 'amber'],
  ] as const
  return (
    <div className="stack">
      {!attempts.length && (
        <section className="card empty-state">
          <Emblem name="progress" />
          <div>
            <h3>No attempts yet</h3>
            <p>Solve a few exercises and your accuracy by category will show up here.</p>
          </div>
          <Button variant="default" onClick={() => go('today')}>
            <Play />
            Start daily training
          </Button>
        </section>
      )}
      <div className="stats">
        {tiles.map(([k, v, icon, tone]) => (
          <div className={'card stat ' + tone} key={k}>
            <span className="stat-icon">{icon}</span>
            <div>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          </div>
        ))}
      </div>
      <section className="card stack">
        <h2>First attempts</h2>
        {['Tactics', 'Opening', 'Endgame', 'History', 'Rematch'].map((kind) => {
          const group = first.filter((a) => a.kind === kind && a.correct !== null)
          const good = group.filter((a) => a.correct).length
          const pct = group.length ? Math.round((good / group.length) * 100) : 0
          return (
            <div key={kind} className="statrow">
              <b>{kind}</b>
              <div
                className="meter"
                role="progressbar"
                aria-label={kind + ' accuracy'}
                aria-valuemin={0}
                aria-valuemax={group.length}
                aria-valuenow={good}
              >
                <i style={{ width: pct + '%' }} />
              </div>
              <span>
                {group.length ? (
                  <>
                    {good}/{group.length} <small>· {pct}%</small>
                  </>
                ) : (
                  <small>No data</small>
                )}
              </span>
            </div>
          )
        })}
        <p className="meta">
          First move matched or accepted. An opening counts when the whole line was recalled. Unresolved lines
          are excluded.
        </p>
        <div className="breakdown">
          {(['line', 'reply', 'judgment'] as const).map((k, i) => {
            const set = first.filter((a) => a[k] !== undefined && a.correct !== null)
            return (
              <div key={k}>
                <small>{['Full tactical lines', 'Replies predicted', 'Endpoint evaluations'][i]}</small>
                <b>
                  {set.filter((a) => a[k]).length} <span>of {set.length}</span>
                </b>
              </div>
            )
          })}
        </div>
      </section>
      <Button variant="secondary" onClick={() => go('queue')}>
        <RotateCcw />
        {due.length} {due.length === 1 ? 'rematch' : 'rematches'} due
      </Button>
      <p className="meta">Progress and private games are saved in this browser.</p>
    </div>
  )
}
