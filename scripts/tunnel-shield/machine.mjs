import {
  PI,
  cos,
  sin,
  tau,
  deg,
  random,
  tint,
  zero,
  pt,
  frame,
  box,
  ring,
  rod,
  pipe,
  sheet,
  bolt,
  steel,
  paint,
  cement,
  lamp,
  dirt,
  coal,
  nickel,
  bright,
  cream,
  ochre,
  orange,
  iron,
  black,
  brass,
  stone,
} from './solids.mjs'
import { shield, screwFrom, screwTo } from '../../src/components/experiences/worlds/tunnel-shield/model.ts'

const R = shield.diameter / 2,
  tail = -shield.length
const key = paint(0xd3832c),
  white = paint(0xe5e0ca)
const axis = (a, draw) => frame(zero, [a, 0, 0], draw)
function flange(x, radius, count, r, start = 0, end = tau) {
  for (let i = 0; i < count; i++) bolt(...pt(x, radius, start + ((end - start) * (i + 0.5)) / count), r)
}

function hub() {
  // At the centre a fishtail cutter breaks up the uncut core.
  ring(coal, -0.17, 0.54, 0.91, 0, 0.024, 72)
  ring(nickel, 0.087, 0.105, 0.775, 0.675, 0.012, 72)
  ring(orange, 0.145, 0.138, 0.666, 0.31, 0.013, 72)
  ring(iron, 0.218, 0.068, 0.54, 0.302, 0.01, 60)
  ring(coal, 0.244, 0.113, 0.312, 0.13, 0.017, 48)
  flange(0.254, 0.443, 16, 0.04)
  for (let k = 0; k < 3; k++)
    axis((k * tau) / 3, () => {
      box(iron, [0.331, 0.185, 0], [0.24, 0.397, 0.112], 0.012)
      box(bright, [0.458, 0.2, 0], [0.046, 0.366, 0.101], 0.01)
      for (let j = 0; j < 3; j++) box(steel(0x817567), [0.495, 0.08 + 0.115 * j, 0], [0.054, 0.087, 0.102], 0.012)
    })
  for (let j = 0; j < 6; j++)
    axis(((j + 0.5) * tau) / 6, () => {
      ring(steel(0xc0b7a2), -0.195, 0.2, 0.996, 0.903, 0.01, 10, -0.132, 0.132)
      for (const a of [-0.086, 0, 0.086]) bolt(...pt(-0.09, 0.952, a), 0.029)
    })
}

