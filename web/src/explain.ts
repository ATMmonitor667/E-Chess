import { Chess, type Color, type Move, type PieceSymbol } from 'chess.js'
import { opponent, play, side } from './chess'
import { evaluate, type Analysis } from './engine'
import {
  drawbacks,
  exchange,
  list,
  named,
  pass,
  pieces,
  plans,
  purpose,
  squares,
  trade,
  undeveloped,
  worth,
  type Fact,
  type Trade,
} from './position'

// Every sentence here is a fact read from the position or from the engine's own line, or a general
// principle attached to such a fact. When neither shows a reason, the coach says so.

export const grades = {
  best: 'Best move',
  excellent: 'Excellent',
  good: 'Good move',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
} as const
export type Grade = keyof typeof grades
export type Section = { title: string; text: string }
export type Verdict = {
  grade: Grade
  san: string
  // The engine's choice, when it was a different and better move.
  better?: { san: string; lan: string }
  // The reply already described to the player, so it is not explained twice.
  expected?: string
  sections: Section[]
  // Principles and plans used, so the next explanations can bring up something else.
  topics: string[]
  bad: boolean
}
export type Note = { san: string; text: string }
type Input = {
  start: string
  moves: string[]
  before: Analysis
  best: Analysis
  after: Analysis
  recent?: string[]
}

// Chance of winning in percent, using the curve Lichess fits to its games.
export function chances(cp: number) {
  const bounded = Math.max(-2000, Math.min(2000, cp))
  return 100 / (1 + Math.exp(-0.00368208 * bounded))
}

const standing = (a: Analysis) =>
  ({ Winning: 'winning', Better: 'better', Equal: 'about equal', Worse: 'worse', Losing: 'losing' })[
    evaluate(a) as 'Winning'
  ]
const pawns = (cp: number) => (Math.abs(cp) / 100).toFixed(1)
function sentences(facts: Fact[], count = 3) {
  return facts
    .slice(0, count)
    .map((fact, i) => (['It ', 'It also ', 'On top of that, it '][i] ?? 'It ') + fact.text + '.')
    .join(' ')
}

// The principle behind a fact. Kinds that explain themselves have none.
const lessons: Record<string, string> = {
  win: 'Extra material matters more with every trade, so simple moves are often enough from here.',
  recapture: 'Taking back straight away keeps the material balanced before you look for anything else.',
  fork: 'A double attack is strong because one reply can rarely answer two threats.',
  castle:
    'Do this early in most games: files in the centre tend to open first, and a king there becomes a target.',
  escape: 'Checking what your opponent attacks before looking at your own ideas saves a lot of pieces.',
  protect:
    'When something is attacked you can move it, guard it, block the attack or strike back. Here guarding works.',
  threat: 'A threat like this makes your opponent answer you, which often gains you time.',
  pin: 'A pinned piece is a poor defender, so look for ways to attack it again or to use the squares it should be guarding.',
  develop:
    'In the opening, bring out a new piece with most moves. The side with more pieces in play usually gets the first attack.',
  centre: 'Central pawns give your pieces room and take good squares away from the other side.',
  line: 'Pawn moves are most useful in the opening when they also let a piece out.',
  passed: 'A passed pawn ties enemy pieces down, because someone always has to watch it.',
  file: 'Rooks need files without their own pawns in front of them. That is how they reach the enemy position.',
  battery:
    'Two pieces on one line back each other up, so the square at the end of it needs constant defending.',
  support:
    'Guarding a piece before it is attacked twice leaves your other pieces free to do something active.',
  deny: 'Small pawn moves like this are worth it when a piece really wanted that square. Otherwise development comes first.',
  pressure: 'One attacker rarely wins anything alone, so think about which piece can join it.',
  active: 'When there is nothing to capture, making a piece more active is a reliable way to improve.',
}
const tips = {
  loose: 'Before you let go of a piece, look at every capture your opponent will have on the next move.',
  guard: 'A piece that protects something is not free to leave, so check what it is guarding first.',
  ignored: 'After each move by your opponent, ask first what it attacks.',
  fork: 'Pieces without protection are the usual targets of double attacks, so keep yours defended.',
  mate: 'When enemy pieces are near your king, go through every check they have before you play your own idea.',
  missed: 'Look at every check first, then every capture. That is how most checkmates are found.',
  capture: 'Look at every capture on the board, yours and theirs, before you settle on a move.',
  draw: 'When you are ahead, make sure your opponent always has a legal move.',
  quiet:
    'When nothing is forced, compare two or three moves and ask which one makes your opponent’s next move harder.',
}
type Tip = keyof typeof tips

