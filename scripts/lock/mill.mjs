import { ShapeUtils, Vector2 } from 'three'
/** Machining the lock from the same layout used for the contact calculation.
 * Hard dimensions and illustrative ones are distinguished in the world's SOURCES.md. */
import { X, Y, Z, Stock, arc, steps, round, offset, PI } from './solid.mjs'
import {
  PLUG as P,
  SHELL as S,
  FACE as R,
  OFFSET as C,
  LENGTH as L,
  SPRING_SEAT as seat,
  STATIONS,
  FLOOR,
  BORE as B,
  STOCK, MOUTH, bladeEnd,
  SLOT,
  TIP,
  CAM as shape,
  THREAD,
  LEDGE as ledge,
  ROOF as roof,
  BACK as back,
  THREAD_ROOT as body,
} from '../../src/components/experiences/worlds/lock/model.ts'

const BRASS = 0,
  FACE = 1,
  PLUG = 2,
  KEY = 3,
  STEEL = 4,
  DARK = 5,
  LIP = 6,
  FRESH = 7,
  CHANNEL = 8
const shell = new Stock(),
  cover = new Stock(),
  cut = new Stock()
const plug = new Stock(),
  jacket = new Stock(),
  core = new Stock()
const key = new Stock(),
  cam = new Stock()
export const parts = { shell, cover, cut, plug, jacket, core, key, cam }

// Stationary and rotating halves meet here. The tops of the key-pin bores
// and bottoms of the driver bores actually follow the mating cylinders.
function drill(stock, side, fixed) {
  const r = fixed ? S : P,
    xmin = fixed ? 1.97 : 1.84,
    xmax = fixed ? L : back
  const joins = [
    ...steps(14, t => Math.asin(SLOT / B) * t),
    ...steps(10, t => Math.asin(SLOT / B) + (PI / 2 - Math.asin(SLOT / B)) * t).slice(1),
  ]
  const edge = z => Math.sqrt(r * r - z * z)
  const cylinder = (x, z) => [
    [x, edge(z), z],
    [0, (edge(z) / r) * (fixed ? -1 : 1), (z / r) * (fixed ? -1 : 1)],
  ]
  const spans = a => {
    const h = B * Math.cos(a),
      z = side * B * Math.sin(a)
    return [xmin, ...STATIONS.flatMap(x => [x - h, x + h]), xmax].map(x => cylinder(x, z))
  }
  let last
  for (const a of joins) {
    const row = spans(a)
    if (last) for (let j = 0; j < row.length; j += 2) stock.bridge(last.slice(j, j + 2), row.slice(j, j + 2), BRASS)
    last = row
  }
  // Carry the rest of the circular wall back round to the underside.
  const end = fixed ? PI : PI - Math.asin(SLOT / r)
  stock.lathe(
    0,
    [
      [xmin, r, fixed ? 180 : 0],
      [xmax, r, fixed ? 180 : 0],
    ],
    fixed ? DARK : BRASS,
    side * Math.asin(B / r),
    side * end,
    64,
  )
  for (const x of STATIONS) {
    const angles = [
      ...joins,
      ...joins
        .slice(0, -1)
        .reverse()
        .map(a => PI - a),
    ]
    const wall = (a, y) => [
      [x + B * Math.cos(a), y, side * B * Math.sin(a)],
      [-Math.cos(a), 0, -side * Math.sin(a)],
    ]
    const top = angles.map(a => wall(a, fixed ? seat : edge(B * Math.sin(a))))
    const foot = angles.map(a => wall(a, fixed ? edge(B * Math.sin(a)) : roof))
    stock.bridge(top, foot, CHANNEL)
    if (fixed)
      stock.plane(
        Y,
        seat,
        -1,
        top.map(([[u, , v]]) => [u, v]),
        [],
        DARK,
      )
    else {
      const arc = angles.slice(14, -14)
      const base = arc.map(a => wall(a, ledge))
      stock.bridge(foot.slice(14, -14), base, CHANNEL)
      stock.plane(
        Y,
        ledge,
        1,
        base.map(([[u, , v]]) => [u, v]),
        [],
        LIP,
      )
    }
  }
}

