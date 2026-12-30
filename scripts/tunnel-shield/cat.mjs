import * as T from 'three'
import { cos, sin, tau, zero, frame, ellipsoid, sheet, mesh, pipe, fur, tint } from './solids.mjs'

// Compact surface nets for the curved back, folded legs and muzzle. One
// vertex per cell, shared by the faces around the crossing grid edges.
function skin(lo, hi, step, field, coat) {
  const [w, h, d] = lo.map((v, i) => Math.ceil((hi[i] - v) / step) + 1)
  const ix = [1, w, w * h],
    grid = new Float32Array(w * h * d),
    ids = new Uint32Array(grid.length)
  const corners = [0, 1, w, w + 1, w * h, w * h + 1, w * h + w, w * h + w + 1]
  const p = [],
    faces = [],
    colors = [],
    n = []
  for (let k = 0; k < d; k++)
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const at = (k * h + j) * w + i
        grid[at] = field(lo[0] + step * i, lo[1] + step * j, lo[2] + step * k)
      }
  for (let k = 0; k < d - 1; k++)
    for (let j = 0; j < h - 1; j++)
      for (let i = 0; i < w - 1; i++) {
        const at = (k * h + j) * w + i
        let mask = 0
        for (let c = 0; c < 8; c++) if (grid[at + corners[c]] < 0) mask |= 1 << c
        if (mask === 0 || mask === 255) continue
        const offset = [0, 0, 0]
        let count = 0
        for (let c = 0; c < 8; c++) {
          const a = grid[at + corners[c]]
          for (let dir = 0; dir < 3; dir++) {
            if (c & (1 << dir)) continue
            const b = grid[at + corners[c] + ix[dir]]
            if (a < 0 === b < 0) continue
            count++
            for (let axis = 0; axis < 3; axis++) offset[axis] += dir === axis ? a / (a - b) : (c >> axis) & 1
          }
        }
        const x = lo[0] + step * (i + offset[0] / count),
          y = lo[1] + step * (j + offset[1] / count),
          z = lo[2] + step * (k + offset[2] / count)
        const id = (ids[at] = colors.length),
          r = step * 0.317
        p.push(x, y, z)
        n.push(
          field(x + r, y, z) - field(x - r, y, z),
          field(x, y + r, z) - field(x, y - r, z),
          field(x, y, z + r) - field(x, y, z - r),
        )
        colors.push(coat(x, y, z))
        for (let axis = 0; axis < 3; axis++) {
          if ((mask & 1) === ((mask >> (1 << axis)) & 1)) continue
          const u = ix[(axis + 1) % 3],
            v = ix[(axis + 2) % 3]
          const b = ids[at - u],
            c = ids[at - u - v],
            e = ids[at - v]
          if (mask & 1) faces.push(id, b, c, id, c, e)
          else faces.push(id, e, c, id, c, b)
        }
      }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setIndex(faces)
  mesh(colors, g)
}
const sq = (v) => v * v
const sat = (n) => Math.min(1, Math.max(0, n))
function join(a, b, l) {
  const r = Math.max(0, l - Math.abs(a - b))
  return Math.min(a, b) - (r * r * 0.25) / l
}
function lobe(x, y, z, a, b, c) {
  return Math.min(a, b, c) * (Math.sqrt(sq(x / a) + sq(y / b) + sq(z / c)) - 1)
}
const cream = fur(0xe6d5b6),
  ginger = fur(0xd47b35),
  dark = 0x321f15
