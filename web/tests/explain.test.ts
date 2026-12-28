import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { explain, exchange, spoken, trade } from '../src/explain'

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
  assert.match(v.text.join(' '), /Your queen on e5 has no protection, so Black can take it with Nxe5/)
  assert.match(v.text.join(' '), /develops your knight/)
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
  assert.match(v.text[0], /forced checkmate in 1, starting with Qh4#/)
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
  assert.match(missed.text.join(' '), /You had checkmate here/)
  assert.match(missed.text.join(' '), /Better was Qxf7#, which is checkmate/)
  const mate = explain({ start: DEFAULT_POSITION, moves: [...setup, 'Qxf7#'], before, best, after: best })
  assert.equal(mate.grade, 'best')
  assert.deepEqual(mate.text, ['It delivers checkmate.'])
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
  assert.match(v.text[0], /protects your pawn on e5, which was under attack/)
})

test('Exchanges count recaptures and lines stop before a pending one', () => {
  assert.equal(exchange(new Chess('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1'), 'e5'), 0)
  assert.equal(exchange(new Chess('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1'), 'e5'), 1)
  assert.equal(trade('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1', ['Nxe5'], 'w').net, 0)
  assert.equal(trade('4k3/8/3p4/4p3/8/5N2/8/4K3 w - - 0 1', ['Nxe5', 'dxe5'], 'w').net, -2)
})

test('Notation is read aloud as words', () => {
  assert.equal(spoken('Nxe5+ and exd8=Q#'), 'knight takes E5, check and E takes D8 promoting to a queen, checkmate')
  assert.equal(spoken('Rab8. O-O-O. The open e-file.'), 'rook from A to B8. castles queenside. The open E file.')
})