const rim = [
  [0.45, 14.78, -90],
  [0.46, 14.82, -74, 1],
  [0.53, 14.88, -108, 0.25],
  [0.53, 14.99, -70],
  [0.46, 15.05, -60, 0.8],
  [0.45, 15.1, -90],
  [0.45, 15.49, -90],
  [0.49, 15.53, -136, 0.9],
  [0.57, 15.62, -130],
  [0.57, 15.76, -80],
  [0.37, 15.98, -59, 1],
  [0.34, 16.36, -90, 0.4],
  [0.37, 16.58, -80, 0.7],
  [0.45, 16.78, -61, 1],
  [0.63, 17.01, -39, 1],
  [0.86, 17.17, -22, 0.8],
  [1.19, R, 0, 0.5],
  [2.85, R, 0, 0.2],
  [3.13, R - 0.13, 38, 0.85],
  [3.24, R - 0.31, 90, 0.8],
  [3.24, body, 90],
]
const counter = [
  [1.97, S, 180],
  [1.97, 7.68, -90],
  [0.74, 7.68, -180],
  [0.57, 7.74, -139, 0.85],
  [0.45, 7.9, -90, 0.6],
]
const groove = 0.174
const recess = [
  [3.24, body],
  [L - 0.22, body],
  [L, body - 0.22],
]
const noseLip = [
  [0, 6.78, -90],
  [0.03, 6.82, -132, 1],
  [0.115, 6.88, -130],
  [0.115, 6.96, -80],
  [0.03, 7.03, -40, 0.85],
  [0, 7.09, -81, 0.55],
  [0, 7.14, -88, 0.6],
  [0.04, 7.3, -60, 1],
  [0.15, 7.43, -32, 1],
  [0.29, 7.49, 0, 0.9],
  [1.72, 7.49, 0],
  [1.84, 7.37, 90],
  [1.84, P, 90],
]
const profile = (sign, path, shift = 0) => path.map(([x, r]) => [x, shift + sign * r])
const keyway = side =>
  [
    [roof, SLOT],
    ...(side > 0
      ? [
          [-2.53, SLOT],
          [-2.93, 0.66],
          [-3.69, 0.66],
          [-4.1, SLOT],
        ]
      : [
          [-3.7, SLOT],
          [-4.11, 0.57],
          [-4.85, 0.57],
          [-5.32, SLOT],
        ]),
    [-Math.sqrt(P * P - SLOT * SLOT), SLOT],
  ].map(([y, z]) => [y, z * side])
const arcSlot = (side, dr = 0) => [
  [roof + dr, 0],
  ...keyway(side).map(([y, z], i) => [y + (i === 0 ? dr : i === 5 ? -dr : 0), z + side * dr]),
  [-P - dr, 0],
]
for (const side of [-1, 1]) {
  const a = side < 0 ? shell : cover,
    b = side < 0 ? plug : jacket
  const band = (y, r, n = 72) => arc(y, 0, r, 0, PI * side, n)
  a.lathe(C, rim, FACE, 0, PI * side, 96)
  a.plane(X, 0.45, -1, [...band(C, 14.78, 96), ...band(0, 7.9).reverse()], [], FACE)
  a.lathe(0, counter, BRASS, 0, PI * side, 72)
  a.plane(X, L, 1, [...band(C, body - 0.22), ...band(0, S).reverse()], [], BRASS)
  drill(a, side, true)
  // Axial V relief on the side of the external thread.
  const t = PI / 2 - groove,
    edge = body * Math.sin(t),
    h = body * Math.cos(t)
  for (const [from, to] of [
    [0, t],
    [PI - t, PI],
  ]) {
    a.lathe(
      C,
      [
        [3.24, body, 0],
        [L - 0.22, body, 0],
        [L, body - 0.22, 55, 0.6],
      ],
      BRASS,
      from * side,
      to * side,
      38,
    )
  }
  const v = [
    [C + h, edge],
    [C + h - 0.1, edge - 0.12],
    [C + 0.49, 12.08],
    [C - 0.49, 12.08],
    [C - h + 0.1, edge - 0.12],
    [C - h, edge],
  ]
  for (let i = 1; i < v.length; i++) {
    const [p, q] = v[i - 1],
      [u, w] = v[i],
      l = Math.hypot(u - p, w - q)
    const section = x =>
      [v[i - 1], v[i]].map(([y, z]) => [[x, y, side * z], [0, (w - q) / l, (side * (p - u)) / l], i === 3 ? 0 : 0.3])
    a.bridge(section(3.24), section(L), BRASS)
  }
  a.plane(X, 3.24, 1, [...v.map(([y, z]) => [y, z * side]), ...arc(C, 0, body, (PI - t) * side, t * side, 10)], [], BRASS)

  b.lathe(0, noseLip, PLUG, 0, PI * side, 84)
  b.plane(X, 0, -1, [...band(0, 6.78, 84), ...arcSlot(side, 0.28).reverse()], [], PLUG)
  const lip = arcSlot(side, 0.28),
    slot = arcSlot(side)
  const throat = (x, k, n) =>
    lip.map(([y, z], i) => {
      const [u, w] = slot[i]
      return [[x, y + (u - y) * k, z + (w - z) * k], [-n, 0, -side * Math.sqrt(1 - n * n)], 0.7]
    })
  b.bridge(throat(0, 0, 0.99), throat(0.095, 0.52, 0.71), LIP)
  b.bridge(throat(0.095, 0.52, 0.71), throat(0.35, 1, 0.13), LIP)
  drill(b, side, false)
  // Broached ward walls. The section below the pin ledge has no chambers.
  const trace = keyway(side),
    notch = Math.sqrt(B * B - SLOT * SLOT)
  for (let i = 1; i < trace.length; i++) {
    const [u, v] = trace[i - 1],
      [y, z] = trace[i],
      l = Math.hypot(y - u, z - v)
    const end = (x, j) => [
      [x, ...trace[j]],
      [0, (side * (v - z)) / l, (side * (y - u)) / l],
    ]
    if (i > 1) b.bridge([end(0.35, i - 1), end(0.35, i)], [end(back, i - 1), end(back, i)], DARK)
  }
  const notches = (w, level) =>
    STATIONS.flatMap(x => [
      [x - w, roof],
      [x - w, level],
      [x + w, level],
      [x + w, roof],
    ])
  b.plane(
    Z,
    side * SLOT,
    -side,
    [[0.35, roof], ...notches(notch, ledge), [back, roof], [back, trace[1][0]], [0.35, trace[1][0]]],
    [],
    DARK,
  )
  let last
  for (const a of steps(14, t => t * Math.asin(SLOT / B))) {
    const w = B * Math.cos(a),
      z = side * B * Math.sin(a)
    const row = [0.35, ...STATIONS.flatMap(x => [x - w, x + w]), back].map(x => [
      [x, roof, z],
      [0, -1, 0],
    ])
    if (last) for (let j = 0; j < row.length; j += 2) b.bridge(last.slice(j, j + 2), row.slice(j, j + 2), CHANNEL)
    last = row
  }
  const edgeOfFlange = PI - Math.asin(SLOT / P)
  b.plane(X, back, 1, [...arc(0, 0, P, 0, side * edgeOfFlange, 72), ...trace.slice(0, -1).reverse(), [roof, 0]], [], BRASS)
}

