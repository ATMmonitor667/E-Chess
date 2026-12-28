import {
  BookOpen,
  Bot,
  ChartNoAxesColumn,
  Swords,
  Crown,
  FlaskConical,
  Grid2X2,
  History,
  Landmark,
  Puzzle,
  Rabbit,
  Sun,
  UsersRound,
  WandSparkles,
} from 'lucide-react'
import type { Page } from './chess'

const icons = {
  play: Swords,
  today: Sun,
  tactics: Puzzle,
  racer: Rabbit,
  openings: BookOpen,
  endgames: Crown,
  spar: Bot,
  history: Landmark,
  arena: WandSparkles,
  queue: History,
  progress: ChartNoAxesColumn,
  variants: Grid2X2,
  lab: FlaskConical,
  friend: UsersRound,
}
export function Emblem({ name }: { name: Page | 'friend' }) {
  const Icon = icons[name]
  return <Icon className="emblem" aria-hidden="true" />
}
