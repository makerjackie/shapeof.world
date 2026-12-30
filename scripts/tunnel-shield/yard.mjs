import * as T from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  PI,
  cos,
  sin,
  tau,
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
  mesh,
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
  iron,
  black,
  brass,
  stone,
} from './solids.mjs'
import { shield } from '../../src/components/experiences/worlds/tunnel-shield/model.ts'
import { bounds, centerAngle } from '../../src/components/experiences/worlds/tunnel-shield/drive.ts'

// The wet load is continuous below the exposed crust. Break that crust
// into scales and splinters of clay, with coarser pieces buried at random.
function muck() {
  const ridge = (x, z) =>
    0.052 * sin(8 * x + z * 6) * cos(12 * z - 2 * x) + 0.038 * cos(x * 17 - 6 * z) + 0.034 * sin(34 * z + 21 * x)
  const top = (x, z) => -0.818 - 0.106 * x * x - 0.192 * z * z - 0.157 * z + ridge(x, z)
  const load = new T.PlaneGeometry(1, 1, 84, 41)
  const p = load.getAttribute('position')
  const colors = []
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2,
      v = p.getY(i) * 2
    const edge = Math.abs(u) === 1 || Math.abs(v) === 1
    const x = 1.609 * u + (edge ? 0 : random(-0.011, 0.011))
    const z = -0.709 * v + (edge ? 0 : random(-0.011, 0.011))
    const y = edge ? -1.317 : top(x, z) + random(-0.042, 0.035)
    p.setXYZ(i, x, y, z)
    colors.push(tint(dirt(0x77533e), random(0.75, 1.16) + 0.71 * ridge(x, z)))
  }
  load.computeVertexNormals()
  mesh(colors, load)
  const spall = mergeVertices(new T.IcosahedronGeometry(1, 0).deleteAttribute('uv').deleteAttribute('normal'))
  const clump = mergeVertices(new T.IcosahedronGeometry(1, 1).deleteAttribute('uv').deleteAttribute('normal'))
  for (let i = 0; i < 767; i++) {
    const r = 0.0093 + 0.147 * random() ** 3.71
    const x = random(-1, 1) * (1.581 - r * 1.481),
      z = random(-1, 1) * (0.697 - 1.27 * r)
    const y = top(x, z) + 0.026 - 0.156 * r
    const piece = (r < 0.086 ? spall : clump).clone()
    const pos = piece.attributes.position
    const a = random(-0.62, 0.76),
      b = random(0.18, 1.16)
    for (let k = 0; k < pos.count; k++) {
      const u = pos.getX(k),
        v = pos.getY(k),
        w = pos.getZ(k)
      const h = random(0.643, 1.239) + 0.122 * sin(w * 11 - v * 7 + a * 4)
      pos.setXYZ(k, (u * h + a * v * 0.46) * 1.15, Math.min(0.72, v * h) * b + 0.19 * w * a, w * h * 0.819 + 0.18 * u)
    }
    piece.scale(r * random(0.843, 1.319), r, r)
    piece.computeVertexNormals()
    const mineral = random()
    const color = mineral < 0.063 ? 0x8f7a65 : mineral < 0.34 ? 0x5a4233 : 0x81563d
    frame([x, y, z], [random(-0.58, 0.59), random(-PI, PI), random(-0.64, 0.63)], () => {
      mesh(tint(dirt(color), random(0.697, 1.187)), piece)
    })
  }
}

