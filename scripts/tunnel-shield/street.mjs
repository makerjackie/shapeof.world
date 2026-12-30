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
  rod,
  beam,
  pipe,
  disk,
  torus,
  sheet,
  steel,
  paint,
  cement,
  lamp,
  wood,
  fabric,
  brick,
  glass,
  leaf,
  bark,
  iron,
  black,
  stone,
} from './solids.mjs'

const slate = cement(0x564e44),
  trim = cement(0xcfbda0),
  board = wood(0x653f2b)
const umber = wood(0x402c20),
  moss = paint(0x40554d),
  textile = fabric(0x9c4025)
const brickColors = [0x99634a, 0xd0ac88, 0xb27b5b, 0x825947, 0xa48b75]
const pots = [0x814126, 0x995338, 0x53433b],
  greens = [0x39472a, 0x66703b, 0x68632c, 0x465732]
const pipeSteel = steel(0x534937)
function planter(x, y, z, s) {
  frame(
    [x, y, z],
    zero,
    () => {
      const c = cement(pick(pots))
      disk(c, [0, 0.102, 0], 0.123, 0.203, 10)
      disk(c, [0, 0.195, 0], 0.144, 0.045, 10)
      disk(0x3c2819, [0, 0.208, 0], 0.116, 0.026, 10)
      for (let i = 0; i < 28; i++) {
        const a = i * 2.39996,
          r = random(0.04, 0.211),
          h = random(0.096, 0.311)
        const colour = leaf(tint(pick(greens), random(0.73, 1.46)))
        const w = random(0.016, 0.048)
        sheet(colour, 2, 3, (u, t) => {
          const d = (u - 0.5) * w * 2 * (0.075 + sin(t * PI * 0.946)),
            m = t * t * r
          return [
            [m * cos(a) - sin(a) * d, 0.206 + h * t - 0.57 * m - Math.abs(d) * 0.44, m * sin(a) + cos(a) * d],
            [cos(a) * (1 - 2 * t), t, sin(a) * (1 - 2 * t)],
          ]
        })
      }
    },
    [s, s, s],
  )
}

function windowFrame(x, y, z, w, h, style) {
  frame([x, y, z], zero, () => {
    const frameColor = style ? moss : umber
    box(umber, [0, 0, 0.024], [w + 0.126, h + 0.14, 0.135], 0.008)
    box(glass(pick([0x42413b, 0x65716c, 0xb88a54, 0x363f3b, 0x383432])), [0, 0, 0.1], [w, h, 0.066])
    for (const u of [-0.5, 0, 0.5]) box(frameColor, [w * u, 0, 0.166], [0.06, h + 0.06, 0.103])
    for (const v of [-0.5, 0.215, 0.5]) box(frameColor, [0, v * h, 0.163], [w + 0.06, 0.047, 0.117])
    box(trim, [0, h * 0.5 + 0.083, 0.111], [w + 0.261, 0.128, 0.252], 0.011)
    box(slate, [0, -h * 0.5 - 0.103, 0.125], [w + 0.353, 0.148, 0.393], 0.013)
    if (style) {
      for (const s of [-1, 1])
        frame([s * (w / 2 + 0.204), 0, 0.132], [0, s * 0.33, 0], () => {
          box(moss, zero, [0.309, h, 0.061])
          for (let i = 0; i < 10; i++)
            box(tint(moss, 0.63), [0, -h * 0.411 + i * 0.091 * h, 0.034], [0.243, h * 0.035, 0.053])
        })
    }
  })
}

