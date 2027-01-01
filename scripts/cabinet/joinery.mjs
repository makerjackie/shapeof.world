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
const depth = 236

/** Front meeting faces have a tenth of a millimetre of clearance.
 * The arrises, beads and through tenons are geometry even on a phone. */
export function joinery({ half: W, top: H, stiles, rails, drawers, doors, moon, tall, chest }) {
  const parts = { case: new Work(19) }
  let stock = parts.case
  const add = (...args) => stock.add(...args)
  const box = (x, y, z, w, h, d, m, b = 1.2) => add(block(w, h, d, b, b < 2.2 ? 1 : 2), m, x, y, z)
  // A continuous rub along the front arris, milled into the board itself.
  // Encode the cross-board coordinate in the otherwise unused negative
  // half of the wear channel. Subpixel inlaid cylinders would alias.
  const ledge = (x, y, z, w, h, d, b) => {
    const g = block(w, h, d, b, 2)
    const start = stock.vertices.length
    add(g, HORIZONTAL, x, y, z, -16)
    for (const v of stock.vertices.slice(start)) v[7] = Math.round(1024 * (v[1] / stock.precision - y - 16))
  }
  const strip = (x, y, z, w, h, d, m, b = 0.5) => add(block(w, h, d, b, 1), m, x, y, z)
  const stud = (x, y, z, r, m = BRASS) => add(ball(r), m, x, y, z)
  const rim = (x, y, z, r, t, m, n = 56) => add(bead(r, t, n), m, x, y, z)
  const boss = (x, y, z, r, d, m, b = 0.32) => add(roundPlate(r, d, b, 36), m, x, y, z)
  const prism = (x, y, z, points, d, m, b = 0.55) => add(relief(path(points), d, b), m, x, y, z)
  const rod = (a, b, r, m) => add(pipe([a, b], r, 1, 10), m)
  ledge(0, 46, -depth / 2, 2 * W + 36, 20, depth + 5, 2.75)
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
    for (const y of [71, H - 15]) strip(x, y, 0.15, 8.3, 17, 0.8, END, 0.32)
    for (const z of [11, depth - 11]) box((W + 16.9) * s, (H + 56) / 2, -z, 3, H - 56, 16, POST, 1.3)
    for (const y of [65, H - 9]) box((W + 16.9) * s, y, -depth / 2, 3, 18, depth - 38, END, 1.3)
  }
  ledge(0, H + 8, -depth / 2, 2 * W + 36, 16, depth + 3, 2.3)
  box(0, H + 18.5, -depth / 2, 2 * W + 26, 5, depth - 4, SMOKED, 1.35)
  ledge(0, H + 25.5, -depth / 2, 2 * W + 42, 9, depth + 8, 2.8)
  for (const y of [46, H + 8])
    for (const s of signs) {
      const z = y < H ? 2.6 : 1.56
      strip((W - 3) * s, y, z, 19, 7, 0.7, END, 0.32)
      boss((W - 3) * s, y, z + 0.36, 1.46, 0.4, HORIZONTAL, 0.18)
    }
  const n = Math.round((2 * W) / 108),
    width = (2 * W) / n
  // Shallow inset backs to admit daylight. The trays alone use the
  // full depth of the chest, passing through cutouts in the backing.
  for (let j = 0; j < n; j++) {
    const a = -W + j * width,
      b = a + width
    const cuts = drawers.flatMap(([l, r]) => [l, r]).filter((x) => x > a && x < b)
    const seam = [a, ...cuts, b].sort((x, y) => x - y)
    for (let i = 1; i < seam.length; i++) {
      const l = seam[i - 1],
        r = seam[i],
        x = (r + l) / 2
      const pierce = drawers.filter(([a, b]) => a < x && x < b).sort((a, b) => a[2] - b[2])
      let lower = 56
      for (const [, , bottom, top] of [...pierce, [0, 0, H, H]]) {
        if (bottom > lower && r - l > 1)
          box(x, (lower + bottom) / 2, -159, r - l - 0.16, bottom - lower, 12, BACK, 0.38)
        lower = top
      }
    }
  }
  box(0, (H + 56) / 2, 5 - depth, W * 2 - 0.16, H - 56.2, 10, SLOT, 0.73)
  for (const [x, b, t] of stiles) {
    box(x, (t + b) / 2, -78, 12, t - b - 0.12, 150, POST, 1.32)
    for (const y of [b + 13, t - 13]) strip(x, y, -2.36, 6.7, 13, 0.9, END, 0.32)
  }
  for (const [l, r, y] of rails) {
    ledge((r + l) / 2, y, -78.75, r - l - 0.15, 12, 148.5, 1.54)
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
    box(x, b + 5.5, -117.5, w, 8, 198, HORIZONTAL, 1)
    for (const k of signs) {
      box(x + k * (w / 2 - 4), y + 1.5, -117.6, 8, t - b - 11, 197.7, END, 1.3)
      for (let i = 0; i < 3; i++) box(x + k * (w / 2 - 0.36), b + 17 + i * 17, -24.3, 1.36, 8, 9, POST, 0.48)
    }
    box(x, y + 1.5, -212, w - 16, t - b - 11, 9, HORIZONTAL, 1)
    // A shallow, raised removable insert. Its nap is below the lip,
    // yet still visible from eye level when the drawer is pulled out.
    const drawer = stock
    stock = parts['insert' + j] = new Work(19)
    const surface = t - 16
    box(x, surface - 5, -113.2, w - 17, 10, 185, VELVET, 1.36)
    for (const k of signs) {
      strip(x + k * (w / 2 - 11), surface, -113.2, 2, 1.1, 180, BINDING)
      strip(x, surface, -113.2 + k * 90, w - 24, 1.1, 2, BINDING)
    }
    stock = drawer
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
      const arc = samples(48, (t) => Math.PI * (t - 0.5))
      prism(
        x + 1.4 * i,
        y + 6,
        1.14,
        arc.map((a) => [i * 31 * Math.cos(a), 31 * Math.sin(a)]),
        2,
        OLD,
        0.52,
      )
      for (const rad of [27.5, 29.7])
        add(
          pipe(
            arc.map((a) => [x + i * (2 + rad * Math.cos(a)), y + 6 + rad * Math.sin(a), 2.13]),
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
  // Only the nearest end of the neighbouring carcass is visible past
  // the plane of focus. No contents or specimen meshes are needed here.
  if (!tall) {
    stock = parts.neighbour = new Work(15)
    const side = chest === 'nature' ? -1 : 1
    const edge = side * 806
    const centre = edge + side * 624
    box(centre, 41, -118, 1238, 29, 240, HORIZONTAL, 2.4)
    box(centre, H + 8, -118, 1232, 16, 239, HORIZONTAL, 2.4)
    box(centre, H + 22, -118, 1240, 12, 243, HORIZONTAL, 2.7)
    box(edge + side * 13, (H + 56) / 2, -118, 16, H - 56, 236, POST, 1.9)
    box(edge + side * 5, (H + 56) / 2, -10, 4, H - 56, 17, POST, 1.6)
    box(centre, (H + 56) / 2, -160, 1212, H - 56, 12, PANEL, 1.5)
    box(edge + side * 55, 14, -20, 39, 25, 31, SMOKED, 2)
    const w = side === 1 ? 252 : 294
    for (const y of side === 1 ? [190, 336, 551] : [536])
      box(edge + side * (21 + w * 0.5), y, -78, w, 12, 149, HORIZONTAL, 1.4)
    if (side === 1) frame(edge + 21, edge + 21 + w, 56, 189, -0.5, true)
    box(edge + side * (w + 27), (H + 56) / 2, -78, 12, H - 56, 150, POST, 1.5)
    stock = parts.case
  }
  // Recessed round window and mortised fret brackets.
  const [l, r, b, t] = moon,
    x = (l + r) / 2,
    y = (b + t) / 2,
    R = Math.min(r - l, t - b) / 2
  if (chest === 'nature') {
    // Eight mitred pieces, a narrow brass string, and pierced corner
    // spandrels. The opening has the same clear width as the glass pair.
    const corners = (d) => {
      const h = R - d,
        a = h * 0.505
      return [
        [-a, h],
        [a, h],
        [h, a],
        [h, -a],
        [a, -h],
        [-a, -h],
        [-h, -a],
        [-h, a],
      ]
    }
    const octagon = (d, w, z, depth, kind, bevel) => {
      const shape = path(corners(d))
      shape.holes.push(path(corners(d + w).reverse()))
      add(relief(shape, depth, bevel, 2), kind, x, y, z)
    }
    octagon(2, 9, -14, 16, ROUND, 1.69)
    octagon(5.8, 1.98, -5.7, 1.45, BRASS, 0.31)
    for (const s of signs)
      for (const u of signs) {
        const a = x + s * R,
          d = y + u * R
        const cut = (dx, dy, w, h) => box(a - s * dx, d - u * dy, -15, w, h, 11, w > h ? HORIZONTAL : POST, 1)
        const dx = (r - l) / 2 - R,
          dy = (t - b) / 2 - R
        // Length of a return measured to the 45 degree mitre.
        const stop = R * 0.495 + 4 - 17
        cut(17, (stop - dy) / 2, 6, stop + dy)
        cut((stop + 20) / 2, 17, stop - 20, 6)
        if (dx > 0) cut((14 - dx) / 2, 17, 14 + dx, 6)
        cut(35, 30, 5, 20)
        cut(26.25, 35, 12.5, 5)
        cut((14 - dx) / 2, 48, 14 + dx, 5)
        cut(48, (14 - dy) / 2, 5, 14 + dy)
        boss(a - s * 17, d - u * 17, -9.32, 3.8, 1.65, BRASS)
      }
    return parts
  }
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
        v = y + up * R,
        k = R / 144
      const bracket = (cx, cy, w, h) =>
        box(u - s * cx * k, v - up * cy * k, -14, w * k, h * k, 15, w > h ? HORIZONTAL : POST, 1.18)
      // Stepped fret: connect both legs into the circular rail and
      // close the small square, leaving one open return on either side.
      const reach = (a) => R / k - Math.sqrt((R / k) ** 2 - ((R + gap) / k - a) ** 2)
      const cross = (a) => (R + gap) / k - Math.sqrt((R / k) ** 2 - (R / k - a) ** 2)
      const vert = (a, lo, hi) => {
        if (!lo) lo -= ((t - b) / 2 - R) / k
        bracket(a, (lo + hi) / 2, 5.6, hi - lo)
      }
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
