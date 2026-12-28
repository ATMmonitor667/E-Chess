import { DEFAULT_POSITION, type Color } from 'chess.js'
import { key, play, turn, words, type Attempt, type Drill } from './chess'

// A tempting move at ply `at` of the line, with the continuation that shows the problem.
export type Mistake = { at: number; move: string; line: string[]; why: string }
export type Line = Drill & {
  title: string
  family: string
  setup: string[]
  color: Color
  notes: string[]
  plan: string
  rival: string
  watch: string
  mistakes: Mistake[]
}
type Source = {
  id: string
  family: string
  title: string
  setup: string
  intro: string
  moves: [string, string][]
  plan: string
  rival: string
  watch: string
  mistakes: [number, string, string, string][]
}
function build({ moves, mistakes, setup, ...rest }: Source): Line {
  const board = play(DEFAULT_POSITION, words(setup))
  return {
    ...rest,
    kind: 'Opening',
    setup: words(setup),
    fen: board.fen(),
    color: turn(board.fen()),
    last: board.history({ verbose: true }).at(-1)?.lan,
    line: moves.map(([san]) => san),
    notes: moves.map(([, note]) => note),
    mistakes: mistakes.map(([at, move, line, why]) => ({ at, move, line: words(line), why })),
    idea: rest.plan,
    prompt: 'Recall your repertoire move.',
  }
}

const classical: [string, string][] = [
  ['dxe4', 'You give up the center pawn so the knight has to come to e4, where your bishop can hit it.'],
  ['Nxe4', 'White recaptures with a strong central knight.'],
  ['Bf5', 'The point of the Caro-Kann: the bishop comes out before e6, and it gains a move on the knight.'],
  ['Ng3', 'The knight steps away and attacks your bishop.'],
  ['Bg6', 'Keep the bishop on its best diagonal. From here it guards your kingside.'],
  ['h4', 'White threatens h5, which would trap the bishop.'],
  ['h6', 'Make a retreat on h7 before the pawn arrives.'],
  ['Nf3', 'White develops and eyes e5.'],
  ['Nd7', 'Cover e5 so a white knight cannot settle there, and prepare Ngf6.'],
  ['h5', 'White gains space on the kingside.'],
  ['Bh7', 'The bishop still controls the long diagonal towards c2.'],
  ['Bd3', 'White offers to trade your most active piece.'],
  ['Bxd3', 'Accept. Leaving the trade to White would drag your rook to h7.'],
  ['Qxd3', 'White recaptures and is ready to castle long.'],
  ['e6', 'With the bishop already traded, e6 blocks nothing in. The position is solid.'],
]

