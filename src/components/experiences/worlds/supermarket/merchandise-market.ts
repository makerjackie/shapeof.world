import * as THREE from 'three'
import type { Atlas } from './merchandise-atlas'
import { Batch, named, plain, randomStream, white, type Point, type Ring } from './merchandise-geometry'

const pine = '#145649',
  dark = '#234441',
  seam = '#614b32',
  sprout = '#417b2d'
const pi = Math.PI
const harvest = [
  ['#dc342a', '#b92316', '#e7522a'],
  ['#f08b19', '#ffad1d', '#ff7614'],
  ['#91bf3b', '#bad534', '#80b22e'],
  ['#ffdc2a', '#ffd127', '#efc636'],
  ['#d4b342', '#afc347', '#e6be59'],
  ['#385630', '#465a29', '#3c602f'],
  ['#e33717', '#fb4724', '#cc2e18'],
  ['#eb6828', '#ff8427', '#e95712'],
  ['#68ad3c', '#8bbc49', '#9bce67'],
  ['#edbb1d', '#ffc429', '#ff9c17'],
  ['#45234c', '#361947', '#3e2255'],
  ['#3d813b', '#438e4d', '#39814a'],
  ['#529639', '#629735', '#5c9e59'],
  ['#fadc37', '#ffcd20', '#d5be2b'],
  ['#512655', '#733664', '#693857'],
  ['#f9ba39', '#f39832', '#ec7528'],
  ['#dc3171', '#e04f76', '#c22657'],
  ['#c8d578', '#dce496', '#afc464'],
  ['#7d4d89', '#874d78', '#754679'],
  ['#ffcb3b', '#eab631', '#f7bf25'],
  ['#447a25', '#41802f', '#3b7624'],
  ['#bf5e43', '#a84839', '#bf674b'],
  ['#eb8631', '#e4701c', '#ef9224'],
  ['#cf9451', '#edbd6f', '#d7ac66'],
]

function leaf(b: Batch, h: number, length: number, angle: number, color: string) {
  b.place(0, h, 0, angle, () => {
    const tip: Point = [length, 0.28 * length, 0]
    const root: Point = [0, 0, 0],
      spine: Point = [length * 0.57, length * 0.23, 0]
    for (const s of [-1, 1]) {
      const edge: Point = [length * 0.52, 0.095 * length, s * length * 0.27]
      if (s === 1) b.quad(root, edge, tip, spine, color, plain, 0.87, 1)
      else b.quad(root, spine, tip, edge, color, plain, 1, 0.76)
    }
  })
}

function melon(b: Batch, r: number, color: string) {
  const bands = [
    [0, 0.21],
    [0.4, 0.82],
    [0.95, 1.02],
    [1.59, 0.82],
    [1.93, 0.17],
  ]
  const points = bands.map(([y, k]) =>
    Array.from({ length: 13 }, (_, i): Point => {
      const a = (pi * i) / 6 + 0.2 * k
      return [Math.sin(a) * r * k, y * r, Math.cos(a) * r * k]
    }),
  )
  for (let j = 0; j < 4; j++) {
    const lo = points[j],
      hi = points[j + 1]
    for (let i = 0; i < 12; i++)
      b.quad(lo[i], lo[i + 1], hi[i + 1], hi[i], i % 2 ? color : '#346128', plain, 0.5 + 0.125 * j, 0.625 + 0.125 * j)
  }
  b.turned(
    6,
    [
      [r * 1.9, r * 0.22, r * 0.22],
      [r * 1.96, r * 0.17, r * 0.17],
    ],
    '#83aa52',
  )
}

