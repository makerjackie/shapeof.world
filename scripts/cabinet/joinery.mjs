import { Work, block, bead, ball, roundPlate, turned, relief, path, tau, samples, pipe } from './stock.mjs'

const HORIZONTAL = 1,
  POST = 2,
  END = 3,
  BACK = 4,
  PANEL = 5,
  SMOKED = 6,
  BRASS = 7,
  OLD = 8,
  SLOT = 9,
  ROUND = 10,
  VELVET = 16,
  BINDING = 17,
  LEAF = 18
const depth = 165

/** Front meeting faces have a tenth of a millimetre of clearance.
 * The arrises, beads and through tenons are geometry even on a phone. */
export function joinery({ half: W, top: H, stiles, rails, drawers, doors, moon }) {
  const parts = { case: new Work(19) }
  let stock = parts.case
  const add = (...args) => stock.add(...args)
  const box = (x, y, z, w, h, d, m, b = 1.2) => add(block(w, h, d, b, b < 0.6 ? 1 : 2), m, x, y, z)
  const strip = (x, y, z, w, h, d, m, b = 0.5) => add(block(w, h, d, b, 1), m, x, y, z)
  const stud = (x, y, z, r, m = BRASS) => add(ball(r), m, x, y, z)
  const rim = (x, y, z, r, t, m, n = 56) => add(bead(r, t, n), m, x, y, z)
  const boss = (x, y, z, r, d, m, b = 0.32) => add(roundPlate(r, d, b, 36), m, x, y, z)
  const prism = (x, y, z, points, d, m, b = 0.55) => add(relief(path(points), d, b), m, x, y, z)
  const rod = (a, b, r, m) => add(pipe([a, b], r, 1, 10), m)
  box(0, 46, -depth / 2, 2 * W + 36, 20, depth + 5, HORIZONTAL, 2.75)
  box(0, 32, -depth / 2, 2 * W + 28, 8, depth - 2, SMOKED, 1.72)
  box(0, 25.5, -depth / 2, 2 * W + 32, 5, depth + 2, HORIZONTAL, 1.7)
  const signs = [-1, 1]
  for (const s of signs) {
    const foot = [
      [-35, 1],
      [-7, 1],
      [-7, 2],
      [-9, 5],
      [-9, 9],
      [-7, 12],
      [-1, 14],
      [14, 15],
      [22, 17],
      [27, 20],
      [31, 22],
      [-35, 22],
    ]
    for (const z of [-19, -depth + 19]) {
      prism(
        s * (W - 29),
        0,
        z,
        foot.map(([x, y]) => [s * x, y]),
        31,
        HORIZONTAL,
        0.94,
      )
      box(s * (W - 50), 1.35, z, 29, 2.7, 30, SMOKED, 0.95)
    }
    const x = s * (W + 8)
    box(x, H / 2 + 28, -depth / 2, 16, H - 56, depth, POST, 2.3)
    for (const a of signs) rod([x + a * 4.7, 56, -0.12], [x + a * 4.7, H, -0.12], 0.94, POST)
    for (const y of [71, H - 15]) strip(x, y, 0.15, 8.3, 17, 0.8, END, 0.32)
    for (const z of [11, depth - 11]) box((W + 16.9) * s, (H + 56) / 2, -z, 3, H - 56, 16, POST, 1.3)
    for (const y of [65, H - 9]) box((W + 16.9) * s, y, -depth / 2, 3, 18, depth - 38, END, 1.3)
  }
  box(0, H + 8, -depth / 2, 2 * W + 36, 16, depth + 3, HORIZONTAL, 2.3)
  box(0, H + 18.5, -depth / 2, 2 * W + 26, 5, depth - 4, SMOKED, 1.35)
  box(0, H + 25.5, -depth / 2, 2 * W + 42, 9, depth + 8, HORIZONTAL, 2.8)
  for (const y of [41.5, 50.2, H + 4, H + 13]) {
    const z = y < H ? 2.2 : 1.24
    rod([-W - 15, y, z], [W + 15, y, z], 1, HORIZONTAL)
  }
  for (const y of [46, H + 8])
    for (const s of signs) {
      const z = y < H ? 2.6 : 1.56
      strip((W - 3) * s, y, z, 19, 7, 0.7, END, 0.32)
      boss((W - 3) * s, y, z + 0.36, 1.46, 0.4, HORIZONTAL, 0.18)
    }
  const n = Math.round((2 * W) / 108),
    width = (2 * W) / n
  for (let j = 0; j < n; j++) box(-W + (j + 0.5) * width, (H + 56) / 2, 6 - depth, width - 0.18, H - 56, 12, BACK, 0.42)
  box(0, (H + 56) / 2, 1.2 - depth, W * 2 - 0.16, H - 56.24, 1.68, SLOT, 0.3)
  for (const [x, b, t] of stiles) {
    box(x, (t + b) / 2, -78, 12, t - b - 0.12, 150, POST, 1.32)
    rod([x, b + 1, -2.92], [x, t - 1, -2.92], 1.06, POST)
    for (const y of [b + 13, t - 13]) strip(x, y, -2.36, 6.7, 13, 0.9, END, 0.32)
  }
  for (const [l, r, y] of rails) {
    box((r + l) / 2, y, -78.75, r - l - 0.15, 12, 148.5, HORIZONTAL, 1.26)
    for (const a of [-2.88, 2.88]) rod([l + 0.9, y + a, -4.51], [r - 0.9, y + a, -4.51], 0.86, HORIZONTAL)
    for (const x of [l + 8, r - 8]) strip(x, y, -4.32, 10, 5, 0.68, END, 0.3)
  }
  function frame(l, r, b, t, z, door) {
    const w = r - l,
      h = t - b,
      x = (l + r) / 2,
      y = (b + t) / 2,
      a = door ? 13 : 7.5
    box(x, y, z - 11.9, w, h, 15, SMOKED, 1.4)
    box(x, y, z - 3.1, w - a * 2, h - a * 2, 4.2, door ? LEAF : PANEL, 1.7)
    for (const i of signs) {
      box(x + (i * (w - a)) / 2, y, z - 3, a, h, 6.2, POST, 1.1)
      box(x, y + (i * (h - a)) / 2, z - 3, w - a * 2, a, 6.2, HORIZONTAL, 1.1)
      const u = w / 2 - a,
        v = h / 2 - a
      rod([x + i * u, y - v, z - 0.8], [x + i * u, y + v, z - 0.8], 1.58, POST)
      rod([x - u, y + i * v, z - 0.8], [x + u, y + i * v, z - 0.8], 1.58, HORIZONTAL)
    }
  }
  function handle(x, y, z, r) {
    boss(x, y, z + 0.95, r * 0.76, 1.5, OLD)
    rim(x, y, z + 1.7, r * 0.61, 0.51, BRASS)
    boss(x, y, z + 2.1, r * 0.32, 2.2, BRASS)
    boss(x, y, z + 4.2, r * 0.184, 5.4, OLD)
    stud(x, y, z + 7.45, 3.38)
    add(bead(r, 1.72, 56).rotateX(0.13), BRASS, x, y - r * 0.96, z + 6)
    for (const s of signs) stud(x + s * 4.4, y - 1.4, z + 7, 1.95, OLD)
  }
  drawers.forEach(([l, r, b, t], j) => {
    stock = parts['drawer' + j] = new Work(19)
    const x = (l + r) / 2,
      y = (b + t) / 2,
      w = r - l - 4
    // A dovetailed tray with a thin brass welt at the edge of its lining.
    box(x, b + 5.5, -82.5, w, 8, 128, HORIZONTAL, 1)
    for (const k of signs) {
      box(x + k * (w / 2 - 4), y + 1.5, -82.6, 8, t - b - 11, 127.7, END, 1.3)
      for (let i = 0; i < 3; i++) box(x + k * (w / 2 - 0.36), b + 17 + i * 17, -24.3, 1.36, 8, 9, POST, 0.48)
    }
    box(x, y + 1.5, -142, w - 16, t - b - 11, 9, HORIZONTAL, 1)
    // A shallow, raised removable insert. Its nap is below the lip,
    // yet still visible from eye level when the drawer is pulled out.
    const surface = t - (H > 1000 ? 11 : 16)
    box(x, surface - 5, -78.5, w - 16, 10, 117.9, VELVET, 1.36)
    for (const k of signs) {
      strip(x + k * (w / 2 - 11), surface, -78.5, 2, 1.1, 115, BINDING)
      strip(x, surface, -78.5 + k * 56, w - 24, 1.1, 2, BINDING)
    }
    const z = -0.5
    frame(l + 1.35, r - 1.35, b + 1.4, t - 1.4, z, false)
    handle((l + r) / 2, (b + t) / 2 + 7, z - 0.97, 12)
  })
  {
    const [l, r, b, t] = doors,
      x = (l + r) / 2,
      y = (b + t) / 2
    stock = parts.case
    box(x, y, -149.5, r - l - 0.5, t - b - 0.5, 6, VELVET, 1.9)
    box(x, b + 2, -85, r - l - 0.5, 4, 129, VELVET, 1.4)
    for (const s of signs) {
      box(x + s * ((r - l) / 2 - 3.4), y, -84, 6.2, t - b - 6, 125, VELVET, 1.47)
      strip(x + s * ((r - l) / 2 - 7), y, -24, 2.1, t - b - 8, 1.8, BINDING)
      strip(x, y + s * ((t - b) / 2 - 5), -24, r - l - 16, 1.8, 2.1, BINDING)
    }
    for (const i of signs) {
      stock = parts[i === 1 ? 'rightDoor' : 'leftDoor'] = new Work(19)
      frame(i === 1 ? x + 1.3 : l + 1.35, i === 1 ? r - 1.35 : x - 1.3, b + 1.3, t - 1.3, 0, true)
      const edge = x + i * ((r - l) / 2 - 3)
      for (const dy of [-0.284, 0.284]) {
        const h = y + (t - b) * dy
        prism(
          edge,
          h,
          0.77,
          [
            [0, -10],
            [-14, -10],
            [-20, -6],
            [-26, -5],
            [-30, 0],
            [-26, 5],
            [-20, 6],
            [-14, 10],
            [0, 10],
          ].map(([a, c]) => [a * i, c]),
          1.47,
          OLD,
          0.53,
        )
        box(edge, h, 1.4, 4, 24, 4, BRASS, 1.38)
        for (const [u, v] of [
          [9, -4],
          [9, 4],
          [22, 0],
        ])
          stud(edge - u * i, h + v, 1.66, 1.3)
      }
      const arc = samples(48, t => Math.PI * (t - 0.5))
      prism(
        x + 1.4 * i,
        y + 6,
        1.14,
        arc.map(a => [i * 31 * Math.cos(a), 31 * Math.sin(a)]),
        2,
        OLD,
        0.52,
      )
      for (const rad of [27.5, 29.7])
        add(
          pipe(
            arc.map(a => [x + i * (2 + rad * Math.cos(a)), y + 6 + rad * Math.sin(a), 2.13]),
            0.44,
            48,
            6,
          ),
          BRASS,
        )
      for (let k = 0; k < 4; k++) {
        const a = (k * tau) / 8 - 1.18
        stud(x + i * (2 + 24 * Math.cos(a)), y + 6 + 24 * Math.sin(a), 2.18, 1.03)
      }
      handle(x + i * 12.7, y + 9, 2.26, 9.85)
      box(x + 5.4 * i, y + 22, 3.35, 6.8, 6.5, 4, BRASS, 0.8)
      const inner = x + (i * (r - l)) / 4
      box(inner, y, -20.36, (r - l) / 2 - 16, t - b - 14, 2.1, VELVET, 0.94)
      for (const s of signs) {
        strip(inner + s * ((r - l) / 4 - 9.48), y, -21.565, 1.7, t - b - 17, 1.27, BINDING)
        strip(inner, y + s * ((t - b) / 2 - 9), -21.565, (r - l) / 2 - 19, 1.7, 1.27, BINDING)
      }
      boss(x + 5.4 * i, y + 22, 5.6, 1.6, 1.4, OLD)
    }
    stock = parts.case
  }
  // Recessed round window and mortised fret brackets.
  const [l, r, b, t] = moon,
    x = (l + r) / 2,
    y = (b + t) / 2,
    R = Math.min(r - l, t - b) / 2
  add(
    turned(
      [
        [R - 10, -9],
        [R - 2, -9],
        [R - 0.5, -8.5],
        [R, -7],
        [R, 7],
        [R - 0.5, 8.5],
        [R - 2, 9],
        [R - 10, 9],
        [R - 11.5, 8.5],
        [R - 12, 7],
        [R - 12, -7],
        [R - 10, -9],
      ],
      180,
    ),
    ROUND,
    x,
    y,
    -14,
  )
  for (const [r, a, z, m] of [
    [2.65, 1.64, 5.2, ROUND],
    [9, 1.43, 5.22, ROUND],
    [5.88, 0.65, 5.46, OLD],
  ])
    rim(x, y, -z, R - r, a, m, 180)
  for (const s of signs) {
    const gap = (r - l) / 2 - R
    if (gap > 1) box(x + s * (R + gap * 0.5), y, -14, gap, 39, 12, POST, 1.2)
    for (const up of signs) {
      const u = x + (s * (r - l)) / 2,
        v = y + (up * (t - b)) / 2,
        k = R / 144
      const bracket = (cx, cy, w, h) =>
        box(u - s * cx * k, v - up * cy * k, -14, w * k, h * k, 15, w > h ? HORIZONTAL : POST, 1.18)
      // Stepped fret: connect both legs into the circular rail and
      // close the small square, leaving one open return on either side.
      const reach = a => R / k - Math.sqrt((R / k) ** 2 - ((R + gap) / k - a) ** 2)
      const cross = a => (R + gap) / k - Math.sqrt((R / k) ** 2 - (R / k - a) ** 2)
      const vert = (a, lo, hi) => bracket(a, (lo + hi) / 2, 5.6, hi - lo)
      const hori = (a, lo, hi) => bracket((lo + hi) / 2, a, hi - lo, 5.6)
      vert(19, 0, reach(19) + 3)
      hori(19, 21.8, cross(19) + 3)
      hori(47.4, 0, 44)
      vert(41.2, 21.8, 44.6)
      vert(61.8, 0, 16.2)
      hori(65.4, 21.8, cross(65.4) + 3)
      hori(33.2, 21.8, 38.4)
      boss(u - s * 19 * k, v - up * 19 * k, -5.96, 1.74, 1.44, BRASS)
    }
  }
  return parts
}
