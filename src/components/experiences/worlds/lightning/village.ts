import { roadside } from './roadside'
import { Batch, SURFACE, tint, type V } from './mesh'
import { random, ROOF, TANK_TOP, TOWER } from './model'

const { stone, wood, tile, zinc, glass, window: lit, brick, linen } = SURFACE
const soot = tint(0x27212a),
  frame = tint(0x483529),
  iron = tint(0x59595b),
  chalk = tint(0xb8ac99)

/** A village water tower with a hollow, flared support, a ring balcony and
 * a steel ladder curving out over the lip. Silhouette includes the air terminal. */
function tower(b: Batch) {
  const x = TOWER,
    concrete = tint(0xabab9d)
  b.lathe(
    x,
    0,
    [
      [0, 2.04],
      [0.4, 2.04],
      [0.47, 1.96],
      [0.62, 1.76],
      [1.8, 1.3],
      [9.62, 0.94],
      [9.79, 0.95],
      [10.14, 1.03],
      [10.44, 1.22],
      [10.61, 1.37],
      [10.8, 1.48],
      [11.08, 1.57],
    ],
    concrete,
  )
  b.lathe(
    x,
    0,
    [
      [10.4, 1.28],
      [10.48, 1.4],
      [10.68, 1.46],
      [10.72, 1.43],
    ],
    iron,
  )
  b.lathe(
    x,
    0,
    [
      [10.99, 1.5],
      [11.05, 1.7],
      [11.17, 1.94],
      [12.36, 3.31],
      [12.5, 3.4],
      [12.61, 3.41],
      [14.11, 3.41],
      [14.3, 3.36],
      [14.77, 2.21],
      [14.94, 0.98],
      [15, 0.06],
    ],
    concrete,
  )
  b.lathe(
    x,
    0,
    [
      [12.49, 3.39],
      [12.51, 3.78],
      [12.64, 3.8],
      [12.68, 3.76],
      [12.68, 3.41],
    ],
    chalk,
  )
  b.lathe(
    x,
    0,
    [
      [14.04, 3.38],
      [14.06, 3.52],
      [14.19, 3.55],
      [14.24, 3.32],
    ],
    frame,
  )
  b.lathe(
    x,
    0,
    [
      [13.39, 3.42],
      [13.63, 3.42],
    ],
    tint(0x874338),
  )
  b.lathe(
    x,
    0,
    [
      [14.93, 0.45],
      [15.51, 0.45],
      [15.54, 0.52],
      [15.64, 0.5],
      [15.66, 0],
    ],
    iron,
  )
  for (const y of [13.15, 13.66])
    b.lathe(
      x,
      0,
      [
        [y, 3.72],
        [y + 0.048, 3.72],
      ],
      iron,
      zinc,
      32,
    )
  for (let i = 0; i < 32; i++) {
    const angle = (i * Math.PI) / 16
    const a = x + 3.72 * Math.sin(angle),
      z = 3.72 * Math.cos(angle)
    b.pole([a, 12.65, z], [a, 13.7, z], 0.026, 0.026, iron, zinc, 4)
  }
  for (let i = 0; i < 3; i++) {
    b.box([x, 2.2 + 3 * i, 1.51 - i * 0.18], [0.44, 0.8, 0.055], soot, glass)
  }
  b.pole([x, 15.5, 0], [x, TANK_TOP, 0], 0.082, 0.026, iron, zinc)
  const rails = [-0.28, 0.28]
  for (const q of rails) {
    b.pole([x - 1.44, 0.2, q], [x - 1.44, 9.72, q], 0.048, 0.046, iron, zinc)
    b.pole([x - 1.44, 9.72, q], [x - 3.93, 12.55, q], 0.045, 0.04, iron, zinc)
    b.pole([x - 3.93, 12.55, q], [x - 3.93, 13.6, q], 0.045, 0.04, iron, zinc)
    b.pole([x - 3.93, 13.6, q], [x - 3.68, 13.69, q], 0.04, 0.035, iron, zinc)
  }
  for (let j = 0; j < 38; j++) {
    const y = 0.38 + j * 0.34,
      a = x - 1.44 - Math.max(0, Math.min(2.49, (y - 9.72) * 0.88))
    b.pole([a, y, -0.28], [a, y, 0.28], 0.027, 0.027, iron, zinc, 4)
    if (!(j % 6)) b.pole([a, y, 0], [x - 0.9, y, 0], 0.043, 0.043, iron, zinc)
  }
}