function bunch(b: Batch, r: number, color: string) {
  // The stems converge at one end, the curved fruit fans out over the
  // neighbouring hands of bananas, with dark tips left on.
  for (let k = -1; k <= 1; k++) {
    b.place(
      k * 0.47 * r,
      r * (k === 0 ? 0.49 : 0.35),
      -0.98 * r,
      k * 0.115,
      () => {
        b.turned(
          5,
          [
            [0, 0.091 * r, 0.083 * r, 0.11 * r, -0.36 * r, 0.62],
            [0.35 * r, 0.207 * r, 0.189 * r, 0.26 * r, -0.11 * r, 0.85],
            [0.97 * r, 0.258 * r, 0.234 * r, 0.33 * r, 0.06 * r],
            [1.59 * r, 0.22 * r, 0.212 * r, 0.14 * r, -0.15 * r],
            [1.96 * r, 0.126 * r, 0.125 * r, -0.11 * r, -0.46 * r],
          ],
          color,
        )
        b.box(-0.11 * r, 1.96 * r, -0.46 * r, 0.158 * r, 0.084 * r, 0.136 * r, '#6e4b22')
      },
      pi / 2,
    )
  }
  b.box(0.1 * r, 0.829 * r, -0.987 * r, 1.014 * r, 0.13 * r, 0.143 * r, '#918338')
}

function fruit(b: Batch, sku: number, r: number, rng: () => number) {
  const color = harvest[sku][Math.floor(rng() * 3)]
  if (sku === 12) return melon(b, r, color)
  if (sku === 13) return bunch(b, r, color)
  if (sku === 14 || sku === 11) {
    const grape = sku === 14
    const count = grape ? 10 : 4
    const w = r * (grape ? 0.463 : 0.607)
    if (!grape)
      b.turned(
        5,
        [
          [0, 0.24 * r, 0.24 * r],
          [1.15 * r, 0.51 * r, 0.51 * r],
        ],
        '#83bc68',
      )
    for (let i = 0; i < count; i++) {
      const a = i * 2.414
      const offset = grape ? (i === 9 ? 0 : i < 5 ? 0.69 : 0.55) * r : 0.62 * r
      const x = offset * Math.cos(a),
        z = offset * Math.sin(a)
      const y = r * (grape ? (i < 5 ? 0 : i < 9 ? 0.66 : 1.16) : 0.69 + i * 0.142)
      const tint = grape ? harvest[14][Math.floor(rng() * 3)] : color
      b.turned(
        5,
        [
          [y, w * 0.47, w * 0.47, x, z, 0.45],
          [y + w, w, w, x, z, 0.88],
          [y + 1.82 * w, w * 0.48, w * 0.48, x, z],
        ],
        tint,
      )
    }
    leaf(b, r * 1.91, r, 1.4, sprout)
    return
  }
  let shape: Ring[]
  let top = 1.78
  switch (sku) {
    case 0:
    case 2:
    case 6:
    case 9:
      top = sku === 6 ? 1.45 : 1.77
      shape = [
        [0, 0.45, 0.45],
        [top * 0.35, 0.89, 0.88],
        [top * 0.7, 1, 1],
        [top, 0.56, 0.55],
        [top * 0.94, 0.18, 0.18],
      ]
      break
    case 4:
    case 5:
    case 10:
      top = 2.31
      shape = [
        [0, 0.36, 0.36],
        [0.64, 1, 0.94],
        [1.23, 0.84, 0.83],
        [1.96, 0.5, 0.55, 0.16],
        [top, 0.27, 0.26, 0.17],
      ]
      break
    case 7:
    case 19:
    case 20:
    case 21:
      top = 2.73
      shape = [
        [0, sku === 7 ? 0.14 : 0.39, 0.31],
        [0.88, 0.64, 0.66, 0.05],
        [2.26, 0.76, 0.73, -0.13],
        [top, 0.46, 0.45, -0.06],
      ]
      break
    case 22:
    case 23:
      top = 1.68
      shape = [
        [0, 0.49, 0.51],
        [0.58, 1.04, 1.03],
        [1.05, 0.99, 0.99],
        [1.48, 0.53, 0.54],
        [top, 0.19, 0.16],
      ]
      break
    default:
      top = sku === 3 || sku === 15 ? 2.13 : 1.86
      shape = [
        [0, 0.31, 0.31],
        [top * 0.27, 0.85, 0.85],
        [top * 0.52, 1, 1],
        [top * 0.84, 0.73, 0.73],
        [top, 0.29, 0.29],
      ]
  }
  b.turned(
    8,
    shape.map<Ring>(([y, w, d, x = 0, z = 0], i) => [
      r * y,
      r * w,
      r * d,
      r * x,
      r * z,
      0.55 + 0.45 * Math.min(1, i * 0.44),
    ]),
    color,
  )
  const h = top * r
  if ([8, 18, 19, 16].includes(sku)) {
    const isCorn = sku === 19
    const leaves = isCorn ? 4 : 8
    for (let i = 0; i < leaves; i++) {
      b.place(0, 0, 0, (i * 2 * pi) / leaves, () => {
        const leafTone =
          sku === 18 ? (i % 2 ? '#875e89' : '#9f72a1') : sku === 8 ? (i % 2 ? '#79bc39' : '#a0d354') : sprout
        const mid = h * (isCorn ? 0.38 : 0.68)
        const radius = r * (isCorn ? 0.84 : 1.04)
        const extent = h * (isCorn ? 0.44 + rng() * 0.34 : 0.83 + rng() * 0.23)
        b.quad(
          [-0.29 * r, 0.16 * h, 0.62 * r],
          [0.29 * r, 0.16 * h, 0.62 * r],
          [0.46 * r, mid, radius],
          [-0.46 * r, mid, radius],
          leafTone,
          plain,
          0.34,
          0.94,
        )
        b.tri([-0.46 * r, mid, radius], [0.46 * r, mid, radius], [0, extent, 0.68 * r], leafTone)
        b.tri(
          [-0.045 * r, mid, radius + 0.001],
          [0.045 * r, mid, radius + 0.001],
          [0, extent, 0.68 * r + 0.001],
          isCorn ? '#779943' : '#c9ce9e',
        )
      })
    }
  } else if (sku !== 20 && sku !== 21) {
    b.box(0, h, 0, r * 0.135, r * 0.35, r * 0.13, sku === 6 || sku === 9 ? sprout : seam)
    const leaves = sku === 7 || sku === 6 || sku === 9 ? 4 : rng() > 0.3 ? 1 : 0
    for (let i = 0; i < leaves; i++)
      leaf(b, h + 0.02 * r, r * (sku === 7 ? 1.12 : leaves === 1 ? 0.79 : 0.52), pi * 0.5 * i + 0.23, sprout)
  }
}