// One replaceable sector, instanced six times. Scrapers on the trailing edge,
// paired disc cutters on radial axles, hardfacing strips and perimeter tools.
function spoke() {
  const half = PI / 6
  ring(iron, -0.208, 0.477, R - 0.073, R - 0.33, 0.025, 22, -half + 0.002, half - 0.002)
  ring(nickel, -0.133, 0.29, R - 0.04, R - 0.123, 0.009, 22, -half + 0.004, half - 0.004)
  ring(orange, 0.038, 0.121, R - 0.13, R - 0.314, 0.015, 22, -half + 0.006, half - 0.006)
  ring(steel(0x918572), 0.119, 0.06, R - 0.156, R - 0.228, 0.007, 22, -half + 0.009, half - 0.009)
  ring(coal, 0.108, 0.04, 2.966, 2.911, 0.004, 22, -half + 0.01, half - 0.01)
  // Wide spoke and a shorter outer wing leave actual through openings.
  box(steel(0x51443b), [-0.222, 1.802, 0], [0.44, 2.364, 0.623], 0.035)
  box(orange, [-0.008, 1.82, 0], [0.205, 2.23, 0.535], 0.027)
  box(cream, [0.09, 1.93, -0.209], [0.061, 1.94, 0.076], 0.008)
  for (const sign of [-1, 1]) {
    box(iron, [-0.08, 1.85, sign * 0.318], [0.39, 2.17, 0.046], 0.01)
    frame([-0.146, 2.711, sign * 0.493], [sign * -0.69, 0, 0], () => {
      box(iron, zero, [0.435, 0.661, 0.274], 0.032)
      box(orange, [0.22, 0, 0], [0.075, 0.592, 0.226], 0.008)
    })
    frame([-0.19, 1.002, sign * 0.359], [sign * -0.76, 0, 0], () => box(iron, zero, [0.372, 0.554, 0.134], 0.025))
  }
  // Cutters roll tangentially. The hubs remain inside fabricated housings.
  for (let k = 0; k < 3; k++)
    frame([0.126, 1.196 + k * 0.621, 0.024], zero, () => {
      box(coal, [-0.025, 0, 0], [0.118, 0.397, 0.393], 0.023)
      for (const side of [-1, 1]) {
        box(iron, [0, side * 0.162, 0], [0.207, 0.078, 0.407], 0.017)
        for (const z of [-0.13, 0.13]) bolt(0.104, 0.162 * side, z, 0.031)
      }
    })
  for (let k = 0; k < 8; k++) {
    const y = 0.925 + k * 0.256
    frame([0.074, y, 0.337], [-0.14, 0.19, 0], () => {
      box(iron, zero, [0.242, 0.187, 0.147], 0.014)
      box(nickel, [0.141, 0, 0], [0.081, 0.18, 0.14], 0.012)
      box(bright, [0.186, 0, 0.029], [0.026, 0.175, 0.073], 0.005)
    })
    bolt(0.122, y, -0.202, 0.027)
  }
  for (let k = 0; k < 8; k++)
    axis(((k - 3.5) * tau) / 48, () => {
      box(steel(0x786a5c), [-0.115, R - 0.0476, 0], [0.243, 0.093, 0.168], 0.008)
      box(nickel, [0.086, R - 0.05892, 0], [0.188, 0.116, 0.15], 0.008)
      box(coal, [0.145, R - 0.228, 0], [0.079, 0.159, 0.236], 0.012)
      box(nickel, [0.217, R - 0.221, 0], [0.127, 0.138, 0.174], 0.015)
      box(bright, [0.281, R - 0.217, 0], [0.042, 0.082, 0.164], 0.008)
    })
  flange(0.103, 2.944, 9, 0.032, -half, half)
  // Alternating short ribs, injection ports and replaceable hardfacing strips.
  axis(half, () => {
    box(iron, [-0.148, 2.543, 0], [0.41, 0.801, 0.229], 0.023)
    box(cream, [0.059, 2.53, 0], [0.103, 0.769, 0.171], 0.008)
    for (let i = 0; i < 4; i++) {
      box(nickel, [0.144, 2.237 + i * 0.176, 0.072], [0.095, 0.145, 0.133], 0.012)
      bolt(0.112, 2.253 + i * 0.178, -0.043, 0.031)
    }
  })
  for (const y of [1.51, 2.13]) {
    frame([0.104, y, 0], zero, () => {
      ring(nickel, 0.037, 0.07, 0.102, 0.061, 0.006, 16)
      ring(coal, 0.026, 0.041, 0.065, 0, 0, 16)
    })
  }
}

// Each cutter revolves independently about the radial axle.
function roller() {
  frame(zero, [0, 0, PI / 2], () => {
    ring(iron, 0, 0.23, 0.126, 0, 0.01, 18)
    for (const dx of [-0.062, 0.062]) {
      ring(coal, dx, 0.081, 0.174, 0.121, 0.01, 22)
      ring(bright, dx, 0.06, 0.21, 0.17, 0.017, 28)
      for (let i = 0; i < 5; i++)
        axis((tau * i) / 5, () => {
          box(steel(0x786555), [dx, 0.209, 0], [0.025, 0.003, i === 0 ? 0.035 : 0.012], 0.001)
        })
    }
  })
}
const bottom = PI - 0.84,
  top = tau + 0.77