export function house(b: Batch, lights: V[], rand: () => number, x: number, z: number, w: number, h: number, main = false) {
  const depth = w * (0.42 + 0.14 * rand()),
    eave = h * 0.69,
    lo = x - w / 2,
    hi = x + w / 2
  const near = z > -50,
    wall = tint(rand() < 0.34 ? 0xa4806a : 0xcabeb0, 0.66 + rand() * 0.34)
  b.box([x, eave * 0.5, z], [w, eave, depth], wall, brick, false)
  const roof = tint(rand() < 0.26 ? 0x8c5141 : 0x615958, 0.83 + 0.25 * rand())
  for (const side of [-1, 1]) {
    const front = z + (side * depth) / 2,
      edge = front + side * 0.41
    for (const end of [lo, hi]) {
      const normal: V = [end === lo ? -1 : 1, 0, 0]
      const i = b.vertex([end, eave, front], normal, wall, brick)
      b.vertex([end, eave, z], normal, wall, brick)
      b.vertex([end, h - 0.12, z], normal, wall, brick)
      b.tri(i, i + 1, i + 2)
    }
    b.plane([lo - 0.37, eave, edge], [hi + 0.37, eave, edge], [hi + 0.37, h - 0.11, z], [lo - 0.37, h - 0.11, z], roof, tile, [
      0,
      0.87,
      0.49 * side,
    ])
    b.box([x, eave - 0.08, edge], [w + 0.85, 0.19, 0.16], frame, wood)
    if (!near) continue
    for (const end of [lo - 0.32, hi + 0.32]) {
      b.pole([end, eave, edge], [end, h, z], 0.125, 0.158, roof, tile, 6)
    }
    if (side > 0) {
      const n = Math.floor(w / 0.23)
      for (let i = 0; i <= n; i++) {
        const a = lo + (w * i) / n
        b.pole([a, eave, edge + 0.05], [a, h - 0.085, z], 0.054, 0.048, mixTint(roof, rand), tile, 4)
      }
      b.box([x, 0.29, front], [w, 0.56, 0.07], tint(0x635754), stone)
    }
  }
  b.box([x, h - 0.11, z], [w + 0.9, 0.22, 0.34], roof, tile)
  for (const end of [lo - 0.39, hi + 0.39])
    b.pole([end, h - 0.12, z], [end + (end > x ? 0.24 : -0.24), h + 0.09, z], 0.135, 0.072, roof, tile, 5)
  const front = z + depth / 2,
    bays = w > 11 ? 5 : 3
  const warmth = [0.83, 0.53, 0.28, 0.09]
  for (let i = 0; i < bays; i++) {
    const door = i === Math.floor(bays / 2)
    const a = lo + ((i + 0.5) * w) / bays,
      ht = eave * (door ? 0.78 : 0.44),
      wd = (w / bays) * (door ? 0.54 : 0.72)
    const y = eave * 0.78 - ht / 2
    const on = (main && (bays === 3 || i === 1 || i === 3)) || rand() > (door ? 0.91 : 0.64)
    const glow = tint(0xffbf67, main ? 0.96 : warmth[Math.floor(rand() ** 1.8 * 4)])
    b.box([a, y, front + 0.04], [wd + 0.16, ht + 0.17, 0.096], frame, wood)
    b.plane(
      [a - wd / 2, y - ht / 2, front + 0.1],
      [a + wd / 2, y - ht / 2, front + 0.1],
      [a + wd / 2, y + ht / 2, front + 0.1],
      [a - wd / 2, y + ht / 2, front + 0.1],
      on ? glow : soot,
      on ? lit : glass,
    )
    if (on) lights.push([a, y, front + 0.14])
    if (!near) continue
    const pieces = door ? 2 : 4
    for (let j = 1; j < pieces; j++) b.box([a + wd * (j / pieces - 0.5), y, front + 0.13], [0.067, ht, 0.08], frame, wood)
    b.box([a, y + ht * 0.18, front + 0.14], [wd, 0.067, 0.06], frame, wood)
    b.box([a, y - ht * 0.5 - 0.08, front + 0.15], [wd + 0.33, 0.14, 0.34], chalk, stone)
    if (!i || i === bays - 1)
      b.box([a + wd * 0.49 * Math.sign(a - x), eave * 0.49, front + 0.035], [0.29, eave, 0.2], wall, brick)
  }
  if (!main && rand() < 0.55) {
    b.box([hi - 1, h - 0.12, z - 0.95], [0.41, 1.76, 0.47], frame, brick)
    b.box([hi - 1, h + 0.79, z - 0.95], [0.56, 0.14, 0.58], soot, stone)
  }
  if (near) {
    for (const a of [lo - 0.05, hi + 0.05]) {
      b.pole([a, 0, front + 0.28], [a, eave, front + 0.28], 0.125, 0.096, frame, wood)
    }
  }
  return depth
}
function mixTint(c: V, rand: () => number): V {
  const f = 0.79 + rand() * 0.44
  return [c[0] * f, c[1] * f, c[2] * f]
}