const sources: Source[] = [
  {
    id: 'vienna-gambit',
    family: 'White · Vienna',
    title: 'Vienna · Gambit',
    setup: 'e4 e5 Nc3 Nf6',
    intro: 'Black has attacked e4. Choose the ambitious Vienna Gambit.',
    moves: [
      ['f4', 'You attack e5 straight away. If Black takes on f4, e5 chases the f6-knight.'],
      ['d5', 'Black’s best reply: strike the center before your pawns roll forward.'],
      ['fxe5', 'Take the pawn and attack the knight, so Black has no time to take on e4 with the pawn.'],
      ['Nxe4', 'The knight jumps into the center, its only good square.'],
      ['Nf3', 'Develop and stop Qh4+, the check that punishes an open kingside.'],
      ['Be7', 'Black prepares to castle.'],
      ['d4', 'Support e5 and open the way for your dark-squared bishop.'],
      ['O-O', 'Black’s king is safe and the f-pawn is free to move.'],
      ['Bd3', 'Challenge the e4-knight, the piece that holds Black’s position together.'],
      ['f5', 'Black props up the knight.'],
      ['exf6', 'Capture en passant. Otherwise the knight stays on e4 for good.'],
      ['Bxf6', 'Black recaptures and looks at d4.'],
      ['O-O', 'Your king is safe and your rook already stands on the open f-file.'],
    ],
    plan: 'Trade or push away the e4-knight, use the open f-file, and keep d4 protected.',
    rival: 'Black keeps the knight on e4, castles quickly and pressures d4.',
    watch: 'The f-pawn is gone, so checks on h4 and on the g1–a7 diagonal matter until you castle.',
    mistakes: [
      [
        1,
        'exf4',
        'e5 Ng8 Nf3 d6 d4',
        'Taking the pawn lets e5 send the knight back home. White gets the center and faster development.',
      ],
      [
        1,
        'Nc6',
        'fxe5 Nxe5 d4 Nc6 e5',
        'Black loses time with both knights while your pawns take over the center.',
      ],
      [3, 'd4', 'exf6 dxc3 bxc3 Qxf6 Nf3', 'The trades leave White a pawn up with the stronger center.'],
      [
        4,
        'Bd3',
        'Bc5 Bxe4 dxe4 Nge2 Qh4+',
        'The bishop blocks your d-pawn. Black’s bishop reaches c5 and the check on h4 is a real problem.',
      ],
      [
        6,
        'Nxe4',
        'dxe4 Ng1 Qd4',
        'The pawn that recaptures hits your f3-knight, which has to go back to g1. Black is far ahead.',
      ],
    ],
  },
  {
    id: 'vienna-quiet',
    family: 'White · Vienna',
    title: 'Vienna · Quiet line',
    setup: 'e4 e5 Nc3 Nf6',
    intro: 'Keep the f-pawn home and develop toward the enemy king.',
    moves: [
      ['Bc4', 'The bishop eyes f7. If Black tries Nxe4, answer Qh5, hitting e5 and threatening mate on f7.'],
      ['Nc6', 'Black develops and guards e5.'],
      ['d3', 'Defend e4 for good, so Nxe4 followed by the d5 fork no longer works.'],
      ['Bc5', 'Black mirrors your bishop and looks at f2.'],
      ['Nf3', 'Develop, cover g5 and d4, and prepare to castle.'],
      ['d6', 'Black supports e5 and frees the other bishop.'],
      ['O-O', 'Get the king safe before you start anything. The rook now guards f2.'],
    ],
    plan: 'Finish developing, then choose between Na4 to trade the c5-bishop, Nd5, or Bg5 with a pin.',
    rival: 'Black wants Na5 to trade your c4-bishop, or a well-timed d5.',
    watch: 'If Black gets d5 in, settle the center before you attack on the wing.',
    mistakes: [
      [
        2,
        'f4',
        'Nxe4 Nf3 Nxc3 dxc3',
        'With the bishop on c4 the e4-pawn is loose. Black takes it and is simply better.',
      ],
      [
        4,
        'Nge2',
        'Ng4 O-O Qh4 h3 Nxf2',
        'From e2 the knight does not cover h4. Black’s queen, knight and bishop all hit your king’s side.',
      ],
      [
        5,
        'Ng4',
        'Bxf7+ Kxf7 Ng5+ Kg8 Qxg4',
        'A one-piece attack. The bishop sacrifice wins the g4-knight back and exposes the king.',
      ],
    ],
  },
  {
    id: 'vienna-mirror',
    family: 'White · Vienna',
    title: 'Vienna · Two knights',
    setup: 'e4 e5 Nc3 Nc6',
    intro: 'Black mirrors your knight. Develop with pressure on f7.',
    moves: [
      ['Bc4', 'Aim at f7 and keep the f-pawn free to advance.'],
      ['Bc5', 'Black copies you.'],
      ['d3', 'Protect e4 and open the c1-bishop before you touch the f-pawn.'],
      ['Nf6', 'Black develops and guards h5.'],
      ['f4', 'Now it works: e4 is solid, and Black’s own knight on f6 blocks the queen’s way to h4.'],
      ['d6', 'Black holds e5 and opens the c8-bishop.'],
      ['Nf3', 'Develop and add a second attacker to e5.'],
      ['Bg4', 'Black pins the knight that protects d4.'],
      ['Na4', 'Go after the c5-bishop, the piece that stops you from castling.'],
    ],
    plan: 'Trade the c5-bishop, castle short, then use the f-file with f5 or fxe5.',
    rival: 'Black pins the f3-knight and aims for Nd4.',
    watch: 'You cannot castle while the bishop on c5 controls g1. Deal with it first.',
    mistakes: [
      [
        2,
        'f4',
        'Bxg1 Rxg1 Qh4+ g3 Qxh2',
        'Too early. Black takes the knight, checks on h4, and you lose a pawn and the right to castle short.',
      ],
      [
        3,
        'Nge7',
        'Qh5 Ng6 Bg5',
        'On e7 the knight does not cover h5. Your queen threatens mate on f7 and gains time.',
      ],
      [6, 'fxe5', 'Ng4 e6 Nf2', 'Opening the position now helps Black, whose knight jumps to g4 and f2.'],
      [8, 'fxe5', 'Nxe5 Bg5 O-O', 'Black recaptures with a second attacker on the pinned f3-knight.'],
    ],
  },
  {
    id: 'caro-advance',
    family: 'Black · Caro-Kann',
    title: 'Caro-Kann · Advance',
    setup: 'e4 c6 d4 d5 e5',
    intro: 'White has locked the center. Which piece needs freedom first?',
    moves: [
      ['Bf5', 'Bring this bishop outside the pawn chain now. After e6 it would be shut in.'],
      ['Nf3', 'White develops calmly.'],
      ['e6', 'Now it is safe to close the chain and free the dark-squared bishop.'],
      ['Be2', 'White prepares to castle.'],
      ['c5', 'Hit the base of the chain. The pawn on d4 holds up e5.'],
      ['O-O', 'White’s king is safe.'],
      ['Nc6', 'Add a second attacker to d4.'],
    ],
    plan: 'Pressure d4 with c5, Nc6 and Qb6. Bring the g8-knight out through e7.',
    rival: 'White uses the extra space: c4 to open the center, or g4 and h4 to chase the bishop.',
    watch: 'If White plays g4, check that your bishop has a safe square before you continue.',
    mistakes: [
      [
        2,
        'c5',
        'dxc5 a6 Nd4 Bd7 b4',
        'One move too soon. White takes, gains time on the f5-bishop and holds the extra pawn.',
      ],
      [2, 'Nd7', 'Nh4 Be4 e6', 'Without e6 the pawn push to e6 breaks up your kingside.'],
      [
        6,
        'cxd4',
        'Nxd4 Ne7 Bg5',
        'You release the tension and give White’s knight d4, where it attacks your bishop.',
      ],
      [
        6,
        'Qb6',
        'c4 Ne7 dxc5',
        'The queen comes out before your pieces. White opens the center with c4 while you are undeveloped.',
      ],
    ],
  },
  {
    id: 'caro-exchange',
    family: 'Black · Caro-Kann',
    title: 'Caro-Kann · Exchange',
    setup: 'e4 c6 d4 d5 exd5',
    intro: 'Restore your central foothold without exposing the queen.',
    moves: [
      ['cxd5', 'Recapture toward the center. The half-open c-file belongs to your rook.'],
      ['Bd3', 'White covers f5, so your bishop cannot use it.'],
      ['Nc6', 'Develop and look at d4.'],
      ['c3', 'White protects d4.'],
      ['Nf6', 'Develop and control e4.'],
      ['Bf4', 'White takes the diagonal your king’s bishop would like.'],
      ['Bg4', 'Put the bishop outside the chain before you play e6.'],
      ['Qb3', 'White hits b7, which the bishop has left.'],
      ['Qd7', 'Protect b7 and keep everything connected.'],
    ],
    plan: 'Play e6, Bd6 to trade bishops, castle, then push b5–b4 against c3.',
    rival: 'White puts a knight on e5 and builds a kingside attack.',
    watch: 'Trade dark-squared bishops when you can. White’s is the better one.',
    mistakes: [
      [0, 'Qxd5', 'Nf3 Bf5 c4 Qd8 Nc3', 'White’s pawn and knight chase the queen, and you fall behind.'],
      [2, 'e5', 'dxe5 Nc6 Nf3 Bc5 O-O', 'You lose a pawn, and d5 is left isolated.'],
    ],
  },
  {
    id: 'caro-classical',
    family: 'Black · Caro-Kann',
    title: 'Caro-Kann · Classical',
    setup: 'e4 c6 d4 d5 Nc3',
    intro: 'Release the tension to develop the light-squared bishop with tempo.',
    moves: classical,
    plan: 'Play Ngf6, develop the king’s bishop, castle, then challenge the center with c5.',
    rival: 'White has more space, usually castles long and wants a knight on e5.',
    watch: 'The h5-pawn gains space, but it can become a target in the endgame.',
    mistakes: [
      [0, 'Nf6', 'e5 Ng8 Bd3', 'The knight is chased back and White gets a free Advance Variation.'],
      [
        6,
        'Nf6',
        'h5 Be4 Rh4',
        'Your bishop has no retreat on h7, so h5 leaves it running through the center.',
      ],
      [
        6,
        'e6',
        'h5 Bf5 Nxf5 exf5',
        'The bishop has nowhere to go. You lose it for the knight and your pawns are damaged.',
      ],
      [12, 'e6', 'Bxh7 Rxh7', 'White makes the trade instead, and your rook ends up misplaced on h7.'],
    ],
  },
  {
    id: 'caro-nd2',
    family: 'Black · Caro-Kann',
    title: 'Caro-Kann · 3.Nd2',
    setup: 'e4 c6 d4 d5 Nd2',
    intro: 'White’s knight took a different square. Find the route back to the Classical position.',
    moves: [
      ['dxe4', 'The knight will reach e4 from d2 just as it does from c3.'],
      ['Nxe4', 'From here on this is exactly the Classical position. Only the move order was different.'],
      ...classical.slice(2, 9),
    ],
    plan: 'Everything you know from the Classical applies: Bf5, Bg6, h6, then Nd7 and Ngf6.',
    rival: 'White chose Nd2 to keep the c-pawn free. After the trade on e4 that no longer matters.',
    watch: 'Do not learn this as separate theory. Recognize the position instead.',
    mistakes: [
      [6, 'Nf6', 'h5 Be4 Rh4', 'As in the Classical, the bishop needs h7 before you do anything else.'],
      [6, 'e6', 'h5 Bf5 Nxf5 exf5', 'The bishop is trapped by h5 here too.'],
    ],
  },
  {
    id: 'caro-panov',
    family: 'Black · Caro-Kann',
    title: 'Caro-Kann · Panov',
    setup: 'e4 c6 d4 d5 exd5 cxd5 c4',
    intro: 'White may accept an isolated d-pawn. Defend d5 with a developing move.',
    moves: [
      ['Nf6', 'Protect d5 with a piece you wanted to develop anyway.'],
      ['Nc3', 'White adds pressure on d5.'],
      ['e6', 'Hold d5 firmly and open the king’s bishop.'],
      ['Nf3', 'White develops.'],
      ['Bb4', 'Pin the knight that attacks d5.'],
      ['cxd5', 'White settles the center and accepts an isolated d-pawn.'],
      ['Nxd5', 'Recapture with the knight. It blocks the d-pawn and attacks c3.'],
      ['Bd2', 'White breaks the pin.'],
      ['Nc6', 'Develop and look at d4, the isolated pawn.'],
    ],
    plan: 'Keep a piece on d5 in front of the isolated pawn, trade minor pieces and castle.',
    rival: 'White uses the open lines for an attack and looks for the d4–d5 break.',
    watch: 'An isolated pawn gets weaker as pieces come off, so trades help you.',
    mistakes: [
      [2, 'Bg4', 'Qb3 Nbd7 h3', 'The bishop leaves b7. White’s queen attacks b7 and d5 at once.'],
      [2, 'Bf5', 'Qb3 g6 Qxb7', 'Same problem: b7 falls after Qb3.'],
      [
        8,
        'Qa5',
        'a3 Bxc3 bxc3',
        'White gains time on the bishop and gets the bishop pair with a strong center.',
      ],
    ],
  },
  {
    id: 'caro-fantasy',
    family: 'Black · Caro-Kann',
    title: 'Caro-Kann · Fantasy',
    setup: 'e4 c6 d4 d5 f3',
    intro: 'White has weakened the dark squares. Start by opening the center.',
    moves: [
      ['dxe4', 'Open the center while f3 is taken from White’s knight.'],
      ['fxe4', 'White gets a broad pawn center.'],
      ['e5', 'Strike at once. Taking on e5 fails to Qh4+.'],
      ['Nf3', 'White covers h4 and develops.'],
      ['Bg4', 'Pin the knight that holds d4 and e5.'],
      ['Bc4', 'White aims at f7, a real threat because the f-file is open.'],
      ['Nd7', 'Support e5 and get ready for Ngf6.'],
      ['O-O', 'White lines the rook up against f7.'],
      ['Ngf6', 'Block the f-file and attack e4.'],
      ['c3', 'White supports d4.'],
      ['Bd6', 'Protect e5 again and prepare to castle. Your position is comfortable.'],
    ],
    plan: 'Hold e5, castle, then press on e4 and d4. White’s big center needs constant support.',
    rival: 'White wants play on the f-file against f7.',
    watch: 'Until you castle, look for Bxf7+ before every capture.',
    mistakes: [
      [2, 'Nf6', 'e5 Nd5 c4', 'White’s pawns roll forward and gain time on the knight.'],
      [
        3,
        'dxe5',
        'Qh4+ g3 Qxe4+',
        'The check on h4 wins back the e4-pawn. If White blocks with g3, the rook on h1 falls too.',
      ],
      [
        6,
        'exd4',
        'Bxf7+ Kxf7 Ne5+',
        'Greedy. The bishop sacrifice is followed by a knight check that wins the g4-bishop.',
      ],
      [
        6,
        'Nf6',
        'Bxf7+ Ke7 Bb3',
        'f7 drops and your king is stuck. If you take, Nxe5+ wins the bishop on g4.',
      ],
      [
        8,
        'exd4',
        'Bxf7+ Kxf7 Ng5+ Ke8 Qxg4',
        'The same idea: the knight check uncovers the queen against g4.',
      ],
    ],
  },
  {
    id: 'sicilian-grand-prix',
    family: 'White · Sicilian',
    title: 'Sicilian · Grand Prix',
    setup: 'e4 c5',
    intro: 'Black fights for d4 from the side. Stay with the Vienna setup: Nc3 and f4.',
    moves: [
      ['Nc3', 'The move you already know from the Vienna. It guards e4 and controls d5.'],
      ['Nc6', 'Black takes more control of d4.'],
      ['f4', 'Gain space and prepare a kingside attack. This is the Grand Prix Attack.'],
      ['g6', 'Black’s bishop will aim at d4 and your queenside.'],
      ['Nf3', 'Develop and support both d4 and e5.'],
      ['Bg7', 'The bishop takes the long diagonal.'],
      ['Bb5', 'Threaten to double Black’s pawns with Bxc6. On c4 the bishop would run into e6 and d5.'],
      ['Nd4', 'The main reply: the knight avoids the trade and attacks your bishop.'],
      ['O-O', 'Ignore it and castle. If Black takes on b5, your other knight becomes active.'],
      ['Nxb5', 'Black wins the bishop pair but spends three knight moves to do it.'],
      ['Nxb5', 'Your knight looks at c7 and d6.'],
      ['d5', 'Black opens the center for the bishops.'],
      ['exd5', 'Take. Black cannot recapture with the queen because Nc7+ forks king, queen and rook.'],
      ['a6', 'Black kicks the knight first.'],
      ['Nc3', 'Retreat and hold on to d5 for now.'],
      ['Nf6', 'Black will win d5 back.'],
      ['d4', 'Open the center while you are ahead in development.'],
    ],
    plan: 'Use your lead in development: open lines with d4, then bring the queen and rook to the e-file.',
    rival: 'Black has the bishop pair and wants a slow game.',
    watch: 'The position is about equal. Your edge is time, so avoid slow moves.',
    mistakes: [
      [
        2,
        'd4',
        'cxd4 Nd5 e6',
        'Black takes, and the c6-knight stops your queen from taking back. You lose the pawn.',
      ],
      [
        6,
        'd4',
        'cxd4 Nb5 Qb6',
        'Black’s bishop and knight both cover d4, so winning the pawn back costs too much time.',
      ],
      [7, 'Nf6', 'e5 Ng4 Bxc6 dxc6', 'Your e-pawn gains time on the knight, which is left offside.'],
      [7, 'a6', 'Bxc6 bxc6 O-O', 'Black spends a move to make you do what you wanted: double the pawns.'],
      [13, 'Qxd5', 'Nc7+', 'The fork. The knight hits king, queen and rook.'],
    ],
  },
  {
    id: 'sicilian-d6',
    family: 'White · Sicilian',
    title: 'Sicilian · Grand Prix vs 2…d6',
    setup: 'e4 c5',
    intro: 'The same setup works when Black starts with d6. What do you develop first?',
    moves: [
      ['Nc3', 'Guard e4 and d5 first, as always in this repertoire.'],
      ['d6', 'Black controls e5 and opens the c8-bishop.'],
      ['f4', 'The same plan: space on the kingside.'],
      ['Nc6', 'Now the move order no longer matters. 2…Nc6 and 3…d6 reaches the same position.'],
      ['Nf3', 'Develop and support e5.'],
      ['g6', 'Black prepares the usual bishop.'],
      ['Bb5', 'Pin the c6-knight. With d6 played, it cannot simply jump to d4.'],
      ['Bd7', 'Black breaks the pin and avoids doubled pawns.'],
      ['O-O', 'King safe, rook behind the f-pawn.'],
      ['Bg7', 'Black completes the fianchetto.'],
      ['d3', 'Protect e4 and open your c1-bishop. The center is stable, so you can attack.'],
    ],
    plan: 'Play Bxc6 when it suits you, then Qe1–h4 and f5 against the black king.',
    rival: 'Black expands with a6 and b5, or plays e6 to blunt your attack.',
    watch: 'Before you play d4, count the attackers on d4 and on c3.',
    mistakes: [
      [5, 'Bg4', 'Bb5 Qd7 h3 Bxf3 Qxf3', 'You get the bishop pair and a strong queen on f3 for free.'],
      [7, 'a6', 'Bxc6+ bxc6 d3', 'Black loses a move to get doubled pawns.'],
      [
        10,
        'd4',
        'cxd4 Bxc6 dxc3 Bxd7+ Qxd7 bxc3',
        'Black’s pawn takes on d4 and hits your knight. You end up with broken queenside pawns.',
      ],
    ],
  },
  {
    id: 'sicilian-e6',
    family: 'White · Sicilian',
    title: 'Sicilian · Closed vs 2…e6',
    setup: 'e4 c5',
    intro: 'Black prepares d5, which takes the sting out of f4. Adjust your plan.',
    moves: [
      ['Nc3', 'Start the same way.'],
      ['e6', 'Black wants to play d5.'],
      ['g3', 'Switch plans. Against e6 the f4 setup is less effective, because Black gets d5 in.'],
      ['d5', 'Black takes the center immediately.'],
      ['exd5', 'Trade, so that Black is left with a pawn on d5 that needs protection.'],
      ['exd5', 'Black’s pawns on c5 and d5 look strong but can become weak.'],
      ['d4', 'Challenge them now, before Black finishes developing.'],
      ['cxd4', 'Black trades and leaves d5 isolated.'],
      ['Qxd4', 'The queen comes to the center. Black’s d5-pawn is attacked.'],
      ['Nf6', 'Black protects d5.'],
      ['Bg5', 'Attack the defender of d5.'],
      ['Be7', 'Black breaks the pin.'],
      ['O-O-O', 'Castle long and put the rook on the d-file, facing the isolated pawn.'],
      ['Nc6', 'Black develops with an attack on your queen.'],
      ['Qa4', 'Step aside and keep pressure on the queenside. The queen also eyes h4.'],
    ],
    plan: 'Surround the d5-pawn with Bg2 and Nge2, and keep a piece ready to land on d4.',
    rival: 'Black castles and uses the open c-file and the bishops against your king.',
    watch: 'Kings on opposite sides: every slow move counts.',
    mistakes: [
      [4, 'e5', 'Nc6 Nf3 Qc7', 'The pawn runs ahead of its support and Black attacks it at once.'],
      [9, 'Nc6', 'Qxd5', 'Black forgets the d5-pawn. The queen simply takes it.'],
      [
        10,
        'Qe5+',
        'Be7 Be3 Nc6 Qf4 d4',
        'The check only helps Black develop. Your queen is chased and d5 advances with tempo.',
      ],
      [14, 'Qe3', 'd4 Qe2 O-O', 'The pawn you wanted to win now forks queen and knight.'],
    ],
  },
  {
    id: 'french-steinitz',
    family: 'White · French',
    title: 'French · Classical',
    setup: 'e4 e6',
    intro: 'Black will challenge the center next move. Take all the space you can.',
    moves: [
      ['d4', 'Build the full center while Black allows it.'],
      ['d5', 'Black attacks e4.'],
      ['Nc3', 'Defend e4 with a developing move and keep the choice of pushing or trading.'],
      ['Nf6', 'Black adds a second attacker to e4.'],
      ['e5', 'Gain space with tempo on the knight.'],
      ['Nfd7', 'The knight steps back and prepares c5.'],
      ['f4', 'Support e5 with a second pawn. This is the Steinitz Variation.'],
      ['c5', 'Black attacks the base of your chain on d4.'],
      ['Nf3', 'Protect d4 and develop.'],
      ['Nc6', 'More pressure on d4.'],
      ['Be3', 'Guard d4 once more. Holding d4 is what this line is about.'],
      ['cxd4', 'Black opens the center.'],
      ['Nxd4', 'Recapture with the knight and keep the bishop behind it.'],
      ['Bc5', 'Black pins down the d4-knight.'],
      ['Qd2', 'Defend the e3-bishop and clear the way to castle long.'],
      ['O-O', 'Black castles short, the side where you have more space.'],
      ['O-O-O', 'The rook lands on d1, behind the queen and against the d-file.'],
    ],
    plan: 'Attack on the kingside with h4–h5, Qf2 or a rook lift. Your space makes this easy.',
    rival: 'Black plays a6 and b5 and trades pieces on d4 to reach your king.',
    watch: 'Keep the d-file open between your queen and d4.',
    mistakes: [
      [5, 'Ng8', 'f4 c5 Nf3', 'All the way home. White is several moves ahead with a strong center.'],
      [
        8,
        'Nb5',
        'a6 Nd6+ Bxd6 exd6',
        'The check looks strong, but the pawn on d6 is cut off and will be lost.',
      ],
      [
        10,
        'dxc5',
        'Bxc5 Na4 Be7',
        'You give up d4 and help Black’s bishop out. The diagonal to g1 opens too.',
      ],
      [14, 'Nb3', 'Bxe3', 'The knight moves and the bishop on e3 hangs.'],
      [16, 'Bd3', 'Bxd4 Bxd4 Nxd4', 'The bishop blocks your queen’s view of d4 and you lose a piece.'],
    ],
  },
  {
    id: 'french-winawer',
    family: 'White · French',
    title: 'French · Winawer',
    setup: 'e4 e6',
    intro: 'Black may pin your knight. Know what you get in return for doubled pawns.',
    moves: [
      ['d4', 'Take the center.'],
      ['d5', 'Black challenges e4.'],
      ['Nc3', 'Defend e4 and develop.'],
      ['Bb4', 'The Winawer: Black pins the knight and renews the attack on e4.'],
      ['e5', 'Close the center so the pin stops mattering.'],
      ['c5', 'Black hits d4.'],
      ['a3', 'Ask the bishop to decide.'],
      ['Bxc3+', 'Black damages your pawns but gives up the dark-squared bishop.'],
      ['bxc3', 'The doubled pawns support d4, and Black’s dark squares have lost their guard.'],
      ['Ne7', 'Black develops without blocking the c-pawn.'],
      ['Nf3', 'The positional choice. Develop and hold d4 instead of grabbing pawns with Qg4.'],
      ['Nbc6', 'More pressure on d4.'],
      ['a4', 'Stop Qa4 and open a3 for your bishop, straight at the dark squares.'],
      ['Qa5', 'Black attacks c3.'],
      ['Bd2', 'Protect c3 simply.'],
      ['Bd7', 'Black develops and prepares to castle either way.'],
      ['Be2', 'Finish developing. The bishop avoids d3, where c4 would hit it.'],
    ],
    plan: 'Castle short, use the bishop pair and the dark squares, and gain space with h4.',
    rival: 'Black attacks c3 and d4, and often closes the queenside with c4.',
    watch: 'Your queenside pawns are weak in an endgame, so keep the pieces on.',
    mistakes: [
      [4, 'Nf3', 'dxe4 Ne5', 'The pinned knight does not really protect e4. Black takes the pawn.'],
      [14, 'Bd3', 'Nxd4 O-O Qxc3', 'You leave c3 hanging. The pawns collapse.'],
      [15, 'cxd4', 'cxd4 Qc7 Bd3', 'Black repairs your pawns, and the d2-bishop suddenly attacks the queen.'],
    ],
  },
  {
    id: 'french-rubinstein',
    family: 'White · French',
    title: 'French · Rubinstein',
    setup: 'e4 e6',
    intro: 'Black may give up the center early. Turn your extra space into quick development.',
    moves: [
      ['d4', 'Take the center.'],
      ['d5', 'Black challenges e4.'],
      ['Nc3', 'Defend e4 with a developing move.'],
      ['dxe4', 'Black releases the tension. The position is solid, but White has more room.'],
      ['Nxe4', 'A strong central knight.'],
      ['Nd7', 'Black prepares Ngf6 so that a trade can be recaptured by a knight.'],
      ['Nf3', 'Develop naturally.'],
      ['Ngf6', 'Black challenges the e4-knight.'],
      ['Nxf6+', 'Trade. It saves time, and your pieces reach good squares first.'],
      ['Nxf6', 'Black recaptures and keeps the pawns intact.'],
      ['Bd3', 'The ideal square: it looks at h7.'],
      ['c5', 'Black’s freeing move against d4.'],
      ['dxc5', 'Take it and use the open lines, since you are better developed.'],
      ['Bxc5', 'Black recaptures.'],
      ['Qe2', 'Control e5 and leave d1 for the rook.'],
      ['O-O', 'Black castles.'],
      ['Bg5', 'Pin the knight that protects h7. Castling long comes next.'],
    ],
    plan: 'Castle long, bring a rook to d1 and a knight to e5, and attack h7.',
    rival: 'Black breaks the pin with h6 and checks on a5 to disturb your castling.',
    watch: 'This is close to equal. Your chances come from being quicker.',
    mistakes: [
      [5, 'c5', 'Nxc5 Nf6 Be3', 'Black plays the freeing move without preparing it and loses a pawn.'],
      [9, 'gxf6', 'Bd3 c5 Qe2', 'Black’s king has no safe home on the kingside.'],
      [9, 'Qxf6', 'Bg5 Qf5 Bd3', 'Your bishops develop by chasing the queen.'],
      [14, 'b4', 'Bxb4+', 'The pawn is not protected, and Black takes it with check.'],
    ],
  },
  {
    id: 'white-caro-advance',
    family: 'White · Caro-Kann',
    title: 'Facing the Caro-Kann · Advance',
    setup: 'e4 c6',
    intro: 'You know this position from the other side. Take space and stay calm.',
    moves: [
      ['d4', 'Take the center.'],
      ['d5', 'Black challenges e4.'],
      ['e5', 'Gain space. The pawn on e5 takes f6 away from Black’s knight.'],
      ['Bf5', 'Black frees the bishop first, as you do with Black.'],
      ['Nf3', 'Simple development. You do not need to chase the bishop.'],
      ['e6', 'Black closes the chain.'],
      ['Be2', 'Prepare to castle. On d3 the bishop would only offer a trade.'],
      ['Nd7', 'Black supports c5.'],
      ['O-O', 'Get safe before the center opens.'],
      ['Ne7', 'Black looks for squares without f6.'],
      ['Nbd2', 'Head for b3.'],
      ['h6', 'Black gives the bishop a retreat.'],
      ['Nb3', 'Stop the c5 break. Without it Black stays cramped.'],
    ],
    plan: 'Hold back c5 with the b3-knight, gain space with a4–a5, and trade the f5-bishop with Nh4 or Nd4.',
    rival: 'Black needs the c5 break to breathe.',
    watch: 'Space only helps if Black’s breaks are under control.',
    mistakes: [
      [6, 'g4', 'Bxg4 Rg1 Bh5', 'With your knight already on f3 this loses a pawn.'],
      [8, 'Bd3', 'Bxd3 cxd3 Ne7', 'You move the bishop twice just to trade it, and your pawns are doubled.'],
      [
        9,
        'c5',
        'c4',
        'Too early for Black. With your king already safe, opening the center with c4 is strong.',
      ],
    ],
  },
  {
    id: 'white-caro-c5',
    family: 'White · Caro-Kann',
    title: 'Facing the Caro-Kann · 3…c5',
    setup: 'e4 c6',
    intro: 'Black may push the c-pawn a second time. Use the move you gain.',
    moves: [
      ['d4', 'Take the center.'],
      ['d5', 'Black challenges e4.'],
      ['e5', 'Gain space.'],
      ['c5', 'Black attacks d4 at once, spending a second move on the c-pawn.'],
      ['dxc5', 'Take it. Black needs time to win the pawn back.'],
      ['e6', 'Black opens the bishop toward c5.'],
      ['Nf3', 'Give the pawn back and develop. Holding it would cost you time.'],
      ['Bxc5', 'Black recovers the pawn.'],
      ['Bd3', 'Aim at h7. Black’s light-squared bishop is locked behind e6.'],
      ['Nc6', 'Black attacks e5.'],
      ['O-O', 'Castle first.'],
      ['Nge7', 'Black plans Ng6 to add pressure on e5.'],
      ['a3', 'Prepare b4, which gains time on the c5-bishop.'],
      ['Ng6', 'Now e5 is attacked twice.'],
      ['b4', 'Hit the bishop before Black can take on e5.'],
    ],
    plan: 'Keep e5 alive with Bb2 and Re1, and use the space on both wings.',
    rival: 'Black piles up on e5 and breaks with f6.',
    watch: 'Before each quiet move, count attackers and defenders of e5.',
    mistakes: [
      [8, 'b4', 'Bxb4+ c3 Ba5', 'Nothing protects b4 yet, so Black takes it with check.'],
      [10, 'b4', 'Nxb4', 'Still unprotected. Play a3 first.'],
      [12, 'b4', 'Nxb4', 'One move too early. With a pawn on a3 first, b4 is protected.'],
      [14, 'Nc3', 'Ncxe5 Nxe5 Nxe5', 'You develop, but e5 is attacked twice and defended once.'],
    ],
  },
]
export const openings = sources.map(build)

