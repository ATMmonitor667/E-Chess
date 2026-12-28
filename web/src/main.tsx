import { Input } from './components/ui/input'
import { Badge } from './components/ui/badge'
import { Kbd } from './components/ui/kbd'
import { PlayRoom } from './PlayRoom'
import { Button } from './components/ui/button'
import { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Box, Check, ChevronDown, Flame, Menu, Palette, Settings2, X, Pencil } from 'lucide-react'
import { Emblem } from './Artwork'
import { Piece } from './Piece'
import type { Color } from 'chess.js'
import { day, type Drill, type Page } from './chess'
import { Provider, useApp } from './store'
import { Training, Progress } from './Training'
import { Queue } from './Queue'
import { Racer } from './Racer'
import { Spar } from './Spar'
import { Lab } from './Lab'
import { Variants } from './Variants'
import { Arena } from './Arena'
import { IconButton } from './Board'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/fraunces/index.css'
import './style.css'
import './studio.css'
import './openings.css'
import './coach.css'

const links: [Page, string][] = [
  ['play', 'Play chess'],
  ['today', 'Daily training'],
  ['tactics', 'Tactics'],
  ['racer', 'Tactics racer'],
  ['openings', 'Openings'],
  ['endgames', 'Endgames'],
  ['spar', 'Engine sparring'],
  ['history', 'History lessons'],
  ['arena', 'Creative modes'],
  ['queue', 'Rematch queue'],
  ['progress', 'Progress'],
  ['variants', 'Variant games'],
  ['lab', 'Piece forge'],
]
const groups: [string, Page[]][] = [
  ['Train', ['today', 'tactics', 'racer', 'spar', 'endgames']],
  ['Study', ['openings', 'history', 'queue']],
  ['Lab', ['variants', 'arena', 'lab']],
]
const titleOf = (id: Page) => links.find(([page]) => page === id)![1]
type Route = { page: Page; drill?: Drill; start?: string; color?: Color }

