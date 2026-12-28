import { DEFAULT_POSITION } from 'chess.js'
import { key, play, words } from './chess'

// Names and ECO codes follow lichess-org/chess-openings (CC0). Only positions near the repertoire are listed.
const list = `
B00|King's Pawn Game|e4
C20|King's Pawn Game|e4 e5
C25|Vienna Game|e4 e5 Nc3
C26|Vienna Game: Falkbeer Variation|e4 e5 Nc3 Nf6
C29|Vienna Game: Vienna Gambit|e4 e5 Nc3 Nf6 f4
C29|Vienna Game: Vienna Gambit, Main Line|e4 e5 Nc3 Nf6 f4 d5
C29|Vienna Game: Vienna Gambit, Breyer Variation|e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7
C29|Vienna Game: Vienna Gambit, Paulsen Attack|e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Qf3
C29|Vienna Game: Vienna Gambit, Modern Variation|e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 d3
C26|Vienna Game: Stanley Variation|e4 e5 Nc3 Nf6 Bc4
C27|Vienna Game: Frankenstein-Dracula Variation|e4 e5 Nc3 Nf6 Bc4 Nxe4
C26|Vienna Game: Stanley Variation, Reversed Spanish|e4 e5 Nc3 Nf6 Bc4 Bb4
C26|Bishop's Opening: Vienna Hybrid, Spielmann Attack|e4 e5 Nc3 Nf6 Bc4 Bc5 d3
C28|Vienna Game: Stanley Variation, Three Knights Variation|e4 e5 Nc3 Nc6 Bc4 Nf6
C25|Vienna Game: Max Lange Defense|e4 e5 Nc3 Nc6
C25|Vienna Gambit, with Max Lange Defense|e4 e5 Nc3 Nc6 f4
B20|Sicilian Defense|e4 c5
B23|Sicilian Defense: Closed|e4 c5 Nc3
B23|Sicilian Defense: Closed|e4 c5 Nc3 e6
B23|Sicilian Defense: Closed|e4 c5 Nc3 e6 g3
B23|Sicilian Defense: Closed, Korchnoi Defense|e4 c5 Nc3 e6 g3 d5
B23|Sicilian Defense: Closed, Traditional|e4 c5 Nc3 Nc6
B23|Sicilian Defense: Grand Prix Attack|e4 c5 Nc3 Nc6 f4
B24|Sicilian Defense: Closed, Fianchetto Variation|e4 c5 Nc3 Nc6 g3
C00|French Defense|e4 e6
C00|French Defense: Normal Variation|e4 e6 d4
C00|French Defense|e4 e6 d4 d5
C10|French Defense: Paulsen Variation|e4 e6 d4 d5 Nc3
C10|French Defense: Rubinstein Variation|e4 e6 d4 d5 Nc3 dxe4
C10|French Defense: Rubinstein Variation, Blackburne Defense|e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7
C10|French Defense: Rubinstein Variation, Capablanca Line|e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6 Ne5
C11|French Defense: Classical Variation|e4 e6 d4 d5 Nc3 Nf6
C11|French Defense: Classical Variation, Steinitz Variation|e4 e6 d4 d5 Nc3 Nf6 e5
C11|French Defense: Steinitz Variation|e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3
C11|French Defense: Steinitz Variation, Boleslavsky Variation|e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3
C15|French Defense: Winawer Variation|e4 e6 d4 d5 Nc3 Bb4
C16|French Defense: Winawer Variation, Advance Variation|e4 e6 d4 d5 Nc3 Bb4 e5
C17|French Defense: Winawer Variation, Advance Variation|e4 e6 d4 d5 Nc3 Bb4 e5 c5
C17|French Defense: Winawer Variation, Advance Variation|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3
C18|French Defense: Winawer Variation, Advance Variation|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3
C18|French Defense: Winawer Variation, Advance Variation|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7
C19|French Defense: Winawer Variation, Positional Variation|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Nf3
C19|French Defense: Winawer Variation, Positional Variation|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 a4 Nbc6 Nf3
C19|French Defense: Winawer Variation, Positional Variation|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 a4 Nbc6 Nf3 Qa5 Bd2 Bd7
B10|Caro-Kann Defense|e4 c6
B12|Caro-Kann Defense|e4 c6 d4
B12|Caro-Kann Defense|e4 c6 d4 d5
B12|Caro-Kann Defense: Advance Variation|e4 c6 d4 d5 e5
B12|Caro-Kann Defense: Advance Variation, Short Variation|e4 c6 d4 d5 e5 Bf5 Nf3
B12|Caro-Kann Defense: Advance Variation, Botvinnik-Carls Defense|e4 c6 d4 d5 e5 c5
B12|Caro-Kann Defense: Maróczy Variation|e4 c6 d4 d5 f3
B12|Caro-Kann Defense: Modern Variation|e4 c6 d4 d5 Nd2
B13|Caro-Kann Defense: Exchange Variation|e4 c6 d4 d5 exd5
B13|Caro-Kann Defense: Exchange Variation|e4 c6 d4 d5 exd5 cxd5
B13|Caro-Kann Defense: Exchange Variation, Rubinstein Variation|e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4
B13|Caro-Kann Defense: Panov Attack|e4 c6 d4 d5 exd5 cxd5 c4
B13|Caro-Kann Defense: Panov Attack|e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3
B14|Caro-Kann Defense: Panov Attack|e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6
B14|Caro-Kann Defense: Panov Attack, Main Line|e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Bb4
B15|Caro-Kann Defense|e4 c6 d4 d5 Nc3
B15|Caro-Kann Defense|e4 c6 d4 d5 Nc3 dxe4
B15|Caro-Kann Defense: Main Line|e4 c6 d4 d5 Nd2 dxe4 Nxe4
B17|Caro-Kann Defense: Karpov Variation|e4 c6 d4 d5 Nd2 dxe4 Nxe4 Nd7
B18|Caro-Kann Defense: Classical Variation|e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5
B18|Caro-Kann Defense: Classical Variation, Main Line|e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5 Ng3 Bg6 h4
B19|Caro-Kann Defense: Classical Variation|e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7
B19|Caro-Kann Defense: Classical Variation, Spassky Variation|e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5`
export type OpeningName = { eco: string; name: string; moves: string[] }
export const openingNames: OpeningName[] = list
  .trim()
  .split('\n')
  .map((row) => {
    const [eco, name, moves] = row.split('|')
    return { eco, name, moves: words(moves) }
  })
const byPosition = new Map(openingNames.map((n) => [key(play(DEFAULT_POSITION, n.moves).fen()), n]))

// Matches positions rather than move lists, so transpositions get the right name.
// The last named position along the way keeps its name once the game moves past it.
export function nameOf(moves: string[]): OpeningName | undefined {
  const board = play(DEFAULT_POSITION)
  let found: OpeningName | undefined
  for (const m of moves) {
    board.move(m)
    found = byPosition.get(key(board.fen())) ?? found
  }
  return found
}