function tray(b: Batch, a: Atlas, sku: number) {
  const rng = randomStream(511 + sku * 39)
  const large = sku === 12 || sku === 17 || sku === 22 || sku === 8 || sku === 18
  const banana = sku === 13
  const across = large ? 3 : banana ? 4 : 5,
    rows = large || banana ? 3 : 4
  const width = 0.728 / across,
    depth = 0.582 / rows
  const r = Math.min(width, depth) * (large ? 0.493 : 0.48)
  b.box(0, -0.018, 0, 0.773, 0.036, 0.648, white, a.liner)
  for (const s of [-1, 1]) {
    b.box(0.375 * s, 0.055, 0, 0.022, 0.115, 0.646, pine)
    b.box(0, 0.055, 0.312 * s, 0.767, 0.112, 0.019, white, a.wood)
    b.box(0, 0.113, 0.312 * s, 0.767, 0.012, 0.023, pine)
  }
  for (let layer = 0; layer < (banana ? 3 : 2); layer++) {
    for (let i = 0; i < across - layer; i++) {
      for (let j = 0; j < rows - layer; j++) {
        if (layer > 0 && !banana && (rng() > 0.91 || [7, 19, 20, 21].includes(sku))) continue
        const scale = r * (0.938 + rng() * 0.11)
        const x = width * (i + 0.5 * (1 + layer - across)) + 0.017 * (rng() - 0.5)
        const z = depth * (j + 0.5 * (1 + layer - rows)) + 0.012 * (rng() - 0.5)
        const lift = banana ? 0.719 : large ? 1.21 : [4, 5, 10].includes(sku) ? 1.52 : 1.334
        const angle = banana ? pi * ((i + j) % 2) + (rng() - 0.5) * 0.695 : rng() * 2 * pi
        b.place(
          x,
          layer * r * lift,
          z,
          angle,
          () => {
            fruit(b, sku, scale, rng)
          },
          (rng() - 0.5) * 0.34,
          (rng() - 0.5) * 0.35,
        )
      }
    }
  }
  b.place(
    0,
    0.06,
    0.346,
    0,
    () => {
      b.box(0, 0, 0, 0.319, 0.086, 0.014, pine)
      b.face(0, 0, 0.008, 0.302, 0.073, a.fruitTags[sku])
    },
    -0.24,
  )
}

