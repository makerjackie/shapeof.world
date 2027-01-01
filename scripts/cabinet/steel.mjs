import * as T from 'three'
import { Work, path, block, pipe, samples, relief, tau } from './stock.mjs'
import { cap, egg, upright, latheLoop, grid, smoothSection } from './form.mjs'

export function fork() {
  const fork = new Work(611)
  const u = new T.Shape()
  u.moveTo(-5.66, 51.66)
  const tine = (x, a, b) => {
    for (let i = 1; i <= 14; i++) u.lineTo(x, a + ((b - a) * i) / 14)
  }
  tine(-5.66, 51.66, -16.3)
  u.bezierCurveTo(-5.66, -21.7, -2.72, -21.33, -2.14, -24.19)
  u.lineTo(2.14, -24.19)
  u.bezierCurveTo(2.72, -21.33, 5.66, -21.7, 5.66, -16.3)
  tine(5.66, -16.3, 51.66)
  u.lineTo(2.522, 51.66)
  tine(2.522, 51.66, -14.11)
  u.bezierCurveTo(2.522, -17.68, -2.522, -17.68, -2.522, -14.11)
  tine(-2.522, -14.11, 51.66)
  u.closePath()
  fork.add(relief(u, 4.6, 0.34, 4), 110)
  fork.add(
    upright(
      [
        [0, -52],
        [0.6, -52],
        [1.56, -51.68],
        [2.31, -51.28],
        [2.87, -50.4],
        [3, -49.58],
        [2.97, -48.72],
        [2.51, -47.97],
        [2, -47.54],
        [2, -47.11],
        [2.44, -46.62],
        [2.44, -46.2],
        [2.12, -46],
        [1.971, -45.52],
        [1.79, -30],
        [1.838, -27.41],
        [2.09, -26.96],
        [2.24, -26.5],
        [2.24, -26.18],
        [2.12, -26.02],
        [2.08, -25.4],
        [2.66, -24.69],
        [2.68, -24.19],
        [2.45, -23.88],
        [0, -23.88],
      ],
      42,
    ),
    111,
  )
  for (const y of [-26.02, -45.98]) fork.add(latheLoop(y < -40 ? 2.083 : 2.121, 0.063, y, 36), 105)
  // A tiny struck A in the shoulder. The marking follows the steel.
  for (const points of [
    [
      [-1.136, -21.87],
      [0, -18.27],
      [1.181, -21.87],
    ],
    [
      [-0.82, -20.71],
      [0.88, -20.71],
    ],
    [
      [-1.66, -21.87],
      [-0.65, -21.87],
    ],
    [
      [0.65, -21.87],
      [1.61, -21.87],
    ],
  ]) {
    for (let i = 1; i < points.length; i++) {
      const p = [points[i - 1], points[i]].map(([x, y]) => [x, y, 2.277])
      fork.add(pipe(p, 0.123, 1, 7), 105)
    }
  }
  return { fork }
}

