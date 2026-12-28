import { useEffect, useRef, useState } from 'react'
import type { Color } from 'chess.js'
import { AudioLines, ChevronRight, Undo2, Volume2, VolumeX } from 'lucide-react'
import { play } from './chess'
import { analyze, type Analysis } from './engine'
import { explain, explainReply, grades, spoken, type Note, type Verdict } from './explain'
import { canSpeak, hush, say, useVoices } from './voice'
import { IconButton } from './Board'
import { Button } from './components/ui/button'

type Prefs = { on: boolean; muted: boolean; pause: boolean; full: boolean; voice: string; rate: number }
const storageKey = 'e-chess-coach-v1'
function read(): Prefs {
  const initial = { on: false, muted: false, pause: true, full: true, voice: '', rate: 1 }
  try {
    return { ...initial, ...JSON.parse(localStorage.getItem(storageKey) ?? '{}') }
  } catch {
    return initial
  }
}
export function useCoachPrefs() {
  const [prefs, set] = useState(read)
  function change(values: Partial<Prefs>) {
    const next = { ...prefs, ...values }
    set(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      /* Session only. */
    }
  }
  return [prefs, change] as const
}

export function CoachToggle({ on, change }: { on: boolean; change: (on: boolean) => void }) {
  return (
    <label className="coach-toggle">
      <AudioLines />
      <span>
        <strong>Voice coach</strong>
        <small>Explains each move</small>
      </span>
      <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} />
    </label>
  )
}

function script(v: Verdict, full: boolean) {
  const parts = full ? v.sections : v.sections.filter((s, i) => !i || s.title.startsWith('Stronger'))
  return spoken([v.san + '.', grades[v.grade] + '.', ...parts.map((s) => s.text)].join(' '))
}
type Prepared = { before: Analysis; best: Analysis }

export function useCoach({
  start,
  moves,
  player,
  playing,
}: {
  start: string
  moves: string[]
  player: Color
  playing: boolean
}) {
  const [prefs, change] = useCoachPrefs()
  const [verdicts, record] = useState<Record<string, Verdict | null>>({})
  const [notes, jot] = useState<Record<string, Note>>({})
  // The engine's view of each position, from the player's side. The evaluation bar shows it too.
  const [scores, keep] = useState<Record<string, Analysis>>({})
  const [released, release] = useState('')
  const latest = useRef({ prefs, verdicts, scores })
  latest.current = { prefs, verdicts, scores }
  const pending = useRef(new Map<string, { result: Promise<Prepared>; request: AbortController }>())
  const id = moves.join(' ')
  const board = play(start, moves)
  const ended = board.isGameOver()
  const yours = board.turn() === player
  const judged = verdicts[id]
  const { on } = prefs

  // The position is analyzed while the player thinks, so the verdict is ready soon after the move.
  function prepare(line: string[]) {
    const key = line.join(' ')
    const known = pending.current.get(key)
    if (known) return known.result
    const request = new AbortController()
    const result = analyze(start, line, player, request.signal, 20, 150000).then(async (before) => ({
      before,
      best: await analyze(start, [...line, before.line[0]], player, request.signal, 20, 100000),
    }))
    pending.current.set(key, { result, request })
    result.catch(() => pending.current.delete(key))
    return result
  }
  // Short engine lines often stop before the point becomes visible.
  async function extend(line: string[], result: Analysis, signal: AbortSignal) {
    if (result.line.length > 4) return result
    const more = await analyze(start, [...line, ...result.line], player, signal, 20, 60000)
    return { ...result, line: [...result.line, ...more.line].slice(0, 8) }
  }

  useEffect(() => {
    if (!on || !playing || !yours || ended) return
    let current = true
    prepare(moves)
      .then(({ before }) => {
        if (!current) return
        keep((all) => ({ ...all, [id]: before }))
        if (!moves.length || notes[id]) return
        const previous = moves.slice(0, -1).join(' ')
        const { prefs, verdicts, scores } = latest.current
        const note = explainReply(start, moves, before, scores[previous], verdicts[previous])
        jot((all) => ({ ...all, [id]: note }))
        if (!prefs.muted) say(spoken(note.text), prefs.voice, prefs.rate, true)
      })
      .catch(() => {
        /* The next verdict reports the failure. */
      })
    return () => {
      current = false
    }
  }, [on, playing, yours, ended, id])
  useEffect(() => {
    if (!on || yours || !moves.length || judged !== undefined) return
    const request = new AbortController()
    const { signal } = request
    hush()
    async function judge() {
      const line = moves.slice(0, -1)
      const { before, best } = await prepare(line)
      signal.throwIfAborted()
      const same = before.line[0] === moves.at(-1)
      let after = same ? best : await analyze(start, moves, player, signal, 20, 100000)
      keep((all) => ({ ...all, [id]: after }))
      const recent = [2, 4, 6].flatMap(
        (n) => latest.current.verdicts[moves.slice(0, -n).join(' ')]?.topics ?? [],
      )
      let verdict = explain({ start, moves, before, best, after, recent })
      if (verdict.bad) {
        const [top, reply] = await Promise.all([
          extend([...line, before.line[0]], best, signal),
          extend(moves, after, signal),
        ])
        after = reply
        verdict = explain({ start, moves, before, best: top, after, recent })
      }
      if (signal.aborted) return
      record((all) => ({ ...all, [id]: verdict }))
      const { prefs } = latest.current
      if (!prefs.muted) say(script(verdict, prefs.full), prefs.voice, prefs.rate)
    }
    judge().catch(() => {
      if (!signal.aborted) record((all) => ({ ...all, [id]: null }))
    })
    return () => request.abort()
  }, [on, yours, id, judged === undefined])
  useEffect(() => {
    const searches = pending.current
    return () => {
      hush()
      for (const { request } of searches.values()) request.abort()
      searches.clear()
    }
  }, [])

  const waiting = on && !yours && moves.length > 0
  const paused =
    waiting &&
    !ended &&
    prefs.pause &&
    released !== id &&
    !!judged &&
    ['mistake', 'blunder'].includes(judged.grade)
  return {
    prefs,
    change(values: Partial<Prefs>) {
      if (values.on === false || values.muted) hush()
      change(values)
    },
    paused,
    // The opponent waits for the verdict, and after a mistake for the player's choice.
    hold: waiting && !ended && (judged === undefined || paused),
    release: () => {
      hush()
      release(id)
    },
    at: (count: number) => verdicts[moves.slice(0, count).join(' ')],
    note: (count: number) => notes[moves.slice(0, count).join(' ')],
    score: scores[id],
    // After a take back, everything later is explained afresh, even if the same move is played.
    forget(count: number) {
      hush()
      const kept = moves.slice(0, count).join(' ').length
      const trim = <T,>(all: Record<string, T>) =>
        Object.fromEntries(Object.entries(all).filter(([key]) => key.length <= kept))
      record(trim)
      jot(trim)
      release('')
    },
  }
}