function body() {
  skin(
    [-0.278, -0.07, -0.247],
    [0.282, 0.286, 0.266],
    0.0078,
    (x, y, z) => {
      let d = lobe(x - 0.015, y - 0.101, z + 0.055, 0.218, 0.119, 0.139)
      d = join(d, lobe(x - 0.116, y - 0.109, z - 0.017, 0.121, 0.11, 0.126), 0.044)
      d = join(d, lobe(x - 0.096, y - 0.066, z - 0.087, 0.097, 0.063, 0.079), 0.027)
      d = join(d, lobe(x + 0.102, y - 0.113, z - 0.012, 0.088, 0.101, 0.094), 0.057)
      for (const a of [-1, 1]) {
        const xx = x + 0.124 - a * 0.043
        let paw = lobe(xx, y - 0.037 + 0.091 * (z - 0.122), z - 0.096, 0.038, 0.035, 0.104)
        for (let i = -1; i <= 1; i++)
          paw = join(paw, lobe(xx - i * 0.018, y - 0.024, z - 0.178 + 0.006 * i * i, 0.014, 0.021, 0.028), 0.005)
        d = join(d, paw, 0.019)
      }
      return Math.max(d, -y)
    },
    (x, y, z) => {
      if (x < -0.033 && y < 0.085 + 0.294 * (z - 0.135)) return cream
      const back = Math.sin(107 * x - 6 * sin(11 * z + y * 9) + cos(86 * z + y * 41) * 0.38)
      const rump = Math.sin(117 * z - 2.66 * sin(y * 28 - x * 14) + 0.217 * sin(x * 99))
      return tint(
        ginger,
        (0.89 + 0.19 * sat(y * 7)) * (1 - 0.361 * sat(1.58 * ((x > 0.058 && z > -0.073 ? rump : back) - 0.311))),
      )
    },
  )
  // A tapered tail wraps round the toes.
  const curve = new T.CatmullRomCurve3(
    [
      [0.14, 0.089, -0.131],
      [0.216, 0.065, -0.046],
      [0.227, 0.059, 0.069],
      [0.171, 0.041, 0.15],
      [0.083, 0.034, 0.187],
      [-0.012, 0.035, 0.183],
      [-0.048, 0.047, 0.175],
    ].map((p) => new T.Vector3(...p)),
  )
  const parts = 61,
    axes = curve.computeFrenetFrames(parts, false)
  sheet(ginger, parts, 17, (u, v) => {
    const i = Math.round(u * parts),
      a = tau * v
    const n = axes.normals[i].clone().multiplyScalar(cos(a)).addScaledVector(axes.binormals[i], sin(a))
    const scale = (0.043 - 0.009 * u) * Math.sqrt(1 - sq(sat((u - 0.922) / 0.078)))
    const c = u > 0.879 ? cream : tint(ginger, 1 - 0.403 * sat(1.5 * sin(47 * u + a * 0.044)))
    return [curve.getPointAt(u).addScaledVector(n, scale).toArray(), n.toArray(), c]
  })
}
function head() {
  skin(
    [-0.125, -0.114, -0.114],
    [0.125, 0.115, 0.12],
    0.0046,
    (x, y, z) => {
      const u = Math.abs(x)
      let d = lobe(x, y - 0.004, z + 0.009, 0.092, 0.081, 0.079)
      d = join(d, lobe(u - 0.053, y + 0.023, z - 0.02, 0.043, 0.042, 0.044), 0.012)
      d = join(d, lobe(u - 0.017, y + 0.029, z - 0.067, 0.026, 0.022, 0.024), 0.016)
      d = join(d, lobe(x, y + 0.049, z - 0.061, 0.027, 0.016, 0.021), 0.007)
      d = join(d, lobe(x, y + 0.001, z - 0.057, 0.019, 0.034, 0.031), 0.006)
      // Both eye sockets are sculpted into the bridge.
      return -join(-d, lobe(u - 0.036, y - 0.002, z - 0.072, 0.021, 0.016, 0.017), 0.004)
    },
    (x, y, z) => {
      const a = Math.abs(x)
      if ((y < -0.015 && z > 0.058) || (z > 0.065 && a < 0.004 - 0.36 * y) || (y < -0.055 && z > 0.01)) return cream
      const m = sin(a * 239 + sin(63 * y) * 1.57 - 1.46)
      const cheek = sin(y * 254 + sin(x * 41) * 0.382 - z * 71)
      const band = y > 0 && a < 0.062 ? m : a > 0.041 ? cheek : 0
      const eye = Math.exp(-sq((a - 0.035) / 0.021) - sq((y + 0.003) / 0.016)) * sat(z * 20)
      return tint(ginger, (1 - 0.42 * sat(2.3 * (band - 0.413))) * (1 + 0.53 * eye))
    },
  )
  for (const s of [-1, 1]) {
    pipe(
      dark,
      [
        [s * 0.017, -0.002, 0.079],
        [s * 0.036, -0.006, 0.065],
        [s * 0.048, -0.003, 0.058],
        [s * 0.059, 0.005, 0.053],
      ],
      0.0016,
      12,
      5,
    )
    pipe(
      0x7e4334,
      [
        [0, -0.024, 0.089],
        [0, -0.037, 0.086],
        [s * 0.014, -0.045, 0.084],
        [s * 0.022, -0.042, 0.083],
      ],
      0.00093,
      7,
      4,
    )
    frame([s * 0.056, 0.043, -0.009], [0.191, -s * 0.278, -s * 0.346], () => {
      sheet(ginger, 26, 15, (u, v) => {
        const a = tau * u,
          h = 1 - v * 0.964
        const l = sin(a),
          f = cos(a)
        const bowl = f > 0.41 ? 0.024 * sat((f - 0.41) * 1.94) : 0
        const inner = f > 0.605 && v < 0.883
        const r = 0.038 * h ** 0.758
        return [
          [l * r + s * 0.012 * v, 0.077 * v, (f * 0.019 - bowl) * h],
          [l, 0.32, f],
          inner ? tint(fur(0x944737), 0.58 + v * 0.87 + l * l * 0.47) : ginger,
        ]
      })
    })
    for (let j = 0; j < 5; j++) {
      const r = 0.023 + 0.002 * j
      pipe(
        0xe3d3ae,
        [
          [s * r, -0.028 - 0.001 * j, 0.088],
          [s * 0.059, -0.017 - 0.005 * j, 0.108],
          [s * (0.112 + 0.009 * sin(j * 8)), -0.024 - j * 0.012, 0.123 - 0.007 * j],
        ],
        0.00048,
        7,
        3,
      )
      ellipsoid(0x884e38, [s * r, -0.029 - 0.0023 * j, 0.089 - 0.001 * j], [0.00135, 0.001, 0.0011], 6, 4)
    }
    pipe(
      0xb88966,
      [
        [s * 0.039, 0.023, 0.063],
        [s * 0.069, 0.045, 0.081],
        [s * 0.097, 0.067, 0.077],
      ],
      0.00055,
      6,
      3,
    )
  }
  ellipsoid(0xa64e46, [0, -0.018, 0.091], [0.011, 0.006, 0.005], 20, 9)
  for (const side of [-1, 1]) ellipsoid(0x512820, [side * 0.006, -0.02, 0.094], [0.0023, 0.0017, 0.0014], 8, 5)
}
function eyes() {
  for (const side of [-1, 1])
    frame([side * 0.036, 0.001, 0.065], [0, side * 0.435, 0], () => {
      ellipsoid(dark, zero, [0.017, 0.0119, 0.007], 20, 10)
      ellipsoid(0xaaa653, [0, -0.0006, 0.002], [0.015, 0.0102, 0.0065], 16, 11)
      ellipsoid(0x100f0e, [0, 0.0002, 0.004], [0.007, 0.0104, 0.006], 18, 12)
      ellipsoid(0xfff9e4, [0.004, 0.005, 0.0093], [0.0028, 0.0022, 0.0016], 10, 8)
    })
}
export const cat = { cat: [body, 0.078, 13], head: [head, 0.052, 17], eyes: [eyes, 0] }
