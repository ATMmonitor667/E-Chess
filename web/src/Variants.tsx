import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Bot, ClipboardCopy, FileInput, FlipVertical2, Repeat, RotateCcw, Undo2, Users, X } from 'lucide-react'
import { IconButton, clickSound } from './Board'
import { Piece } from './Piece'
import { useApp } from './store'
import { VBoard, type Mark } from './VBoard'
import { PieceGuide } from './PieceGuide'
import { newPieces } from './guide'
import './pocket.css'
import {
  apply,
  botMove,
  gameRecord,
  inCheck,
  kingOf,
  legal,
  pieceNames,
  readPosition,
  san,
  setup,
  shuffledStart,
  shuffleLabel,
  status,
  variants,
  toFen,
  type Position,
  type Side,
  type VMove,
} from './fairy'

// A fresh worker per move keeps large boards responsive and makes cancelling final.
function askBot(pos: Position, level: number, signal: AbortSignal) {
  return new Promise<VMove | undefined>((resolve) => {
    let worker: Worker | undefined
    try {
      worker = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' })
    } catch {
      /* Fall back to the main thread below. */
    }
    if (!worker) {
      setTimeout(() => !signal.aborted && resolve(botMove(pos, level)), 30)
      return
    }
    const w = worker
    signal.addEventListener('abort', () => w.terminate())
    w.onmessage = (e: MessageEvent<{ move?: VMove }>) => {
      w.terminate()
      resolve(e.data.move)
    }
    w.onerror = () => {
      w.terminate()
      if (!signal.aborted) resolve(botMove(pos, level))
    }
    w.postMessage({ id: 0, pos, level })
  })
}
const families = [
  ['Lab', 'E-Chess boards'],
  ['Classic', 'Classic variants'],
  ['Tactics', 'Tactics variants'],
] as const

/** start is missing on results saved before shuffled starts existed: those were standard starts. */
type Played = { id: string; at: number; result: string; opponent: string; start?: 'standard' | 'shuffled' }
// Variants whose piece guide has been opened automatically once.
const seenKey = 'e-chess-guide-seen-v1'
function seenGuides(): string[] {
  try {
    return JSON.parse(localStorage.getItem(seenKey) ?? '[]')
  } catch {
    return []
  }
}
function markSeen(id: string) {
  try {
    localStorage.setItem(seenKey, JSON.stringify([...new Set([...seenGuides(), id])]))
  } catch {
    /* Storage blocked: the guide may open again next visit. */
  }
}
/** Groups moves into turns: in Double move a second move joins the first. */
function turns(positions: Position[], moves: string[]) {
  const out: string[] = []
  moves.forEach((m, i) => {
    if (positions[i]?.second && out.length) out[out.length - 1] += ', ' + m
    else out.push(m)
  })
  return out
}
const storage = 'e-chess-variants-v1'
function load(): Played[] {
  try {
    return JSON.parse(localStorage.getItem(storage) ?? '[]')
  } catch {
    return []
  }
}
const levels = ['Two players', 'Bot · easy', 'Bot · medium', 'Bot · hard']