export function CoachPanel({
  coach,
  count,
  yours,
  reviewing,
  retry,
}: {
  coach: ReturnType<typeof useCoach>
  count: number
  // True when the player is to move in the position shown.
  yours: boolean
  reviewing: boolean
  retry: () => void
}) {
  const voices = useVoices()
  const text = useRef<HTMLDivElement>(null)
  const { prefs, change, paused } = coach
  useEffect(() => {
    if (text.current) text.current.scrollTop = 0
  }, [count])
  if (!prefs.on) return <CoachToggle on={false} change={(on) => change({ on })} />
  // After the opponent replies, the panel keeps showing the player's own last move.
  const verdict = coach.at(yours ? count - 1 : count)
  const note = yours ? coach.note(count) : undefined
  const checking = verdict === undefined && !yours && count > 0 && !reviewing
  const repeat = (
    voice = prefs.voice,
    rate = prefs.rate,
    text = verdict ? script(verdict, prefs.full) : '',
  ) => say(text, voice, rate)
  return (
    <section className="coach" aria-label="Voice coach">
      <div className="row between">
        <h3>
          <AudioLines /> Voice coach
        </h3>
        <span className="row">
          {canSpeak && (
            <IconButton
              label={prefs.muted ? 'Unmute coach' : 'Mute coach'}
              onClick={() => change({ muted: !prefs.muted })}
            >
              {prefs.muted ? <VolumeX /> : <Volume2 />}
            </IconButton>
          )}
        </span>
      </div>
      <div
        className="coach-text"
        ref={text}
        tabIndex={0}
        aria-label="Explanation"
        aria-live={prefs.muted || !canSpeak ? 'polite' : 'off'}
      >
        {verdict ? (
          <>
            <p className={'grade ' + verdict.grade}>
              {verdict.san} · {grades[verdict.grade]}
            </p>
            {verdict.sections.map((s) => (
              <div key={s.title}>
                <h4>{s.title}</h4>
                <p>{s.text}</p>
              </div>
            ))}
          </>
        ) : (
          <p>
            {checking
              ? 'Checking your move…'
              : verdict === null
                ? 'The engine could not check that move.'
                : reviewing
                  ? 'No explanation was recorded for this move.'
                  : 'Play a move and I will explain it.'}
          </p>
        )}
        {note && (
          <div className="coach-note">
            <h4>Your turn</h4>
            <p>{note.text}</p>
          </div>
        )}
      </div>
      {paused && !reviewing && (
        <div className="row">
          <Button variant="default" onClick={retry}>
            <Undo2 />
            Try again
          </Button>
          <Button variant="secondary" onClick={coach.release}>
            Play on
            <ChevronRight />
          </Button>
        </div>
      )}
      {verdict && canSpeak && (
        <Button className="link" onClick={() => repeat()}>
          Hear it again
        </Button>
      )}
      <details>
        <summary>Coach settings</summary>
        <div className="stack">
          {canSpeak ? (
            <>
              <label>
                Voice
                <select
                  value={voices.some((v) => v.name === prefs.voice) ? prefs.voice : (voices[0]?.name ?? '')}
                  onChange={(e) => {
                    change({ voice: e.target.value })
                    repeat(e.target.value, prefs.rate, 'This is how I will explain your moves.')
                  }}
                >
                  {!voices.length && <option value="">Browser default</option>}
                  {voices.map((v) => (
                    <option key={v.name}>{v.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Speed
                <select value={prefs.rate} onChange={(e) => change({ rate: +e.target.value })}>
                  <option value={0.85}>Slower</option>
                  <option value={1}>Normal</option>
                  <option value={1.2}>Faster</option>
                </select>
              </label>
            </>
          ) : (
            <p>This browser has no speech, so explanations are shown as text.</p>
          )}
          <label className="row between">
            Read the full explanation aloud
            <input
              type="checkbox"
              checked={prefs.full}
              onChange={(e) => change({ full: e.target.checked })}
            />
          </label>
          <label className="row between">
            Pause after mistakes
            <input
              type="checkbox"
              checked={prefs.pause}
              onChange={(e) => change({ pause: e.target.checked })}
            />
          </label>
          <Button className="link" onClick={() => change({ on: false })}>
            Turn coach off
          </Button>
        </div>
      </details>
    </section>
  )
}
