import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { EvalBar, type Evaluation } from '../src/EvalBar'

const bar = (value: Evaluation | null, white = true) =>
  renderToStaticMarkup(createElement(EvalBar, { value, white }))

test('The evaluation bar shows scores from the white side and turns with the board', () => {
  assert.match(bar(null), /calculating.*height:50%/)
  assert.match(bar({ cp: 120 }), /White is ahead by 1\.2 pawns.*for-white/)
  assert.match(bar({ cp: -640 }, false), /eval-bar turned.*Black is ahead by 6\.4 pawns.*for-black/)
  assert.match(bar({ cp: -99997, mate: -3 }), /Black has checkmate in 3.*height:0%.*M3/)
  assert.match(bar({ cp: 100000, mate: 0 }), /Checkmate, White wins.*height:100%/)
})
