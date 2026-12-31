import { Batch, SURFACE, tint, type V } from './mesh'
import { random } from './model'
import { SIN, type Clearing } from './places'
import { poplar } from './trees'
import { house } from './village'

const { stone, wood, zinc, grass } = SURFACE
const woodgrain = tint(0x665345),
  chalk = tint(0xb5ac9f),
  iron = tint(0x5b5961)
export function cottage() {
  const b = new Batch(),
    r = random(9377)
  const depth = house(b, [], r, 0, 0, 8.49, 4.19, true),
    z = depth * 0.5
  // Two masonry steps, lintel, gable grounding leads, slender finial.
  for (let i = 0; i < 2; i++)
    b.box(
      [0, 0.056 + 0.1 * i, z + 0.595 - 0.165 * i],
      [2.02 - i * 0.23, 0.11, 1.1 - 0.29 * i],
      tint(0xb4a899, 0.92 + 0.16 * r()),
      stone,
    )
  b.box([0, 2.43, z + 0.22], [1.95, 0.117, 0.59], woodgrain, wood)
  b.box([0, 2.49, z + 0.23], [2.04, 0.036, 0.61], iron, zinc)
  b.pole([0.21, 1.12, z + 0.136], [0.21, 1.12, z + 0.21], 0.066, 0.058, tint(0x8b6d42), zinc)
  b.pole([0, 4.21, 0], [0, 5.57, 0], 0.046, 0.019, chalk, zinc)
  for (const s of [-1, 1]) {
    const x = s * 4.35
    b.pole([0, 4.23, 0], [x, 4.23, 0], 0.022, 0.022, iron, zinc)
    b.pole([x, 4.23, 0], [x, 3, z + 0.368], 0.027, 0.03, iron, zinc)
    b.pole([x, 3, z + 0.368], [x, 0.02, z + 0.368], 0.032, 0.041, chalk, zinc)
    // Rainwater jars and a handful of bamboo by the walls.
    const jar = s * 3.99
    b.lathe(
      jar,
      z + 0.97,
      [
        [0, 0.29],
        [0.18, 0.391],
        [0.616, 0.369],
        [0.667, 0.313],
        [0.71, 0.34],
        [0.735, 0.328],
        [0.711, 0.306],
        [0.616, 0.32],
      ],
      tint(s < 0 ? 0x805941 : 0x655141),
      zinc,
      22,
    )
    b.lathe(
      jar,
      z + 0.97,
      [
        [0.622, 0.32],
        [0.622, 0],
      ],
      iron,
      SURFACE.glass,
      22,
    )
    for (let i = 0; i < 11; i++) {
      const k = jar + (r() - 0.5) * 0.39
      b.pole(
        [k, 0.54, z + 0.83],
        [k + r() * 0.33 - 0.2, 1.31 + r() * 0.79, z + 0.96],
        0.016,
        0.021,
        tint(0x92836d, 0.5 + r()),
        wood,
        5,
      )
    }
  }
  return b.geometry()
}

