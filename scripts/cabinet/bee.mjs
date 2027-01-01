import * as T from 'three'
import { Work, tau, pipe } from './stock.mjs'
import { grid, egg, random } from './form.mjs'

function wing(parts, s, front) {
  const name = (front ? 'fore' : 'hind') + (s < 0 ? 'L' : 'R')
  const film = (parts[name + 'Film'] = new Work(2900))
  const ribs = (parts[name] = new Work(2900))
  const r = front ? 9.06 : 6.217
  const start = front ? 1.77 : 1.121
  const at = (t, f) => {
    const sweep = front ? -0.487 : -0.86
    const w = (0.012 + Math.sin(t * Math.PI) ** 0.466) * (0.53 + 0.58 * t) * (front ? 3.012 : 2.149)
    const y = (0.408 - f) * w + 0.168 * Math.sin(t * 4.471)
    const u = t * r
    const x = 1.324 + u * Math.cos(sweep) - y * Math.sin(sweep)
    const h = start + u * Math.sin(sweep) + y * Math.cos(sweep)
    const z =
      (front ? 1.098 : 0.809) + u * 0.088 + 0.21 * Math.sin(t * 3.9) - 0.141 * f + 0.053 * Math.cos(f * 3.13 * t)
    return [x * s, h, z]
  }
  film.add(grid(32, 9, at, false, s > 0), 713)
  const vein = (lines, width, segments) =>
    ribs.add(
      pipe(
        lines.map(([a, b]) => at(a, b)),
        width,
        segments ?? Math.max(4, lines.length * 2),
        5,
      ),
      714,
    )
  const rim = Array.from({ length: 31 }, (_, i) => i / 30)
  vein(
    rim.map((t) => [t, 0]),
    0.029,
    34,
  )
  vein(
    rim.map((t) => [t, 1]),
    0.012,
    34,
  )
  vein(
    [
      [0.01, 0.12],
      [0.32, 0.11],
      [0.506, 0.067],
      [0.645, 0.032],
      [0.756, 0.089],
      [0.923, 0.145],
      [0.982, 0.18],
    ],
    0.026,
    22,
  )
  vein(
    [
      [0.01, 0.278],
      [0.255, 0.262],
      [0.41, 0.32],
      [0.52, 0.341],
      [0.674, 0.402],
      [0.76, 0.421],
      [0.922, 0.552],
      [0.989, 0.69],
    ],
    0.018,
    24,
  )
  if (front) {
    vein(
      [
        [0.02, 0.581],
        [0.186, 0.558],
        [0.43, 0.677],
        [0.524, 0.67],
        [0.667, 0.663],
        [0.789, 0.784],
        [0.946, 0.771],
      ],
      0.022,
      19,
    )
    vein(
      [
        [0.055, 0.722],
        [0.214, 0.882],
        [0.428, 0.869],
        [0.559, 0.844],
        [0.702, 0.944],
      ],
      0.013,
      15,
    )
    vein(
      [
        [0.239, 0.272],
        [0.178, 0.413],
        [0.186, 0.558],
        [0.208, 0.856],
      ],
      0.023,
    )
    vein(
      [
        [0.516, 0.074],
        [0.462, 0.15],
        [0.41, 0.32],
        [0.373, 0.511],
        [0.357, 0.623],
      ],
      0.019,
    )
    vein(
      [
        [0.537, 0.338],
        [0.533, 0.261],
        [0.573, 0.163],
        [0.663, 0.176],
        [0.755, 0.14],
        [0.812, 0.104],
      ],
      0.017,
    )
    vein(
      [
        [0.647, 0.174],
        [0.611, 0.303],
        [0.619, 0.384],
      ],
      0.016,
    )
    vein(
      [
        [0.746, 0.144],
        [0.692, 0.286],
        [0.707, 0.405],
      ],
      0.015,
    )
    vein(
      [
        [0.522, 0.673],
        [0.542, 0.501],
        [0.612, 0.372],
      ],
      0.016,
    )
    vein(
      [
        [0.687, 0.681],
        [0.712, 0.614],
        [0.758, 0.548],
        [0.754, 0.425],
      ],
      0.016,
    )
    vein(
      [
        [0.381, 0.769],
        [0.428, 0.671],
        [0.465, 0.86],
        [0.414, 0.99],
      ],
      0.014,
    )
    vein(
      [
        [0.678, 0.672],
        [0.551, 0.844],
      ],
      0.014,
    )
    vein(
      [
        [0.559, 0.05],
        [0.622, 0.07],
        [0.665, 0.046],
      ],
      0.074,
    )
  } else {
    vein(
      [
        [0.025, 0.41],
        [0.19, 0.61],
        [0.387, 0.56],
        [0.691, 0.676],
        [0.919, 0.817],
      ],
      0.013,
    )
    vein(
      [
        [0.191, 0.611],
        [0.377, 0.811],
        [0.658, 0.95],
      ],
      0.011,
    )
    vein(
      [
        [0.274, 0.261],
        [0.386, 0.56],
        [0.416, 0.842],
      ],
      0.014,
    )
    vein(
      [
        [0.648, 0.038],
        [0.58, 0.211],
        [0.612, 0.37],
        [0.58, 0.637],
      ],
      0.012,
    )
    for (let j = 0; j < 12; j++) {
      const t = 0.37 + 0.016 * j
      vein(
        [
          [t, 0.04],
          [t, -0.02],
          [t + 0.008, -0.031],
          [t + 0.01, 0.001],
        ],
        0.008,
        4,
      )
    }
  }
}