function house(x, z, width, height, index) {
  frame([x, 0, z], zero, () => {
    const wall = brick(brickColors[index % brickColors.length])
    box(wall, [0, height * 0.5, -2.31], [width - 0.027, height, 4.62], 0.024)
    box(slate, [0, 0.234, 0.05], [width, 0.468, 0.133], 0.015)
    box(trim, [0, 2.99, 0.112], [width + 0.092, 0.169, 0.285], 0.022)
    box(slate, [0, 3.13, 0.155], [width + 0.12, 0.09, 0.36], 0.017)
    const bays = width > 5.6 ? 3 : 2,
      bay = width / bays
    for (let k = 0; k < bays; k++) {
      const u = (k + 0.5 - bays * 0.5) * bay
      windowFrame(u, 4.442, 0.012, Math.min(1.244, bay * 0.583), 1.71, (k + index) % 2)
      if (height > 7) windowFrame(u, 7.29, 0.012, 1.202, 1.612, (k + 1) % 2)
      if (random() < 0.44) planter(u, 3.568, 0.298, 0.86)
      if (index % 2 || k === 0) {
        const width = bay - 0.192
        box(umber, [u, 1.271, 0.118], [width, 2.547, 0.214], 0.014)
        box(glass(pick([0x513a25, 0x403525, 0x29281e, 0x9a6638])), [u, 1.335, 0.246], [width - 0.203, 2.151, 0.051])
        for (let j = -2; j <= 2; j++) box(board, [u + (j * (width - 0.172)) / 4, 1.227, 0.285], [0.044, 2.37, 0.061])
        for (const t of [0.614, 1.997, 2.305]) box(board, [u, t, 0.285], [width - 0.108, 0.068, 0.085])
        box(board, [u, 0.292, 0.276], [width - 0.087, 0.51, 0.09], 0.006)
      } else windowFrame(u, 1.585, 0.046, 1.166, 1.501, true)
    }
    // Cast iron balcony and old-fashioned clay tiles.
    if (index % 3 !== 1) {
      box(trim, [0, 3.287, 0.452], [width - 0.37, 0.152, 0.947], 0.012)
      for (const t of [3.448, 4.046]) box(pipeSteel, [0, t, 0.939], [width - 0.401, 0.045, 0.038])
      for (let j = 0; j < 28; j++)
        box(pipeSteel, [(j / 27 - 0.5) * (width - 0.456), 3.701, 0.94], [0.025, 0.688, 0.031])
      for (const side of [-1, 1]) {
        box(pipeSteel, [side * (width - 0.44) * 0.5, 4.044, 0.531], [0.045, 0.047, 0.813])
        for (let i = 0; i < 3; i++) planter(side * (width * 0.5 - 0.53) - i * 0.276 * side, 3.352, 0.688, 0.88)
      }
    }
    for (const s of [-1, 1]) {
      box(trim, [s * (width * 0.5 - 0.102), height * 0.5, 0.06], [0.168, height, 0.193], 0.017)
      for (let j = 0; j < 5; j++)
        box(stone, [s * (width * 0.5 - 0.121), 0.477 + j * 0.485, 0.117], [0.291, 0.421, 0.197], 0.014)
    }
    rod(pipeSteel, [width * 0.5 - 0.239, 0, 0.187], [width * 0.5 - 0.239, height, 0.187], 0.055, 8)
    for (let j = 0; j < 7; j++) box(iron, [width * 0.5 - 0.235, 0.738 * j + 0.404, 0.19], [0.144, 0.046, 0.151], 0.007)
    box(slate, [0, height - 0.108, 0.163], [width + 0.313, 0.212, 0.373], 0.01)
    box(trim, [0, height + 0.072, 0.14], [width + 0.193, 0.196, 0.464], 0.009)
    frame([0, height + 0.367, -0.826], [0.34, 0, 0], () => {
      box(slate, zero, [width + 0.44, 0.159, 3.122], 0.01)
      for (let j = 0; j < 29; j++)
        rod(
          slate,
          [(j / 28 - 0.5) * (width + 0.341), 0.087, -1.542],
          [(j / 28 - 0.5) * (width + 0.341), 0.087, 1.605],
          0.064,
          6,
        )
    })
    for (let j = 0; j < 3; j++) box(board, [0, 2.65 + j * 0.116, 0.263], [width - 0.16, 0.108, 0.238], 0.011)
    if (index % 2)
      frame([0, 2.456, 0.722], [0.252, 0, 0], () => {
        box(fabric(0xafa177), zero, [width - 0.075, 0.061, 1.123])
        box(fabric(0x736c4a), [0, -0.081, 0.53], [width - 0.077, 0.193, 0.04])
      })
    // A window unit, brackets and curved drain.
    frame([width * 0.385, 2.593, 0.484], zero, () => {
      box(paint(0xcac2a7), zero, [0.698, 0.491, 0.354], 0.023)
      rod(steel(0x5e6158), [-0.117, 0, 0.178], [-0.117, 0, 0.198], 0.182, 18)
      for (let i = 0; i < 8; i++) box(trim, [-0.12, -0.148 + i * 0.041, 0.204], [0.349, 0.017, 0.014])
    })
    box(cement(0x91816b), [0, 0.079, 0.513], [width, 0.17, 0.989], 0.017)
  })
}
function houses() {
  house(-13.22, -3.936, 6.21, 8.52, 2)
  house(-19.623, -4.227, 6.596, 6.935, 0)
  house(-7.24, -4.229, 5.74, 6.01, 3)
  house(-1.791, -4.36, 5.16, 5.931, 1)
  house(7.433, -4.013, 5.282, 6.04, 4)
  house(13.292, -4.266, 6.438, 8.82, 0)
  house(18.838, -4.143, 4.64, 6.52, 1)
  // Along the side alley the facades turn away from the street.
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const x = 2.8 + s * 4.17,
        z = -9.1 - 4.78 * k,
        h = random(4.6, 9.6)
      box(brick(pick(brickColors)), [x, h * 0.5, z], [4.52, h, 4.737], 0.022)
      box(iron, [x, h, z], [4.7, 0.191, 4.873], 0.018)
      for (let j = 0; j < 6; j++)
        box(
          glass(0x5c5541),
          [x - s * 2.287, 1.801 + 2.572 * (j % 2), z - 1.372 + Math.floor(j / 2) * 1.337],
          [0.124, 1.206, 0.84],
        )
    }
  for (let i = 0; i < 34; i++) {
    const h = random(3.1, 13.2)
    box(cement(0xbfa27f), [random(-35, 35), h * 0.5, random(-52, -32)], [random(1.1, 5.5), h, 6])
  }
  house(-26.084, -4.104, 6.327, 6.44, 1)
  house(-32.48, -4.532, 6.43, 8.36, 4)
}