function counter(b: Batch, a: Atlas, w: number, d: number, h: number, bays: number) {
  b.box(0, 0.057, 0, w - 0.18, 0.114, d - 0.18, dark)
  b.box(0, 0.145, 0, w - 0.08, 0.071, d - 0.06, white, a.wood)
  b.box(0, h * 0.6, 0, w - 0.07, h - 0.19, d - 0.11, seam)
  b.box(0, h - 0.056, 0, w, 0.105, d, pine)
  b.box(0, h, 0, w, 0.039, d, white, a.wood)
  for (const angle of [pi / 2, -pi / 2]) {
    b.place(0, 0, 0, angle, () => {
      for (let j = 0; j < 4; j++) {
        const pitch = (h - 0.296) / 4
        b.box(0, 0.195 + (j + 0.5) * pitch, w / 2 - 0.029, d - 0.089, pitch - 0.009, 0.018, white, a.wood)
      }
      for (const side of [-1, 1])
        b.box((d / 2 - 0.072) * side, h / 2 + 0.044, w / 2 - 0.018, 0.061, h - 0.18, 0.016, pine)
    })
  }
  for (const angle of [0, pi]) {
    b.place(0, 0, 0, angle, () => {
      for (let i = 0; i <= bays; i++) {
        b.box((w - 0.095) * (i / bays - 0.5), h * 0.533, d / 2 - 0.001, 0.07, h - 0.13, 0.02, pine)
      }
      for (let j = 0; j < 4; j++) {
        const size = (h - 0.302) / 4
        b.box(0, 0.198 + (j + 0.5) * size, d / 2 - 0.018, w - 0.094, size - 0.01, 0.025, white, a.wood)
      }
      for (let j = 0; j < bays; j++) {
        const x = (w - 0.09) * ((j + 0.5) / bays - 0.5)
        b.box(x, h - 0.23, d / 2 - 0.002, 0.223, 0.043, 0.009, seam)
        b.box(x, h - 0.206, d / 2 - 0.001, 0.215, 0.013, 0.009, '#f3c289')
      }
    })
  }
}

export function makeProduce(a: Atlas, material: THREE.Material, id: number) {
  const root = named('Harvest island · ' + (id + 1))
  const wood = new Batch(),
    mound = new Batch()
  counter(wood, a, 2.493, 1.424, 0.694, 3)
  wood.box(0, 0.854, 0, 2.389, 0.274, 0.069, pine)
  wood.box(0, 0.996, 0, 2.399, 0.018, 0.085, white, a.wood)
  for (let side = 0; side < 2; side++) {
    mound.place(0, 0, 0, side * pi, () => {
      for (let col = 0; col < 3; col++) {
        mound.place((col - 1) * 0.804, 0.787, 0.365, 0, () => tray(mound, a, id * 6 + side * 3 + col), 0.139)
      }
    })
  }
  wood.add(root, material)
  mound.add(root, material, true, true)
  return root
}

const crust = '#da8232',
  honey = '#f0ac52',
  cut = '#ffe0a4'

function ringPastry(b: Batch, chocolate: boolean) {
  const points = Array.from({ length: 11 }, (_, i) =>
    Array.from({ length: 7 }, (_, j): Point => {
      const a = i * pi * 0.2,
        arc = (j * pi) / 3
      const r = 0.046 + Math.cos(arc) * 0.024
      return [r * Math.sin(a), 0.024 + Math.sin(arc) * 0.023, Math.cos(a) * r]
    }),
  )
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 6; j++) {
      b.quad(
        points[i][j],
        points[i + 1][j],
        points[i + 1][j + 1],
        points[i][j + 1],
        j < 3 ? (chocolate ? '#733824' : '#f59791') : honey,
        plain,
        j < 3 ? 0.94 : 0.73,
        1,
      )
    }
    const a = i * pi * 0.2
    b.place(Math.sin(a) * 0.046, 0.045, Math.cos(a) * 0.046, a * 2.33, () => {
      b.quad([-0.007, 0, 0.002], [0.007, 0, 0.002], [0.007, 0, -0.002], [-0.007, 0, -0.002], i % 2 ? cut : '#ffe67e')
    })
  }
}

