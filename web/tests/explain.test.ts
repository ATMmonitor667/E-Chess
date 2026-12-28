import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { explain, explainReply, spoken, type Verdict } from '../src/explain'
import { drawbacks, exchange, pin, plans, trade } from '../src/position'
import { play } from '../src/chess'

const said = (v: Verdict) => v.sections.map((s) => s.text).join(' ')

const line = (cp: number, moves: string[] = [], mate?: number) => ({ cp, mate, depth: 12, line: moves })

test('A hanging queen is called a blunder, with the capture and the better move named', () => {
  const v = explain({
    start: DEFAULT_POSITION,
    moves: ['e4', 'e5', 'Qh5', 'Nc6', 'Qxe5+'],
    before: line(20, ['Nf3', 'g6']),
    best: line(20, ['g6']),
    after: line(-800, ['Nxe5', 'd4', 'Nc6']),
  })
  assert.equal(v.grade, 'blunder')
  assert.equal(v.better?.lan, 'g1f3')
  assert.match(said(v), /Your queen on e5 has no protection, so Black can take it with Nxe5/)
  assert.match(said(v), /develops your knight/)
})

test('Allowing mate in one is a blunder even when the game was already lost', () => {
  const v = explain({
    start: DEFAULT_POSITION,
    moves: ['f3', 'e5', 'g4'],
    before: line(-1500, ['d4']),
    best: line(-1500, ['exd4']),
    after: line(-99999, ['Qh4#'], -1),
  })
  assert.equal(v.grade, 'blunder')
  assert.match(said(v), /forced checkmate in 1, starting with Qh4#/)
})

test('Missing a mate in one is flagged and checkmate itself is praised', () => {
  const setup = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6']
  const before = line(99999, ['Qxf7#'], 1)
  const best = line(100000, [], 0)
  const missed = explain({
    start: DEFAULT_POSITION,
    moves: [...setup, 'Nc3'],
    before,
    best,
    after: line(-300, ['Nxh5']),
  })
  assert.ok(missed.bad)
  assert.match(said(missed), /You had checkmate here/)
  assert.match(said(missed), /Better was Qxf7#, which is checkmate/)
  const mate = explain({ start: DEFAULT_POSITION, moves: [...setup, 'Qxf7#'], before, best, after: best })
  assert.equal(mate.grade, 'best')
  assert.equal(said(mate), 'It delivers checkmate.')
})

test('Black moves are explained from the black side', () => {
  const v = explain({
    start: DEFAULT_POSITION,
    moves: ['e4', 'e5', 'Nf3', 'Nc6'],
    before: line(-20, ['Nc6']),
    best: line(-20, ['Bb5']),
    after: line(-20, ['Bb5']),
  })
  assert.equal(v.grade, 'best')
  assert.match(said(v), /protects your pawn on e5 from attack/)
})

test('Exchanges count recaptures and lines stop before a pending one', () => {
  assert.equal(exchange(new Chess('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1'), 'e5'), 0)
  assert.equal(exchange(new Chess('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1'), 'e5'), 1)
  assert.equal(trade('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1', ['Nxe5'], 'w').net, 0)
  assert.equal(trade('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1', ['Nxe5', 'dxe5'], 'w').net, -2)
})

test('Notation is read aloud as words', () => {
  assert.equal(
    spoken('Nxe5+ and exd8=Q#'),
    'knight takes E5, check and E takes D8 promoting to a queen, checkmate',
  )
  assert.equal(
    spoken('Rab8. O-O-O. The open e-file.'),
    'rook from A to B8. castles queenside. The open E file.',
  )
})

// The game Rahat was playing: Be3 gives up the pin that Bh4 keeps.
const pinned = 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O c3 Nbd7 Bg5 Re8 Nbd2 c5 Qc2 h6'.split(' ')

test('Retreating out of a pin is explained by the pin that the better move keeps', () => {
  assert.equal(pin(play(DEFAULT_POSITION, pinned), 'g5')?.square, 'f6')
  const v = explain({
    start: DEFAULT_POSITION,
    moves: [...pinned, 'Be3'],
    before: line(10, ['Bh4']),
    best: line(10, ['c4', 'Bh7+']),
    after: line(-70, ['c4', 'Be2']),
  })
  assert.equal(v.grade, 'inaccuracy')
  assert.match(said(v), /Black’s best reply is c4. It threatens your bishop on d3/)
  assert.match(said(v), /you continue with Bh7\+, which gives check/)
  assert.match(said(v), /keeps the knight on f6 pinned against the queen/)
  assert.ok(said(v).split(' ').length > 60)
  const note = explainReply(DEFAULT_POSITION, [...pinned, 'Be3', 'c4'], line(-70, ['Be2']), undefined, v)
  assert.match(note.text, /the reply I warned about/)
  assert.match(note.text, /Watch your bishop on d3/)
})

test('Pins, blocked lines and plans are read from the board', () => {
  const board = play(DEFAULT_POSITION, ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5'])
  assert.deepEqual(pin(board, 'g5'), { piece: 'n', square: 'f6', behind: 'q' })
  const away = play(board.fen(), ['h6', 'Bf4']).history({ verbose: true }).at(-1)!
  assert.match(drawbacks(away, [])[0], /was pinning the knight on f6 against the queen/)
  assert.ok(plans(board, 'w').some((p) => p.kind === 'plan-develop'))
  const ending = new Chess('6k1/5ppp/8/P7/8/8/5PPP/6K1 w - - 0 40')
  assert.ok(plans(ending, 'w').some((p) => p.kind === 'plan-passer' && p.text.includes('a5')))
})
