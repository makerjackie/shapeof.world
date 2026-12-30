import * as T from 'three'
import { cos, sin, tau, frame, ellipsoid, sheet, mesh, pipe, fur, tint } from './solids.mjs'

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
// The warm undercoat is deliberately quiet. Directional guard hair and the
// light behind the awning supply the high-frequency contrast.
const cream = fur(0xeee1c9),
  ginger = fur(0xb98255),
  dark = 0x402b23
const dye = (kind, c) => (kind << 24) | (c & 0xffffff)
function body(far = false) {
  skin(
    [-0.31, -0.062, -0.26],
    [0.288, 0.29, 0.269],
    far ? 0.023 : 0.0077,
    (x, y, z) => {
      // Fold the wrists back in under the brisket. Only a thin crescent
      // of white toes is visible between the ruff and the canvas.
      let d = lobe(x - 0.016, y - 0.097, z + 0.046, 0.228, 0.121, 0.143)
      d = join(d, lobe(x - 0.124, y - 0.109, z - 0.006, 0.116, 0.119, 0.131), 0.054)
      d = join(d, lobe(x - 0.117, y - 0.067, z - 0.077, 0.106, 0.077, 0.086), 0.038)
      const u = x + 0.122 + 0.072 * z
      d = join(d, lobe(u, y - 0.103, z - 0.052, 0.092, 0.11, 0.107), 0.061)
      d = join(d, lobe(u, y - 0.105, z - 0.101, 0.081, 0.081, 0.063), 0.039)
      for (const s of [-1, 1]) {
        const t = u - s * 0.062
        let elbow = lobe(t + s * (z - 0.091) * 0.34, y - 0.067 - 0.12 * (z - 0.09), z - 0.081, 0.041, 0.059, 0.082)
        elbow = join(elbow, lobe(u - s * 0.04, y - 0.034, z - 0.13, 0.049, 0.031, 0.049), 0.013)
        d = join(d, elbow, 0.022)
      }
      return Math.max(d, -y)
    },
    (x, y, z) => {
      const chest = Math.abs(x + 0.128 + 0.082 * z)
      const w = 0.043 + 0.16 * y + 0.005 * sin(109 * y + 66 * x) + 0.0028 * sin(267 * x)
      if (z > 0.078 + 0.27 * chest && x < -0.016 && (chest < w || (y < 0.038 + 0.025 * sin(32 * x) && z > 0.117)))
        return cream
      // Subtle narrowing bands continue around the shoulder and flank.
      const a = sin(12 * z + 6 * y + 0.56)
      const band = x * 86 - 3.34 * a + 0.52 * sin(56 * z + 12 * y) + 0.21 * cos(89 * y - 37 * z)
      const hock = z * 92 + 2.43 * sin(y * 23 + 3 * x) - 0.86 * sin(36 * x + 0.51 * y)
      const width = sat(0.46 + 1.1 * sq(sin(x * 18 + y * 23)))
      const butt = sat((x + 0.23 * z - 0.083) * 11)
      const pigment = (1 - butt) * sat(1.39 * (sin(band) - 0.184)) + butt * sat(1.72 * (sin(hock) - 0.231))
      return tint(ginger, (0.955 + 0.105 * sat(y * 7)) * (1 - 0.282 * pigment * width))
    },
  )
  const curve = new T.CatmullRomCurve3(
    [
      [0.123, 0.084, -0.132],
      [0.206, 0.064, -0.072],
      [0.231, 0.053, 0.021],
      [0.195, 0.048, 0.121],
      [0.125, 0.039, 0.162],
      [0.022, 0.034, 0.177],
      [-0.069, 0.034, 0.183],
      [-0.105, 0.037, 0.17],
    ].map((p) => new T.Vector3(...p)),
  )
  const parts = far ? 18 : 62,
    axes = curve.computeFrenetFrames(parts, false)
  sheet(ginger, parts, far ? 9 : 18, (u, v) => {
    const i = Math.round(u * parts),
      a = tau * v
    const n = axes.normals[i].clone().multiplyScalar(cos(a)).addScaledVector(axes.binormals[i], sin(a))
    const scale = (0.043 - 0.011 * u) * Math.sqrt(1 - sq(sat((u - 0.933) / 0.067)))
    const colour = u > 0.876 ? cream : tint(ginger, 1 - 0.292 * sat(1.64 * (sin(48 * u + sin(a) * 0.16) - 0.054)))
    return [curve.getPointAt(u).addScaledVector(n, scale).toArray(), n.toArray(), dye(19, colour)]
  })
}
function head(far = false) {
  skin(
    [-0.125, -0.109, -0.113],
    [0.125, 0.115, 0.12],
    far ? 0.0156 : 0.0047,
    (x, y, z) => {
      const u = Math.abs(x)
      let d = lobe(x, y - 0.005, z + 0.009, 0.091, 0.079, 0.079)
      d = join(d, lobe(u - 0.048, y + 0.014, z - 0.013, 0.041, 0.039, 0.047), 0.015)
      d = join(d, lobe(u - 0.018, y + 0.028, z - 0.068, 0.025, 0.019, 0.026), 0.011)
      d = join(d, lobe(x, y + 0.005, z - 0.062, 0.0147, 0.033, 0.026), 0.004)
      // The mandible is separate. Keep the thin upper lip over it.
      d = Math.max(d, Math.min(z - 0.048, -y - 0.0425 - 0.0032 * sin(99 * u)))
      return d
    },
    (x, y, z) => {
      const a = Math.abs(x)
      if (
        (y < -0.015 + 0.002 * sin(142 * x) && z > 0.06) ||
        (z > 0.064 && a < 0.0039 - 0.363 * y) ||
        (y < -0.033 - 0.042 * a && z > 0.017)
      )
        return cream
      const brow = sin(a * 214 + sin(59 * y + 20 * a) * 1.31 - 1.42 + sin(88 * z - 53 * a) * 0.44)
      const cheek = sin(y * 222 + 0.5 * sin(117 * a) - z * 74)
      const band =
        y > 0.014 && a < 0.062 ? brow * sat(34 * (y - 0.01) + 0.32) : a > 0.047 ? cheek * sat(35 * (0.061 + y)) : 0
      const eye = Math.exp(-sq((a - 0.037) / 0.023) - sq((y - 0.002) / 0.018)) * sat(z * 20)
      const lid = Math.exp(-sq((a - 0.036) / 0.026) - sq((y - 0.019) / 0.008)) * sat(z * 21)
      return tint(ginger, (1 - 0.296 * sat(1.84 * (band - 0.284))) * (1 + 0.503 * eye - 0.114 * lid))
    },
  )
  for (const s of [-1, 1]) {
    // Cupped pinnae with a rolled margin and a darker inlet.
    frame([s * 0.053, 0.039, -0.013], [0.234, -s * 0.399, -s * 0.298], () => {
      sheet(ginger, far ? 11 : 38, far ? 6 : 18, (u, v) => {
        const a = tau * u,
          h = 1 - v * 0.987,
          l = sin(a),
          f = cos(a)
        const cup = f > 0.314 ? 0.026 * sat((f - 0.314) * 1.62) : 0
        const inner = f > 0.521 && v < 0.907
        const x = l * 0.04 * h ** 0.765 + s * 0.015 * v
        const c = inner ? tint(fur(0xaa6c62), 0.47 + v * 0.71 + l * l * 0.49) : tint(ginger, 0.847 + 0.188 * v)
        return [[x, 0.081 * v, (f * 0.02 - cup) * h - 0.009 * v * v], [l, 0.28, f], c]
      })
    })
    if (far) continue
    // Soft, translucent-looking ear furnishings grow from both rims of
    // the pinna. Taper each blade along a slightly asymmetric arc.
    frame([s * 0.053, 0.039, -0.013], [0.234, -s * 0.399, -s * 0.298], () => {
      for (let j = 0; j < 178; j++) {
        const d = j % 2 ? 1 : -1,
          t = (j * 1.61803399 + 0.234 * sin(12.84 * j)) % 1
        const h = 0.11 + 0.733 * t
        const f = 0.5 + 0.5 * sin(447.48 * j)
        const x0 = s * 0.015 * h + d * 0.04 * (1 - h) ** 0.765 * (0.631 + 0.33 * f)
        const len = (0.004 + 0.014 * (0.5 + 0.5 * cos(j * 13.69))) * (1.25 - h)
        const bend = 0.16 + 0.91 * (0.5 + 0.5 * sin(144.737 * j))
        sheet(dye(28, tint(0xe4c49c, 0.694 + 0.249 * f)), 1, 3, (u, v) => {
          const w = (u - 0.5) * 0.00051 * (1 - v)
          const x = x0 - d * (len * v + w * bend)
          const y = 0.081 * h + w + len * v * (bend - 0.21) - 0.16 * len * v * v
          const z = 0.009 * (1 - h) - 0.009 * h * h + len * v * (0.757 + 0.643 * f) - 0.002
          return [
            [x, y, z],
            [d * 0.2, 0.77, 0.73],
          ]
        })
      }
    })
    for (let i = 0; i < 7; i++) {
      const r = 0.014 + 0.0031 * i
      pipe(
        dye(28, 0xdac4a8),
        [
          [s * r, -0.024 - 0.00145 * i, 0.091 - 0.00047 * i],
          [s * 0.061, -0.015 - 0.00382 * i, 0.102 - 0.00093 * i],
          [s * (0.123 + 0.011 * sin(5 * i)), -0.021 - i * 0.0104, 0.089 + 0.026 * cos(i * 1.43)],
        ],
        0.000245,
        9,
        3,
      )
      for (let j = 0; j < 2; j++)
        ellipsoid(
          0x906848,
          [s * r, -0.027 - 0.0018 * i + 0.003 * j, 0.093 - 0.00086 * i + 0.00022 * j],
          [0.00098, 0.00078, 0.00095],
          6,
          3,
        )
    }
    for (let i = 0; i < 3; i++)
      pipe(
        dye(28, 0xd8c495),
        [
          [s * (0.032 + 0.003 * i), 0.025, 0.058],
          [s * (0.049 + 0.008 * i), 0.047, 0.085],
          [s * (0.069 + 0.011 * i), 0.074 - 0.005 * i, 0.083],
        ],
        0.000183,
        8,
        3,
      )
    pipe(
      dark,
      [
        [0, -0.024, 0.093],
        [0, -0.036, 0.091],
        [s * 0.011, -0.042, 0.089],
        [s * 0.023, -0.041, 0.082],
      ],
      0.000747,
      11,
      5,
    )
  }
  sheet(dye(27, 0xbb7770), 22, 8, (u, v) => {
    const a = tau * u
    return [
      [
        sin(a) * (0.004 + 0.0072 * v),
        -0.025 + 0.011 * v + 0.0016 * cos(2 * a),
        0.091 + 0.005 * cos(a) + 0.002 * sin(v * 3),
      ],
      [sin(a), 0.16, cos(a)],
    ]
  })
  ellipsoid(dye(27, 0xc38578), [0, -0.014, 0.091], [0.0109, 0.0027, 0.0051], 16, 8)
  for (const s of [-1, 1]) ellipsoid(0x542b25, [0.006 * s, -0.019, 0.097], [0.002, 0.00134, 0.0015], 10, 6)
}