function poles(b: Batch) {
  let last: V | null = null
  for (let i = 0; i < 9; i++) {
    const x = -62 + i * 3.8,
      y = 8.9 - 0.28 * Math.sin(i * 1.18),
      z = 43 - 21 * i
    b.pole([x, -0.1, z], [x, y, z], 0.18, 0.097, iron, stone, 7)
    b.box([x, y - 0.47, z], [2.52, 0.102, 0.115], soot, zinc)
    for (const k of [-1, 0, 1]) {
      const a: V = [x + k, y - (k ? 0.32 : 0), z]
      b.pole([a[0], a[1] - 0.15, z], a, 0.065, 0.052, chalk, stone)
      if (last) b.cable(a, [last[0] + k, last[1] - (k ? 0.32 : 0), last[2]], 0.86 + 0.08 * k, 0.028, soot)
    }
    last = [x, y, z]
  }
}

/** Pins and a sagging line. The hem is longer and catches the wind first. */
function laundry(b: Batch) {
  const left: V = [-17.5, 3.08, 69],
    right: V = [-9.3, 2.92, 66]
  for (const p of [left, right]) b.pole([p[0] - 0.13, 0, p[2]], [p[0], p[1] + 0.23, p[2]], 0.088, 0.059, frame, wood, 8)
  b.cable(left, right, 0.37, 0.023, soot, 36)
  for (const [start, w, drop, c] of [
    [0.119, 0.407, 1.95, 0xe9e2d3],
    [0.615, 0.213, 1.28, 0x99867c],
  ]) {
    const point = (u: number, v: number): V => {
      const t = start + u * w,
        wind = v * v * (0.49 + 0.23 * Math.sin(7 * u))
      const pleats = 0.049 * Math.sin(22 * u + v * 2) + 0.033 * Math.sin(38 * u - v)
      return [
        left[0] + 8.2 * t + wind,
        left[1] - 0.16 * t - 4 * t * (1 - t) * 0.37 - v * drop + 0.084 * Math.sin(5 * u + v * 3) * v,
        69 - 3 * t + pleats + Math.sin(1.9 * v) * (0.43 + 0.14 * Math.cos(u * 11)) + wind * 0.81,
      ]
    }
    for (const u of [0.01, 0.49, 0.98]) b.box(point(u, 0), [0.06, 0.22, 0.1], tint(0x72513a), wood)
    for (let i = 0; i < 44; i++)
      for (let j = 0; j < 17; j++) {
        const u = i / 44,
          v = j / 17,
          a = (i + 1) / 44,
          d = (j + 1) / 17
        b.plane(point(u, d), point(a, d), point(a, v), point(u, v), tint(c, j === 16 ? 0.8 : 1), linen)
      }
  }
}

export function buildings() {
  const b = new Batch(),
    rand = random(488),
    lights: V[] = []
  tower(b)
  house(b, lights, rand, -10.5, 0, 12.6, ROOF, true)
  for (const [x, z, w, h] of [
    [-36, 6, 15, 5.3],
    [-48, 1, 9, 4],
    [-68, -5, 18, 6.7],
    [-31, -17, 11, 5.8],
    [-10, -35, 16, 5.1],
    [8, -71, 12, 4.6],
    [24, -58, 11, 4.7],
    [42, -15, 16, 4.7],
    [57, -12, 11, 5.6],
    [87, 1, 16, 4.3],
    [-73, 29, 13, 6.7],
    [-55, 20, 11, 4.5],
  ])
    house(b, lights, rand, x, z, w, h)
  for (let j = 0; j < 3; j++) {
    for (let x = -250; x < 210; x += 13 + rand() * 16) {
      house(b, lights, rand, x, -85 - j * 58 + rand() * 19, 9 + rand() * 5, 4 + rand() * 4)
    }
  }
  poles(b)
  laundry(b)
  roadside(b)
  for (const [x, z, w] of [
    [-29, 8, 6],
    [-19, 4.2, 11],
    [-4, 5.2, 5],
    [43, -9, 18],
    [-57, 31, 18],
  ]) {
    b.box([x, 0.78, z], [w, 1.55, 0.38], tint(0xb08979), brick)
    b.box([x, 1.56, z], [w + 0.23, 0.17, 0.57], iron, tile)
  }
  return { buildings: b.geometry(), lights }
}

/** The mast is one metre tall before scaling, and stays seated on the ridge. */
export function mast() {
  const b = new Batch()
  b.lathe(
    0,
    0,
    [
      [0, 0.322],
      [0.018, 0.322],
      [0.02, 0.175],
      [0.6, 0.129],
      [0.605, 0.108],
      [0.934, 0.09],
      [1, 0.028],
    ],
    tint(0xf7e9d2),
    SURFACE.terminal,
    12,
  )
  for (const y of [0.029, 0.596, 0.925])
    b.lathe(
      0,
      0,
      [
        [y, 0.181],
        [y + 0.013, 0.181],
      ],
      soot,
      zinc,
      9,
    )
  for (const k of [-1, 1]) b.pole([k * 0.052, 0.295, 0], [k * 0.87, 0, 0], 0.028, 0.028, iron, zinc, 4)
  return b.geometry()
}