function croissant(b: Batch) {
  const shape: Ring[] = []
  for (let i = -5; i <= 5; i++) {
    const w = 0.052 - 0.0079 * Math.abs(i) - (i % 2 ? 0.007 : 0)
    const curve = 0.00314 * i * i
    shape.push([i * 0.017, w, w, 0.044 - w, curve - 0.031, i % 2 ? 0.57 : 1])
  }
  b.place(0, 0.044, 0, 0, () => b.turned(9, shape, '#e88d30'), 0, -pi / 2)
}

function loaf(b: Batch, kind: number, rng: () => number) {
  const wide = kind === 0,
    half = wide ? 0.176 : kind === 5 ? 0.095 : 0.082
  const radius = (wide ? 0.049 : kind === 1 ? 0.078 : 0.067) * (0.945 + 0.092 * rng())
  const h = radius * 0.83
  const tint = (kind === 6 ? ['#ad6124', '#99532a'] : kind === 4 ? ['#e6a245', '#e2a150'] : ['#cb7229', crust])[
    Math.floor(rng() * 2)
  ]
  b.place(
    0,
    h,
    0,
    0,
    () => {
      b.turned(
        10,
        [
          [-half, 0.22 * h, 0.29 * radius, 0, 0, 0.53],
          [-half * 0.87, 0.73 * h, 0.73 * radius, 0, 0, 0.82],
          [-half * 0.566, 0.911 * h, 0.933 * radius],
          [0, h, radius],
          [half * 0.566, 0.911 * h, 0.933 * radius],
          [0.87 * half, 0.73 * h, 0.73 * radius, 0, 0, 0.82],
          [half, 0.22 * h, 0.29 * radius, 0, 0, 0.53],
        ],
        tint,
      )
    },
    0,
    -pi / 2,
  )
  const n = wide ? 5 : kind === 4 ? 1 : 3
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * ((half * 1.43) / n)
    const y = h * (2 - (0.19 * Math.abs(x)) / half)
    b.place(x, y + 0.001, 0, kind === 1 ? -0.45 : 0.45, () => {
      const r = radius * 0.53
      b.quad([-0.011, 0, 0], [-0.004, -0.009, r], [0.005, -0.009, r], [0.009, 0, 0], cut)
      b.quad([-0.011, 0, 0], [0.009, 0, 0], [0.005, -0.009, -r], [-0.004, -0.009, -r], honey)
    })
  }
  if (kind === 4 || kind === 5)
    for (let j = 0; j < 11; j++) {
      const x = (rng() - 0.5) * half * 1.22,
        z = (rng() - 0.5) * radius * 0.81
      const y = h * (2 - (0.176 * Math.abs(x)) / half - 0.42 * (z / radius) ** 2)
      b.place(x, y + 0.0008, z, rng() * pi, () => {
        b.quad(
          [-0.004, 0, 0.0016],
          [0.004, 0, 0.0016],
          [0.003, 0, -0.0017],
          [-0.003, 0, -0.0017],
          j % 3 ? cut : '#633612',
        )
      })
    }
  if (kind === 6)
    for (let j = 0; j < 4; j++) {
      b.box((rng() - 0.5) * half, h * 1.946, (rng() - 0.5) * 0.052, 0.014, 0.007, 0.019, '#743a1d')
    }
}

