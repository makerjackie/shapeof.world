import { Work } from './stock.mjs'
import { volume } from './sculpt.mjs'
import { random } from './form.mjs'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'

// Vesicles, partly broken and partly enclosed. Distance to a fracture
// makes the edges more rust-coloured than the interior of the bubbles.
const seed = 57
const sq = (x) => x * x
function crags(x, y, z) {
  x += 0.17 * Math.sin(1.47 * y - 0.86 * z) + 0.101 * Math.cos(2.36 * z + x * 2.44)
  y += 0.254 * Math.cos(0.71 * x + 0.63 * z)
  z += 0.143 * Math.sin(y * 1.61 - 1.1 * x)
  const a = x + 0.29 * y - 0.131 * z,
    b = y + 0.133 * z
  const r =
    8.66 * ((Math.abs(a / 10.3) ** 2.47 + Math.abs(b / 8.9) ** 2.47 + Math.abs(z / 7.78) ** 2.47) ** (1 / 2.47) - 1)
  const edge = Math.max(
    r,
    0.38 * x - 0.952 * y - 0.562 * z - 8.81,
    -1.11 * x + 0.23 * y + 0.384 * z - 10.16,
    0.89 * x + 0.46 * y + 0.79 * z - 8.583,
    0.997 * y - 0.439 * x + 0.264 * z - 8.169,
    -0.711 * z - 0.49 * y - 0.2 * x - 6.19,
  )
  return (
    edge +
    0.61 * Math.sin(0.42 * x + 0.25 * y) * Math.cos(0.51 * y - 0.33 * z) +
    0.29 * Math.sin(0.98 * y + z) * Math.sin(1.17 * z - x) +
    0.159 * Math.sin(y * 2.54 - z) * Math.sin(x * 2.89 - y * 2.18) +
    0.113 * Math.cos(z * 4.02 + y * 2.93 + x * 2.13)
  )
}

export function lapillus() {
  const rock = new Work(900),
    ash = new Work(900)
  const rnd = random(seed)
  // Bin ellipsoids before sampling the field. A square of 2 mm needs
  // only the pores intersecting it, including the occasional large one.
  const bins = new Map()
  const bucket = (x, y, z) => Math.floor(x / 2) + 32 * Math.floor(y / 2) + 1024 * Math.floor(z / 2)
  for (let i = 0; i < 1321; i++) {
    const x = 22 * (rnd() - 0.5),
      y = 19.1 * (rnd() - 0.5),
      z = 16 * (rnd() - 0.5)
    const radius = i === 0 ? 2.4 : 0.452 + 1.078 * rnd() ** 3
    const a = radius * (0.79 + 0.62 * rnd()),
      b = radius * (0.536 + 0.368 * rnd()),
      c = radius * (0.686 + 0.63 * rnd())
    const item = [x, y, z, 1 / a, 1 / b, 1 / c]
    for (let k = Math.floor((z - c - 0.51) / 2); k <= Math.floor((z + c + 0.51) / 2); k++)
      for (let j = Math.floor((y - b - 0.51) / 2); j <= Math.floor((y + b + 0.51) / 2); j++)
        for (let l = Math.floor((x - a - 0.51) / 2); l <= Math.floor((x + a + 0.51) / 2); l++) {
          const at = l + 32 * j + 1024 * k
          const group = bins.get(at) ?? []
          group.push(item)
          bins.set(at, group)
        }
  }
  const shape = (x, y, z) => {
    const d = crags(x, y, z)
    if (d > 1.1) return d
    x += 0.149 * Math.sin(y * 3.196 + z * 0.693)
    y += 0.214 * Math.cos(x * 1.332 + z * 0.717)
    let near = 1.68
    for (const item of bins.get(bucket(x, y, z)) ?? []) {
      const dist = sq((x - item[0]) * item[3]) + sq((y - item[1]) * item[4]) + sq((z - item[2]) * item[5])
      near = Math.min(near, dist)
    }
    const window = Math.min(
      Math.hypot(x - 6.7 + z * 0.071, y - 0.171 * x) - 1.056,
      Math.hypot(x + 5.7, y + 4.203 - 0.021 * z) - 0.749,
    )
    return Math.max(d, -window, 0.687 * (1 - near))
  }
  const g = volume(72, 12.18, 10.41, 9.036, shape)
  g.computeBoundingBox()
  const b = g.boundingBox
  const k = 22 / (b.max.x - b.min.x)
  const p = g.attributes.position,
    n = g.attributes.normal
  const pool = new Map(),
    points = [],
    values = [],
    indices = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const key = [x, y, z].map((q) => Math.round(q * 1200)).join('/')
    if (!pool.has(key)) {
      pool.set(key, values.length)
      points.push(x, y, z)
      const d = crags(x, y, z)
      values.push([n.getX(i), n.getY(i), n.getZ(i), Math.max(-9, Math.min(d, 0))])
    }
    indices.push(pool.get(key))
  }
  const [faces] = MeshoptSimplifier.simplify(
    Uint32Array.from(indices),
    Float32Array.from(points),
    3,
    3 * 42200,
    0.011,
    ['Prune'],
  )
  const vertex = new Map()
  for (const a of faces) {
    if (!vertex.has(a)) {
      const [nx, ny, nz, depth] = values[a]
      const xyz = points
        .slice(a * 3, a * 3 + 3)
        .map((v, d) => (v - 0.5 * (b.max.getComponent(d) + b.min.getComponent(d))) * k)
      const j = rock.point(...xyz, nx, ny, nz, 720, depth)
      vertex.set(a, j)
      if (nz > 0.48 && depth > -0.64 && rnd() > 0.943) {
        const [x, y, z] = xyz
        const r = 0.024 + 0.103 * rnd() ** 2,
          t = rnd()
        ash.index.push(
          ash.point(x - r, y - r, z + 0.021, 0, 0, 1, 721, t),
          ash.point(x + r, y - r, z + 0.021, 0, 0, 1, 721, t),
          ash.point(x + 0.33 * r, y + r, z + 0.039, 0, 0, 1, 721, t),
        )
      }
    }
    rock.index.push(vertex.get(a))
  }
  return { rock, ash }
}