export function plug() {
  const shell = new Work(781),
    spark = new Work(781)
  const add = shell.add.bind(shell)
  // Nut, rolled flange, crush washer, steel body with a hollow nose.
  for (const [y, r, h] of [
    [-6, 13.47, 10.5],
    [4.7, 10.79, 4.4],
  ]) {
    const hex = path(
      samples(5, (t) => [Math.cos((t * 5 * tau) / 6) * (r - 0.58), Math.sin((t * 5 * tau) / 6) * (r - 0.58)]),
    )
    add(relief(hex, h, 0.58, 3).rotateX(-Math.PI / 2), 113, 0, y, 0)
    for (const s of [1, -1]) add(cap(r * 0.89, 1.31, 0.395), 114, 0, y + s * (h * 0.5 - 0.27), 0)
  }
  add(
    upright(
      [
        [5.46, -32.15],
        [5.78, -32.34],
        [7.24, -32.34],
        [7.67, -31.9],
        [7.676, -17.1],
        [10.3, -16.83],
        [11.68, -16.68],
        [12.04, -16.28],
        [12.04, -14.81],
        [11.69, -14.56],
        [11.69, -14.03],
        [12.2, -13.47],
        [12.2, -12.18],
        [11.56, -11.48],
        [10.08, -10.63],
        [9.32, -0.47],
        [9.76, 0.62],
        [9.76, 1.73],
        [9.1, 2.3],
        [8.64, 6.77],
        [8.21, 7.3],
        [6.99, 7.85],
        [4.51, 7.86],
        [4.42, -25.5],
        [5.36, -26],
        [5.46, -32.15],
      ],
      64,
    ),
    114,
  )
  add(cap(11.675, 1.07, 0.3, 58), 115, 0, -17.43, 0)
  add(latheLoop(11.63, 0.276, -17.46), 115)
  add(latheLoop(8.164, 0.38, 7.59), 115)
  // A triangular, continuous thread with runout. Ends below the gasket.
  const turns = 10,
    profile = [
      [0, 7.575],
      [0.14, 7.75],
      [0.538, 8.58],
      [0.646, 8.58],
      [0.969, 7.765],
      [1, 7.575],
    ]
  const screw = grid(turns * 48, profile.length - 1, (t, v, i, j) => {
    const a = t * tau * turns,
      [y, r] = profile[j]
    const end = Math.min(1, t * 16, (1 - t) * 18)
    const radius = 7.54 + (r - 7.54) * end
    return [Math.sin(a) * radius, -32.15 + (turns * t + y) * 1.2682, Math.cos(a) * radius]
  })
  add(screw, 116)
  const grooves = []
  for (let k = 0; k < 4; k++) {
    const y = 18.94 + 2.704 * k
    for (const [d, r] of [
      [0, 5.26],
      [0.29, 5.62],
      [0.58, 6.08],
      [1.12, 6.365],
      [1.66, 6.366],
      [2.212, 6.08],
      [2.57, 5.61],
    ])
      grooves.push([r, d + y])
  }
  add(
    upright(
      [
        [0, 7],
        [6.9, 7],
        [6.94, 8],
        [6.83, 8.5],
        [6.53, 8.87],
        [6.312, 9.39],
        [6.31, 17.68],
        [6.16, 18.36],
        ...grooves,
        [5.3, 30.04],
        [5.25, 31],
        [4.9, 31.17],
        [0, 31.17],
      ],
      56,
    ),
    117,
  )
  add(
    upright(
      [
        [0, 30.9],
        [3.74, 30.9],
        [3.8, 31.12],
        [3.8, 31.52],
        [3.51, 31.79],
        [3.194, 31.98],
        [2.971, 32.56],
        [2.971, 34.063],
        [3.75, 35.3],
        [4.064, 35.94],
        [4.064, 37.873],
        [3.737, 38.55],
        [3.3, 38.92],
        [2.63, 39],
        [0, 39],
      ],
      48,
    ),
    115,
  )
  for (let i = 0; i < 38; i++) {
    const a = (tau * i) / 38
    add(block(0.23, 1.62, 0.16, 0.06, 1).rotateZ(0.08).translate(0, 0, 4.023).rotateY(a), 115, 0, 36.947, 0)
  }
  // Nose insulator, nickel centre electrode and a bent ground strap.
  add(
    upright(
      [
        [0, -34],
        [2.33, -34],
        [2.64, -33.73],
        [3.891, -26],
        [3.93, -25],
        [0, -25],
      ],
      40,
    ),
    118,
  )
  add(cap(1.355, 3.05, 0.205, 36), 116, 0, -35.225, 0)
  const strap = new T.Shape()
  strap.moveTo(7.66, -32)
  strap.lineTo(7.66, -35.68)
  strap.bezierCurveTo(7.66, -38.53, 5.62, -38.794, 3.87, -38.794)
  strap.lineTo(-1.206, -38.794)
  strap.lineTo(-1.206, -37.85)
  strap.lineTo(3.5, -37.85)
  strap.quadraticCurveTo(6.14, -37.85, 6.14, -35.61)
  strap.lineTo(6.14, -32)
  strap.closePath()
  add(relief(strap, 3.233, 0.206, 3), 119)
  spark.add(
    pipe(
      [
        [0, -36.71, 0.802],
        [0.196, -37.06, 0.994],
        [-0.407, -37.21, 1.164],
        [0.211, -37.4, 1.101],
        [0.19, -37.82, 1.28],
      ],
      0.093,
      21,
      6,
    ),
    121,
  )
  return { shell, spark }
}