export function bee() {
  const cuticle = new Work(3090),
    fuzz = new Work(3090),
    parts = { cuticle, fuzz }
  const rnd = random(73)
  function limb(a, b, r, kind = 708, r2 = r * 0.917) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b)
    const dir = to.clone().sub(from),
      length = dir.length()
    const centre = from.addScaledVector(dir, 0.5)
    const g = grid(
      10,
      6,
      (t, f) => {
        const phi = t * tau,
          radius = (r + f * (r2 - r)) * (0.629 + 0.418 * Math.sin(Math.PI * f))
        return [Math.sin(phi) * radius, (f - 0.5) * length, Math.cos(phi) * radius]
      },
      true,
    )
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()))
    cuticle.add(g, kind, ...centre.toArray())
  }
  // Tapered, bent setae. Hairs at the silhouette are separate triangles,
  // not noise pasted on the thorax.
  function hair(x, y, z, nx, ny, nz, len, warm = true) {
    const id = warm ? 711 : 712
    const a = tau * rnd()
    const width = 0.007 + rnd() * 0.014
    const point = (x, y, z, t) => fuzz.point(x, y, z, nx, ny, nz, id, t)
    const r = Math.cos(a) * width,
      d = Math.sin(a) * width
    const p = point(x - r, y - d * 0.59, z - d, 0),
      q = point(x + r, y + d * 0.59, z + d, 0)
    const u = point(x + len * (nx + 0.33 * Math.sin(a)), y + len * (ny - 0.47), z + len * (nz + 0.251 * Math.cos(a)), 1)
    fuzz.index.push(p, q, u)
  }
  const sides = [-1, 1]
  cuticle.add(egg(1.548, 1.52, 1.267, 36, 25).rotateX(-0.197), 706, 0, 4.945, -0.205)
  cuticle.add(egg(2.139, 2.226, 1.821, 42, 33), 707, 0, 1.467, -0.122)
  cuticle.add(egg(1.569, 0.78, 1.346, 27, 16), 708, 0, -0.378, -0.062)
  for (let j = 0; j < 3; j++)
    cuticle.add(egg(0.148, 0.131, 0.139, 11, 7), 709, (j - 1) * 0.367, j === 1 ? 5.249 : 4.941, 1.02)
  for (const s of sides) {
    cuticle.add(
      egg(0.613, 1.238, 1.035, 22, 18)
        .rotateZ(-0.151 * s)
        .rotateX(-0.232),
      709,
      s * 1.301,
      5.128,
      -0.049,
    )
    cuticle.add(egg(0.329, 0.47, 0.248, 16, 10).rotateZ(0.568 * s), 708, 0.354 * s, 6.343, -0.754)
    cuticle.add(egg(0.477, 0.61, 0.437, 18, 10), 708, s * 1.499, 1.64, 0.964)
    cuticle.add(egg(0.346, 0.46, 0.312, 21, 9), 708, s * 1.196, -0.251, 1.196)
    const scape = [
      [0.341 * s, 5.623, 0.643],
      [1.22 * s, 7.018, 1.035],
      [1.621 * s, 7.181, 1.045],
    ]
    cuticle.add(pipe(scape, 0.084, 8, 7), 708)
    for (let j = 0; j < 10; j++) {
      const a = (t) => [
        s * (1.582 + 0.159 * t),
        7.185 + 0.022 * t - 0.01 * t * t,
        1.031 - 0.021 * t - 0.113 * Math.sin(t * 0.466),
      ]
      limb(a(j), a(j + 1), 0.094 - 0.0017 * j, 708)
    }
    for (const [j, leg] of [
      [
        [0.76, 2.77, -0.921],
        [2.172, 3.261, -0.577],
        [2.763, 4.116, -0.381],
        [2.571, 5.263, -0.816],
        [2.724, 5.658, -1.123],
        [2.817, 5.995, -1.462],
      ],
      [
        [0.832, 1.46, -1.145],
        [2.274, 1.157, -0.344],
        [3.723, 1.357, -0.627],
        [5.233, 0.573, -0.421],
        [5.663, 0.069, -0.182],
        [5.601, -0.31, -0.182],
      ],
      [
        [0.783, 0.111, -1.121],
        [1.867, -1.184, -0.821],
        [3.324, -2.283, -0.411],
        [3.993, -4.486, -0.379],
        [3.724, -5.83, -0.712],
        [3.472, -6.11, -1.01],
      ],
    ].entries()) {
      const a = leg.map(([x, y, z], i) => [x * s, y + (s < 0 ? 0.147 * i * (j === 2 ? -1 : 1) : 0), z])
      for (let k = 0; k < a.length - 1; k++) {
        const r = [0.217, 0.19, 0.182, 0.12, 0.072][k] * (j === 2 ? 1.38 : 1)
        limb(a[k], a[k + 1], r, k === 2 ? 710 : 708, k === 2 ? r * 1.326 : r * 0.711)
        cuticle.add(egg(r * 0.782, r * 0.814, r * 0.733, 9, 6), 708, ...a[k])
      }
      const [x, y, z] = a.at(-1)
      for (const side of sides)
        cuticle.add(
          pipe(
            [
              [x, y, z],
              [x + 0.081 * side, y - 0.071, z - 0.21],
              [x + 0.117 * side, y + 0.124, z - 0.243],
            ],
            0.024,
            4,
            4,
          ),
          708,
        )
    }
    cuticle.add(egg(0.407, 0.827, 0.348, 21, 15).rotateZ(0.348 * s), 715, 3.685 * s, s < 0 ? -4.13 : -3.775, -0.222)
    for (let i = 0; i < 246; i++) {
      const a = tau * rnd(),
        b = tau * rnd()
      hair(
        3.686 * s + 0.43 * Math.cos(a),
        (s < 0 ? -4.13 : -3.775) + 0.69 * Math.sin(a),
        -0.172 + 0.34 * Math.sin(b),
        Math.cos(a),
        Math.sin(a),
        Math.sin(b),
        0.102 * rnd(),
        true,
      )
    }
    wing(parts, s, true)
    wing(parts, s, false)
  }
  for (let i = 0; i < 3210; i++) {
    const v = rnd() * 2 - 1,
      a = tau * rnd(),
      r = Math.sqrt(1 - v * v)
    const x = r * Math.sin(a),
      y = v,
      z = r * Math.cos(a)
    if (z < -0.546 && rnd() < 0.623) continue
    const neck = i > 2642
    if (neck && Math.abs(x) > 0.5) continue
    const f = neck ? 0.165 : 0.162 + 0.245 * rnd()
    const dark = 0.46 * rnd() + 0.56 * z + 0.219 * y > 0.681
    hair(
      x * (neck ? 1.578 : 2.11),
      (neck ? 4.951 : 1.466) + y * (neck ? 1.511 : 2.221),
      (neck ? -0.194 : -0.122) + z * (neck ? 1.25 : 1.831),
      x,
      y,
      z,
      f,
      !dark,
    )
  }
  // Overlapping tergites taper to the end of the abdomen.
  const cuts = [-0.492, -1.58, -2.734, -3.876, -4.962, -5.979, -6.945]
  const girth = (y) => 0.147 + 2.019 * Math.max(0, 1 - ((y + 3.015) / 3.981) ** 2) ** 0.863
  for (let j = 0; j < 6; j++) {
    const at = (t, f) => {
      const y = cuts[j] - 0.02 + f * (cuts[j + 1] - cuts[j] - 0.081)
      const a = tau * t,
        r = girth(y) * (0.934 + 0.086 * Math.sin((f * 0.745 + 0.056) * Math.PI))
      return [r * Math.sin(a), y, r * 0.821 * Math.cos(a) + 0.159 - 0.039 * (y + 3.15) ** 2]
    }
    const shell = grid(38, 9, at, true, true)
    cuticle.add(shell, 700 + j)
    for (let i = 0; i < 407; i++) {
      const u = rnd(),
        f = i % 3 ? rnd() : 0.835 + rnd() * 0.143
      const [x, y, z] = at(u, f)
      hair(
        x,
        y,
        z,
        Math.sin(u * tau),
        -0.29,
        Math.cos(u * tau),
        0.061 + 0.115 * rnd(),
        f > 0.753 || (f < 0.48 && j < 3),
      )
    }
  }
  cuticle.add(egg(0.243, 0.269, 0.222, 16, 9), 708, 0, -6.888, -0.391)
  return parts
}