// A narrow gauge muck skip under the discharge end of the trailing conveyor.
function wagon() {
  // A cantilever and return drum carry the last length over the open skip.
  for (const z of [-0.335, 0.57]) {
    rod(iron, [1.756, 0.238, z], [3.91, -1.626, z], 0.054, 8)
    box(brass, [1.826, 0.293, z], [0.362, 0.293, 0.111], 0.018)
  }
  rod(nickel, [1.812, 0.31, -0.48], [1.812, 0.31, 0.682], 0.138, 16)
  for (const z of [-0.555, 0.729]) rod(iron, [1.814, 0.31, z - 0.081], [1.814, 0.31, z + 0.068], 0.052, 8)
  const bed = paint(0xb87836)
  for (const s of [-1, 1]) {
    for (const x of [-1.14, 1.14]) {
      frame([x, -2.045, s * 0.627], [0, PI / 2, 0], () => {
        ring(iron, 0, 0.166, 0.271, 0, 0.019, 23)
        ring(nickel, -s * 0.08, 0.028, 0.294, 0.184, 0.004, 23)
        ring(coal, 0, 0.275, 0.098, 0, 0.013, 13)
        bolt(0.139, 0, 0, 0.074)
      })
      box(iron, [x, -1.838, s * 0.746], [0.552, 0.234, 0.137], 0.029)
      rod(nickel, [x, -2.045, -0.7], [x, -2.045, 0.7], 0.077, 10)
    }
    for (const h of [-2.394, -2.326]) box(steel(0x8f8876), [-0.32, h, s * 0.612], [7.72, 0.092, 0.109], 0.006)
    box(iron, [0, -1.677, s * 0.643], [3.69, 0.192, 0.219], 0.017)
    frame([0, -1.114, s * 0.762], [s * 0.122, 0, 0], () => {
      const front = s > 0
      const h = front ? 0.515 : 1.285
      const top = front ? -0.073 : 0.649
      box(bed, [0, top - h / 2, 0], [3.51, h, 0.089], 0.017)
      box(nickel, [0, top, 0], [3.61, 0.086, 0.121], 0.012)
      for (let j = 0; j <= 6; j++) {
        const x = (j - 3) * 0.559
        box(steel(0x755139), [x, top - h / 2, s * 0.063], [0.081, h, 0.081], 0.008)
        for (const y of [top - 0.087, top - h + 0.091]) rod(nickel, [x, y, s * 0.09], [x, y, s * 0.12], 0.025, 7)
      }
    })
    frame([s * 1.704, -1.045, 0], [0, 0, -s * 0.156], () => {
      box(bed, zero, [0.09, 1.17, 1.546], 0.014)
      box(steel(0xc1b59c), [0, 0.591, 0], [0.118, 0.084, 1.682], 0.009)
    })
  }
  box(iron, [0, -1.53, 0], [3.33, 0.114, 1.47], 0.014)
  box(dirt(0x543c2a), [0, -1.416, 0], [3.196, 0.278, 1.37], 0.058)
  muck()
  // The near post is outside the cut.
  const far = -1.058
  rod(iron, [1.185, -2.25, far], [1.185, 1.68, far], 0.082, 8)
  box(cream, [1.14, 1.667, far], [1.819, 0.17, 0.211], 0.018)
  box(lamp(0xffdeb2), [1.04, 1.568, far], [1.621, 0.045, 0.11], 0.01)
  box(iron, [1.185, 1.687, 0], [0.145, 0.151, 2.55], 0.011)
}