function shell() {
  // Break in the near skin so the two rows of thrust shoes and the chamber read in section.
  for (const [a, b, c] of [
    [tail, -5.957, cream],
    [-5.919, -3.682, white],
    [-3.65, -1.72, cream],
    [-1.674, -0.497, white],
  ]) {
    ring(c, (a + b) / 2, b - a, 3.216, 3.128, 0.018, 84, bottom, top)
    for (const edge of [a + 0.051, b - 0.051]) ring(iron, edge, 0.083, 3.223, 3.109, 0.007, 84, bottom, top)
    for (const angle of [bottom, top])
      axis(angle, () => {
        box(nickel, [(a + b) / 2, 3.168, 0], [b - a - 0.146, 0.075, 0.092], 0.012)
        box(tint(c, 0.84), [(a + b) / 2, 3.17, 0.052], [b - a - 0.15, 0.049, 0.022], 0.005)
      })
  }
  for (const [x, w, c] of [
    [-1.774, 0.111, orange],
    [-5.78, 0.113, iron],
    [-7.63, 0.19, orange],
    [-2.034, 0.054, orange],
  ]) {
    ring(c, x, w, 3.228, 3.197, 0.004, 72, bottom, top)
  }
  ring(coal, -0.561, 0.121, 3.234, 2.942, 0.018, 96)
  ring(nickel, -0.484, 0.052, 3.23, 2.964, 0.006, 96)
  // Soil occupies the whole chamber. Expose part of its curved, moist cut surface.
  ring(dirt(0x864f32), -1.073, 1.215, 3.104, 0, 0.034, 88)
  ring(iron, -1.702, 0.167, 3.227, 0, 0.033, 84)
  ring(cream, -1.792, 0.075, 3.111, 0, 0.02, 84)
  ring(steel(0x726459), -1.758, 0.197, 3.233, 3.035, 0.018, 84)
  // Cross ribs on the rear of the sealed bulkhead.
  for (let i = 0; i < 14; i++)
    axis((i * tau) / 14, () => {
      box(cream, [-1.95, 2.19, 0], [0.268, 1.54, 0.091], 0.018)
      box(iron, [-2.106, 2.18, 0], [0.054, 1.46, 0.166], 0.009)
    })
  ring(iron, -2.112, 0.603, 1.536, 0, 0.046, 64)
  ring(cream, -2.514, 0.237, 1.418, 0.534, 0.039, 64)
  ring(iron, -2.71, 0.294, 0.911, 0, 0.045, 64)
  ring(ochre, -2.36, 0.137, 1.567, 1.508, 0.012, 64)
  // Sliding joint and compressed wire brush seals at the tail.
  for (const x of [-5.95, -3.669]) ring(coal, x, 0.173, 3.156, 3.068, 0.011, 68, bottom, top)
  for (let j = 0; j < 3; j++) {
    const x = tail + 0.18 + j * 0.215
    ring(black, x, 0.18, 3.12, 3.095, 0, 60, bottom, top)
    for (let k = 0; k < 4; k++) ring(iron, x - 0.067 + k * 0.042, 0.018, 3.126, 3.092, 0, 50, bottom, top)
  }
  // Inspection and service lines run along the cut, just inside the rolled plates.
  for (const a of [bottom + 0.006, top - 0.004])
    axis(a, () => {
      for (let i = 0; i < 16; i++) {
        box(iron, [-7.88 + i * 0.397, 3.057, 0.006], [0.166, 0.125, 0.098], 0.009)
        rod(nickel, [-7.88 + i * 0.397, 3.046, 0.038], [-7.88 + i * 0.397, 3.046, 0.095], 0.034, 6)
      }
    })
}

