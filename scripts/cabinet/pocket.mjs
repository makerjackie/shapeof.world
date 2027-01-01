import { Work, path, bead, roundPlate, relief, turned, pipe, tau } from './stock.mjs'
import { grid, egg } from './form.mjs'

// The common side is a flat drawing applied at display time. The mesh
// contains only two plain discs, a milled outer edge and the rolled lip.
export function euro() {
  const coin = new Work(2610)
  const ring = [
    [8.28, -0.98],
    [8.315, -1.017],
    [10.823, -1.017],
    [10.91, -1.024],
    [11.05, -1.146],
    [11.123, -1.165],
    [11.44, -1.165],
    [11.534, -1.128],
    [11.62, -1.039],
    [11.625, -0.953],
    [11.625, 0.953],
    [11.62, 1.039],
    [11.534, 1.128],
    [11.44, 1.165],
    [11.123, 1.165],
    [11.05, 1.146],
    [10.91, 1.024],
    [10.823, 1.017],
    [8.315, 1.017],
    [8.28, 0.98],
    [8.28, -0.98],
  ]
  // Split the wall for the interrupted milling so the many small cuts
  // needn't propagate all the way across the large flat face.
  coin.add(turned(ring.slice(0, 9), 174), 140)
  coin.add(turned(ring.slice(11), 174), 140)
  const wall = grid(
    174 * 6,
    5,
    (t, v, i, j) => {
      const a = t * tau
      const groove = i % 348 < 174 ? [0, 0.42, 1, 1, 0.42, 0][i % 6] : 0
      const r = j === 0 || j === 5 ? 11.62 : 11.625 - groove * (j === 1 || j === 4 ? 0.069 : 0.144)
      return [r * Math.sin(a), -Math.cos(a) * r, [-1.039, -0.951, -0.813, 0.813, 0.951, 1.039][j]]
    },
    true,
  )
  coin.add(wall, 142)
  coin.add(roundPlate(8.277, 2.034, 0.031, 142), 141)
  return { coin }
}

export function dial() {
  const body = new Work(813),
    lid = new Work(813),
    style = new Work(813)
  body.add(
    turned(
      [
        [0, -5.22],
        [26, -5.22],
        [27.14, -5.1],
        [27.84, -4.76],
        [28.45, -4.27],
        [29.1, -4.19],
        [29.79, -3.811],
        [30, -3.31],
        [30, -2.57],
        [29.63, -2.32],
        [29.44, -2.23],
        [29.37, -1.93],
        [29.37, 0.96],
        [29.88, 1.316],
        [30, 1.621],
        [30, 2.052],
        [29.71, 2.415],
        [29.428, 2.528],
        [27.115, 2.528],
        [26.793, 2.195],
        [26.356, 1.138],
        [26.32, -0.033],
        [0, -0.033],
      ],
      112,
    ),
    150,
  )
  body.add(roundPlate(26.39, 1.29, 0.147, 100), 151, 0, 0, 0.421)
  lid.add(
    turned(
      [
        [0, 2.78],
        [27.178, 2.78],
        [27.759, 2.726],
        [28.374, 2.604],
        [29.523, 2.604],
        [29.969, 2.86],
        [30, 3.31],
        [29.797, 3.651],
        [29.386, 4.145],
        [28.86, 4.305],
        [28.476, 4.632],
        [27.81, 4.765],
        [26.91, 5.216],
        [25.77, 5.31],
        [0, 5.31],
      ],
      112,
    ),
    152,
  )
  for (const [r, h, z] of [
    [27.894, 0.284, 2.507],
    [29.256, 0.188, 0.615],
    [29.422, 0.182, -1.552],
    [28.76, 0.143, 2.49],
  ])
    body.add(bead(r, h, 96), 153, 0, 0, z)
  lid.add(bead(26.269, 0.267, 96), 153, 0, 0, 5.232)
  // A straight pin through three separate knuckles.
  for (const s of [-1, 1]) {
    body.add(roundPlate(1.362, 4.402, 0.166, 28).rotateY(Math.PI / 2), 150, s * 4.71, 29.81, 2.706)
    body.add(egg(0.457, 0.963, 0.963, 18, 12), 153, 7 * s, 29.81, 2.706)
    for (let i = 0; i < 4; i++) body.add(egg(0.632, 0.632, 0.103, 13, 7), 150, s * 15.7, (i - 1.5) * 7, 1.079)
  }
  lid.add(roundPlate(1.362, 4.88, 0.162, 28).rotateY(Math.PI / 2), 150, 0, 29.81, 2.706)
  lid.add(egg(4.526, 1.641, 0.56), 153, 0, -29.345, 3.618)
  body.add(egg(2.847, 1.541, 1.238), 150, 0, -29.35, -0.278)
  // The gnomon folds flat under the lid. Its upper edge slopes 45°
  // above the dial. A triangular opening relieves the brass plate.
  const shape = path([
    [0, 0],
    [16.41, 0],
    [16.41, 16.41],
  ])
  shape.holes.push(
    path([
      [4.27, 1.21],
      [15.147, 13.53],
      [15.147, 1.21],
    ]),
  )
  style.add(
    relief(shape, 0.875, 0.149, 2)
      .rotateZ(Math.PI / 2)
      .rotateY(Math.PI / 2),
    153,
    0,
    0,
    1.77,
  )
  for (const [y, h] of [
    [2.39, 4.653],
    [13.81, 5.643],
  ])
    body.add(roundPlate(0.69, h, 0.118, 24).rotateX(Math.PI / 2), 150, 0, y, 1.79)
  body.add(
    pipe(
      [
        [0, -0.024, 1.81],
        [0, 16.58, 1.81],
      ],
      0.405,
      1,
      15,
    ),
    153,
  )
  return { body, lid, style }
}