// Fresh saw faces are separate only at the cutting plane. Light catches the
// lips of the ten half-bores, even inside the shadow of the face flange.
function slice(stock, path, mat, width) {
  stock.plane(Z, 0, 1, offset(path, -width), [], mat)
  stock.lip(
    Z,
    path,
    [
      [0, -width, 1, 0, 0.55],
      [-0.3 * width, -0.3 * width, 0.707, 0.707, 1],
      [-width, 0, 0, 1, 0.8],
    ],
    LIP,
  )
}
const halfFlange = sign => [...profile(sign, counter), ...profile(sign, rim, C), ...profile(sign, recess.slice(1), C)]
const teeth = (top, bottom) =>
  STATIONS.flatMap(x => [
    [x - B, top],
    [x - B, bottom],
    [x + B, bottom],
    [x + B, top],
  ]).reverse()
slice(cut, [...halfFlange(1), [L, S], ...teeth(S, seat)], FRESH, 0.032)
slice(cut, [...halfFlange(-1), [L, -S]], FRESH, 0.032)
for (let i = 0; i < 6; i++) {
  const left = i === 0 ? [[0, roof + 0.28], ...profile(1, noseLip)] : [[STATIONS[i - 1] + B, P]]
  const right = i === 5 ? back : STATIONS[i] - B
  const foot =
    i === 0
      ? [
          [0.35, roof],
          [0.095, roof + 0.134],
        ]
      : [[STATIONS[i - 1] + B, roof]]
  slice(core, [...left, [right, P], [right, roof], ...foot], PLUG, 0.022)
}
slice(core, [[0, -P - 0.28], ...profile(-1, noseLip), [1.84, -P - 0.22], [0.35, -P - 0.22]], PLUG, 0.018)