function jack() {
  // Pair of cylinders and one shoe. Fitted to the annulus of the last lining ring.
  for (const offset of [-0.208, 0.208])
    frame([0, 2.89, offset], zero, () => {
      ring(iron, -3.936, 2.562, 0.157, 0, 0.015, 12)
      ring(cream, -3.966, 2.31, 0.164, 0, 0.01, 12)
      for (const x of [-5.174, -3.036, -4.873]) ring(iron, x, 0.089, 0.191, 0.144, 0.008, 12)
      ring(steel(0xe6e3d5), -5.98, 1.544, 0.107, 0, 0.008, 16)
      ring(brass, -5.218, 0.082, 0.144, 0.1, 0.008, 12)
      ring(coal, -6.606, 0.195, 0.148, 0, 0.018, 12)
      ring(iron, -6.73, 0.116, 0.16, 0, 0.014, 12)
      box(iron, [-4.029, 0.163, 0], [1.633, 0.046, 0.046], 0.006)
      pipe(
        coal,
        [
          [-4.962, -0.13, 0],
          [-4.895, -0.21, 0.009],
          [-3.1, -0.189, 0.009],
          [-2.764, -0.17, 0.034],
        ],
        0.024,
        9,
        6,
      )
    })
  box(iron, [-6.814, 2.89, 0], [0.1, 0.266, 0.797], 0.02)
  box(black, [-6.884, 2.89, 0], [0.04, 0.241, 0.76], 0.006)
}
function works() {
  for (let k = 0; k < 10; k++) {
    const a = (k * tau) / 10
    if (Math.abs(a - PI) < 0.48 || Math.abs(a - PI * 0.5) < 0.4) continue
    axis(a, () => {
      frame([0, 1.752, 0], zero, () => {
        ring(coal, -2.283, 0.533, 0.351, 0, 0.024, 22)
        ring(cream, -2.779, 0.633, 0.299, 0, 0.014, 20)
        ring(iron, -3.173, 0.17, 0.263, 0, 0.011, 16)
        ring(white, -3.504, 0.57, 0.229, 0, 0.017, 16)
        for (let i = 0; i < 6; i++) ring(iron, -3.68 + i * 0.072, 0.026, 0.25, 0.217, 0, 16)
        ring(coal, -3.844, 0.144, 0.194, 0, 0.02, 14)
        box(iron, [-3.301, 0.135, 0.136], [0.501, 0.262, 0.252], 0.016)
      })
    })
  }
  // Slewing bearing for the segment erector and the radial pick-up arm.
  const low = PI - 0.828,
    high = tau + 0.815
  ring(iron, -5.462, 0.297, 2.096, 1.734, 0.032, 44, low, high)
  ring(white, -5.654, 0.116, 2.053, 1.843, 0.013, 44, low, high)
  ring(brass, -5.409, 0.157, 2.135, 2.081, 0.014, 44, low, high)
  ring(nickel, -5.196, 0.236, 1.877, 1.743, 0.018, 44, low, high)
  for (let i = 0; i < 26; i++)
    axis(low + ((i + 0.5) * (high - low)) / 26, () => box(iron, [-5.463, 2.148, 0], [0.156, 0.087, 0.173], 0.011))
  axis(0.64, () => {
    box(iron, [-5.545, 1.96, 0], [0.779, 0.447, 0.839], 0.033)
    for (const side of [-1, 1]) {
      rod(cream, [-5.682, 1.203, 0.287 * side], [-5.682, 2.329, 0.287 * side], 0.111, 12, 0.015)
      rod(nickel, [-5.682, 2.315, 0.287 * side], [-5.682, 2.478, 0.287 * side], 0.086, 12)
    }
    box(key, [-5.673, 2.484, 0], [1.374, 0.169, 0.88], 0.042)
    for (const x of [-6.132, -5.135]) box(black, [x, 2.595, 0], [0.281, 0.056, 0.776], 0.015)
  })
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1,
      a = i * 0.091
    pipe(
      [iron, black, coal, brass][i % 4],
      [
        [-2.42, s * (1.78 + a), 1.235],
        [-3.332, s * (1.24 + a), 1.308],
        [-4.41, s * (1.036 + a), 1.046],
        [-5.236, s * (1.453 + a), 0.434],
      ],
      0.032,
      15,
      7,
    )
  }
  for (const [y, z] of [
    [0.79, -1.438],
    [-1.45, -0.907],
    [2.23, -0.55],
  ]) {
    box(iron, [-6.63, y, z], [5.78, 0.122, 0.28], 0.023)
    for (const x of [-4.34, -6.315, -8.96]) box(cream, [x, y, z], [0.241, 0.224, 0.39], 0.014)
  }
}

