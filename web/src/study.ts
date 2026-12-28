import { Chess, DEFAULT_POSITION } from 'chess.js'
import { play, words, type Drill } from './chess'

function opening(id: string, title: string, setup: string, line: string, intro: string, idea: string): Drill {
  const moves = words(setup)
  const board = play(DEFAULT_POSITION, moves)
  return {
    id,
    kind: 'Opening',
    title,
    setup: moves,
    fen: board.fen(),
    last: board.history({ verbose: true }).at(-1)?.lan,
    line: words(line),
    intro,
    idea,
    prompt: 'Recall the repertoire move. What is your plan?',
  }
}
export const openings = [
  opening(
    'vienna-gambit',
    'Vienna · Gambit',
    'e4 e5 Nc3 Nf6',
    'f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O',
    'Black has attacked e4. Choose the ambitious Vienna Gambit.',
    'Offer the f-pawn to attack e5. Meet the central counterstrike with fxe5, then bring the knight to f3 before expanding with d4. Watch the open diagonal to your king.',
  ),
  opening(
    'vienna-quiet',
    'Vienna · Quiet line',
    'e4 e5 Nc3 Nf6',
    'Bc4 Nc6 d3 Bc5 Nf3 d6 O-O',
    'Keep the f-pawn home and develop toward the enemy king.',
    'The bishop eyes f7. Defend e4 with d3, develop the kingside and castle. If Black gets in d5, resolve the central tension before attacking.',
  ),
  opening(
    'vienna-mirror',
    'Vienna · Two knights',
    'e4 e5 Nc3 Nc6',
    'Bc4 Bc5 d3 Nf6 f4 d6 Nf3',
    'Black mirrors your knight. Develop with pressure on f7.',
    'After Bc4, build a base with d3. If Black allows time, f4 challenges e5 before the knight occupies f3. Reassess if the center opens.',
  ),
  opening(
    'caro-advance',
    'Caro-Kann · Advance',
    'e4 c6 d4 d5 e5',
    'Bf5 Nf3 e6 Be2 c5 O-O Nc6',
    'White has locked the center. Which piece needs freedom first?',
    'Get the light-squared bishop outside the pawn chain before e6. Pressure d4 with c5 and Nc6. If White pushes g4, look for a safe retreat before advancing.',
  ),
  opening(
    'caro-exchange',
    'Caro-Kann · Exchange',
    'e4 c6 d4 d5 exd5',
    'cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4',
    'Restore your central foothold without exposing the queen.',
    'Recapture with the c-pawn and develop both knights. The open c-file gives your rook a home. A later b5–b4 can weaken c3.',
  ),
  opening(
    'caro-classical',
    'Caro-Kann · Classical',
    'e4 c6 d4 d5 Nc3',
    'dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6',
    'Release the tension to develop the light-squared bishop with tempo.',
    'Exchange on e4 to draw the knight forward. Bf5 gains time and h6 creates a retreat on h7 if the h-pawn advances.',
  ),
  opening(
    'caro-nd2',
    'Caro-Kann · 3.Nd2',
    'e4 c6 d4 d5 Nd2',
    'dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6',
    'Find the route back to the Classical position.',
    'After dxe4 and Nxe4 the two knight move orders meet. Bf5 hits the knight and keeps your bishop active.',
  ),
  opening(
    'caro-panov',
    'Caro-Kann · Panov',
    'e4 c6 d4 d5 exd5 cxd5 c4',
    'Nf6 Nc3 e6 Nf3 Bb4',
    'White may accept an isolated d-pawn. Defend d5 with a developing move.',
    'Nf6 helps control d5. Develop quickly and blockade an isolated pawn once the c-pawns disappear. Watch for a timely d5 break.',
  ),
  opening(
    'caro-fantasy',
    'Caro-Kann · Fantasy',
    'e4 c6 d4 d5 f3',
    'dxe4 fxe4 e5 Nf3 exd4 Qxd4 Qxd4 Nxd4',
    'White has weakened the dark squares. Start by opening the center.',
    'Exchange on e4 and challenge the center with e5 while the white king is uncastled. Calculate the queen exchange before committing.',
  ),
]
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