// Dynamic features share one draw call. Their finish numbers select a
// hinge, an elastic mouth lining, or a pair of curved corneas in coat.ts.
function eyes() {
  for (const side of [-1, 1]) {
    sheet(dye(20, 0x9a9554), 28, 18, (u, v) => {
      const k = u * 2 - 1,
        t = v * 2 - 1
      const x = side * (0.036 + 0.02 * k)
      const y = 0.004 + 0.0006 * k + 0.0164 * t
      const depth = 0.079 * Math.sqrt(Math.max(0.1, 1 - sq(x / 0.091) - sq((y - 0.005) / 0.079))) - 0.009
      const z = depth + 0.0038 + 0.006 * sat(1 - k * k - t * t)
      return [
        [x, y, z],
        [x * 6 + side * k * 0.572, t * 0.604, 1],
      ]
    })
    for (const s of [1, -1]) {
      const upper = s > 0
      sheet(dye(upper ? 24 : 25, 0xe3d6b0), 11, 6, (u, v) => {
        const a = tau * u
        return [
          [
            side * ((upper ? 0.0168 : 0.0118) + 0.0007 * v) + cos(a) * 0.0031 * (1 - 0.92 * v),
            (upper ? -0.0395 : -0.044) - v * (upper ? 0.015 : -0.0095),
            (upper ? 0.085 : 0.079) + sin(a) * 0.0029 * (1 - 0.9 * v) - 0.0012 * v * v,
          ],
          [cos(a), -s * 0.2, sin(a)],
        ]
      })
    }
  }
  // Each spoke joins the recessed palate, both lips, and the fur over the
  // jaw. UVs are packed into finish so the hinge can run in the shader.
  sheet(0, 60, 21, (u, v) => {
    // Both sides of the wrap must encode the same byte for sin(0).
    const a = (u % 1) * tau,
      x = cos(a),
      y = sin(a)
    return [
      [0.026 * v * x, -0.045 + 0.004 * v * y, 0.083 + 0.004 * v],
      [v * x, v * y, 1],
      dye(22, (Math.round(v * 255) << 16) | (Math.round((x + 1) * 127.5) << 8) | Math.round((y + 1) * 127.5)),
    ]
  })
  ellipsoid(dye(21, 0xe4d5bc), [0, -0.0515, 0.0603], [0.0295, 0.013, 0.0264], 32, 16)
  sheet(dye(23, 0xe78a87), 26, 18, (u, v) => {
    const a = u * 2 - 1
    const half = 0.016 * Math.sqrt(1 - sq(sat((v - 0.73) / 0.27)))
    return [
      [half * a, -0.039 - 0.0063 * sq(v - 0.73) - 0.0016 * Math.exp(-sq(a * 4)) + 0.0012 * a * a, 0.052 + 0.04 * v],
      [a * 0.36, 1, (v - 0.62) * 1.9],
    ]
  })
}
// In the street section the sleeping animal is only a few dozen pixels wide.
function sleeping() {
  body(true)
  frame([-0.132, 0.122, 0.115], [0.174, -0.284, -0.162], () => head(true))
}
export const cat = { sleeping: [sleeping, 0.079, 13], cat: [body, 0.08, 21], head: [head, 0.054, 22], eyes: [eyes, 0] }