const length = Math.hypot(...screwFrom.map((p, i) => p - screwTo[i]))
const half = length / 2,
  turns = shield.flights,
  radius = shield.screwDiameter / 2
// The swept outer edge catches the working light.
function flight() {
  ring(steel(0xb7a282), 0, length, 0.112, 0, 0.006, 20)
  // The pitch term tilts the normal at the helix face.
  const pitch = length / (turns * tau)
  for (const side of [-1, 1]) {
    for (const [inner, outer, mat] of [
      [0.108, radius - 0.059, paint(0xffac31)],
      [radius - 0.059, radius, steel(0xf2ce8f)],
    ]) {
      sheet(mat, turns * 30, 1, (u, v) => {
        const a = u * turns * tau,
          r = inner + (outer - inner) * v
        return [pt(u * length - half + side * 0.032, r, a), [side * r, side * pitch * sin(a), -side * pitch * cos(a)]]
      })
    }
  }
  sheet(bright, turns * 30, 1, (u, v) => [
    pt(u * length - half + (v - 0.5) * 0.064, radius, u * turns * tau),
    pt(0, 1, u * turns * tau),
  ])
}
function conveyor() {
  const low = PI - 0.15,
    high = tau + 0.15
  // The forward half of the casing and spoil is sectioned to expose the flight.
  ring(iron, -0.12, length - 0.3, 0.474, 0.425, 0.009, 30, low, high)
  ring(dirt(0x613822), -0.054, length - 0.175, 0.417, 0, 0, 30, PI + 0.1, tau - 0.1)
  for (const y of [-0.455, 0.455]) {
    box(steel(0xeac993), [-0.13, y, 0.07], [length - 0.23, 0.051, 0.057], 0.004)
    box(ochre, [-0.13, y - 0.035 * Math.sign(y), 0.076], [length - 0.25, 0.044, 0.051], 0.004)
  }
  for (let i = 0; i < 5; i++) {
    const x = -half + 0.14 + (i * (length - 0.865)) / 4
    ring(cream, x, 0.122, 0.552, 0.414, 0.009, 24, low, high)
    ring(iron, x - 0.093, 0.064, 0.53, 0.431, 0.008, 24, low, high)
    for (const s of [-1, 1]) box(iron, [x, s * 0.483, 0.073], [0.14, 0.133, 0.079], 0.016)
  }
  ring(key, half - 0.545, 0.186, 0.547, 0.414, 0.011, 32)
  ring(iron, -half - 0.156, 0.341, 0.502, 0, 0.018, 32)
  ring(cream, -half - 0.508, 0.519, 0.352, 0, 0.033, 32)
  for (let j = 0; j < 5; j++) ring(iron, -half - 0.325 - j * 0.073, 0.031, 0.369, 0.31, 0.005, 28)
}