// A lining segment in its own radial frame. The two joints adjacent to the
// crown change azimuth along the drive so the narrow end of the key goes in first.
function segment(index) {
  const mid = centerAngle(index),
    beam = shield.width / 2 - 0.003
  const a = shield.liningID / 2,
    b = shield.liningOD / 2
  const n = index === 0 ? 13 : 39
  const grey = cement(0xc3bcb0)
  const at = (x, u) => {
    const { start, end } = bounds(index, x)
    return start - mid + 0.00135 + (end - start - 0.0027) * u
  }
  const section = [
    [-beam + 0.022, b],
    [beam - 0.024, b],
    [beam, b - 0.023],
    [beam, b - 0.067],
    [beam - 0.015, b - 0.079],
    [beam - 0.015, b - 0.106],
    [beam, b - 0.118],
    [beam, a + 0.019],
    [beam - 0.02, a],
    [-beam + 0.02, a],
    [-beam, a + 0.02],
    [-beam, b - 0.071],
    [-beam, b - 0.023],
    [-beam + 0.022, b],
  ]
  for (let k = 1; k < section.length; k++) {
    const [x, r] = section[k - 1],
      [x2, r2] = section[k]
    const color = k >= 4 && k <= 6 ? coal : k === 7 ? grey : tint(grey, k === 9 ? 0.963 : 0.896)
    sheet(color, n, Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x), Math.abs(r2 - r)) * 4)), (u, v) => {
      const axial = x + v * (x2 - x),
        theta = at(axial, u)
      return [pt(axial, r + (r2 - r) * v, theta), pt(r - r2, x2 - x, theta)]
    })
  }
  for (const end of [0, 1]) {
    const sign = 2 * end - 1
    sheet(tint(grey, 0.783), 8, 4, (u, v) => {
      const x = (2 * u - 1) * beam,
        theta = at(x, end)
      return [pt(x, a + 0.012 + v * (b - a - 0.027), theta), [0, -sin(theta) * sign, cos(theta) * sign]]
    })
    sheet(black, 13, 1, (u, v) => {
      const x = (2 * u - 1) * beam,
        theta = at(x, end) + sign * 0.00081
      return [pt(x, b - 0.101 + v * 0.029, theta), [0, -sin(theta) * sign, cos(theta) * sign]]
    })
    for (const x of [-0.29, 0.29])
      frame(zero, [at(x, end) - sign * 0.045, 0, 0], () => {
        box(0x49443f, [x, a - 0.001, 0], [0.174, 0.017, 0.169], 0.008)
        box(0x242323, [x, a - 0.009, 0], [0.141, 0.014, 0.142], 0.006)
        rod(nickel, [x, a - 0.027, -0.04], [x, a - 0.027, 0.056], 0.024, 8)
        rod(iron, [x, a - 0.027, -0.037], [x, a - 0.027, 0.009], 0.042, 6)
      })
  }
  // Circumferential bolt holes with a cast recess, sleeve and dark bore.
  const count = index === 0 ? 1 : 3
  for (let i = 0; i < count; i++) {
    const theta = at(beam, (i + 0.5) / count)
    frame(zero, [theta, 0, 0], () => {
      const y = a + 0.149
      frame([0, y, 0], zero, () => {
        ring(0x514e46, beam + 0.002, 0.003, 0.064, 0, 0, 16)
        ring(cement(0x817c70), beam + 0.004, 0.005, 0.061, 0.042, 0.0015, 18)
        ring(0x2c2825, beam + 0.006, 0.003, 0.042, 0, 0, 19)
        ring(iron, beam + 0.009, 0.004, 0.031, 0.022, 0.001, 17)
      })
      for (const s of [-1, 1]) {
        box(cement(0x595550), [s * 0.456, a, 0], [0.184, 0.022, 0.153], 0.008)
        box(0x222221, [s * 0.456, a - 0.012, 0], [0.153, 0.017, 0.126], 0.006)
        rod(iron, [s * 0.391, a - 0.02, 0], [s * 0.527, a - 0.02, 0], 0.032, 9)
        frame([0, a - 0.023, 0], zero, () => ring(nickel, s * 0.457, 0.044, 0.046, 0, 0.004, 6))
      }
    })
  }
  frame([0, a, 0], [0, 0, PI / 2], () => {
    ring(0x454440, -0.002, 0.017, 0.075, 0, 0.003, 22)
    ring(iron, -0.007, 0.014, 0.072, 0.048, 0.004, 24)
    ring(nickel, -0.014, 0.014, 0.032, 0.017, 0.004, 12)
  })
}

