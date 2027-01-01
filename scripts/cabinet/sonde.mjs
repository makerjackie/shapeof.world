import * as T from 'three'
import { Work, pipe, roundPlate, turned, block, ball, samples, tau } from './stock.mjs'

// A 305 x 45 mm paper instrument, on one line, point of the chute down.
// Model origin halfway from the foot to the upper hem. Line length,
// seam allowances, vent and the details inside the opening are illustrative.
export function sonde() {
  const s = new Work(85)
  const paper = 40,
    cuff = 41,
    thread = 42,
    cloth = 43,
    seam = 44,
    inside = 45,
    chip = 46,
    tin = 47,
    felt = 48
  const top = 342,
    knot = top - 152.4,
    foot = -342
  // Four curved and wrinkled gores. Each has a real vent and its own rolled
  // hem. Points at the corner seams must coincide exactly across panels.
  const panel = (u, t, i) => {
    const a = ((i + 0.28) * tau) / 4
    const seam = 1 - u * u
    const fold = Math.sin(12 * u + i * 5 + 2 * t) + 0.37 * Math.sin(22 * u + 2.5 * t) + 0.25 * Math.cos(u * 21 + 9 * t)
    const pleat = seam * (0.4 + 0.6 * Math.sin(t * 3)) * fold
    const w = 3 + 97 * t ** 0.82
    const x = u * w,
      z = w + t ** 0.6 * (11 * seam + 6.35 * pleat + 1.23 * seam * Math.sin(t * 39 + u * 4))
    const y = knot + t * 152.4 + seam * t * (9 + 4 * Math.cos(u * 8 + i)) + 2 * pleat * t
    return [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]
  }
  function cord(q, r, kind = thread, n = 12) {
    s.add(pipe(q, r, n, 6), kind)
  }
  for (let i = 0; i < 4; i++) {
    const N = 72,
      H = 17,
      points = [],
      tri = [],
      hole = []
    for (let y = 0; y <= H; y++)
      for (let j = 0; j < N; j++) {
        const face = Math.floor((j * 4) / N),
          t = (j * 4) / N - face
        const [u, v] = [
          [1, t * 2 - 1],
          [1 - t * 2, 1],
          [-1, 1 - 2 * t],
          [2 * t - 1, -1],
        ][face]
        const d = Math.hypot(u, v)
        const k = y / H,
          x = u * (k + ((1 - k) * 0.51) / d),
          b = (1 - k) * (0.462 + (0.18 * v) / d) + (k * (v + 1)) / 2
        const p = panel(x, b, i)
        points.push(...p)
        if (!y) hole.push(p)
        const m = y * N + j,
          n = y * N + ((j + 1) % N)
        if (y < H) tri.push(m, m + N, n, m + N, n + N, n)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(tri)
    g.computeVertexNormals()
    s.add(g, cloth)
    cord([...hole, hole[0]], 1.44, seam, 52)
    cord(
      samples(36, t => panel(t * 2 - 1, 1, i)),
      1.9,
      seam,
      48,
    )
    cord(
      samples(12, t => panel(1, t, i)),
      2.1,
      seam,
      16,
    )
  }
  const horizontal = (g, k, y, x = 0, z = 0) => s.add(g.rotateX(-Math.PI / 2), k, x, y, z)
  horizontal(roundPlate(5, 12, 1.7, 24), thread, knot - 3)
  for (let i = 0; i < 3; i++) horizontal(roundPlate(5.3, 1.4, 0.55, 18), seam, knot - 6 + i * 3)
  cord(
    [
      [0, foot + 305, 0],
      [0.18, 33, 0.43],
      [0, knot - 8, 0],
    ],
    1.17,
  )
  cord(
    [
      [0, foot + 303, 0],
      [0, foot + 314, 0],
      [6, foot + 321, 1],
      [1, foot + 327, 0],
      [-5, foot + 321, 0],
      [1, foot + 313, 0],
    ],
    0.87,
  )
  // Tube wall, cut away through the actual thickness on the sensor side.
  const half = 0.447,
    steps = 88
  const sheet = (a, b, z1, z2, n, r, d) => {
    const part = new T.LatheGeometry(
      [
        [r, z1],
        [r, z2],
      ].map(v => new T.Vector2(...v)),
      n,
      a,
      b - a,
    )
    s.add(part, d, 0, foot, 0)
  }
  for (const [r, d] of [
    [22.5, paper],
    [21.03, inside],
  ]) {
    const wall = (a, b, u, v, n) => sheet(a, b, d === inside ? v : u, d === inside ? u : v, n, r, d)
    wall(half, tau - half, 0, 300, steps)
    wall(-half, half, 0, 59, 16)
    wall(-half, half, 116, 300, 16)
  }
  for (const l of [half, -half]) {
    s.add(block(1.46, 57, 1.54, 0.37, 1).rotateY(l), paper, 21.76 * Math.sin(l), foot + 87.5, 21.76 * Math.cos(l))
  }
  for (const y of [116, 59]) {
    const section = y === 116 ? [21.03, 22.5] : [22.5, 21.03]
    s.add(
      new T.LatheGeometry(
        section.map(r => new T.Vector2(r, y)),
        16,
        -half,
        2 * half,
      ),
      paper,
      0,
      foot,
      0,
    )
  }
  horizontal(
    turned(
      [
        [21.12, 0],
        [22.15, 0],
        [22.5, 0.35],
        [22.5, 1.16],
        [21.1, 1.18],
        [20.91, 0.42],
        [21.12, 0],
      ],
      88,
    ),
    paper,
    foot + 0.011,
  )
  horizontal(
    turned(
      [
        [21.94, -5],
        [23, -5],
        [23.34, -4.67],
        [23.44, -2.7],
        [23.09, -2.28],
        [23.06, 3.11],
        [22.46, 4.2],
        [19, 4.86],
        [5, 4.86],
        [4.6, 5.72],
        [1.8, 5.72],
        [1.54, 2.4],
        [0, 2.4],
      ],
      72,
    ),
    cuff,
    foot + 299.28,
  )
  s.add(roundPlate(3.51, 0.73, 0.23, 30), inside, 0, foot + 134, 22.36)
  s.add(roundPlate(2.67, 0.64, 0.18, 30), chip, 0, foot + 134, 22.5)
  horizontal(roundPlate(21, 2, 0.32, 56), inside, foot + 26)
  for (const sign of [-1, 1]) s.add(block(2.08, 26.3, 32, 0.88, 1), paper, 10.6 * sign, foot + 13.25, 0)
  s.add(block(26, 90, 12, 2, 2), felt, 0, foot + 90, 1)
  s.add(block(16.5, 58, 1.33, 0.3, 1), chip, 0, foot + 86, 8)
  for (const sign of [-1, 1]) {
    s.add(block(1.7, 54.8, 3.7, 0.3, 1), tin, sign * 8.42, foot + 87.45, 10.36)
    s.add(block(1.58, 43, 1.26, 0.19, 1), inside, sign * 6.42, foot + 91, 10.19)
    for (let i = 0; i < 4; i++) s.add(block(0.94, 1.56, 0.48, 0.17, 1), tin, sign * 6.42, foot + 77 + i * 4.97, 10.79)
  }
  s.add(block(9.6, 25, 2.4, 0.45, 1), tin, 0, foot + 91, 10)
  s.add(block(6.1, 16, 1.35, 0.56, 1), inside, 0, foot + 91, 11)
  for (let j = 0; j < 7; j++) {
    s.add(block(5.35, 0.6, 0.52, 0.24, 1), tin, 0, foot + 85 + j * 1.83, 11.84)
  }
  s.add(block(9.6, 7.4, 3.7, 0.85, 1), tin, 0, foot + 71, 11)
  for (const k of [-1, 1]) {
    s.add(ball(1.32), tin, k * 5.58, foot + 108, 9)
    s.add(block(1.35, 3.4, 0.42, 0.21, 1), inside, k * 2.32, foot + 71, 12.87)
    cord(
      [
        [k * 5.5, foot + 107, 9],
        [6 * k, foot + 78, 13],
        [k * 4, foot + 72, 10],
      ],
      0.39,
      tin,
      6,
    )
  }
  return s
}