// The blank is milled once along each face before cutting the five teeth.
// Intersect each planar strip of the longitudinal grooves with the blade outline.
// Leave a pocket under the teeth. The moving bevel and both faces of
// that strip are made together in blade.ts, from the live contact profile.
const [lo, hi, bed] = MOUTH
const outline = [[0,STOCK],[lo,STOCK],[hi,bladeEnd(hi)],[TIP,bladeEnd(TIP)], [TIP, -4.68], [24.6, -P], [0, -P]]
const bow = [
  [0, -P],
  [0, -7.34],
  [-1.12, -7.34],
  [-1.65, -6.94],
  [-2.18, -6.94],
  [-2.73, -5.86],
  ...round(
    [
      [-5.2, -5.86],
      [-10.55, FLOOR + 0.065],
      [-19.75, FLOOR + 0.065],
      [-25.75, -5.65],
      [-25.75, 4.2],
      [-20.3, 8.93],
      [-10.26, 8.93],
      [-5.62, 4.04],
    ],
    1.65,
  ),
  [-3.15, 3.38],
  [-2.45, 3.38],
  [-2.04, 4.22],
  [-0.36, 4.22],
  [0, 3.86],
  outline[0],
]
const inset = round(
  [
    [-6.95, -5.68],
    [-11.12, FLOOR + 1.26],
    [-19.42, FLOOR + 1.26],
    [-24.54, -4.95],
    [-24.54, 3.62],
    [-19.93, 7.76],
    [-10.82, 7.76],
    [-6.95, 3.51],
  ],
  1.55,
)
const hole = round(
  [
    [-22.74, -4.13],
    [-21.4, -5.68],
    [-19.21, -5.68],
    [-17.45, -3.78],
    [-17.45, 2.71],
    [-19.21, 4.29],
    [-21.4, 4.29],
    [-22.74, 3.04],
  ],
  1.8,
)
function polygonClip(poly, y, dir) {
  const out = []
  for (const [i, p] of poly.entries()) {
    const q = poly[(i + 1) % poly.length]
    if ((p[1] - y) * dir >= 0) out.push(p)
    if ((p[1] - y) * (q[1] - y) < 0) out.push([p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]), y])
  }
  return out
}
const blank = [...outline.slice(0, -1), ...bow.slice(0, -1)]
const inBlank = offset(blank, -0.076)
inBlank[1]=[lo,STOCK-.076]
inBlank[2]=[hi,bladeEnd(hi)-.076]
const split = outline.length - 1
const grip = [...inBlank.slice(split), inBlank[0]]
const blade = [grip.at(-1), inBlank[1], [lo,bed],[hi,bed], ...inBlank.slice(2, split), grip[0]]
for (const side of [-1, 1]) {
  const depth = side * 1.025
  key.plane(Z, depth, side, grip, [offset(inset, 0.115)], KEY)
  key.lip(
    Z,
    inset,
    [
      [depth, 0.115, side, 0, 0.45],
      [0.99 * side, 0.039, side * 0.72, -0.69, 1],
      [0.9 * side, -0.01, side * 0.4, -0.92, 1],
      [0.83 * side, -0.098, side * 0.83, -0.56, 0.2],
      [0.82 * side, -0.145, side, 0],
    ],
    KEY,
  )
  key.plane(Z, 0.82 * side, side, offset(inset, -0.145), [offset(hole, 0.21)], KEY)
  key.lip(
    Z,
    hole,
    [
      [0.82 * side, 0.21, side, 0, 0.45],
      [0.8 * side, 0.13, 0.8 * side, -0.6, 1],
      [0.72 * side, 0.045, 0.56 * side, -0.83, 0.85],
      [0.61 * side, 0, 0, -1, 0.3],
      [0, 0, 0, -1],
    ],
    KEY,
  )
  const y = side > 0 ? -3.3 : -4.5,
    d = side > 0 ? 0.47 : 0.4
  const track = [
    [-P, 0.51],
    [-P + 0.16, 0.95],
    [-P + 0.23, 1.025],
    [y - 1.13, 1.025],
    [y - 1.04, 0.997],
    [y - 0.52, d + 0.05],
    [y - 0.43, d],
    [y + 0.43, d],
    [y + 0.52, d + 0.05],
    [y + 1.04, 0.997],
    [y + 1.13, 1.025],
    [3, 1.025],
  ]
  for (let i = 1; i < track.length; i++) {
    const [v, z] = track[i - 1],
      [w, q] = track[i],
      m = (q - z) / (w - v)
    const poly = polygonClip(polygonClip(blade, v, 1), w, -1)
    const n = Math.hypot(1, m)
    const a = poly.map(([x, t]) => [[x, t, side * (z + m * (t - v))], [0, -m / n, side / n], i === 4 || i === 9 ? 0.8 : 0])
    if (a.length > 2) {
      const ring = poly.map(([x, y]) => new Vector2(x, y))
      for (const [u, v, w] of ShapeUtils.triangulateShape(ring, [])) key.tri(a[u], a[v], a[w], KEY)
    }
    // The groove runs out into the shoulder.
    const front = (v, z) => [
      [
        [-0.076, v, depth],
        [1, 0, 0],
      ],
      [
        [-0.076, v, z * side],
        [1, 0, 0],
      ],
    ]
    key.bridge(front(v, z), front(w, q), KEY)
  }
  const across = v => {
    const k = track.findIndex(([h]) => v <= h)
    if (k <= 0) return track[0][1]
    const [lo, q] = track[k - 1],
      [hi, z] = track[k]
    return q + ((z - q) * (v - lo)) / (hi - lo)
  }
  // Round the blank all the way around, splitting at each groove's sloping side.
  for (const [i, a] of blank.entries()) {
    if (i === 1) continue
    const j = (i + 1) % blank.length,
      b = blank[j],
      U = inBlank[i],
      V = inBlank[j]
    const at = (p, q, t) => p + (q - p) * t,
      l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const nx = (a[1] - b[1]) / l,
      ny = (b[0] - a[0]) / l
    const sample = t => {
      const x = at(a[0], b[0], t),
        y = at(a[1], b[1], t),
        u = at(U[0], V[0], t),
        v = at(U[1], V[1], t)
      const h = i < outline.length - 1 ? across(v) : 1.025
      return [
        [[u, v, h * side], [0, 0, side], 0.65],
        [[0.25 * u + 0.75 * x, 0.25 * v + 0.75 * y, (h - 0.026) * side], [nx * 0.71, ny * 0.71, side * 0.707], 1],
        [[x, y, (h - 0.088) * side], [nx, ny, 0], 0.9],
        [[x, y, 0], [nx, ny, 0], 0.22],
      ]
    }
    const ts = [0, 1]
    if (i < outline.length - 1) for (const [v] of track) if ((U[1] - v) * (V[1] - v) < 0) ts.push((v - U[1]) / (V[1] - U[1]))
    ts.sort((a, b) => a - b)
    for (let k = 1; k < ts.length; k++) key.bridge(sample(ts[k - 1]), sample(ts[k]), KEY)
  }
}