// Repertoire positions by canonical key, so different move orders meet in the same entry.
export type Entry = { line: Line; ply: number; path: string }
const graph = new Map<string, Entry[]>()
for (const line of openings) {
  const all = [...line.setup, ...line.line]
  const start = play(DEFAULT_POSITION)
  for (let i = 0; i <= all.length; i++) {
    if (i) start.move(all[i - 1])
    const k = key(start.fen())
    graph.set(k, [
      ...(graph.get(k) ?? []),
      { line, ply: i - line.setup.length, path: all.slice(0, i).join(' ') },
    ])
  }
}
export const entries = (fen: string) => graph.get(key(fen)) ?? []
// Other lines that reach this position by a different sequence of moves.
export function transpositions(fen: string, path: string[]) {
  return entries(fen).filter((e) => e.path !== path.join(' '))
}
// Repertoire moves in a position, from the lines where that side is yours to play.
export function repertoireMoves(fen: string) {
  const found = new Map<string, Line[]>()
  for (const { line, ply } of entries(fen)) {
    const next = [...line.setup, ...line.line][ply + line.setup.length]
    if (next && line.color === turn(fen)) found.set(next, [...(found.get(next) ?? []), line])
  }
  return [...found].map(([move, lines]) => ({ move, lines }))
}
// Plies where your next two moves can be swapped safely. Most swaps lose something, so only
// orders that Stockfish finds comparable are listed. The checks script verifies them.
export const swaps: Record<string, number[]> = {
  'vienna-quiet': [2],
  'caro-exchange': [2],
  'caro-panov': [0],
  'sicilian-grand-prix': [4],
  'sicilian-d6': [4, 8],
  'french-steinitz': [8],
  'french-winawer': [10, 12],
  'french-rubinstein': [14],
  'white-caro-advance': [4, 8],
  'white-caro-c5': [4, 6, 10],
}
export const swapsOrder = (line: Line, ply: number, move: string) =>
  !!swaps[line.id]?.includes(ply) && move === line.line[ply + 2]