function cycle(x, z, angle) {
  frame([x, 0, z], [0, angle, 0], () => {
    for (const v of [-0.575, 0.575]) {
      frame([v, 0.349, 0], [0, PI / 2, 0], () => {
        torus(black, zero, 0.33, 0.022, 34)
        torus(steel(0xbab39d), zero, 0.303, 0.01, 32, 4)
        for (let j = 0; j < 9; j++) {
          const a = (j * PI) / 9
          rod(iron, [0, 0.309 * cos(a), 0.309 * sin(a)], [0, -0.309 * cos(a), -0.309 * sin(a)], 0.0038, 4)
        }
      })
    }
    for (const [a, b] of [
      [
        [-0.575, 0.349],
        [-0.244, 0.83],
      ],
      [
        [-0.575, 0.349],
        [-0.024, 0.349],
      ],
      [
        [-0.024, 0.349],
        [-0.244, 0.846],
      ],
      [
        [-0.024, 0.349],
        [0.42, 0.776],
      ],
      [
        [-0.204, 0.802],
        [0.42, 0.776],
      ],
      [
        [0.58, 0.35],
        [0.38, 0.961],
      ],
    ]) {
      rod(moss, [...a, 0], [...b, 0], 0.021, 8)
    }
    box(umber, [-0.238, 0.871, 0], [0.234, 0.083, 0.144], 0.027)
    box(iron, [-0.573, 0.733, 0], [0.419, 0.032, 0.209], 0.011)
    rod(iron, [0.379, 0.981, -0.246], [0.379, 0.981, 0.246], 0.017, 8)
    // A wire basket, chain guard, grips, a stand and steel luggage stays.
    const wire = steel(0x7e7568)
    for (const s of [-1, 1]) {
      rod(black, [0.379, 0.981, s * 0.146], [0.379, 0.981, s * 0.259], 0.023, 8)
      rod(iron, [-0.58, 0.34, s * 0.058], [-0.748, 0.726, s * 0.077], 0.009, 5)
      rod(iron, [0.58, 0.35, s * 0.041], [0.647, 0.798, s * 0.122], 0.008, 5)
      for (let i = 0; i <= 6; i++) {
        box(wire, [0.493 + 0.048 * i, 0.893, s * 0.171], [0.006, 0.222, 0.006])
        box(wire, [0.637 + 0.144 * s, 0.893, (i - 3) * 0.057], [0.006, 0.222, 0.006])
      }
      for (let i = 0; i <= 4; i++) {
        const y = 0.782 + 0.055 * i,
          w = i === 4 ? 0.011 : 0.005
        box(wire, [0.637, y, s * 0.171], [0.301, w, w])
        box(wire, [0.637 + 0.144 * s, y, 0], [w, w, 0.336])
      }
    }
    box(iron, [0.637, 0.776, 0], [0.296, 0.012, 0.347], 0.003)
    rod(iron, [-0.156, 0.324, 0], [-0.244, 0.013, 0.105], 0.011, 6)
    rod(iron, [-0.024, 0.349, 0.037], [-0.024, 0.349, 0.068], 0.087, 16, 0.005)
    box(moss, [-0.304, 0.385, 0.059], [0.575, 0.073, 0.042], 0.009)
    rod(wire, [-0.024, 0.349, 0.076], [0.105, 0.245, 0.076], 0.014, 6)
    box(black, [0.105, 0.245, 0.117], [0.045, 0.018, 0.112], 0.006)
  })
}
function road() {
  // Short paving lengths let the road follow its longitudinal displacement.
  for (let j = 0; j < 52; j++) {
    const u = j - 25
    box(tint(cement(0x82786b), random(0.93, 1.03)), [u, -0.102, -1.636], [0.999, 0.202, 4.584], 0.003)
    box(tint(cement(0x9c8a76), random(0.79, 1.075)), [u, -0.107, 0.717], [0.985, 0.232, 0.261], 0.01)
    box(cement(0x494036), [u, -0.229, -6.43], [1, 0.14, 14.571])
  }
  for (let u = -26; u >= -44; u--) {
    box(cement(0x82786b), [u, -0.102, -1.636], [0.999, 0.202, 4.584], 0.003)
    box(cement(0x968775), [u, -0.107, 0.717], [0.985, 0.232, 0.261], 0.01)
    box(cement(0x494036), [u, -0.229, -6.43], [1, 0.14, 14.571])
  }
  for (const x of [-8.72, 3.719, 9.994]) {
    rod(wood(0x624539), [x, 0, -2.284], [x, 6.216, -2.284], 0.085, 10)
    box(umber, [x, 5.888, -2.282], [0.097, 0.109, 1.106])
    for (const z of [-2.717, -1.856]) disk(iron, [x, 6.006, z], 0.073, 0.19, 9)
    pipe(
      steel(0x52514a),
      [
        [x, 3.63, -2.28],
        [x, 4.08, -2.016],
        [x, 4.18, -1.432],
        [x, 4.008, -1.227],
      ],
      0.035,
      12,
    )
    disk(moss, [x, 3.974, -1.226], 0.21, 0.112, 12, 0.024)
    ellipsoid(lamp(0xffc37c), [x, 3.92, -1.221], [0.148, 0.083, 0.148])
  }
  const poles = [-26, -8.72, 3.719, 9.994, 22]
  for (let i = 1; i < poles.length; i++)
    for (const j of [0, 1, 2]) {
      const a = poles[i - 1],
        b = poles[i],
        z = j === 1 ? -2.717 : -1.856,
        y = j === 2 ? 3.896 : 5.989
      pipe(
        black,
        [
          [a, y, z],
          [(a + b) / 2, y - random(0.481, 1.243), z + 0.12],
          [b, y, z],
        ],
        0.014,
        14,
        4,
      )
    }
  cycle(1.748, -1.423, 0.483)
  cycle(-5.638, -2.222, -0.554)
  cycle(-10.379, -1.55, 2.717)
  for (const x of [4.994, 5.437, -4.543, -2.957, -2.26, 9.752]) planter(x, 0, -1.493, random(1.46, 2.432))
  // The stall is set behind the small table, leaving its front open to the sun.
  frame([-1.109, 0, -1.622], zero, () => {
    for (const x of [-0.8, 0.095]) {
      rod(black, [x, 2.26, 0.26], [x, 1.952, 0.26], 0.007, 5)
      disk(umber, [x, 1.934, 0.26], 0.081, 0.041, 12, 0.009)
      ellipsoid(lamp(0xffc788), [x, 1.89, 0.26], [0.049, 0.064, 0.049], 9, 6)
    }
    for (const x of [-1.415, 1.415]) {
      box(board, [x, 1.175, 0], [0.077, 2.344, 0.088], 0.01)
      beam(board, [x, 1.765, 0], [x, 2.084, 0.846], 0.049, 0.051)
    }
    box(board, [0, 2.158, 0.49], [3.125, 0.085, 0.084], 0.008)
    for (let j = 0; j < 13; j++) {
      const x = (j - 6) * 0.246,
        c = j % 3 === 0 ? fabric(0xf2d199) : textile
      frame([x, 2.384, -0.126], [0.23, 0, 0], () => box(c, zero, [0.246, 0.035, 2.318]))
      sheet(c, 7, 1, (u, v) => [
        [x + (u - 0.5) * 0.246, 2.128 - v * (0.103 + 0.062 * sin(u * PI)), 1.005],
        [0, 0.1, 1],
      ])
    }
    box(wood(0x8e4a28), [-0.366, 0.423, -0.086], [1.653, 0.845, 0.683], 0.02)
    box(steel(0x999380), [-0.366, 0.86, -0.082], [1.826, 0.063, 0.752], 0.013)
    for (const x of [-1.154, -0.366, 0.422]) {
      box(umber, [x, 0.43, 0.26], [0.074, 0.794, 0.037], 0.007)
    }
    for (const y of [0.124, 0.236, 0.776]) box(board, [-0.366, y, 0.263], [1.573, 0.06, 0.044], 0.006)
    for (const x of [-0.491, -0.241]) {
      rod(pipeSteel, [x, 0.613, 0.263], [x, 0.613, 0.302], 0.031, 9, 0.004)
    }
    for (let j = 0; j < 4; j++) {
      const x = -0.996 + j * 0.415
      const count = j % 2 ? 2 : 4
      const top = 0.877 + count * 0.124
      disk(wood(0xdda456), [x, top, 0.036], 0.205, 0.041, 28, 0.008)
      pipe(
        board,
        [
          [x - 0.058, top, 0.036],
          [x - 0.038, top + 0.061, 0.036],
          [x + 0.038, top + 0.061, 0.036],
          [x + 0.058, top, 0.036],
        ],
        0.012,
        8,
        5,
      )
      for (let k = 0; k < count; k++) {
        disk(wood(0xc88a49), [x, 0.938 + k * 0.124, 0.036], 0.201, 0.127, 24, 0.007)
        disk(wood(0x8d5025), [x, 0.966 + k * 0.124, 0.036], 0.206, 0.016, 24)
      }
    }
    for (const x of [-1.246, 1.232]) {
      rod(black, [x, 1.839, 0.66], [x, 2.178, 0.66], 0.007, 5)
      ellipsoid(fabric(0xc14321), [x, 1.859, 0.66], [0.157, 0.207, 0.161])
      for (const y of [1.65, 2.061]) disk(umber, [x, y, 0.66], 0.07, 0.058, 10)
      rod(fabric(0xb9401e), [x, 1.49, 0.66], [x, 1.623, 0.66], 0.016, 6)
    }
  })
}
function tree() {
  const trunk = bark(0x66513a)
  pipe(
    trunk,
    [
      [0, -0.08, 0],
      [-0.08, 1.21, -0.012],
      [0.12, 2.213, 0.058],
      [-0.18, 3.656, -0.11],
    ],
    0.196,
    14,
    9,
  )
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    pipe(
      trunk,
      [
        [0.487 * cos(a), -0.052, 0.44 * sin(a)],
        [0.14 * cos(a), 0.149, 0.18 * sin(a)],
        [-0.03, 1.18, 0],
      ],
      0.102,
      7,
      7,
    )
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996,
      y = 1.5 + i * 0.147
    const mid = [1.292 * cos(a), y + 1.16, 0.856 * sin(a)]
    pipe(trunk, [[0.042, y, 0.01], [0.463 * cos(a), y + 0.703, 0.26 * sin(a)], mid], 0.084, 10, 8)
    for (let j = 0; j < 6; j++) {
      const theta = a + random(-1.17, 1.17),
        dist = random(0.6, 2.342)
      const end = [mid[0] + dist * cos(theta), mid[1] + random(0.408, 2.416), mid[2] + dist * sin(theta)]
      pipe(trunk, [mid, [(mid[0] + end[0]) * 0.5, mid[1] + 0.129, (mid[2] + end[2]) * 0.5], end], 0.032, 6, 5)
      // Each tuft is made from loosely grouped leaves at varying inclinations.
      for (let k = 0; k < 25; k++) {
        const v = random(-1, 1),
          w = random(0, tau),
          d = random(0.07, 0.96),
          r = Math.sqrt(1 - v * v) * d
        const base = [end[0] + r * sin(w), end[1] + v * d * 0.78, end[2] + r * cos(w)]
        const green = leaf(pick([0x968f36, 0x696625, 0x687328, 0x7e802c, 0x8c842a, 0x375025]))
        for (let l = 0; l < 6; l++) {
          const t = random(0, tau),
            h = random(-1.2, 1.23),
            size = random(0.099, 0.307)
          const dx = cos(t) * cos(h) * size,
            dy = sin(h) * size,
            dz = sin(t) * cos(h) * size
          const xx = -sin(t) * size * 0.338,
            zz = cos(t) * size * 0.338
          const c = tint(green, (v * d * 0.38 + 0.89) * random(0.76, 1.27))
          sheet(c, 1, 1, (u, o) => {
            const along = (u + o) * 0.5,
              side = u - o
            return [
              [base[0] + along * dx + side * xx, base[1] + along * dy, base[2] + along * dz + side * zz],
              [-sin(h) * cos(t), cos(h), -sin(h) * sin(t)],
            ]
          })
        }
      }
    }
  }
}
export const street = { houses: [houses, 0.86], road: [road, 0.51], tree: [tree, 0] }