export function bulb() {
  const base = new Work(2400),
    glass = new Work(2400),
    filament = new Work(2600)
  base.add(
    upright(
      [
        [0, -12],
        [1.19, -12],
        [1.51, -11.86],
        [1.65, -11.61],
        [1.65, -11.32],
        [1.45, -11.29],
        [0, -11.29],
      ],
      36,
    ),
    115,
  )
  base.add(
    upright(
      [
        [0, -11.41],
        [1.74, -11.41],
        [3.01, -10.5],
        [3.51, -10.34],
        [3.87, -9.711],
        [3.86, -8.77],
        [0, -8.77],
      ],
      36,
    ),
    122,
  )
  const jacket = [
    [0, -10.11],
    [3.64, -10.11],
    [4.13, -9.86],
    [4.43, -9.47],
    [4.43, -2.45],
    [4.806, -2.22],
    [4.842, -0.77],
    [4.66, -0.5],
    [4.19, -0.479],
    [4.04, -0.85],
    [4.03, -9.161],
    [0, -9.161],
  ]
  base.add(upright(jacket), 123)
  base.add(latheLoop(4.618, 0.209, -0.632), 101)
  base.add(
    grid(180, 9, (t, v) => {
      const a = t * tau * 3.735
      const r = 4.343 + 0.638 * (0.5 - 0.5 * Math.cos(tau * v)) * Math.min(1, t * 16, (1 - t) * 18)
      return [Math.sin(a) * r, -9.67 + (3.735 * t + v) * 1.587, Math.cos(a) * r]
    }),
    123,
  )
  base.add(cap(4.11, 1.43, 0.24), 124, 0, -1.16, 0)
  for (const s of [-1, 1]) {
    base.add(
      pipe(
        [
          [s * 0.68, -1.136, 0],
          [s * 0.68, 2.396, 0.06],
          [s * 1.025, 4.075, 0.085],
          [s * 2.238, 5.965, 0.227],
          [s * 2.194, 6.87, 0.202],
        ],
        0.092,
        18,
        7,
      ),
      113,
    )
    base.add(egg(0.145, 0.206, 0.141), 113, s * 2.194, 6.87, 0.202)
  }
  const winding = grid(216, 6, (t, f) => {
    const a = t * 27 * tau,
      b = f * tau
    const radius = 0.191 + 0.043 * Math.cos(b)
    return [
      4.38 * (t - 0.5) + 0.043 * Math.sin(b),
      6.868 + radius * Math.sin(a) - 0.52 * Math.sin(Math.PI * t),
      0.202 + radius * Math.cos(a),
    ]
  })
  filament.add(winding, 125)
  const envelope = [
    [3.76, -1.9],
    [3.8, -0.9],
    [3.8, 0.035],
    [3.991, 0.762],
    [4.665, 1.996],
    [5.28, 3.28],
    [5.62, 4.52],
    [5.75, 5.69],
    [5.712, 6.85],
    [5.43, 8.217],
    [4.764, 9.487],
    [3.708, 10.611],
    [2.617, 11.34],
    [1.387, 11.79],
    [0.586, 11.955],
    [0, 12],
  ]
  glass.add(upright(smoothSection(envelope, 49), 98), 126)
  glass.add(
    upright(
      [
        [1.986, -1.1],
        [1.375, 0.26],
        [1.26, 2.53],
        [0.966, 3.045],
        [0.681, 3.2],
        [0, 3.2],
      ],
      34,
    ).scale(1, 1, 0.662),
    127,
  )
  return { base, glass, filament }
}
