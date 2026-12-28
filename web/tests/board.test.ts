import test from 'node:test'
import assert from 'node:assert/strict'
import { arrowPath, squarePoint, toggleArrow, type Arrow } from '../src/arrows'
import { render3d } from '../src/render3d'
import { model } from '../src/models'

test('Arrow coordinates follow rotation and long board ranks', () => {
  assert.deepEqual(squarePoint('e4', 8, 8, false), [4.5, 4.5])
  assert.deepEqual(squarePoint('e4', 8, 8, true), [3.5, 3.5])
  assert.deepEqual(squarePoint('l10', 12, 10, false), [11.5, 0.5])
  assert.deepEqual(squarePoint('l10', 12, 10, true), [0.5, 9.5])
})
test('Repeating arrows removes them and changing colors replaces the original', () => {
  const a: Arrow = { from: 'f3', to: 'e5', color: 'Orange' }
  const b: Arrow = { ...a, color: 'Green' }
  const reverse: Arrow = { from: 'e5', to: 'f3', color: 'Red' }
  const lines = toggleArrow([a, reverse], b)
  assert.deepEqual(lines, [reverse, b])
  assert.deepEqual(toggleArrow(lines, b), [reverse])
})
test('Knight arrows bend on the longer axis and other lines stay straight', () => {
  assert.match(arrowPath([6.5, 7.5], [5.5, 5.5]).line, /L6.5 5.5 L/)
  assert.match(arrowPath([1.5, 7.5], [3.5, 6.5]).line, /L3.5 7.5 L/)
  assert.equal(arrowPath([1.5, 1.5], [4.5, 4.5]).line.split('L').length, 2)
})
test('Every piece renders a non-empty 3D model with finite geometry', () => {
  for (const p of 'kqrbnpwdct') {
    for (const { mesh } of model(p)) {
      assert.ok(mesh.attributes.position.array.every(Number.isFinite))
      assert.ok(mesh.attributes.normal.array.every(Number.isFinite))
    }
    const image = render3d(96, 96, 2, 2, 38, 0.9, '---' + p)
    assert.ok(image.some((v, i) => i % 4 === 3 && v > 0))
  }
})
test('3D projection responds to tilt and side, with no fill on empty boards', () => {
  const frame = (tilt: number, p: string) => render3d(192, 160, 12, 10, tilt, 0.91, '-'.repeat(65) + p)
  const white = frame(25, 'P')
  assert.notDeepEqual(white, frame(48, 'P'))
  assert.notDeepEqual(white, frame(25, 'p'))
  assert.ok(frame(25, '-').every((v) => v === 0))
})
