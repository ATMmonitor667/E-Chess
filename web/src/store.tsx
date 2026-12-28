import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Game, Drill, Attempt, Page } from './chess'
import type { Color } from 'chess.js'

export type Settings = {
  sound: boolean
  coordinates: boolean
  descriptions: boolean
  palette: string
  interfaceVersion?: number
  theme: 'Studio' | 'Space' | 'Aurora' | 'Classic'
  pieces: 'Orbital' | 'Standard'
  threeD: boolean
  tilt: number
  dots: boolean
}
export type State = {
  localMoves?: string[]
  attempts: Attempt[]
  queue: Drill[]
  game?: Game
  notes: Record<string, string>
  settings: Settings
}
export type Navigation = {
  go: (page: Page, drill?: Drill) => void
  spar: (fen: string, color?: Color) => void
}
const initial: State = {
  attempts: [],
  queue: [],
  notes: {},
  settings: {
    sound: false,
    coordinates: true,
    descriptions: false,
    palette: 'Iris',
    dots: true,
    interfaceVersion: 2,
    theme: 'Studio',
    pieces: 'Standard',
    threeD: false,
    tilt: 38,
  },
}
const storageKey = 'e-chess-v1'
function read(): State {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as State | null
    if (!stored) return initial
    const settings = { ...initial.settings, ...stored.settings }
    if (!stored.settings?.interfaceVersion && settings.theme === 'Classic' && settings.palette === 'Sage') {
      settings.theme = 'Studio'
      settings.palette = 'Iris'
    }
    return { ...initial, ...stored, settings }
  } catch {
    return initial
  }
}
const Context = createContext(
  null as unknown as State &
    Navigation & { save: (value: Partial<State>) => void; configure: (values: Partial<Settings>) => void },
)
export const useApp = () => useContext(Context)
export function Provider({ children, go, spar }: Navigation & { children: ReactNode }) {
  const [state, set] = useState(read)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [state])
  function save(value: Partial<State>) {
    set((old) => ({ ...old, ...value }))
  }
  return (
    <Context.Provider
      value={{
        ...state,
        go,
        spar,
        save,
        configure: (values) => save({ settings: { ...state.settings, ...values } }),
      }}
    >
      {failed && (
        <div role="alert">Local storage is unavailable. Changes will last until you close this page.</div>
      )}
      {children}
    </Context.Provider>
  )
}
