import { Button } from './components/ui/button'
import { useState } from 'react'
import {
  Bookmark,
  BookmarkPlus,
  Check,
  ClipboardPaste,
  Cpu,
  FileUp,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Board, IconButton } from './Board'
import { gameAt, importGame, label, makeCard, motifs, reviewAt } from './chess'
import { useApp } from './store'
import { sample } from './study'

export function Queue() {
  const { game, save, queue, attempts, go, spar } = useApp()
  const [editing, edit] = useState(!game)
  const [text, write] = useState('')
  const [error, warn] = useState('')
  const [index, seek] = useState(0)
  const [theme, setTheme] = useState('fork')
  const [remove, confirm] = useState('')
  const [file, pick] = useState('')
  function load(pgn: string) {
    try {
      const imported = importGame(pgn)
      save({ game: imported })
      edit(false)
      seek(0)
      warn('')
      write('')
    } catch (e) {
      warn((e as Error).message)
    }
  }
  const saved = (
    <section className="card stack compact">
      <div className="row between">
        <h3>Saved positions · {queue.length}</h3>
        {!editing && (
          <Button className="link" onClick={() => edit(true)}>
            <Plus size={16} />
            Import PGN
          </Button>
        )}
      </div>
      {!queue.length && (
        <div className="empty-hint">
          <Bookmark />
          <p>Bookmark a position before your move. Replay it later and test the same idea in a new puzzle.</p>
        </div>
      )}
      {queue.map((q) => {
        const at = reviewAt(attempts, q.id)
        const subtitle = (q.fen.split(' ')[1] === 'w' ? 'White' : 'Black') + ' · Move ' + q.fen.split(' ')[5]
        return (
          <div className="row between saved" key={q.id}>
            <Button className="stack" onClick={() => go('queue', q)}>
              {q.title}
              <small>
                {subtitle} · {at === 0 ? 'New' : at <= Date.now() ? 'Due' : new Date(at).toLocaleDateString()}
              </small>
            </Button>
            {remove === q.id ? (
              <>
                <Button
                  className="link"
                  onClick={() => {
                    save({ queue: queue.filter((p) => p.id !== q.id) })
                    confirm('')
                  }}
                >
                  Remove
                </Button>
                <Button className="link" onClick={() => confirm('')}>
                  Cancel
                </Button>
              </>
            ) : (
              <IconButton label="Remove bookmark" onClick={() => confirm(q.id)}>
                <Trash2 />
              </IconButton>
            )}
          </div>
        )
      })}
    </section>
  )
  if (!game || editing)
    return (
      <div className="queue-layout">
        <section className="card stack">
          <h2>Review a finished game</h2>
          <p>
            Paste a single completed PGN or choose a file. Games stay in this browser. Importing replaces the
            current replay and keeps your bookmarks.
          </p>
          <textarea
            rows={9}
            placeholder="1. e4 e5 2. Nf3 …"
            aria-label="Completed PGN"
            value={text}
            onChange={(e) => {
              warn('')
              write(e.target.value)
            }}
          />
          <label className="filepick">
            <FileUp />
            <span>
              {file || 'Choose a PGN file'}
              <small>{file ? 'Loaded into the box above' : '.pgn or .txt, under 100 KB'}</small>
            </span>
            <input
              type="file"
              aria-label="Choose PGN file"
              accept=".pgn,.txt"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) {
                  if (f.size > 100000) return warn('Choose a game under 100 KB.')
                  write(await f.text())
                  pick(f.name)
                  warn('')
                }
              }}
            />
          </label>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <Button variant="default" onClick={() => load(text)}>
            <ClipboardPaste />
            Import game
          </Button>
          <Button variant="secondary" onClick={() => load(sample)}>
            Try a sample game
          </Button>
          {game && (
            <Button className="plain" onClick={() => edit(false)}>
              Return to replay
            </Button>
          )}
        </section>
        {saved}
      </div>
    )
  const board = gameAt(game, index)
  const card = makeCard(game, index, theme)
  const exists = queue.find((q) => q.id === card.id)
  const full = queue.filter((q) => q.source === card.source).length >= 3
  const length = game.moves.length
  const finished = index === length || board.isGameOver()
  return (
    <Board
      fen={board.fen()}
      last={card.last}
      player="w"
      back={index ? () => seek(index - 1) : undefined}
      first={index ? () => seek(0) : undefined}
      next={index < length ? () => seek(index + 1) : undefined}
      end={index < length ? () => seek(length) : undefined}
    >
      <section className="card stack compact">
        <h3>
          {game.name} · {game.result}
        </h3>
        <p>Choose the position just before your move.</p>
        <div className="moves scroll">
          {game.moves.map((move, i) => {
            const count = i + (game.start.split(' ')[1] === 'b' ? 1 : 0)
            return (
              <Button className={i + 1 === index ? 'active' : ''} key={i} onClick={() => seek(i + 1)}>
                {count % 2 ? '' : Number(game.start.split(' ')[5]) + count / 2 + '. '}
                {move}
              </Button>
            )
          })}
        </div>
        <span className="mini">
          {index} / {length} plies · {board.turn() === 'w' ? 'White' : 'Black'} to move
        </span>
        <label>
          Practice theme
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            {motifs.map((m) => (
              <option key={m} value={m}>
                {label(m)}
              </option>
            ))}
          </select>
        </label>
        {exists ? (
          <Button variant="default" onClick={() => go('queue', exists)}>
            <RotateCcw />
            Start rematch
          </Button>
        ) : (
          <Button
            variant="default"
            disabled={finished || full}
            onClick={() => save({ queue: [card, ...queue] })}
          >
            {full ? (
              <>
                <Check />
                Three bookmarks saved
              </>
            ) : (
              <>
                <BookmarkPlus />
                Bookmark position
              </>
            )}
          </Button>
        )}
        <Button variant="secondary" disabled={finished} onClick={() => spar(board.fen())}>
          <Cpu />
          Play from here
        </Button>
      </section>
      {saved}
    </Board>
  )
}