// Clean recalls move a line up these intervals. A miss brings it back the next day.
const DAY = 86400000
export const intervals = [1, 3, 7, 14, 30, 60]
export type Schedule = { seen: number; level: number; misses: number; due: number }
export function schedule(attempts: Attempt[], id: string): Schedule {
  const s: Schedule = { seen: 0, level: 0, misses: 0, due: 0 }
  for (const a of attempts) {
    // Older attempts tested only the first move, so they do not count as knowing the line.
    if (a.id !== id || !a.missed) continue
    if (a.missed.length) {
      s.misses++
      s.level = 0
      s.due = a.at + DAY
    } else if (!s.seen || a.at >= s.due) {
      s.level = Math.min(s.level + 1, intervals.length - 1)
      s.due = a.at + intervals[s.level] * DAY
    }
    s.seen++
  }
  return s
}
// Due lines first, weakest leading. Then lines you have not tried, then whatever comes up soonest.
export function nextLine(attempts: Attempt[], avoid?: string, now = Date.now()) {
  const list = openings
    .filter((line) => line.id !== avoid)
    .map((line) => ({ line, s: schedule(attempts, line.id) }))
  const rank = ({ s }: (typeof list)[number]) => (!s.seen ? 1 : s.due <= now ? 0 : 2)
  return list.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (rank(a) === 0 ? a.s.level - b.s.level || b.s.misses - a.s.misses : 0) ||
      a.s.due - b.s.due,
  )[0].line
}
export function when(due: number, now = Date.now()) {
  const days = Math.ceil((due - now) / DAY)
  return days <= 0 ? 'due now' : days === 1 ? 'tomorrow' : 'in ' + days + ' days'
}