function lining(phase = 0) {
  // Lining joint positions stay in the reference frame of the lining, independent of the cutter.
  const key = phase - 10 * deg
  let a = key
  for (const angle of shield.segments) {
    const start = a + 0.002,
      end = a + angle * deg - 0.002
    for (const [lo, hi] of [
      [key, 0.865],
      [PI - 0.865, tau + key],
    ]) {
      const l = Math.max(lo, start),
        h = Math.min(hi, end)
      if (h <= l) continue
      const n = Math.max(4, Math.ceil((h - l) * 14))
      ring(
        tint(stone, random(0.89, 1.08)),
        -shield.width / 2,
        shield.width - 0.01,
        shield.liningOD / 2,
        shield.liningID / 2,
        0.016,
        n,
        l,
        h,
      )
      if (end <= hi)
        axis(end - 0.023, () => {
          for (const x of [-0.304, -0.886]) {
            box(cement(0x595757), [x, 2.749, 0], [0.147, 0.021, 0.103], 0.008)
            box(iron, [x, 2.739, 0], [0.07, 0.022, 0.052], 0.009)
          }
        })
    }
    a += angle * deg
  }
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) * tau) / 16
    if (a > 0.83 && a < PI - 0.83) continue
    axis(a, () => {
      for (const x of [-0.105, -1.095]) {
        box(cement(0x49443a), [x, 2.75, 0], [0.168, 0.02, 0.118], 0.009)
        box(nickel, [x, 2.733, 0], [0.062, 0.022, 0.062], 0.007)
      }
    })
  }
  for (let i = 0; i < 4; i++)
    axis(((i - 1) * tau) / 6 + PI, () => {
      rod(iron, [-0.6, 2.733, 0], [-0.6, 2.752, 0], 0.066, 10)
    })
}

function gantry() {
  // Transfer belt, rollers and grating on the first trailing gantry.
  for (const y of [0.431, 0.21]) box(black, [-14.75, y, 0.15], [11.362, 0.073, 0.786], 0.015)
  for (let j = 0; j < 17; j++) {
    const x = -9.25 - 0.687 * j
    rod(iron, [x, 0.32, -0.293], [x, 0.32, 0.628], 0.11, 10)
    rod(nickel, [x, 0.327, 0.625], [x, 0.327, 0.681], 0.047, 8)
  }
  for (const z of [-0.353, 0.591]) {
    box(iron, [-14.746, 0.295, z], [11.611, 0.181, 0.049], 0.007)
    box(cream, [-14.746, 0.592, z], [11.561, 0.22, 0.029], 0.007)
    for (let j = 0; j < 11; j++) box(iron, [-9.363 - j * 1.03, 0.419, z + 0.024], [0.069, 0.517, 0.083], 0.008)
  }
  for (const x of [-9.869, -9.152]) box(iron, [x, 0.869, 0.16], [0.091, 0.553, 0.918], 0.012)
  for (const z of [-0.327, 0.649]) box(white, [-9.525, 0.879, z], [0.746, 0.418, 0.061], 0.015)
  for (let i = 0; i < 3; i++) {
    const x = -10.362 - 3.396 * i
    for (const z of [-1.223, 1.024]) {
      box(iron, [x, -1.934, z], [3.35, 0.229, 0.32], 0.019)
      for (const d of [-1.256, 1.256]) {
        box(cream, [x + d, -0.227, z], [0.118, 3.357, 0.179], 0.014)
        rod(iron, [x + d, -2.156, z - 0.208], [x + d, -2.156, z + 0.19], 0.257, 15, 0.017)
        rod(nickel, [x + d, -2.156, z + 0.187], [x + d, -2.156, z + 0.254], 0.132, 12)
      }
      box(cream, [x, 1.414, z], [3.379, 0.177, 0.22], 0.014)
    }
    box(iron, [x, -1.767, 0], [3.313, 0.133, 2.625], 0.015)
    box(cream, [x, -1.047, -0.26], [2.249, 1.247, 1.609], 0.042)
    for (let j = 0; j < 9; j++) box(coal, [x - 0.498, -1.466 + 0.093 * j, 0.56], [0.786, 0.047, 0.064], 0.006)
    for (let j = 0; j < 3; j++) {
      box(iron, [x + 0.189 + 0.31 * j, -1.094, 0.562], [0.246, 0.714, 0.08], 0.011)
      pipe(
        black,
        [
          [x + 0.073 + 0.344 * j, -0.687, 0.571],
          [x + 0.044 + 0.351 * j, -0.333, 0.436],
          [x + 0.28 + 0.331 * j, -0.271, 0.321],
          [x + 0.433 + 0.33 * j, -0.51, 0.023],
        ],
        0.033,
        10,
        6,
      )
    }
    for (const y of [-0.623, -1.161]) rod(key, [x - 1.676, y, 1.212], [x + 1.676, y, 1.212], 0.028, 8)
    for (const u of [-1.491, 0, 1.491]) rod(key, [x + u, -1.715, 1.211], [x + u, -0.626, 1.211], 0.028, 8)
    // Ribbed ventilation duct at the crown.
    rod(cement(0x918880), [x - 1.725, 1.798, -0.351], [x + 1.725, 1.798, -0.351], 0.366, 24)
    frame([x, 1.798, -0.351], zero, () => {
      for (let k = 0; k < 8; k++) ring(iron, -1.52 + 0.4225 * k, 0.036, 0.39, 0.362, 0, 18)
    })
    box(iron, [x, 1.716, 1.172], [1.118, 0.132, 0.201], 0.033)
    box(lamp(0xffe7b8), [x, 1.642, 1.234], [1.004, 0.074, 0.145], 0.023)
  }
  for (const y of [-2.452, -2.324]) box(iron, [-13.92, y, 1.023], [11.313, 0.091, 0.138], 0.013)
  for (let i = 0; i < 4; i++)
    pipe(
      i === 2 ? brass : black,
      [
        [-18, 2.08 + i * 0.12, 0.629],
        [-10, 2 + i * 0.109, 0.73],
        [-8.216, 1.868 + i * 0.108, 0.79],
        [-7.56, 1.273 + i * 0.137, 0.432],
        [-6.1, 1.36 + i * 0.132, -0.224],
      ],
      0.045,
      21,
      8,
    )
}