// Why the engine's reply hurts, read from the reply itself.
function punishment(before: Chess, move: Move, after: Chess, line: string[], net: Trade) {
  const me = move.color
  const them = side(opponent(me))
  const next = play(move.after, [line[0]])
  const reply = next.history({ verbose: true })[0]
  const cost = net.lost.length
    ? 'In the expected line you lose ' +
      named(net.lost) +
      (net.won.length ? ' and only get ' + named(net.won) + ' back.' : '.')
    : ''
  const text: string[] = []
  let tip: Tip = 'loose'
  if (reply.captured && !reply.isEnPassant()) {
    const target = pieces[reply.captured] + ' on ' + reply.to
    const loose = exchange(after, reply.to) > 0
    const idle = pass(before)
    if (loose && reply.to === move.to)
      text.push(
        'Your ' +
          target +
          (after.attackers(reply.to, me).length
            ? ' is not protected well enough: ' + them + ' comes out ahead with ' + reply.san + '.'
            : ' has no protection, so ' + them + ' can take it with ' + reply.san + '.'),
      )
    else if (
      loose &&
      before.attackers(reply.to, me).includes(move.from) &&
      !after.attackers(reply.to, me).includes(move.to)
    ) {
      tip = 'guard'
      text.push(
        'Your ' +
          pieces[move.piece] +
          ' was guarding the ' +
          target +
          '. Now ' +
          them +
          ' can take it with ' +
          reply.san +
          '.',
      )
    } else if (loose && idle && exchange(idle, reply.to)) {
      tip = 'ignored'
      text.push(
        'Your ' + target + ' was already under attack, and this move leaves it there for ' + reply.san + '.',
      )
    } else text.push(them + ' can reply ' + reply.san + ', taking your ' + target + '.')
  } else {
    const facts = purpose(move.after, reply, line.slice(1), 0, move, me)
    if (facts.some((f) => f.kind === 'fork')) tip = 'fork'
    text.push(them + ' can reply ' + reply.san + '. ' + sentences(facts, 2))
  }
  const obvious = reply.captured && net.lost.length === 1 && !net.won.length && net.lost[0] === reply.captured
  if (cost && !obvious) text.push(cost)
  return { text: text.map((t) => t.trim()), tip }
}