// The rotary bearing and the hydraulic gripper are separated at their real pivots.
function turntable() {
  ring(coal, 0, 0.21, 0.689, 0.437, 0.026, 58)
  ring(iron, 0.112, 0.154, 0.628, 0.453, 0.016, 58)
  ring(ochre, 0.193, 0.04, 0.565, 0.531, 0.007, 58)
  ring(nickel, 0.094, 0.076, 0.721, 0.685, 0.004, 58)
  for (let k = 0; k < 20; k++) {
    bolt(...pt(0.19, 0.494, (tau * k) / 20), 0.026)
    frame(zero, [(tau * k) / 20, 0, 0], () => box(iron, [-0.031, 0.697, 0], [0.181, 0.078, 0.101], 0.008))
  }
  for (const s of [-1, 1]) {
    frame(zero, [s * PI * 0.44, 0, 0], () => {
      box(coal, [-0.24, 1.496, 0], [0.225, 2.205, 0.462], 0.033)
      for (const sign of [-1, 1]) box(cream, [-0.092, 1.559, sign * 0.156], [0.163, 2.155, 0.12], 0.013)
      for (let i = 0; i < 4; i++) box(iron, [-0.047, 0.86 + 0.39 * i, 0], [0.097, 0.147, 0.265], 0.012)
      box(ochre, [-0.174, 2.502, 0], [0.47, 0.176, 0.714], 0.03)
    })
  }
}
function boom() {
  for (const s of [-1, 1]) {
    const z = s * 0.196
    rod(cream, [0, 0.495, z], [0, 1.46, z], 0.143, 16, 0.015)
    for (const y of [0.625, 0.786, 1.382]) rod(iron, [0, y, z], [0, y + 0.075, z], 0.156, 16, 0.008)
    rod(brass, [0, 1.444, z], [0, 1.491, z], 0.114, 16, 0.008)
    for (const x of [0.084, 0.159])
      pipe(
        coal,
        [
          [x, 0.417, z],
          [x + 0.061, 0.652, z + s * 0.108],
          [x + 0.052, 1.201, z + s * 0.128],
          [x - 0.062, 1.277, z + s * 0.096],
        ],
        0.023,
        9,
        7,
      )
  }
  box(ochre, [0, 0.59, 0], [0.396, 0.329, 0.974], 0.037)
  for (const z of [-0.33, 0, 0.33]) bolt(0.205, 0.594, z, 0.054)
}
function grip() {
  for (const s of [-1, 1]) {
    rod(bright, [0, -1.48, s * 0.196], [0, -0.17, s * 0.196], 0.081, 16, 0.01)
    rod(iron, [0, -0.332, s * 0.196], [0, -0.241, s * 0.196], 0.112, 14, 0.012)
    box(black, [0.352 * s, -0.024, 0], [0.224, 0.069, 0.623], 0.019)
    box(iron, [0.352 * s, -0.076, 0], [0.326, 0.094, 0.701], 0.023)
  }
  box(ochre, [0, -0.155, 0], [1.109, 0.178, 0.83], 0.039)
  for (const z of [-0.297, -0.1, 0.1, 0.297]) bolt(0.561, -0.144, z, 0.031)
  rod(iron, [-0.561, -0.212, 0], [0.56, -0.212, 0], 0.106, 14, 0.008)
}
function outer() {
  ring(dirt(0x684a36), -0.435, 1.98, 29.6, 3.519, 0.031, 164)
  ring(coal, -0.607, 0.031, 3.527, 3.014, 0, 112)
}
function tail() {
  // Rolled lip of the tail under which the new ring is assembled.
  ring(steel(0x6a6258), 0.409, 0.935, 3.497, 3.246, 0.024, 112)
  ring(nickel, 0.854, 0.137, 3.53, 3.463, 0.012, 112)
  for (let i = 0; i < 48; i++)
    frame(zero, [(tau * i) / 48, 0, 0], () => {
      bolt(0.876, 3.352, 0, 0.039)
      if (i % 3 === 0) box(cream, [0.292, 3.633, 0], [0.558, 0.36, 0.083], 0.019)
      if (i % 6 === 0) {
        box(iron, [0.929, 3.723, 0], [0.209, 0.283, 0.76], 0.023)
        box(lamp(0xffe3a9), [1.055, 3.718, 0], [0.075, 0.103, 0.641], 0.01)
      }
    })
}
// Interior shell of one previously completed ring, cheap enough to repeat into the distance.
function tunnel() {
  let start = (-10 * PI) / 180
  for (const size of shield.segments) {
    const last = start + (size * PI) / 180,
      n = Math.ceil(size * 0.417)
    ring(tint(stone, random(0.916, 1.093)), -0.6, 1.189, 3.1, 2.75, 0.016, n, start + 0.0025, last - 0.0025)
    for (const side of [-1, 1]) {
      const a = side < 0 ? start + 0.041 : last - 0.041
      frame(zero, [a, 0, 0], () => {
        for (const x of [-0.286, -0.915]) {
          box(0x4b4841, [x, 2.749, 0], [0.166, 0.023, 0.137], 0.01)
          box(iron, [x, 2.731, 0], [0.062, 0.033, 0.066], 0.01)
        }
      })
    }
    start = last
  }
  for (let i = 0; i < 16; i++) {
    frame(zero, [((i + 0.5) * tau) / 16, 0, 0], () => {
      box(0x605a53, [-0.133, 2.743, 0], [0.147, 0.023, 0.151], 0.007)
      box(coal, [-0.132, 2.725, 0], [0.072, 0.023, 0.051], 0.007)
    })
  }
}
export const yard = {
  wagon: [wagon, 0.376],
  standard: [() => segment(3), 0.21],
  right: [() => segment(1), 0.21],
  left: [() => segment(5), 0.21],
  key: [() => segment(0), 0.21],
  grip: [grip, 0.188],
  boom: [boom, 0.211],
  turntable: [turntable, 0.244],
  tail: [tail, 0.312],
  outer: [outer, 0.47],
  tunnel: [tunnel, 0.326, 12],
}
