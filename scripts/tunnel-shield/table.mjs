// The origin is the point of contact between the porcelain foot and the table.
import * as T from 'three'
import {
  PI,
  cos,
  sin,
  tau,
  random,
  pick,
  tint,
  zero,
  frame,
  box,
  ellipsoid,
  lathe,
  ring,
  pipe,
  disk,
  mesh,
  steel,
  wood,
  china,
  milk,
  pastry,
  fabric,
} from './solids.mjs'

const blue = china(0x203e63),
  glaze = china(0xfffdf1),
  bamboo = wood(0xb37238),
  walnut = wood(0x824223)
const up = (p, draw) => frame(p, [0, 0, PI / 2], draw)
function bowl() {
  up(zero, () => {
    lathe(
      glaze,
      [
        [0, 0.043],
        [0.0012, 0.0447],
        [0.007, 0.0453],
        [0.008, 0.0453],
        [0.009, 0.0453],
        [0.011, 0.0459],
        [0.012, 0.049],
        [0.0129, 0.051],
        [0.015, 0.0565],
        [0.018, 0.062],
        [0.022, 0.067],
        [0.027, 0.072],
        [0.033, 0.0765],
        [0.041, 0.081],
        [0.05, 0.085],
        [0.058, 0.088],
        [0.064, 0.0897],
        [0.0658, 0.09025, blue],
        [0.0672, 0.0906],
        [0.0698, 0.0912, blue],
        [0.072, 0.0921],
        [0.074, 0.09285],
        [0.075, 0.0929],
        [0.076, 0.0926],
        [0.0767, 0.092],
        [0.077, 0.091],
        [0.0768, 0.0902],
        [0.076, 0.0893],
        [0.074, 0.0886],
        [0.072, 0.0882, blue],
        [0.071, 0.0879],
        [0.069, 0.0874],
        [0.066, 0.0866],
        [0.057, 0.084],
        [0.048, 0.081],
        [0.04, 0.077],
        [0.035, 0.074],
        [0.028, 0.069],
        [0.023, 0.063],
        [0.018, 0.052],
        [0.016, 0],
        [0.012, 0],
        [0.009, 0.04],
        [0, 0.04],
        [0, 0.043],
      ],
      112,
    )
    // A thin meniscus turning up against the glaze.
    lathe(
      milk(0xf5daa3),
      [
        [0.067, 0.0872],
        [0.0661, 0.0862],
        [0.0658, 0.0853],
        [0.0656, 0.0838],
        [0.0656, 0.078],
        [0.0656, 0.07],
        [0.0656, 0.052],
        [0.0656, 0],
      ],
      112,
    )
  })
}