export function Variants() {
  const { settings } = useApp()
  const [id, choose] = useState('wizard')
  const [opponent, setOpponent] = useState(2)
  const [color, setColor] = useState<Side>('w')
  const [shuffled, setShuffled] = useState(false)
  const [dropping, setDropping] = useState<string>()
  const [guideOpen, setGuideOpen] = useState(() => !seenGuides().includes('wizard'))
  useEffect(() => {
    if (guideOpen) markSeen(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [game, setGame] = useState(() => ({
    positions: [setup(variants[0])],
    moves: [] as string[],
    last: [] as number[],
  }))
  const [selected, select] = useState<number>()
  const [promo, setPromo] = useState<VMove[]>()
  const [flipped, flip] = useState(false)
  const [records, setRecords] = useState(load)
  const [thinking, think] = useState(false)
  const [pasted, paste] = useState('')
  const [note, setNote] = useState('')
  const rules = variants.find((v) => v.id === id)!
  const pos = game.positions.at(-1)!
  const st = useMemo(() => status(pos), [pos])
  const bot = opponent > 0 ? (color === 'w' ? 'b' : 'w') : undefined
  const moves = useMemo(() => (st.over ? [] : legal(pos)), [pos, st.over])

  const isShuffled = rules.back === 'random' || shuffled
  /** Starts a new game. same keeps the current starting position; otherwise shuffled starts reshuffle. */
  function restart(next = id, side = color, mix = shuffled, same = false) {
    const r = variants.find((v) => v.id === next)!
    const start = same ? game.positions[0] : mix && r.back !== 'random' ? shuffledStart(r) : setup(r)
    setGame({ positions: [start], moves: [], last: [] })
    setNote('')
    select(undefined)
    setPromo(undefined)
    setDropping(undefined)
    flip(side === 'b')
  }
  function pick(next: string) {
    choose(next)
    restart(next)
    const r = variants.find((v) => v.id === next)!
    // Open the piece guide by itself the first time a variant with new pieces is chosen.
    const fresh = newPieces(r).length > 0 && !seenGuides().includes(next)
    setGuideOpen(fresh)
    if (fresh) markSeen(next)
  }
  function play(m: VMove) {
    const text = san(pos, m)
    const next = apply(pos, m)
    const s = status(next)
    if (s.over) {
      const result = s.winner ? (s.winner === 'w' ? '1-0' : '0-1') : '½-½'
      const list = [
        ...load(),
        { id: pos.rules.id, at: Date.now(), result, opponent: levels[opponent], start: isShuffled ? ('shuffled' as const) : ('standard' as const) },
      ].slice(-200)
      try {
        localStorage.setItem(storage, JSON.stringify(list))
      } catch {
        /* Session only. */
      }
      setRecords(list)
    }
    setGame((g) => ({ positions: [...g.positions, next], moves: [...g.moves, text], last: [m.from, m.to] }))
    if (settings.sound) clickSound()
    select(undefined)
    setPromo(undefined)
    setDropping(undefined)
  }
  useEffect(() => {
    if (!bot || pos.turn !== bot || st.over) return
    think(true)
    const request = new AbortController()
    const started = Date.now()
    askBot(pos, opponent, request.signal).then((m) => {
      if (request.signal.aborted) return
      // A short pause so instant replies still read as a move.
      setTimeout(() => {
        if (request.signal.aborted) return
        think(false)
        if (m) play(m)
      }, Math.max(0, 280 - (Date.now() - started)))
    })
    return () => {
      request.abort()
      think(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, bot, st.over, opponent])

  function click(i: number) {
    if (st.over || (bot && pos.turn === bot)) return
    const p = pos.board[i]
    if (dropping) {
      const drop = moves.find((m) => m.drop && m.piece === dropping && m.to === i)
      setDropping(undefined)
      if (drop) return play(drop)
    }
    if (selected !== undefined) {
      const options = target(selected, i)
      if (options.length > 1) return setPromo(options)
      if (options[0]) return play(options[0])
    }
    select(p?.color === pos.turn && selected !== i ? i : undefined)
  }
  /** Moves from one square to another. Castling also works by moving the king onto its own rook. */
  function target(from: number, to: number) {
    const castle = moves.filter((m) => m.from === from && m.rook?.[0] === to)
    return castle.length ? castle : moves.filter((m) => m.from === from && m.to === to && !m.drop)
  }
  const marks: Record<number, Mark[]> = {}
  const add = (i: number, m: Mark) => (marks[i] = [...(marks[i] ?? []), m])
  game.last.forEach((i) => add(i, 'last'))
  if (selected !== undefined) {
    add(selected, 'selected')
    moves.filter((m) => m.from === selected).forEach((m) => add(m.to, 'dot'))
    moves.filter((m) => m.from === selected && m.rook).forEach((m) => add(m.rook![0], 'target'))
  }
  if (dropping) moves.filter((m) => m.drop && m.piece === dropping).forEach((m) => add(m.to, 'dot'))
  if (!rules.antichess && inCheck(pos)) add(kingOf(pos, pos.turn), 'checked')
  if (rules.goal === 'hill') [27, 28, 35, 36].forEach((i) => add(i, 'target'))
  const turnName = pos.turn === 'w' ? 'White' : 'Black'
  const verdict = st.over
    ? (st.winner ? (st.winner === 'w' ? 'White' : 'Black') + ' wins by ' : 'Draw by ') + st.reason
    : thinking
      ? 'Bot is thinking…'
      : turnName + (pos.second ? ' · second move' : ' to move') + (!rules.antichess && inCheck(pos) ? ' · check' : '')
  const mine = records.filter((r) => r.id === id && (r.start ?? 'standard') === (isShuffled ? 'shuffled' : 'standard'))
  const undo = () => {
    setGame((g) => {
      // Against the bot, go back to the start of your own turn.
      let n = g.positions.length - 1
      if (bot) while (n > 1 && (g.positions[n - 1].turn === bot || g.positions[n - 1].second)) n--
      n = Math.max(1, n)
      return { positions: g.positions.slice(0, n), moves: g.moves.slice(0, n - 1), last: [] }
    })
    select(undefined)
    setDropping(undefined)
  }
  function copy(text: string, done: string) {
    navigator.clipboard?.writeText(text).then(
      () => setNote(done),
      () => setNote(text),
    ) ?? setNote(text)
  }
  function record() {
    const result = st.over ? (st.winner ? (st.winner === 'w' ? '1-0' : '0-1') : '1/2-1/2') : '*'
    return gameRecord(rules, game.positions[0], turns(game.positions, game.moves), result)
  }
  function loadPosition() {
    const loaded = readPosition(pasted, rules)
    if (typeof loaded === 'string') return setNote(loaded)
    setGame({ positions: [loaded], moves: [], last: [] })
    select(undefined)
    setPromo(undefined)
    setNote('Position loaded. ' + (loaded.turn === 'w' ? 'White' : 'Black') + ' to move.')
  }

  return (
    <div className="workspace variants">
      <section className="playarea">
        <VBoard
          width={rules.width}
          height={rules.height}
          cells={pos.board}
          flipped={flipped}
          marks={marks}
          onSquare={click}
          canDrag={(i) => !st.over && !(bot && pos.turn === bot) && pos.board[i]?.color === pos.turn}
          onLift={select}
          onDrop={(from, to) => {
            const options = target(from, to)
            if (options.length > 1) return setPromo(options)
            if (options[0]) return play(options[0])
            select(pos.board[to]?.color === pos.turn ? to : undefined)
          }}
          label={rules.name + ' board'}
          overlay={
            promo && (
              <div className="overlay">
                {promo.map((m) => (
                  <Button
                    key={m.promo}
                    aria-label={'Promote to ' + pieceNames[m.promo!]}
                    onClick={() => play(m)}
                  >
                    <Piece style={settings.pieces} type={m.promo!} color={pos.turn} />
                  </Button>
                ))}
                <IconButton label="Cancel promotion" onClick={() => setPromo(undefined)}>
                  <X />
                </IconButton>
              </div>
            )
          }
          controls={
            <>
              <IconButton label="Flip board" onClick={() => flip(!flipped)}>
                <FlipVertical2 />
              </IconButton>
              <IconButton label="Take back" onClick={game.moves.length && !thinking ? undo : undefined}>
                <Undo2 />
              </IconButton>
              <span className="status">{verdict}</span>
              <IconButton label="Same start again" onClick={() => restart(id, color, shuffled, true)}>
                <Repeat />
              </IconButton>
              <IconButton label={isShuffled ? 'New game with a new shuffle' : 'New game'} onClick={() => restart()}>
                <RotateCcw />
              </IconButton>
            </>
          }
        />
        {pos.pocket && (
          <div className="pockets" aria-label="Pockets">
            {(['w', 'b'] as Side[]).map((c) => (
              <div key={c} className="pocket row">
                <small className="meta">{c === 'w' ? 'White' : 'Black'} pocket</small>
                {[...new Set(pos.pocket![c])].map((t) => {
                  const count = [...pos.pocket![c]].filter((x) => x === t).length
                  const mineToDrop = c === pos.turn && !st.over && !(bot && pos.turn === bot)
                  return (
                    <button
                      key={t}
                      type="button"
                      className={'pocket-piece' + (dropping === t && c === pos.turn ? ' active' : '')}
                      disabled={!mineToDrop}
                      aria-label={'Drop ' + pieceNames[t] + (count > 1 ? ', ' + count + ' in pocket' : '')}
                      onClick={() => {
                        select(undefined)
                        setDropping(dropping === t ? undefined : t)
                      }}
                    >
                      <Piece style={settings.pieces} type={t} color={c} />
                      {count > 1 && <b>{count}</b>}
                    </button>
                  )
                })}
                {!pos.pocket![c] && <small className="meta">empty</small>}
              </div>
            ))}
          </div>
        )}
      </section>
      <aside className="panel">
        <section className="card stack">
          <Badge className="tag">Variant lab · {rules.short}</Badge>
          <h2>{rules.name}</h2>
          <p>{rules.blurb}</p>
          {rules.trains && (
            <p className="trains">
              <b>Trains:</b> {rules.trains}
            </p>
          )}
          <div className="switch row" role="radiogroup" aria-label="Starting position">
            {rules.back === 'random' ? (
              <small className="meta">Every game starts from a new Chess960 shuffle.</small>
            ) : (
              ([false, true] as const).map((mix) => (
                <Button
                  key={String(mix)}
                  role="radio"
                  aria-checked={shuffled === mix}
                  className={shuffled === mix ? 'active' : ''}
                  onClick={() => {
                    setShuffled(mix)
                    restart(id, color, mix)
                  }}
                >
                  {mix ? shuffleLabel(rules) + ' start' : 'Standard start'}
                </Button>
              ))
            )}
          </div>
          {newPieces(rules).length > 0 && (
            <Button
              className="secondary row"
              onClick={() => {
                setGuideOpen(true)
                requestAnimationFrame(() => document.getElementById('piece-guide')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
              }}
            >
              <BookOpen size={16} /> How the new pieces move
            </Button>
          )}
          {families.map(([family, title]) => (
            <div key={family} className="stack variant-family">
              <small className="meta">{title}</small>
              <div className="variant-list" role="radiogroup" aria-label={title}>
                {variants
                  .filter((v) => v.family === family)
                  .map((v) => (
                    <Button
                      key={v.id}
                      role="radio"
                      aria-checked={v.id === id}
                      className={v.id === id ? 'active' : ''}
                      onClick={() => pick(v.id)}
                    >
                      <b>{v.name}</b>
                      <small>{v.short}</small>
                    </Button>
                  ))}
              </div>
            </div>
          ))}
          <label>
            Opponent
            <select
              value={opponent}
              onChange={(e) => {
                setOpponent(+e.target.value)
                restart()
              }}
            >
              {levels.map((l, i) => (
                <option key={l} value={i}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {opponent > 0 && (
            <div className="switch row">
              {(['w', 'b'] as Side[]).map((c) => (
                <Button
                  key={c}
                  className={color === c ? 'active' : ''}
                  onClick={() => {
                    setColor(c)
                    restart(id, c)
                  }}
                >
                  Play {c === 'w' ? 'White' : 'Black'}
                </Button>
              ))}
            </div>
          )}
          {rules.checks && (
            <div className="checks row">
              {(['w', 'b'] as Side[]).map((c) => (
                <span key={c}>
                  {c === 'w' ? 'White' : 'Black'} checks{' '}
                  {Array.from({ length: rules.checks! }, (_, i) => (
                    <i key={i} className={i < pos.checks[c] ? 'on' : ''} />
                  ))}
                </span>
              ))}
            </div>
          )}
          {st.over && <div className="result">{verdict}</div>}
          <ol className="movelist">
            {turns(game.positions, game.moves).map((m, i, all) =>
              i % 2 ? null : (
                <li key={i}>
                  <span>{i / 2 + 1}.</span> {m} {all[i + 1] ?? ''}
                </li>
              ),
            )}
          </ol>
          <p className="meta">
            {opponent ? <Bot size={15} /> : <Users size={15} />}{' '}
            {opponent
              ? 'The bot is an experimental material-and-activity search, not a strength rating.'
              : 'Pass the device after each move.'}{' '}
            {mine.length > 0 &&
              (isShuffled ? 'Shuffled starts played: ' : 'Played here: ') +
                mine.length +
                ' · White ' +
                mine.filter((r) => r.result === '1-0').length +
                ' · Black ' +
                mine.filter((r) => r.result === '0-1').length +
                ' · Draws ' +
                mine.filter((r) => r.result === '½-½').length +
                '.'}
          </p>
        </section>
        <details className="card rules">
          <summary>Save or load a position</summary>
          <div className="stack">
            <div className="row">
              <Button className="secondary row" onClick={() => copy(toFen(pos), 'Position copied.')}>
                <ClipboardCopy size={16} /> Copy position
              </Button>
              <Button className="secondary row" onClick={() => copy(record(), 'Game record copied.')}>
                <ClipboardCopy size={16} /> Copy game record
              </Button>
            </div>
            <textarea
              aria-label="Position to load"
              rows={2}
              value={pasted}
              placeholder={'FEN for a ' + rules.width + ' × ' + rules.height + ' board, for example ' + toFen(setup(rules)).split(' ').slice(0, 2).join(' ')}
              onChange={(e) => paste(e.target.value)}
            />
            <Button className="secondary row" disabled={!pasted.trim()} onClick={loadPosition}>
              <FileInput size={16} /> Load into {rules.name}
            </Button>
            {note && <p className="meta">{note}</p>}
          </div>
        </details>
        <details
          id="piece-guide"
          className="card rules"
          open={guideOpen}
          onToggle={(e) => setGuideOpen((e.target as HTMLDetailsElement).open)}
        >
          <summary>{newPieces(rules).length ? 'How the new pieces move' : 'What changes in ' + rules.name}</summary>
          <PieceGuide key={rules.id} rules={rules} />
        </details>
        <details className="card rules">
          <summary>Rules</summary>
          <ul>
            {rules.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <p className="meta">
            Prototype rules: balance and starting setups are hypotheses. Scores here stay out of the training
            dashboard.
          </p>
        </details>
      </aside>
    </div>
  )
}