function Preferences({ close, appearance }: { close: () => void; appearance: boolean }) {
  const { settings, configure } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onClose={close}>
      <div className="stack">
        <div className="row between">
          <h2>{appearance ? 'Appearance' : 'Settings'}</h2>
          <IconButton label="Close" onClick={close}>
            <X />
          </IconButton>
        </div>
        {appearance ? (
          <>
            <div className="choices" aria-label="Themes">
              {(['Studio', 'Classic', 'Space', 'Aurora'] as const).map((theme) => (
                <Button
                  key={theme}
                  aria-pressed={settings.theme === theme}
                  onClick={() =>
                    configure({
                      theme,
                      palette: theme === 'Studio' ? 'Iris' : theme === 'Classic' ? 'Sage' : 'Translucent',
                    })
                  }
                >
                  <span className={'preview ' + theme}>{settings.theme === theme && <Check />}</span>
                  {theme}
                </Button>
              ))}
            </div>
            <label>
              Board colors
              <select value={settings.palette} onChange={(e) => configure({ palette: e.target.value })}>
                {['Iris', 'Translucent', 'Sage', 'Slate', 'Walnut'].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <div className="switch" role="group" aria-label="Board view">
              {(['2D', '3D'] as const).map((mode, i) => (
                <Button
                  key={mode}
                  aria-pressed={settings.threeD === !!i}
                  className={settings.threeD === !!i ? 'active' : ''}
                  onClick={() => configure({ threeD: !!i })}
                >
                  {mode} board
                </Button>
              ))}
            </div>
            {settings.threeD ? (
              <label>
                Board tilt · {settings.tilt}°
                <input
                  type="range"
                  min={25}
                  max={48}
                  step={1}
                  value={settings.tilt}
                  onChange={(e) => configure({ tilt: Number(e.target.value) })}
                />
              </label>
            ) : (
              <>
                <h3>Pieces</h3>
                <div className="choices">
                  {(['Standard', 'Orbital'] as const).map((p) => (
                    <Button
                      key={p}
                      aria-pressed={settings.pieces === p}
                      onClick={() => configure({ pieces: p })}
                    >
                      <span className="sample-set">
                        <Piece color="w" type="n" style={p} />
                        <Piece color="b" type="p" style={p} />
                      </span>
                      {p}
                    </Button>
                  ))}
                </div>
              </>
            )}
            <Button variant="default" onClick={close}>
              Done
            </Button>
          </>
        ) : (
          <>
            {(['sound', 'coordinates', 'dots', 'descriptions'] as const).map((k, i) => (
              <label key={k} className="row between">
                {['Move sounds', 'Board coordinates', 'Show legal moves', 'Describe pieces in text'][i]}
                <input
                  type="checkbox"
                  checked={settings[k]}
                  onChange={(e) => configure({ [k]: e.target.checked })}
                />
              </label>
            ))}
            <div className="meta keys">
              <span>
                <Kbd>F</Kbd> Flip board
              </span>
              <span>
                <Kbd>←</Kbd> <Kbd>→</Kbd> Review moves
              </span>
              <span>
                <Kbd>Esc</Kbd> Exit focus
              </span>
            </div>
            <p className="meta">
              Right-drag to draw an arrow, or select the arrow tool and tap two squares. Hold Shift for green,
              Ctrl for red or Alt for blue. Repeat an arrow to erase it.
            </p>
            <p className="meta">Your games, notes and progress stay in this browser.</p>
            <div className="meta">
              Puzzles from the{' '}
              <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer">
                Lichess open database
              </a>{' '}
              (CC0). Stockfish.js 19 Lite single-threaded ·{' '}
              <a href="/engine/Copying.txt" target="_blank" rel="noreferrer">
                GPLv3
              </a>{' '}
              ·{' '}
              <a href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2" target="_blank" rel="noreferrer">
                Source code
              </a>
            </div>
            <a className="link" href="/notices.txt" target="_blank" rel="noreferrer">
              Library and font licenses
            </a>
          </>
        )}
      </div>
    </dialog>
  )
}
function Shell({ route }: { route: Route }) {
  const { page, drill } = route
  const { go, queue, attempts, settings: preferences, configure: setPreferences } = useApp()
  const [menu, toggle] = useState<string>()
  const [settings, configure] = useState<'settings' | 'appearance'>()
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem('player') || 'Local player'
    } catch {
      return 'Local player'
    }
  })
  const [editing, edit] = useState(false)
  const pageTitle = links.find((l) => l[0] === page)![1]
  const practiced = new Set(attempts.map((a) => day(a.at)))
  const cursor = new Date()
  if (!practiced.has(day())) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (practiced.has(day(cursor.getTime()))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!menu) return
    const outside = (e: PointerEvent) => {
      if (!top.current?.contains(e.target as Node)) toggle(undefined)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(undefined)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])
  const show = (id: string) => toggle(menu === id ? undefined : id)
  const destination = (id: Page) => (
    <Button
      key={id}
      className="destination"
      aria-current={page === id ? 'page' : undefined}
      onClick={() => go(id)}
    >
      <Emblem name={id} />
      {titleOf(id)}
      {id === 'queue' && queue.length > 0 && <Badge variant="secondary">{queue.length}</Badge>}
    </Button>
  )
  function preferencesDialog(kind: 'settings' | 'appearance') {
    toggle(undefined)
    configure(kind)
  }
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <div className={'shell ' + preferences.theme + ' page-' + page}>
      <header className="mast" ref={top}>
        <div className="mast-inner">
          <Button
            className="mobile icon"
            aria-label="Menu"
            aria-expanded={menu === 'mobile'}
            onClick={() => show('mobile')}
          >
            {menu === 'mobile' ? <X /> : <Menu />}
          </Button>
          <Button className="brand" onClick={() => go('play')}>
            <img src="/knight.svg" alt="" />
            E-Chess
          </Button>
          <nav className="top-links" aria-label="Main">
            <Button aria-current={page === 'play' ? 'page' : undefined} onClick={() => go('play')}>
              Play
            </Button>
            <Button aria-current={page === 'variants' ? 'page' : undefined} onClick={() => go('variants')}>
              Variants
            </Button>
            {groups.map(([label, pages]) => (
              <div key={label}>
                <Button
                  aria-expanded={menu === label}
                  className={pages.includes(page) ? 'current' : ''}
                  onClick={() => show(label)}
                >
                  {label}
                  <ChevronDown />
                </Button>
                {menu === label && <div className="flyout">{pages.map(destination)}</div>}
              </div>
            ))}
            <Button aria-current={page === 'progress' ? 'page' : undefined} onClick={() => go('progress')}>
              Progress
            </Button>
          </nav>
          <div className="utilities">
            {page !== 'progress' && (
              <Button
                className="view-button"
                aria-pressed={preferences.threeD}
                title="3D board"
                aria-label="3D board"
                onClick={() => {
                  toggle(undefined)
                  setPreferences({ threeD: !preferences.threeD })
                }}
              >
                <Box />
                3D
              </Button>
            )}
            <IconButton label="Customize board and pieces" onClick={() => preferencesDialog('appearance')}>
              <Palette />
            </IconButton>
            <IconButton label="Board settings" onClick={() => preferencesDialog('settings')}>
              <Settings2 />
            </IconButton>
            <Button
              className="monogram"
              aria-label="Player profile"
              aria-expanded={menu === 'profile'}
              onClick={() => show('profile')}
            >
              {initials}
            </Button>
            {menu === 'profile' && (
              <div className="flyout profile-menu">
                {editing ? (
                  <Input
                    autoFocus
                    aria-label="Player name"
                    defaultValue={name}
                    maxLength={22}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                    onBlur={(e) => {
                      const next = e.target.value.trim() || 'Local player'
                      setName(next)
                      edit(false)
                      try {
                        localStorage.setItem('player', next)
                      } catch {
                        /* Session only. */
                      }
                    }}
                  />
                ) : (
                  <Button className="destination" onClick={() => edit(true)}>
                    {name}
                    <Pencil />
                  </Button>
                )}
                <small>On this device</small>
                <Button className="destination" onClick={() => go('progress')}>
                  <Flame />
                  {streak ? streak + ' day streak' : 'Start a streak'}
                </Button>
                <Button className="destination" onClick={() => preferencesDialog('appearance')}>
                  <Palette />
                  Appearance
                </Button>
              </div>
            )}
          </div>
          {menu === 'mobile' && (
            <nav className="flyout mobile-links" aria-label="Mobile navigation">
              {destination('play')}
              {destination('variants')}
              {destination('progress')}
              {groups.map(([label, pages]) => (
                <div key={label}>
                  <h4>{label}</h4>
                  {pages.map(destination)}
                </div>
              ))}
            </nav>
          )}
        </div>
      </header>
      <main>
        {page !== 'play' && (
          <div className="page-title">
            <h1>{pageTitle}</h1>
          </div>
        )}
        {page === 'play' ? (
          <PlayRoom />
        ) : page === 'progress' ? (
          <Progress />
        ) : page === 'queue' && !drill ? (
          <Queue />
        ) : page === 'racer' ? (
          <Racer />
        ) : page === 'spar' ? (
          <Spar start={route.start} color={route.color} />
        ) : page === 'lab' ? (
          <Lab />
        ) : page === 'variants' ? (
          <Variants />
        ) : page === 'arena' ? (
          <Arena />
        ) : (
          <Training page={page} initial={drill} />
        )}
      </main>
      {settings && <Preferences close={() => configure(undefined)} appearance={settings === 'appearance'} />}
    </div>
  )
}
function App() {
  const [route, navigate] = useState<Route>({ page: 'play' })
  const [visit, fresh] = useState(0)
  function open(next: Route) {
    navigate(next)
    fresh((v) => v + 1)
    window.scrollTo(0, 0)
  }
  return (
    <Provider
      go={(page, drill) => open({ page, drill })}
      spar={(start, color) => open({ page: 'spar', start, color })}
    >
      <Shell route={route} key={visit} />
    </Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