// Retaining cam at the back. It bears on a sprung tongue on the bench.
cam.plane(X, back, -1, offset(shape, -0.19), [], STEEL)
cam.lip(
  X,
  shape,
  [
    [back, -0.19, -1, 0],
    [back + 0.055, -0.055, -0.71, 0.71, 1],
    [back + 0.19, 0, 0, 1, 0.6],
    [back + 2.01, 0, 0, 1, 0.55],
    [back + 2.145, -0.055, 0.71, 0.71, 1],
    [back + 2.2, -0.19, 1, 0],
  ],
  STEEL,
)
cam.plane(X, back + 2.2, 1, offset(shape, -0.19), [], STEEL)

// A single-start thread interrupted by the milled relief. Its roots are
// tangent to the body. At each end the tool runs out smoothly.
const thread = [0, 0.045, 0.305, 0.365, 0.465, 0.525, 0.785, 0.83]
const raise = [0, 0.018, 0.383, 0.41, 0.41, 0.383, 0.018, 0]
const angle = [-21, -52, -53, -13, 13, 53, 52, 21]
const threadLead = THREAD
for (const side of [-1, 1]) {
  const stock = side < 0 ? shell : cover
  const t = PI / 2 - groove
  for (const [a, b] of [
    [0, t],
    [PI - t, PI],
  ]) {
    for (let k = -1; k <= 27; k++) {
      let last
      const edge = []
      for (let j = 0; j < thread.length; j++) {
        const f = (angle[j] * PI) / 180
        const row = steps(32, u => {
          const phi = (a + (b - a) * u) * side
          const x = 3.4 + threadLead * (k + phi / (2 * PI) + thread[j])
          const fade = Math.max(0, Math.min(1, (x - 3.43) / 0.5, (L - 0.33 - x) / 0.5))
          const r = body + fade * raise[j]
          return [
            [Math.max(3.43, Math.min(L - 0.33, x)), C + r * Math.cos(phi), r * Math.sin(phi)],
            [Math.sin(f), Math.cos(f) * Math.cos(phi), Math.cos(f) * Math.sin(phi)],
            raise[j] * 1.65,
          ]
        })
        if (last) stock.bridge(last, row, BRASS)
        last = row
        const [x, y] = row[a === 0 ? 0 : row.length - 1][0]
        if (!edge.length || x > edge.at(-1)[0]) edge.push([x, y])
      }
      // Cap the exposed cross section of each individual turn.
      if (side < 0 && edge.length > 2) cut.plane(Z, 0, 1, edge, [], FRESH)
    }
  }
}
