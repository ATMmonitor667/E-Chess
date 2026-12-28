import { Chess, DEFAULT_POSITION } from 'chess.js'
import { play, type Drill } from './chess'

export { openings } from './repertoire'
export const endings: Drill[] = [
  {
    id: 'pawn-race',
    kind: 'Endgame',
    title: 'Race to the last rank',
    fen: '8/2P5/8/8/8/4K3/8/7k w - - 0 1',
    line: ['c8=Q'],
    alternatives: ['c8=R'],
    prompt: 'Promote now and keep a winning position.',
    idea: 'Either a queen or a rook can force mate with your king. A lone bishop or knight cannot.',
  },
  {
    id: 'rook-mate',
    kind: 'Endgame',
    title: 'Cut off the king',
    fen: '7k/8/6K1/8/8/8/8/R7 w - - 0 1',
    line: ['Ra8#'],
    prompt: 'Deliver checkmate in one move.',
    idea: 'The king on g6 covers g7 and h7. A check on the eighth rank seals every exit.',
  },
  {
    id: 'hold',
    kind: 'Endgame',
    title: 'Catch the pawn',
    fen: '8/8/8/8/3k4/4P3/8/K7 b - - 0 1',
    line: ['Kxe3'],
    prompt: 'As Black, force an immediate draw.',
    idea: 'The pawn is unprotected. After Kxe3 neither king has mating material.',
  },
  {
    id: 'rook-black',
    kind: 'Endgame',
    title: 'Back rank net',
    fen: '7r/8/8/8/8/1k6/8/K7 b - - 0 1',
    line: ['Rh1#'],
    prompt: 'Finish the game in one move as Black.',
    idea: 'The black king covers both squares on the second rank. The rook covers the first.',
  },
]
export const sample =
  '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0'
const opera = new Chess()
opera.loadPgn(sample)
const moves = opera.history()
export const historyPack: Drill[] = [
  [
    12,
    'Look for a move that puts pressure on two pawns.',
    'Qb3 threatens b7 and increases the pressure on f7. Developing with Nc3 is also a practical choice.',
  ],
  [
    22,
    'Bring a new piece into the attack with tempo.',
    'Castling places a rook on the open d-file and brings the king to safety. The pinned knight is a target.',
  ],
  [
    30,
    'Find the forcing finish against a king stuck in the center.',
    'The queen sacrifice draws the knight off d7. The rook then mates along the open file.',
  ],
].map(([i, prompt, idea], index) => {
  const setup = moves.slice(0, Number(i))
  const board = play(DEFAULT_POSITION, setup)
  return {
    kind: 'History',
    id: 'opera-' + index,
    title: 'Decision ' + (index + 1) + ' of 3',
    fen: board.fen(),
    last: board.history({ verbose: true }).at(-1)?.lan,
    setup,
    line: moves.slice(Number(i), Number(i) + 3),
    prompt: String(prompt),
    idea: String(idea),
    source: 'Opera Game · Paris, 1858 · Paul Morphy vs Duke Karl & Count Isouard · 1–0',
    url: 'https://en.wikipedia.org/wiki/Opera_Game',
  }
})
