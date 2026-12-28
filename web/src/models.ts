import {
  BoxGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Shape,
  SphereGeometry,
  Vector2,
  type BufferGeometry,
} from 'three'

export type Surface = 'body' | 'gold' | 'inlay'
type Part = { mesh: BufferGeometry; surface: Surface }
const library = new Map<string, Part[]>()

// The origin is the centre of one square on the playing surface. One unit = one file.
export function model(piece: string) {
  const cached = library.get(piece)
  if (cached) return cached
  const parts: Part[] = []
  function add(mesh: BufferGeometry, surface: Surface = 'body') {
    parts.push({ mesh, surface })
  }
  function turn(points: [number, number][], surface: Surface = 'body') {
    add(
      new LatheGeometry(
        points.map(([r, y]) => new Vector2(r, y)),
        40,
      ),
      surface,
    )
  }
  function ball(x: number, y: number, z: number, r: number, surface: Surface = 'body') {
    add(new SphereGeometry(r, 16, 12).translate(x, y, z), surface)
  }
  function box(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    angle = 0,
    surface: Surface = 'body',
  ) {
    add(new BoxGeometry(w, h, d).translate(x, y, z).rotateY(angle), surface)
  }
  function relief(shape: Shape, depth: number, bevel: number, material: Surface = 'body') {
    add(
      new ExtrudeGeometry(shape, {
        depth,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 3,
        curveSegments: 8,
      }).translate(0, 0, -depth / 2),
      material,
    )
  }
  const pawn = piece === 'p'
  const f = pawn ? 0.79 : 1
  turn([
    [0, 0],
    [0.32 * f, 0],
    [0.345 * f, 0.025],
    [0.346 * f, 0.061],
    [0.325 * f, 0.084],
    [0.285 * f, 0.094],
    [0.31 * f, 0.115],
    [0.312 * f, 0.135],
    [0.292 * f, 0.166],
    [0.245 * f, 0.19],
    [0.21 * f, 0.205],
    [0, 0.205],
  ])
  turn(
    [
      [0.345 * f, 0.04],
      [0.349 * f, 0.044],
      [0.349 * f, 0.062],
      [0.344 * f, 0.067],
    ],
    'gold',
  )
  if (piece === 'n' || piece === 'd') {
    const shape = new Shape()
    shape.moveTo(-0.22, 0.19)
    shape.bezierCurveTo(-0.23, 0.34, 0.03, 0.39, -0.01, 0.63)
    shape.lineTo(-0.25, 0.47)
    shape.lineTo(-0.34, 0.54)
    shape.lineTo(-0.24, 0.76)
    shape.lineTo(-0.09, 0.86)
    shape.lineTo(-0.06, 1.01)
    shape.lineTo(0.02, 0.91)
    shape.bezierCurveTo(0.3, 0.82, 0.31, 0.46, 0.22, 0.19)
    shape.closePath()
    relief(shape, 0.16, 0.04)
    for (const s of [-1, 1]) ball(-0.116, 0.776, 0.119 * s, 0.029, 'inlay')
    const mane = new Shape()
    mane.moveTo(0.045, 0.89)
    mane.bezierCurveTo(0.24, 0.81, 0.25, 0.43, 0.14, 0.31)
    mane.lineTo(0.24, 0.26)
    mane.bezierCurveTo(0.37, 0.63, 0.23, 0.88, 0.045, 0.89)
    relief(mane, 0.214, 0.009, 'gold')
    if (piece === 'd') {
      const horn = new Shape()
      horn.moveTo(0.09, 0.83)
      horn.lineTo(0.32, 1.1)
      horn.lineTo(0.25, 0.74)
      horn.closePath()
      relief(horn, 0.11, 0.015, 'gold')
    }
  } else if (piece === 'r' || piece === 't') {
    turn([
      [0.25, 0.18],
      [0.24, 0.24],
      [0.204, 0.27],
      [0.19, 0.56],
      [0.27, 0.62],
      [0.284, 0.68],
      [0.28, 0.75],
      [0.185, 0.75],
      [0.18, 0.67],
      [0, 0.67],
    ])
    turn(
      [
        [0.26, 0.61],
        [0.278, 0.63],
        [0.284, 0.653],
      ],
      'gold',
    )
    for (let i = 0; i < 6; i++) box(0.145, 0.13, 0.105, 0, 0.787, 0.23, (i * Math.PI) / 3)
    if (piece === 't') ball(0, 0.825, 0, 0.12, 'gold')
  } else {
    const collar = pawn ? 0.39 : piece === 'k' ? 0.74 : piece === 'q' ? 0.68 : 0.59
    turn([
      [0.228 * f, 0.175],
      [0.235 * f, 0.204],
      [0.165 * f, 0.25],
      [0.105 * f, collar - 0.07],
      [0.145 * f, collar - 0.038],
      [0.195 * f, collar - 0.02],
      [0.19 * f, collar + 0.019],
      [0.14 * f, collar + 0.049],
      [0, collar + 0.05],
    ])
    turn(
      [
        [0.168 * f, collar - 0.038],
        [0.203 * f, collar - 0.022],
        [0.198 * f, collar - 0.006],
      ],
      'gold',
    )
    if (pawn) ball(0, 0.56, 0, 0.179)
    if (piece === 'k') {
      turn([
        [0.109, 0.74],
        [0.172, 0.85],
        [0.202, 0.9],
        [0.201, 0.94],
        [0.168, 0.97],
        [0.097, 0.99],
        [0, 0.99],
      ])
      box(0.085, 0.31, 0.075, 0, 1.106, 0, 0, 'gold')
      box(0.258, 0.077, 0.077, 0, 1.143, 0, 0, 'gold')
      box(0.039, 0.053, 0.081, 0, 1.143, 0, 0, 'inlay')
    }
    if (piece === 'q') {
      turn([
        [0.107, 0.693],
        [0.177, 0.79],
        [0.22, 0.88],
        [0.265, 1.01],
        [0.21, 0.995],
        [0.146, 0.888],
        [0, 0.888],
      ])
      ball(0, 0.949, 0, 0.14)
      for (let i = 0; i < 9; i++) {
        const a = (i * 2 * Math.PI) / 9
        ball(0.245 * Math.sin(a), 1.034, 0.245 * Math.cos(a), 0.042, 'gold')
      }
    }
    if (piece === 'b' || piece === 'c') {
      turn([
        [0.103, 0.592],
        [0.173, 0.68],
        [0.19, 0.76],
        [0.17, 0.845],
        [0.05, 1],
        [0, 1.02],
      ])
      ball(0, 1.012, 0, 0.061, 'gold')
      add(
        new BoxGeometry(0.035, 0.227, 0.026).rotateZ(-0.54).rotateX(-0.53).translate(0.028, 0.84, 0.16),
        'inlay',
      )
    }
    if (piece === 'w') {
      turn([
        [0.11, 0.59],
        [0.307, 0.638],
        [0.304, 0.659],
        [0.21, 0.681],
        [0.022, 1.15],
        [0, 1.15],
      ])
      turn(
        [
          [0.21, 0.68],
          [0.201, 0.729],
        ],
        'gold',
      )
      ball(0, 1.135, 0, 0.056, 'gold')
    }
  }
  library.set(piece, parts)
  return parts
}