// Paired strips of dough puff up independently, but share a pinched seam.
// The cut end is perforated: every air pocket has its own torn lip and cavity.
function tornEnd(edge, centers) {
  const plane = (p) => new T.Vector2(p[1], p[2])
  const contour = edge.map(plane)
  const holes = []
  const radii = []
  const origin = edge.reduce((a, p) => a + p[0], 0) / edge.length
  const points = edge.flat()
  for (const center of centers) {
    // The cells grow until they meet, leaving thin common walls.
    const o = plane(center)
    const seeds = [o.clone().add(new T.Vector2(random(-0.004, 0.003), random(-0.004, 0.003)))]
    for (let i = 0; i < 13; i++) {
      const a = i * 2.39996 + random(-0.27, 0.27)
      const d = Math.sqrt(random(0.15, 1)) * 0.0124
      seeds.push(o.clone().add(new T.Vector2(cos(a) * d, sin(a) * d)))
    }
    for (const seed of seeds) {
      let poly = Array.from({ length: 24 }, (_, i) =>
        o.clone().add(new T.Vector2(cos((i * tau) / 24) * 0.0118, sin((i * tau) / 24) * 0.0121)),
      )
      for (const other of seeds) {
        if (seed === other) continue
        const axis = other.clone().sub(seed).normalize()
        const offset = axis.dot(other.clone().lerp(seed, 0.5))
        const clipped = []
        poly.forEach((u, i) => {
          const v = poly[(i + 1) % poly.length]
          const a = axis.dot(u) - offset,
            b = axis.dot(v) - offset
          if (a <= 0) clipped.push(u)
          if (a < 0 !== b < 0) clipped.push(u.clone().lerp(v, a / (a - b)))
        })
        poly = clipped
      }
      if (poly.length < 3) continue
      const c = poly.reduce((a, b) => a.add(b), new T.Vector2()).divideScalar(poly.length)
      const r = Math.sqrt(Math.abs(T.ShapeUtils.area(poly)) / PI)
      if (r < 0.00063) continue
      const rim = []
      poly.forEach((p, j) => {
        for (const h of [0.096, 0.56, 0.9]) {
          const v = p
            .clone()
            .lerp(poly[(j + 1) % poly.length], h)
            .lerp(c, random(0.092, 0.24))
          rim.push(v)
          points.push(origin + 0.00067 * sin(v.y * 630) + random(-0.00081, 0.00094), v.x, v.y)
        }
      })
      holes.push(rim)
      radii.push({ c, r })
    }
  }
  const index = T.ShapeUtils.triangulateShape(contour, holes).flat()
  const pale = 0x10ffdfa4
  const colors = Array(points.length / 3).fill(pale)
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]
  let lip = edge.length
  holes.forEach((rim, i) => {
    const { c, r } = radii[i]
    let last = lip
    lip += rim.length
    for (const [k, len, tone] of [
      [0.94, 0.51, 0.77],
      [0.71, 1.09, 0.58],
      [0.004, 1.88, 0.32],
    ]) {
      const start = points.length / 3
      rim.forEach((p, j) => {
        points.push(origin + len * r, c.x + (p.x - c.x) * k, c.y + (p.y - c.y) * k)
        colors.push(tint(pale, tone))
        const next = (j + 1) % rim.length
        index.push(last + j, last + next, start + next, last + j, start + next, start + j)
      })
      last = start
    }
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  mesh(colors, geo)
}

function dough(length, phase, torn = false) {
  const steps = torn ? 76 : 62,
    n = 44,
    p = [],
    faces = [],
    colors = [],
    edge = [],
    centers = []
  const blisters = Array.from({ length: 135 }, () => [
    random(0, steps),
    random(0, n),
    random(0.46, 2.15) ** 1.31,
    random(0.00038, 0.00231),
  ])
  for (let i = 0; i <= steps; i++) {
    const u = i / steps,
      x = length * (u - 0.5)
    const end = Math.sqrt(1 - u ** 43) * (torn ? 1 : Math.sqrt(1 - (1 - u) ** 48))
    const twist = 0.61 * sin(phase + u * 4.43) + 0.091 * sin(u * 12 + phase)
    const bend = 0.0033 * sin(phase + u * 6.28)
    const point = (y, z) => [
      x,
      y * cos(twist) - z * sin(twist) + 0.0007 * cos(6 * u + phase),
      z * cos(twist) + y * sin(twist) + bend,
    ]
    if (!i) for (const s of [-1, 1]) centers.push(point(0, 0.0137 * s))
    for (let k = 0; k < n; k++) {
      const side = k < n / 2 ? 1 : -1
      const t = (k % (n / 2)) / (n / 2)
      const a = -1.086 + t * (PI + 2.172)
      let skin = 0
      for (const [vx, vy, size, h] of blisters) {
        const l = Math.abs(k - vy)
        const d = ((i - vx) ** 2 + Math.min(l, n - l) ** 2) / size ** 2
        if (d < 3) skin += h * Math.exp(-d)
      }
      const fold = sin(
        x * 317 + 1.95 * sin(a * 3 + 0.4 + u * 8) + phase + 1.85 * sin(x * 103 + a * 3) + 0.6 * sin(x * 253 + a * 4),
      )
      const seam = Math.min(1, Math.min(t, 1 - t) * 6)
      const inflate =
        0.01635 + 0.0014 * sin(u * 14 + phase + side) + 0.00075 * cos(u * 28 + phase + side * 1.82 + 2 * sin(a))
      const r =
        end *
        (0.0157 +
          seam * (inflate - 0.0157 + skin + 0.00053 * fold + 0.00071 * sin(3 * a + u * 16) + random(-0.00019, 0.00019)))
      const v = point(side * r * cos(a), side * (0.0139 * end + r * sin(a)))
      if (!i && torn) {
        v[0] += random(-0.0024, 0.0024)
        edge.push(v)
      }
      if (!torn) v[0] += 0.0027 * side * cos(u * PI)
      p.push(...v)
      const crust = pastry(seam < 0.37 ? 0xe0974a : seam < 0.84 ? 0xcf7d2e : 0xb05f21)
      colors.push(
        tint(crust, 0.995 + 0.042 * fold + 0.083 * sin(u * 21 + a + phase) + skin * 97 + random(-0.064, 0.067)),
      )
      const ix = i * n + k,
        next = i * n + ((k + 1) % n)
      if (i > 0) {
        if (i > 1 || torn) faces.push(ix - n, next - n, next)
        if (i < steps) faces.push(ix - n, next, ix)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  mesh(colors, geo)
  if (torn) tornEnd(edge, centers)
}
function breakfast() {
  const p = [0.207, 0, -0.121]
  up(p, () => {
    lathe(
      glaze,
      [
        [0, 0.055],
        [0.005, 0.056],
        [0.006, 0.067],
        [0.01, 0.083],
        [0.015, 0.103, blue],
        [0.016, 0.105],
        [0.018, 0.106],
        [0.02, 0.106],
        [0.021, 0.104],
        [0.019, 0.101, blue],
        [0.018, 0.098],
        [0.013, 0.083],
        [0.01, 0.063],
        [0.009, 0],
      ],
      72,
    )
  })
  frame(p, [0, 0.21, 0], () => {
    frame([-0.008, 0.03, 0.027], [0.08, 0.08, -0.014], () => dough(0.214, 0.37))
    frame([0.005, 0.031, -0.031], [-0.05, -0.068, 0.021], () => dough(0.219, 3.91))
    frame([0.02, 0.062, -0.004], [-0.323, -0.142, -0.048], () => dough(0.17, 0.36, true))
  })
  // Rounded wooden chopsticks, dark lacquer tips, celadon rest.
  frame([0.067, 0.008, 0.112], [0, 0.052, 0.028], () => {
    box(china(0xa4bdac), [-0.055, -0.003, 0], [0.021, 0.012, 0.056], 0.003)
    for (const s of [-1, 1])
      frame([0, 0.004, s * 0.008], [0, -0.028 * s, -0.092], () => {
        lathe(
          wood(0x72341b),
          [
            [-0.126, 0],
            [-0.126, 0.0029],
            [-0.125, 0.0039],
            [-0.102, 0.004, 0xdfb573],
            [-0.1, 0.004, 0x401f14],
            [-0.095, 0.004, 0xd69c5b],
            [-0.094, 0.004],
            [-0.048, 0.0039],
            [0.094, 0.0023],
            [0.126, 0.0019],
            [0.1265, 0],
          ],
          16,
        )
      })
  })
  // A cotton napkin under the plate, hung over the back edge.
  frame([0.282, 0.002, -0.174], [0, 0.22, 0], () => {
    for (let i = 0; i < 3; i++)
      box(fabric(0xefe1c2), [-0.002 * i, -0.0009 * i, -0.001 * i], [0.222, 0.0018, 0.263], 0.0007)
  })
  for (let i = 0; i < 42; i++) {
    const a = random(0, tau),
      r = random(0.1, 0.147),
      size = random(0.00036, 0.00215)
    if (p[0] + r * cos(a) < 0.094) continue
    ellipsoid(
      pastry(pick([0xf3b662, 0xb55a1a, 0x8d4316])),
      [p[0] + r * cos(a), size * 0.5, p[2] + r * sin(a)],
      [size * 0.91, size * 0.51, size],
      5,
      3,
    )
  }
}

function tableTop() {
  for (let j = 0; j < 6; j++) {
    box(tint(walnut, random(0.91, 1.12)), [-0.15, -0.021, (j - 2.5) * 0.121], [1.383, 0.042, 0.1205], 0.0015)
    for (const x of [-0.756, 0.46]) disk(steel(0x593c2a), [x, 0.00006, (j - 2.5) * 0.121], 0.0038, 0.00034, 12, 0.0001)
  }
  for (const x of [-0.753, 0.454]) {
    for (const z of [-0.278, 0.278]) box(walnut, [x, -0.385, z], [0.059, 0.734, 0.059], 0.0028)
    for (const y of [-0.153, -0.641]) box(walnut, [x, y, 0], [0.064, 0.066, 0.622], 0.002)
  }
  for (const z of [-0.28, 0.28]) box(tint(walnut, 0.84), [-0.15, -0.08, z], [1.22, 0.086, 0.051], 0.002)
  // A stack of steamers and their bent bamboo splints.
  frame([-0.442, 0, -0.185], zero, () => {
    for (let i = 0; i < 3; i++)
      up([0, 0.069 * i, 0], () => {
        ring(bamboo, 0.036, 0.071, 0.144, 0.136, 0.001, 56)
        ring(tint(bamboo, 0.8), 0.061, 0.013, 0.147, 0.142, 0.0008, 56)
        ring(tint(bamboo, 0.88), 0.011, 0.011, 0.147, 0.142, 0.0008, 56)
        ring(tint(bamboo, 1.21), 0.07, 0.004, 0.145, 0.139, 0.0005, 56)
      })
    disk(bamboo, [0, 0.216, 0], 0.145, 0.018, 60, 0.001)
    for (let j = -11; j <= 11; j++)
      box(
        tint(bamboo, random(0.93, 1.17)),
        [0, 0.225, j * 0.011],
        [2 * Math.sqrt(0.0187 - (j * 0.011) ** 2), 0.003, 0.0104],
        0.0006,
      )
    pipe(
      bamboo,
      [
        [-0.044, 0.226, 0],
        [-0.027, 0.249, 0],
        [0.016, 0.251, 0],
        [0.04, 0.227, 0],
      ],
      0.005,
      12,
      8,
    )
  })
}

export const table = {
  bowl: [bowl, 0.022, 24],
  breakfast: [breakfast, 0.04, 24],
  table: [tableTop, 0.16],
}