function plant(b: Batch, x: number, z: number, h: number, r: () => number, reeds = false) {
  const blade = tint(reeds ? 0xa4a15e : 0x889854, 0.55 + 0.61 * r())
  const n = reeds ? 6 : 4
  for (let j = 0; j < n; j++) {
    const a = 2.4 * j + z + x,
      h0 = h * (0.61 + r() * 0.39),
      s = Math.sin(a),
      c = Math.cos(a)
    const k = 0.3 + 0.47 * r(),
      d = reeds ? 0.023 : 0.037,
      y0 = (j / n) * 0.23
    const prev: V = [x, h * y0, z]
    for (let i = 0; i < 3; i++) {
      const t = (i + 1) / 3
      const u = (reeds ? t ** 1.67 * 0.374 : t * t * k) * h
      const p: V = [x + u * c, h * y0 + h0 * (reeds ? t : t * 1.55 - t ** 3 * 0.91), z + u * s]
      const w = d * (1 - t * t * 0.99)
      const m: V = [-s * 0.5, 0.63, c * 0.5]
      const ii = b.vertex([prev[0] - s * d, prev[1], prev[2] + c * d], m, blade, grass, 0, i / 3)
      b.vertex([prev[0] + s * d, prev[1], prev[2] - c * d], m, blade, grass, 1, i / 3)
      b.vertex([p[0] + s * w, p[1], p[2] - c * w], m, blade, grass, 1, t)
      b.vertex([p[0] - s * w, p[1], p[2] + c * w], m, blade, grass, 0, t)
      b.quad(ii, ii + 1, ii + 2, ii + 3)
      prev[0] = p[0]
      prev[1] = p[1]
      prev[2] = p[2]
    }
  }
}
export function* verge(v: Clearing) {
  const b = new Batch(),
    r = random(3501)
  const { x, y: z } = v.house
  // Beyond the courtyard, the same row of poplars and dark tiled roofs.
  for (let i = -3; i <= 4; i++) {
    const u = i * 10.5
    house(b, [], r, u, z - 23 - r() * 8, 7 + r() * 3, 3.81 + r())
    if (i !== 0) house(b, [], r, x - i * 12.97 + r() * 1.58, z - 14 - r() * 7, 7 + r() * 3, 3.98 + r())
  }
  for (let i = -14; i <= 14; i++) {
    if (i % 4 === 0) yield
    const u = i * 2.78 + r() * 0.88
    poplar(b, u, z - 9.49 + r() * 3.72, 5.79 + r() * 6.52, r)
  }
  for (let i = 0; i < 12; i++) {
    if (i % 4 === 0) yield
    poplar(b, x - 8.2 - r() * 1.14, z - 8 + i * 2.26, 5.39 + r() * 5.1, r)
  }
  const post = (u: number, q: number, height: number) => {
    b.box([u, height * 0.51, q], [0.29, height, 0.29], woodgrain, SURFACE.brick)
    b.box([u, height + 0.043, q], [0.34, 0.111, 0.34], chalk)
  }
  for (const s of [-1, 1]) {
    const u = x + s * 5.34
    for (let j = 0; j <= 4; j++) post(u, z - 3 + j * 2.07, 1.21)
    b.box([u, 0.47, z + 1.16], [0.21, 0.94, 8.27], tint(0x926f59), SURFACE.brick)
    b.box([u, 0.955, z + 1.16], [0.24, 0.069, 8.27], chalk)
    const end = u - s * 2.57
    b.box([(u + end) / 2, 0.415, z + 5.27], [2.49, 0.83, 0.19], tint(0xaa856e), SURFACE.brick)
    b.box([(u + end) / 2, 0.874, z + 5.27], [2.49, 0.083, 0.24], chalk)
    post(end, z + 5.27, 1.04)
  }
  // The strip on the far bank bends with the river. Leave the walking
  // route open, and give the waterline grass clumps and pale shingle.
  const span = v.tall ? 13.2 : 32
  for (let j = 0; j < 690; j++) {
    if (j % 162 === 0) yield
    const u = (r() * 2 - 1) * span
    const q = (v.bank(u) - r() ** 2 * 0.78 - 0.046) / SIN
    if (Math.abs(u - v.river.x) < 0.97) continue
    if (j % 4 === 1) {
      b.pole([u, -0.08, q], [u + 0.06, 0.079 + r() * 0.085, q - 0.033], 0.14, 0.072, tint(0x756b61, 0.7 + r() * 0.56), stone, 5)
    } else plant(b, u, q, 0.29 + r() ** 2 * 0.892, r, true)
  }
  const q = v.field
  for (let j = 0; j < 1800; j++) {
    if (j % 246 === 0) yield
    const u = (r() * 2 - 1) * span,
      t = (r() - 0.7) * 27 + 1
    if (t * SIN > v.bank(u) - 0.4 || (Math.abs(u - x) < 5.56 && t < z + 5.64)) continue
    if (Math.hypot(u - v.car.x, t - v.car.y) < 4.23) continue
    if (Math.abs(u - q.x) < 2 && Math.abs(t - q.y) < 1.51) continue
    const road = v.car.y - 0.35 * (u - v.car.x) + 0.52 * Math.sin(0.34 * u)
    if (Math.abs(t - road) < 2.44 || Math.abs(u - x) < 1.57) continue
    plant(b, u, t, 0.08 + r() ** 2 * 0.37, r)
  }
  for (let i = -14; i < 16; i++)
    for (let j = -1; j < 7; j++) {
      const u = q.x + 0.53 * i + 0.12 * r(),
        t = q.y - 2.69 - j * 0.671 + 0.13 * r() + 0.153 * i
      if (
        Math.abs(t - (v.car.y - 0.35 * (u - v.car.x) + 0.52 * Math.sin(0.34 * u))) < 2.1 ||
        u < x + 5.7 ||
        Math.hypot(u - v.tree.x, t - v.tree.y) < 2.9
      )
        continue
      plant(b, u, t, 0.78 + r() * 0.72, r)
    }
  yield
  return b.geometry()
}
