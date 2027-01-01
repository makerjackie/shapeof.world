import * as T from 'three'
import { Work, block, turned, roundPlate, relief, path, tau, samples } from './stock.mjs'
import { PIN_R } from '../../src/components/experiences/worlds/watch-movement/escapement.ts'

// A loose balance seen from the hairspring side. The axial datum is the
// centre of the rim. All dimensions follow the site's original movement.
export function balance() {
  const body = new Work(5000),
    fixed = new Work(5000)
  const brass = 21,
    rim = 22,
    steel = 23,
    ruby = 24,
    spring = 25,
    dark = 26,
    weight = 27
  const line = (-17 * Math.PI) / 180
  const add = body.add.bind(body)
  add(
    turned(
      [
        [4.04, -0.25],
        [4.49, -0.25],
        [4.533, -0.233],
        [4.55, -0.19],
        [4.55, 0.19],
        [4.535, 0.231],
        [4.49, 0.25],
        [4.04, 0.25],
        [3.998, 0.232],
        [3.98, 0.19],
        [3.98, -0.19],
        [4, -0.23],
        [4.04, -0.25],
      ],
      208,
    ),
    rim,
  )
  // A radius where the arms meet the annulus and the hub.
  const edge = [
    [0.37, 0.25],
    [0.432, 0.185],
    [0.53, 0.137],
    [0.65, 0.117],
    [3.68, 0.117],
    [3.84, 0.145],
    [3.91, 0.19],
    [3.96, 0.295],
    [3.974, 0.39],
  ]
  for (let i = 0; i < 3; i++) {
    const a = line + (i * tau) / 3
    const outline = path([...edge, ...edge.map(([x, y]) => [x, -y]).reverse()])
    add(relief(outline, 0.2, 0.033).rotateZ(a), brass, 0, 0, -0.07)
  }
  add(roundPlate(0.5, 0.2, 0.03), brass, 0, 0, -0.07)
  for (let i = 0; i < 18; i++) {
    const a = line + (tau * (i + 0.5)) / 18
    const screw = turned(
      [
        [0.075, -0.055],
        [0.075, 0.08],
        [0.168, 0.08],
        [0.185, 0.101],
        [0.185, 0.295],
        [0.156, 0.335],
        [0.151, 0.335],
        [0.141, 0.32],
        [0, 0.32],
      ],
      24,
    )
    const tip = block(0.222, 0.047, 0.008, 0.003, 1).rotateZ((i * 2.41) % tau)
    for (const [g, k, z] of [
      [screw, weight, 0],
      [tip, dark, 0.32],
    ]) {
      g.rotateY(Math.PI / 2).rotateZ(a)
      add(g, k, (4.55 + z) * Math.cos(a), (4.55 + z) * Math.sin(a), 0)
    }
  }
  // Staff and two roller tables. The impulse pin is visible from the back.
  add(
    turned(
      [
        [0, -3.23],
        [0.068, -3.21],
        [0.075, -3.16],
        [0.075, -2.97],
        [0.184, -2.9],
        [0.2, -2.87],
        [0.2, -1.21],
        [0.3, -1.17],
        [0.3, 0.13],
        [0.255, 0.17],
        [0.2, 0.17],
        [0.2, 0.73],
        [0.13, 0.79],
        [0.075, 0.83],
        [0.075, 1.01],
        [0.065, 1.03],
        [0, 1.04],
      ],
      64,
    ),
    steel,
  )
  const roller = roundPlate(0.5, 0.14, 0.023)
  add(roller, steel, 0, 0, -0.58)
  add(
    block(PIN_R, 0.25, 0.132, 0.024, 1)
      .translate(-PIN_R / 2, 0, 0)
      .rotateZ(line),
    steel,
    0,
    0,
    -0.58,
  )
  add(roundPlate(0.207, 0.14, 0.02, 42), steel, -PIN_R * Math.cos(line), -PIN_R * Math.sin(line), -0.58)
  add(roundPlate(0.15, 0.7, 0.026, 38), ruby, -PIN_R * Math.cos(line), -PIN_R * Math.sin(line), -0.82)
  const notch = Math.acos((0.74 ** 2 + 0.92 ** 2 - 0.34 ** 2) / (2 * 0.74 * 0.92))
  const cut = Math.asin((Math.sin(notch) * 0.74) / 0.34)
  const points = [
    ...samples(54, t => {
      const a = notch + (tau - 2 * notch) * t
      return [-0.716 * Math.cos(a), -0.716 * Math.sin(a)]
    }),
    ...samples(18, t => {
      const a = cut * (1 - 2 * t)
      return [-0.92 + 0.36 * Math.cos(a), 0.36 * Math.sin(a)]
    }),
  ]
  add(relief(path(points), 0.2, 0.024).rotateZ(line), steel, 0, 0, -1.21)
  const collar = turned(
    [
      [0.2, 0.43],
      [0.47, 0.43],
      [0.5, 0.46],
      [0.5, 0.62],
      [0.47, 0.65],
      [0.2, 0.65],
    ],
    70,
  )
  add(collar, brass)
  add(block(0.28, 0.049, 0.012, 0.005, 1), dark, 0.344, 0, 0.648)
  const stud = ((118 - 17) * Math.PI) / 180 + 0.42
  fixed.add(
    turned(
      [
        [0, -0.24],
        [0.084, -0.24],
        [0.11, 0.216],
        [0.095, 0.24],
        [0, 0.24],
      ],
      28,
    ),
    steel,
    2.95 * Math.cos(stud),
    2.95 * Math.sin(stud),
    0.66,
  )
  // The radial position within the strip and the tangent stay in the mesh.
  // The vertex shader winds the inside around the moving collet.
  const section = [
    [0.017, -0.063, 1, 0],
    [0.017, 0.063, 1, 0],
    [0.011, 0.07, 0.44, 0.898],
    [-0.011, 0.07, -0.44, 0.898],
    [-0.017, 0.063, -1, 0],
    [-0.017, -0.063, -1, 0],
    [-0.011, -0.07, -0.44, -0.898],
    [0.011, -0.07, 0.44, -0.898],
  ]
  let prev
  for (let i = 0; i <= 1024; i++) {
    const t = i / 1024,
      a = stud - (11.5 * tau + 0.42) * (1 - t),
      r = 0.52 + (2.95 - 0.52) * t ** 0.94
    const row = section.map(([dr, z, n, nz]) =>
      fixed.point(Math.cos(a) * (r + dr), Math.sin(a) * (r + dr), 0.54 + z, Math.cos(a) * n, Math.sin(a) * n, nz, spring, t),
    )
    if (prev)
      for (let j = 0; j < row.length; j++) {
        const k = (j + 1) % row.length
        fixed.index.push(prev[j], row[j], prev[k], prev[k], row[j], row[k])
      }
    prev = row
  }
  return { balance: body, spring: fixed }
}