/** A walker seen from behind. The umbrella is a set of individually bowed
 * gores with raised ribs. The brighter rim keeps the canopy legible in rain. */
export function farmer(umbrella = true) {
  const b = new Batch(),
    jacket = tint(0xe1c59c),
    collar = tint(0xc6a67c),
    boot = tint(0x362820),
    pants = tint(0x56616a),
    skin = tint(0xc58a69),
    fabric = SURFACE.canvas
  b.lathe(
    0,
    0,
    [
      [0.74, 0.19],
      [0.765, 0.195],
      [0.97, 0.15],
      [1.19, 0.165],
      [1.37, 0.208],
      [1.41, 0.171],
      [1.45, 0.071],
    ],
    jacket,
    linen,
    16,
  )
  b.lathe(
    0,
    0,
    [
      [1.34, 0.069],
      [1.47, 0.057],
      [1.51, 0.084],
      [1.62, 0.103],
      [1.69, 0.079],
      [1.72, 0],
    ],
    skin,
    stone,
    14,
  )
  b.lathe(
    0,
    0,
    [
      [1.51, 0.088],
      [1.606, 0.109],
      [1.66, 0.11],
      [1.711, 0.072],
      [1.728, 0],
    ],
    soot,
    wood,
    14,
  )
  b.lathe(
    0,
    0,
    [
      [1.394, 0.163],
      [1.454, 0.113],
      [1.452, 0.067],
    ],
    collar,
    linen,
    16,
  )
  for (const k of [-1, 1]) {
    const knee: V = [k * 0.109, 0.477, 0.045 + k * 0.075],
      foot: V = [k * 0.139, 0.073, k * 0.166]
    const shoulder: V = [k * 0.159, 1.349, 0],
      elbow: V = [k * 0.262, 1.12, k * 0.064]
    const hand: V = umbrella && k === 1 ? [0.179, 1.31, -0.12] : [k * 0.25, 0.864, -k * 0.125]
    b.pole([0.099 * k, 0.883, 0], knee, 0.1, 0.076, pants, wood, 9)
    b.pole(knee, foot, 0.078, 0.051, pants, wood, 9)
    b.lathe(
      foot[0],
      foot[2],
      [
        [0, 0.061],
        [0.074, 0.075],
        [0.24, 0.079],
        [0.256, 0.084],
      ],
      boot,
      wood,
      10,
    )
    b.pole(foot, [foot[0], 0.055, foot[2] - 0.134], 0.075, 0.056, boot, wood, 8)
    b.pole(shoulder, elbow, 0.086, 0.062, jacket, linen, 9)
    b.pole(elbow, hand, 0.063, 0.043, collar, linen, 8)
    b.pole(hand, [hand[0] - 0.01, hand[1] + (k === 1 && umbrella ? 0.047 : -0.052), hand[2]], 0.045, 0.032, skin, stone, 8)
  }
  if (umbrella) {
    const tip: V = [0.093, 2.057, -0.048]
    b.pole([0.204, 1.224, -0.13], tip, 0.014, 0.012, iron, zinc, 7)
    b.pole(tip, [0.087, 2.12, -0.042], 0.024, 0.014, soot, wood, 7)
    const at = (a: number, t: number): V => {
      const r = 0.689 * t * (1 - 0.034 * Math.sin(a * 4) ** 2)
      return [
        tip[0] + r * Math.cos(a),
        tip[1] - 0.32 * t * t - 0.058 * r * Math.cos(a) + 0.047 * t ** 4 * Math.sin(a * 4) ** 2,
        tip[2] + r * Math.sin(a),
      ]
    }
    for (let g = 0; g < 8; g++) {
      const color = tint(g % 2 ? 0xdda03d : 0xedb34f)
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 5; j++) {
          const a = ((g + i / 6) * Math.PI) / 4,
            d = a + Math.PI / 24,
            t = j / 5
          const p = at(a, t),
            q = at(a, t + 0.2)
          b.plane(p, at(d, t), at(d, t + 0.2), q, color, fabric, [Math.cos(a) * t, 0.86, Math.sin(a) * t])
          if (i === 0) b.pole(p, q, 0.006, 0.006, collar, linen, 4)
          if (j === 4) b.pole(q, at(d, 1), 0.009, 0.009, tint(0xffdaad), fabric, 4)
        }
    }
  }
  return b.geometry()
}