// Analyses are all from the moving player's side:
// `before` the move, `best` after the engine's first choice, `after` the move actually played.
export function explain({ start, moves, before, best, after, recent = [] }: Input): Verdict {
  // play() keeps the move history, which draws by repetition depend on.
  const final = play(start, moves)
  const history = final.history({ verbose: true })
  const move = history.at(-1)!
  const earlier = history.slice(0, -1)
  const previous = earlier.at(-1)
  const was = new Chess(move.before)
  const now = new Chess(move.after)
  const me = move.color
  const them = side(opponent(me))
  const top = play(move.before, [before.line[0]]).history({ verbose: true })[0]
  const same = top.lan === move.lan
  const loss = same ? 0 : Math.max(0, chances(best.cp) - chances(after.cp))
  const missedMate = !same && !final.isCheckmate() && (best.mate ?? 0) > 0 && !((after.mate ?? 0) > 0)
  // After the first move of a mate in N, the engine reports N - 1 moves remaining.
  const mateIn = missedMate ? best.mate! + 1 : top.san.endsWith('#') && !final.isCheckmate() ? 1 : 0
  let grade: Grade =
    same || final.isCheckmate()
      ? 'best'
      : loss < 2
        ? 'excellent'
        : loss < 5
          ? 'good'
          : loss < 10
            ? 'inaccuracy'
            : loss < 15
              ? 'mistake'
              : 'blunder'
  // Winning chances barely move once a game is decided, so these errors need their own floor.
  const mine = trade(move.before, [move.san, ...after.line], me)
  const ideal = trade(move.before, [top.san, ...best.line], me)
  const drop = best.cp - after.cp
  const ladder = Object.keys(grades) as Grade[]
  const atLeast = (floor: Grade) => {
    if (ladder.indexOf(grade) < ladder.indexOf(floor)) grade = floor
  }
  const allowsMate = !same && (after.mate ?? 0) < 0 && !((best.mate ?? 0) < 0)
  if (!same && !final.isCheckmate()) {
    if (mateIn && mateIn <= 3) atLeast('inaccuracy')
    if (allowsMate && after.mate! >= -3) atLeast(after.mate === -1 ? 'blunder' : 'mistake')
    if (drop > 120 && mine.net < 0 && mine.net <= ideal.net - 2) atLeast('inaccuracy')
  }
  const bad = ['inaccuracy', 'mistake', 'blunder'].includes(grade)
  const sections: Section[] = []
  const topics: string[] = []
  const section = (title: string, ...text: (string | undefined)[]) => {
    const body = text.filter(Boolean).join(' ').replace(/ {2,}/g, ' ').trim()
    if (body) sections.push({ title, text: body })
  }
  function lesson(facts: Fact[]) {
    const fact = facts.find((f) => lessons[f.kind] && !recent.includes(f.kind))
    if (!fact) return
    topics.push(fact.kind)
    return lessons[fact.kind]
  }
  const done = (): Verdict => ({ grade, san: move.san, sections, topics, bad })

  const played = purpose(move.before, move, after.line, after.cp, previous)
  // Only what sets the engine's move apart from the one played.
  const wanted = purpose(move.before, top, best.line, best.cp, previous).filter(
    (f) => !played.some((x) => x.text === f.text),
  )

  // Two plans at a time, preferring ones the player has not just heard.
  function plan() {
    if (now.isGameOver()) return
    const ideas = plans(now, me)
    const fresh = ideas.filter((f) => !recent.includes(f.kind)).slice(0, 2)
    topics.push(...fresh.map((f) => f.kind))
    section('Plan from here', ...fresh.map((f) => f.text))
  }

  if (!bad) {
    const only = was.moves().length === 1 && !final.isCheckmate() && 'That was your only legal move.'
    if ((after.mate ?? 0) < 0) {
      section(
        'The position',
        only || '',
        them + ' has a forced checkmate in ' + -after.mate! + ', and no move prevents it.',
        'Play the line that lasts longest, because your opponent still has to find it.',
      )
      return done()
    }
    if (final.isCheckmate()) {
      section('The idea', 'It delivers checkmate.')
      return done()
    }
    const trades = played.some((f) => f.kind === 'trade')
    const total = (color: Color) => squares(now, color).reduce((n, p) => n + worth[p.type], 0)
    // Mid-exchange counts mislead, so the balance is read where the line settles.
    const balance =
      total(me) - total(opponent(me)) - (previous?.captured && !move.captured ? 0 : exchange(now, move.to))
    section(
      'The idea',
      only || '',
      played.length
        ? sentences(played)
        : 'It is a quiet move: it takes nothing and threatens nothing directly.' +
            (same
              ? ' It is still the engine’s first choice, which means it found no faster way to make progress.'
              : ''),
      trades && Math.abs(balance) >= 2
        ? balance > 0
          ? 'You are ahead in material, so even trades help you.'
          : 'You are behind in material, though, and even trades usually help the side that is ahead.'
        : lesson(played),
    )
    if (final.isDraw()) {
      section('The result', 'The game is drawn.')
      return done()
    }
    if ((after.mate ?? 0) > 0) {
      section(
        'Plan from here',
        'You now have a forced checkmate in ' +
          after.mate +
          '. Look at checks and at moves that take squares away from the king.',
      )
      return done()
    }
    if (!same && (grade === 'good' || wanted.length))
      section(
        'Another option',
        (grade === 'good' ? 'The engine slightly prefers ' : 'The engine rates ') +
          top.san +
          (grade === 'good' ? '. ' : ' about the same. ') +
          sentences(wanted, 2),
      )
    const state = 'standing-' + standing(after)
    if (!recent.includes(state)) {
      topics.push(state)
      section(
        'The position',
        standing(after) === 'about equal'
          ? 'The position is about equal.'
          : 'You are ' + standing(after) + ', by the equivalent of ' + pawns(after.cp) + ' pawns.',
      )
    }
    plan()
    return done()
  }

  const passedUp = wanted.find((f) => f.kind === 'recapture' || f.kind === 'win')
  let tip: Tip = 'quiet'
  let explained = false
  if (final.isStalemate()) {
    section('What went wrong', 'That is stalemate: ' + them + ' has no legal move, so the game is a draw.')
    explained = true
    tip = 'draw'
  } else if (final.isDraw()) {
    section('What went wrong', 'That ends the game as a draw, and you had better than a draw.')
    explained = true
    tip = 'missed'
  } else if (allowsMate) {
    section(
      'What went wrong',
      'It allows a forced checkmate in ' + -after.mate! + ', starting with ' + after.line[0] + '.',
    )
    explained = true
    tip = 'mate'
  } else if (mateIn) {
    section(
      'What went wrong',
      'You had checkmate' + (mateIn > 1 ? ' in ' + mateIn : '') + ' here, and this move lets it go.',
    )
    explained = true
    tip = 'missed'
  } else if (passedUp && ideal.net > mine.net && !after.line[0]?.includes('x')) {
    section('What went wrong', 'You passed up ' + top.san + ', which ' + passedUp.text + '.')
    explained = true
    tip = 'capture'
  } else if (after.line.length && mine.net < 0 && mine.net < ideal.net && drop > 60) {
    const found = punishment(was, move, now, after.line, mine)
    section('What went wrong', ...found.text)
    explained = true
    tip = found.tip
  }
  if (!explained) {
    const costs = drawbacks(move, earlier).slice(0, 2)
    if (costs.length) section('What went wrong', ...costs)
    else
      section(
        'What went wrong',
        'Nothing is lost at once.',
        played.length
          ? 'The move has a point: it ' +
              played[0].text +
              '. The trouble is what it allows and what it leaves undone.'
          : 'It is a quiet move that does not change much, and here that costs time.',
      )
    if (after.line.length) {
      const [reply, answer] = play(move.after, after.line.slice(0, 2)).history({ verbose: true })
      const facts = purpose(move.after, reply, after.line.slice(1), -after.cp, move, me)
      const then = answer && purpose(answer.before, answer, after.line.slice(2), after.cp, reply)[0]
      section(
        'What ' + them + ' wants',
        them + '’s best reply is ' + reply.san + '. ' + sentences(facts),
        answer && 'Then you would have to look at ' + answer.san + (then ? ', which ' + then.text : '') + '.',
      )
    }
  }

  if (top.san.endsWith('#'))
    section('Stronger was ' + top.san, 'Better was ' + top.san + ', which is checkmate.')
  else {
    const [reply, next] = play(top.after, best.line.slice(0, 2)).history({ verbose: true })
    const then = next && purpose(next.before, next, best.line.slice(2), best.cp, reply)[0]
    section(
      'Stronger was ' + top.san,
      'Better was ' + top.san + '. ' + sentences(wanted),
      wanted.length ? lesson(wanted) : 'Its strength only shows in the moves that follow.',
      next &&
        'If ' +
          them +
          ' answers with ' +
          reply.san +
          ', you continue with ' +
          next.san +
          (then ? ', which ' + then.text : '') +
          '.',
    )
  }
  if (after.mate == null && best.mate == null && !final.isGameOver()) {
    const [from, to] = [standing(best), standing(after)]
    const point = (cp: number) =>
      Math.abs(cp) < 15 ? 'level' : pawns(cp) + ' pawns ' + (cp > 0 ? 'ahead' : 'behind')
    section(
      'The position',
      from === to ? 'You are still ' + to + '.' : 'Your position goes from ' + from + ' to ' + to + '.',
      'The engine had you ' +
        point(best.cp) +
        ' after ' +
        top.san +
        ', and has you ' +
        point(after.cp) +
        ' now.',
    )
  }
  if (tip === 'quiet' ? !recent.includes('tip-quiet') : true) {
    topics.push('tip-' + tip)
    section('Remember', tips[tip])
  }
  if (!final.isGameOver() && !allowsMate) plan()
  return {
    ...done(),
    better: { san: top.san, lan: top.lan },
    expected: explained && (final.isGameOver() || mateIn) ? undefined : after.line[0],
  }
}

