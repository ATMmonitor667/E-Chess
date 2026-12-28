// Temporary page for viewing the racer before ticket B4 adds it to the app. B4 deletes this folder.
import { createRoot } from 'react-dom/client'
import { puzzle, type PuzzleRow } from '../src/chess'
import { Provider } from '../src/store'
import { Racer } from '../src/Racer'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/fraunces/index.css'
import '../src/style.css'
import '../src/studio.css'

async function source(min: number, max: number, seen: string[], limit: number) {
  const response = await fetch('/api/puzzles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ min, max, seen, limit }),
    signal: AbortSignal.timeout(4000),
  })
  if (!response.ok) throw Error('Puzzle database unavailable')
  return ((await response.json()) as { rows: PuzzleRow[] }).rows.map(puzzle)
}

createRoot(document.getElementById('root')!).render(
  <Provider go={() => {}} spar={() => {}}>
    <div className="shell Studio page-racer">
      <main>
        <div className="page-title">
          <h1>Tactics racer</h1>
        </div>
        <Racer source={source} />
      </main>
    </div>
  </Provider>,
)