function lamps() {
  for (const [x, y, z] of [
    [-7.64, 2.185, 1.294],
    [-4.488, 2.085, 1.472],
    [-2.042, 2.03, 1.999],
    [-2.236, -2.155, 1.942],
  ]) {
    const sign = Math.sign(y)
    frame([x, y, z], [0.36 * sign, 0, 0.024], () => {
      box(coal, [0, 0.064 * sign, 0], [0.79, 0.161, 0.219], 0.03)
      box(lamp(0xffebb7), [0, -0.032 * sign, 0.078], [0.648, 0.093, 0.162], 0.019)
      for (const b of [-0.315, 0.315]) box(iron, [b, 0.198 * sign, 0], [0.053, 0.152, 0.07], 0.009)
    })
  }
}

export const machine = {
  spoke: [spoke, 0.37],
  roller: [roller, 0.06],
  hub: [hub, 0.27],
  shell: [shell, 0.68],
  works: [works, 0.75],
  jack: [jack, 0.35],
  lining: [lining, 0.38],
  offsetLining: [() => lining(tau / 16), 0.38],
  gantry: [gantry, 0.78],
  flight: [flight, 0.19],
  screwCase: [conveyor, 0.3],
  lamps: [lamps, 0],
}

// Receiving shaft. The frangible plug, rubble and moving head are separate.
function reception() {
  const wall = cement(0x8e8981)
  // The back layer closes the crescent-shaped returns behind the panel joints.
  ring(cement(0x5b534b), -1.492, 0.207, 6.19, 3.183, 0.012, 96)
  ring(black, -1.038, 0.648, 3.594, 3.225, 0.019, 96)
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32 + 0.001,
      b = ((i + 1) * tau) / 32 - 0.001
    ring(tint(cement(0x716c64), random(0.72, 1.028)), -1.11, 1.03, 4.44, 3.87, 0.019, 4, a, b)
    const y = 4.35 * cos((a + b) / 2),
      z = 4.35 * sin((a + b) / 2)
    if (i % 2 === 0) bolt(-0.58, y, z, 0.066)
    ring(iron, -0.578, 0.316, 3.985, 3.521, 0.018, 4, a, b)
    ring(steel(0x44382e), -0.48, 0.2, 3.599, 3.306, 0.014, 4, a, b)
  }
  // A rectangular diaphragm wall surrounds the circular opening.
  for (let i = -9; i <= 9; i++) {
    const low = i * 1.46 - 0.729,
      high = i * 1.46 + 0.729
    const inner = Math.sqrt(Math.max(0, 3.825 ** 2 - Math.min(low * low, high * high)))
    for (const s of [-1, 1]) {
      const k = inner
      box(
        tint(cement(0x8e8b84), random(0.82, 1.12)),
        [-1.083, i * 1.46, s * (12 + k * 0.5)],
        [0.557, 1.452, 24 - k],
        0.026,
      )
    }
  }
  for (const z of [-3.86, 3.86]) {
    box(iron, [0.275, -2.065, z], [2.34, 0.135, 0.127], 0.013)
    box(iron, [1.38, -2.48, z], [0.107, 2.31, 0.102], 0.021)
    box(iron, [1.32, -1.372, z], [0.182, 0.469, 0.814], 0.046)
    box(lamp(0xffedd0), [1.43, -1.372, z], [0.053, 0.309, 0.702], 0.008)
    for (let i = -1; i <= 1; i++) box(iron, [1.461, -1.372 + 0.082 * i, z], [0.015, 0.012, 0.716], 0.005)
  }
  flange(-0.421, 3.76, 56, 0.074)
  ring(nickel, -0.396, 0.092, 4.018, 3.91, 0.017, 96)
  ring(coal, -0.364, 0.12, 3.561, 3.38, 0.012, 96)
  for (const z of [-6.615, 5.85]) {
    box(iron, [-0.268, 0, z], [0.314, 14, 0.476], 0.015)
    box(tint(iron, 1.23), [-0.091, 0, z], [0.127, 14, 0.614], 0.014)
    for (let i = 0; i < 6; i++) bolt(-0.029, -2 + i * 1.12, z, 0.086)
  }
  box(wall, [14, -4.227, 0], [30, 0.434, 46], 0.064)
  // Receiving cradle sits on the slab, under the shield.
  for (const s of [-1, 1]) {
    frame([2.916, -3.325, s * 1.36], [s * -0.439, 0, 0], () => {
      box(iron, zero, [7.14, 0.47, 0.524], 0.026)
      box(nickel, [0, 0.267, 0], [7.16, 0.076, 0.562], 0.012)
    })
    for (let i = 0; i < 7; i++) {
      const x = 0.12 + i * 0.917
      box(steel(0x554536), [x, -3.756, s * 1.43], [0.165, 0.516, 0.829], 0.018)
      box(iron, [x, -3.943, s * 1.428], [0.42, 0.117, 1.128], 0.009)
    }
  }
  for (const z of [-3.918, 3.918]) {
    box(iron, [3.992, -3.766, z], [9, 0.477, 0.608], 0.022)
    box(iron, [3.992, -3.48, z], [9, 0.127, 0.789], 0.014)
    for (let i = 0; i < 12; i++) {
      const x = 0.157 + i * 0.67
      box(iron, [x, -3.783, z], [0.091, 0.464, 0.735], 0.009)
      if (i % 2 === 0) rod(key, [x, -3.379, z], [x, -2.386, z], 0.031, 8)
    }
    for (const y of [-2.38, -2.897]) rod(key, [-0.08, y, z], [8.271, y, z], 0.031, 8)
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++)
      pipe(
        black,
        [
          [-0.266, 3.193 + k * 0.27, side * 8.37],
          [-0.123, -0.883, side * (4.82 + k * 0.24)],
          [0.392, -3.522, side * 5.17],
        ],
        0.065,
        22,
        8,
      )
  }
}
machine.pit = [reception, 0.63]