const hints: Record<string, string> = {
  win: 'There is material to be won here. Look at every capture before you decide.',
  gain: 'There is a way to win material here, even if it takes more than one move.',
  recapture: 'You can take back.',
  fork: 'Look for one move that attacks two things.',
  castle: 'This is a good moment to think about your king’s safety.',
  threat: 'Look for a move that creates a threat of your own.',
  pin: 'Look at which enemy pieces stand on the same line as something more valuable.',
  develop: 'A developing move fits well here.',
  centre: 'Think about the centre.',
  file: 'Think about where your rooks belong.',
  passed: 'Think about your passed pawn.',
  check: 'Look at the checks you have.',
  trade: 'Consider whether a trade helps you.',
}
// What the opponent's move does and what it asks of the player, without giving away the best answer.
// `now` is the engine's view of the position to be answered and `prior` of the one before it.
export function explainReply(
  start: string,
  moves: string[],
  now: Analysis,
  prior?: Analysis,
  verdict?: Verdict | null,
): Note {
  const board = play(start, moves)
  const history = board.history({ verbose: true })
  const move = history.at(-1)!
  const you = opponent(move.color)
  const them = side(move.color)
  const text: string[] = []
  let calm = false
  if (verdict?.expected === move.san) text.push(them + ' plays ' + move.san + ', the reply I warned about.')
  else {
    const facts = purpose(move.before, move, now.line, -now.cp, history.at(-2), you)
    calm = !facts.some((f) => ['win', 'gain', 'fork', 'threat', 'pin', 'check'].includes(f.kind))
    text.push(
      them + ' plays ' + move.san + '.',
      facts.length ? sentences(facts, 2) : 'It is a quiet move with no direct threat behind it.',
    )
  }
  if (prior && now.mate == null && prior.mate == null && chances(now.cp) - chances(prior.cp) > 8)
    text.push(
      them +
        ' could have done better: the engine now gives you ' +
        pawns(now.cp - prior.cp) +
        ' pawns more than before.',
    )
  if ((now.mate ?? 0) > 0) text.push('You have a forced checkmate here. Start with the checks.')
  else if ((now.mate ?? 0) < 0) text.push('Be careful: your king is in serious danger.')
  else {
    const top = play(board.fen(), [now.line[0]]).history({ verbose: true })[0]
    const facts = purpose(top.before, top, now.line.slice(1), now.cp, move)
    const idle = pass(board)
    const hanging = idle
      ? squares(board, you)
          .filter((p) => p.type !== 'k' && exchange(idle, p.square))
          .sort((a, b) => worth[b.type] - worth[a.type])
          .slice(0, 2)
      : []
    const hint = facts.map((f) => hints[f.kind]).find(Boolean)
    if (board.isCheck()) text.push('You are in check, so deal with that first.')
    else if (hanging.length)
      text.push(
        'Watch your ' +
          list(hanging.map((p) => pieces[p.type] + ' on ' + p.square)) +
          ': ' +
          them +
          ' can win material there if you do nothing.',
      )
    if (hint) text.push(hint)
    else if (!hanging.length && calm)
      text.push(
        'None of your pieces is hanging, so you have time for your own plan.',
        undeveloped(board, you) ? '' : 'Pick your least active piece and improve it.',
      )
  }
  return { san: move.san, text: text.filter(Boolean).join(' ') }
}

// Chess notation read aloud: "Nxe5+" becomes "knight takes E5, check".
export function spoken(text: string) {
  return text
    .replace(
      /(?<![\w-])(?:(O-O-O|O-O)|([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(?:=([QRBN]))?)([+#])?(?![\w-])/g,
      (_, castle, piece, file, rank, takes, square, promotion, mark) => {
        const name = (letter: string) => pieces[letter.toLowerCase() as PieceSymbol]
        const from = ((file ?? '') + (rank ?? '')).toUpperCase()
        const move = castle
          ? castle === 'O-O'
            ? 'castles kingside'
            : 'castles queenside'
          : [
              piece ? name(piece) : '',
              piece && from ? 'from ' + from : from,
              takes ? 'takes' : piece ? 'to' : '',
              square.toUpperCase(),
              promotion ? 'promoting to a ' + name(promotion) : '',
            ]
              .filter(Boolean)
              .join(' ')
        return move + (mark === '#' ? ', checkmate' : mark ? ', check' : '')
      },
    )
    .replace(/\b([a-h])-file/g, (_, file) => file.toUpperCase() + ' file')
}
