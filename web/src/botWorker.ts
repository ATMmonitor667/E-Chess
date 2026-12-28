// Runs the experimental variant bot off the main thread so large boards don't freeze the page.
import { botMove, type Position } from './fairy'

self.onmessage = (e: MessageEvent<{ id: number; pos: Position; level: number }>) => {
  const { id, pos, level } = e.data
  self.postMessage({ id, move: botMove(pos, level) })
}
