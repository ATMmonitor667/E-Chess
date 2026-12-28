import { model, type Surface } from './models'

// Use a CPU depth buffer so the same 3D scene works in browsers without WebGL.
// Each position is rendered once, including during untimed games and puzzle timers.
type RGB = [number, number, number]
type Material = { base: RGB; shine: number }
const black: Material = { base: [65, 61, 61], shine: 112 }
const white: Material = { base: [236, 225, 207], shine: 64 }
const trim: Record<Exclude<Surface, 'body'>, Material> = {
  gold: { base: [204, 145, 67], shine: 139 },
  inlay: { base: [15, 14, 17], shine: 28 },
}
const radians = Math.PI / 180
export function render3d(
  width: number,
  height: number,
  cols: number,
  rows: number,
  tilt: number,
  scale: number,
  position: string,
) {
  const depth = new Float32Array(width * height).fill(Infinity)
  const data = new Uint8ClampedArray(width * height * 4)
  const cos = Math.cos(tilt * radians),
    sin = Math.sin(tilt * radians)
  // The focal length, scale and centre match the CSS perspective of the square buttons.
  const focal = width * 3
  const distance = (3 * cols) / scale
  const hx = -0.36,
    hy = 0.93 * cos + 0.37 * sin,
    hz = 0.93 * sin - 0.37 * cos
  const halfLength = Math.hypot(hx, hy, hz)
  const stride = 5
  for (let i = 0; i < position.length; i++) {
    const p = position[i]
    if (p === '-') continue
    const cx = (i % cols) - (cols - 1) * 0.5,
      cz = Math.floor(i / cols) - (rows - 1) * 0.5
    const body = p === p.toUpperCase() ? white : black
    for (const { mesh, surface } of model(p.toLowerCase())) {
      const { base, shine } = surface === 'body' ? body : trim[surface]
      const { position: vertices, normal } = mesh.attributes
      const points = new Float32Array(vertices.count * stride)
      for (let j = 0; j < vertices.count; j++) {
        const x = cx + vertices.getX(j),
          y = vertices.getY(j),
          z = cz + vertices.getZ(j)
        const d = distance - (z * sin + y * cos)
        const nx = normal.getX(j),
          ny = normal.getY(j),
          nz = normal.getZ(j)
        const diffuse = Math.max(0, -nx * 0.61 + ny * 0.75 + nz * 0.24)
        const edge = Math.max(0, nx * 0.63 + ny * 0.43 - nz * 0.65)
        const spec = Math.max(0, (nx * hx + ny * hy + nz * hz) / halfLength)
        const k = j * stride
        points[k] = width * 0.5 + (x * focal) / d
        points[k + 1] = height * 0.5 + ((z * cos - y * sin) * focal) / d
        points[k + 2] = d
        points[k + 3] = 0.47 + 0.49 * diffuse + 0.19 * edge + 0.13 * ny
        points[k + 4] = shine * (spec ** 22 + 0.65 * edge ** 8)
      }
      const indices = mesh.index?.array
      const count = indices?.length ?? vertices.count
      for (let j = 0; j < count; j += 3) {
        const a = (indices ? indices[j] : j) * stride
        const b = (indices ? indices[j + 1] : j + 1) * stride
        const c = (indices ? indices[j + 2] : j + 2) * stride
        const x = points[a],
          y = points[a + 1],
          x1 = points[b],
          y1 = points[b + 1],
          x2 = points[c],
          y2 = points[c + 1]
        const u = x1 - x,
          v = y1 - y,
          s = x2 - x,
          t = y2 - y
        const area = u * t - v * s
        if (area >= -1e-6) continue
        const xmin = Math.max(0, Math.ceil(Math.min(x, x1, x2))),
          xmax = Math.min(width - 1, Math.floor(Math.max(x, x1, x2)))
        const ymin = Math.max(0, Math.ceil(Math.min(y, y1, y2))),
          ymax = Math.min(height - 1, Math.floor(Math.max(y, y1, y2)))
        for (let py = ymin; py <= ymax; py++)
          for (let px = xmin; px <= xmax; px++) {
            const w1 = ((px - x) * t - (py - y) * s) / area,
              w2 = (u * (py - y) - v * (px - x)) / area,
              w0 = 1 - w1 - w2
            if (w0 < -0.0001 || w1 < -0.0001 || w2 < -0.0001) continue
            const d = points[a + 2] * w0 + points[b + 2] * w1 + points[c + 2] * w2
            const pixel = py * width + px
            if (d >= depth[pixel]) continue
            depth[pixel] = d
            const shade = points[a + 3] * w0 + points[b + 3] * w1 + points[c + 3] * w2
            const highlight = points[a + 4] * w0 + points[b + 4] * w1 + points[c + 4] * w2
            for (let ch = 0; ch < 3; ch++) data[pixel * 4 + ch] = base[ch] * shade + highlight
            data[pixel * 4 + 3] = 255
          }
      }
    }
  }
  return data
}