function bakingTray(b: Batch, a: Atlas, kind: number) {
  const rng = randomStream(507 + kind)
  b.box(0, -0.009, 0, 0.865, 0.018, 0.41, dark)
  b.box(0, 0.001, 0, 0.823, 0.005, 0.37, white, a.parchment)
  for (const s of [-1, 1]) {
    b.box(s * 0.425, 0.029, 0, 0.015, 0.059, 0.404, crust)
    b.box(0, 0.02, s * 0.199, 0.863, 0.039, 0.015, white, a.wood)
  }
  const count = kind === 0 ? 2 : kind === 3 || kind === 7 ? 5 : 4,
    rows = kind === 0 ? 3 : 2
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < rows; j++) {
      const x = 0.803 * ((i + 0.5) / count - 0.5),
        z = 0.372 * ((j + 0.5) / rows - 0.5)
      b.place(x, 0.004, z + 0.012 * (rng() - 0.5), 0.38 * (rng() - 0.5), () => {
        switch (kind) {
          case 2:
            croissant(b)
            break
          case 3:
          case 7:
            ringPastry(b, kind === 7)
            break
          default:
            loaf(b, kind, rng)
        }
      })
    }
  }
  b.place(
    0,
    0.038,
    0.218,
    0,
    () => {
      b.box(0, 0, 0, 0.212, 0.104, 0.009, '#ad874b')
      b.face(0, 0, 0.006, 0.203, 0.097, a.breadTags[kind])
      b.box(0, 0.05, 0, 0.044, 0.014, 0.021, dark)
    },
    -0.27,
  )
}

export function makeBakery(a: Atlas, material: THREE.Material) {
  const root = named('Bakery')
  const frame = new Batch(),
    trays = new Batch()
  counter(frame, a, 3.79, 1.076, 0.57, 4)
  frame.box(0, 1, 0, 3.706, 0.902, 0.046, white, a.wood)
  frame.box(0, 1.44, 0, 3.748, 0.204, 0.089, '#984027')
  frame.box(0, 1.541, 0, 3.774, 0.018, 0.107, white, a.wood)
  for (const x of [-1.827, -0.918, 0, 0.918, 1.827]) {
    frame.box(x, 1.014, 0, 0.042, 0.908, 0.117, pine)
  }
  for (const yaw of [0, pi]) {
    frame.place(0, 0, 0, yaw, () => {
      frame.face(0, 1.443, 0.063, 1.369, 0.177, a.bakery)
      for (const s of [-1, 1]) {
        frame.box(1.25 * s, 1.445, 0.049, 0.887, 0.012, 0.009, honey)
        for (let n = 0; n < 5; n++) {
          for (const sign of [-1, 1]) {
            frame.place(
              (1.265 + n * 0.096) * s,
              1.445 + sign * 0.026,
              0.056,
              0,
              () => {
                frame.box(0, 0, 0, 0.081, 0.016, 0.01, cut)
              },
              0,
              0.577 * sign * s,
            )
          }
        }
      }
    })
    trays.place(0, 0, 0, yaw, () => {
      for (let j = 0; j < 2; j++) {
        trays.place(
          0,
          0.701 + 0.365 * j,
          0.279,
          0,
          () => {
            trays.box(0, -0.039, 0, 3.703, 0.044, 0.443, white, a.wood)
            trays.box(0, -0.052, 0.218, 3.714, 0.069, 0.017, pine)
            trays.box(0, -0.026, 0.228, 3.708, 0.008, 0.008, honey)
            // Stainless tongs rest on brackets between the trays.
            for (const x of [-0.907, 0.907]) {
              trays.place(x, 0.036, 0, 0, () => {
                trays.box(0, -0.018, 0, 0.035, 0.062, 0.279, '#89542b')
                trays.box(0, 0.013, 0, 0.039, 0.008, 0.293, '#acb7ba')
                for (const sign of [-1, 1]) {
                  trays.place(0, 0.033, 0, 0.063 * sign, () => {
                    trays.box(0, 0, 0, 0.006, 0.019, 0.265, '#d4d7d1')
                    trays.box(0, 0.002, 0.081, 0.009, 0.022, 0.089, dark)
                    trays.box(0, 0, -0.127, 0.01, 0.031, 0.043, '#b5bfbf')
                  })
                }
                trays.box(0, 0.035, 0.132, 0.028, 0.022, 0.012, dark)
              })
            }
            for (let i = 0; i < 4; i++) {
              const kind = (i + 4 * j + (yaw === pi ? 2 : 0)) % 8
              trays.place((i - 1.5) * 0.907, 0, 0, 0, () => bakingTray(trays, a, kind))
            }
          },
          0.148,
        )
      }
    })
  }
  frame.add(root, material)
  trays.add(root, material)
  return root
}
