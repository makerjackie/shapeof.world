// The origin is the point of contact between the porcelain foot and the table.
import * as T from 'three'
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
  lathe,
  ring,
  rod,
  pipe,
  disk,
  sheet,
  mesh,
  steel,
  wood,
  china,
  milk,
  pastry,
  fabric,
  fur,
  black,
} from './solids.mjs'

const blue = china(0x203e63),
  glaze = china(0xfffdf1),
  bamboo = wood(0xb37238),
  walnut = wood(0x824223)
const up = (p, draw) => frame(p, [0, 0, PI / 2], draw)
function bowl() {
  up(zero, () => {
    lathe(
      glaze,
      [
        [0, 0.043],
        [0.0012, 0.0447],
        [0.007, 0.0453],
        [0.008, 0.0453, blue],
        [0.009, 0.0453],
        [0.011, 0.0459],
        [0.012, 0.049],
        [0.0129, 0.051],
        [0.015, 0.0565],
        [0.018, 0.062],
        [0.022, 0.067],
        [0.027, 0.072],
        [0.033, 0.0765],
        [0.041, 0.081],
        [0.05, 0.085],
        [0.058, 0.088],
        [0.065, 0.09],
        [0.066, 0.0903, blue],
        [0.067, 0.0905],
        [0.0698, 0.0912, blue],
        [0.072, 0.0921],
        [0.074, 0.09285],
        [0.075, 0.0929],
        [0.076, 0.0926],
        [0.0767, 0.092],
        [0.077, 0.091],
        [0.0768, 0.0902],
        [0.076, 0.0893],
        [0.074, 0.0886],
        [0.072, 0.0882, blue],
        [0.071, 0.0879],
        [0.069, 0.0874],
        [0.066, 0.0866],
        [0.057, 0.084],
        [0.048, 0.081],
        [0.04, 0.077],
        [0.035, 0.074],
        [0.028, 0.069],
        [0.023, 0.063],
        [0.018, 0.052],
        [0.016, 0],
        [0.012, 0],
        [0.009, 0.04],
        [0, 0.04],
        [0, 0.043],
      ],
      112,
    )
    // Meniscus and a shallow ring of foam at the edge.
    lathe(
      milk(0xffefc7),
      [
        [0.0667, 0.0868],
        [0.0661, 0.0862],
        [0.0658, 0.0853],
        [0.0656, 0.0838],
        [0.0656, 0.078],
        [0.0656, 0.07],
        [0.0656, 0.052],
        [0.0656, 0],
      ],
      112,
    )
  })
  for (const [center, angle, count] of [
    [1.03, 0.31, 28],
    [3.64, 0.13, 21],
    [0.42, 0.049, 8],
    [5.12, 0.21, 27],
    [4.75, 0.039, 8],
  ]) {
    for (let i = 0; i < count; i++) {
      const t = center + random(-angle, angle),
        size = random(0.00038, 0.00144)
      const r = random(0.0795, 0.0852)
      ellipsoid(milk(0xfff4d5), [r * cos(t), 0.0655, r * sin(t)], [size, 0.82 * size, size], 7, 4)
    }
  }
}

function dough(length, radius, phase) {
  // Uneven folded dough with tapered, rounded ends. Two lobes share a long seam.
  const steps = 52,
    n = 22
  const geo = new T.BufferGeometry(),
    p = [],
    faces = []
  for (let i = 0; i <= steps; i++) {
    const u = i / steps,
      x = length * (u - 0.5)
    const end = Math.min(1, Math.sqrt(Math.max(0, 1 - ((u - 0.5) * 2) ** 24)))
    for (let k = 0; k < n; k++) {
      const a = (k * tau) / n,
        v = phase + i * 0.45
      const r =
        radius *
        end *
        (1 + 0.067 * sin(v) + 0.08 * sin(a * 3 + v * 0.7) + 0.035 * cos(a * 6 + v * 2.1) + random(-0.042, 0.042))
      p.push(x, r * cos(a) + 0.001 * sin(u * 14), r * sin(a) + 0.0012 * cos(u * 16))
      const ix = i * n + k,
        next = i * n + ((k + 1) % n)
      if (i > 0 && i < steps) {
        if (i > 1) faces.push(ix - n, next - n, next)
        faces.push(ix - n, next, ix)
      } else if (i === steps) faces.push(ix - n, next - n, ix)
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  mesh(pastry(0xe79434), geo)
}
function breakfast() {
  const p = [0.207, 0, -0.121]
  up(p, () => {
    lathe(
      glaze,
      [
        [0, 0.055],
        [0.005, 0.056],
        [0.006, 0.067],
        [0.01, 0.083],
        [0.015, 0.103, blue],
        [0.016, 0.105],
        [0.018, 0.106],
        [0.02, 0.106],
        [0.021, 0.104],
        [0.019, 0.101, blue],
        [0.018, 0.098],
        [0.013, 0.083],
        [0.01, 0.063],
        [0.009, 0],
      ],
      72,
    )
  })
  frame(p, [0, 0.16, 0], () => {
    for (let i = 0; i < 3; i++)
      frame(
        [0.008 * i - 0.013, 0.026 + (i === 2 ? 0.024 : 0), [0.029, -0.031, -0.002][i]],
        [0.2, i === 2 ? -0.26 : 0.04, i === 2 ? 0.035 : 0],
        () => {
          for (const side of [-1, 1])
            frame([0, 0, 0.012 * side], zero, () => dough(0.192 + random(0, 0.017), 0.014, random(0, 6)))
        },
      )
  })
  // Rounded wooden chopsticks, dark lacquer tips, celadon rest.
  frame([0.067, 0.008, 0.112], [0, 0.052, 0.028], () => {
    box(china(0xa4bdac), [-0.055, -0.003, 0], [0.021, 0.012, 0.056], 0.003)
    for (const s of [-1, 1])
      frame([0, 0.004, s * 0.008], [0, -0.028 * s, -0.092], () => {
        lathe(
          wood(0x72341b),
          [
            [-0.126, 0],
            [-0.126, 0.0029],
            [-0.125, 0.0039],
            [-0.102, 0.004, 0xdfb573],
            [-0.1, 0.004, 0x401f14],
            [-0.095, 0.004, 0xd69c5b],
            [-0.094, 0.004],
            [-0.048, 0.0039],
            [0.094, 0.0023],
            [0.126, 0.0019],
            [0.1265, 0],
          ],
          16,
        )
      })
  })
  // A cotton napkin under the plate, hung over the back edge.
  frame([0.282, 0.002, -0.174], [0, 0.22, 0], () => {
    for (let i = 0; i < 3; i++)
      box(fabric(0xefe1c2), [-0.002 * i, -0.0009 * i, -0.001 * i], [0.222, 0.0018, 0.263], 0.0007)
  })
  for (let i = 0; i < 42; i++) {
    const a = random(0, tau),
      r = random(0.1, 0.147),
      size = random(0.00036, 0.00215)
    if (p[0] + r * cos(a) < 0.094) continue
    ellipsoid(
      pastry(pick([0xf3b662, 0xb55a1a, 0x8d4316])),
      [p[0] + r * cos(a), size * 0.5, p[2] + r * sin(a)],
      [size * 0.91, size * 0.51, size],
      5,
      3,
    )
  }
}

function tableTop() {
  for (let j = 0; j < 6; j++) {
    box(tint(walnut, random(0.91, 1.12)), [-0.15, -0.021, (j - 2.5) * 0.121], [1.383, 0.042, 0.1205], 0.0015)
    for (const x of [-0.756, 0.46]) disk(steel(0x593c2a), [x, 0.00006, (j - 2.5) * 0.121], 0.0038, 0.00034, 12, 0.0001)
  }
  for (const x of [-0.753, 0.454]) {
    for (const z of [-0.278, 0.278]) box(walnut, [x, -0.385, z], [0.059, 0.734, 0.059], 0.0028)
    for (const y of [-0.153, -0.641]) box(walnut, [x, y, 0], [0.064, 0.066, 0.622], 0.002)
  }
  for (const z of [-0.28, 0.28]) box(tint(walnut, 0.84), [-0.15, -0.08, z], [1.22, 0.086, 0.051], 0.002)
  // A stack of steamers and their bent bamboo splints.
  frame([-0.442, 0, -0.185], zero, () => {
    for (let i = 0; i < 3; i++)
      up([0, 0.069 * i, 0], () => {
        ring(bamboo, 0.036, 0.071, 0.144, 0.136, 0.001, 56)
        ring(tint(bamboo, 0.8), 0.061, 0.013, 0.147, 0.142, 0.0008, 56)
        ring(tint(bamboo, 0.88), 0.011, 0.011, 0.147, 0.142, 0.0008, 56)
        ring(tint(bamboo, 1.21), 0.07, 0.004, 0.145, 0.139, 0.0005, 56)
      })
    disk(bamboo, [0, 0.216, 0], 0.145, 0.018, 60, 0.001)
    for (let j = -11; j <= 11; j++)
      box(
        tint(bamboo, random(0.93, 1.17)),
        [0, 0.225, j * 0.011],
        [2 * Math.sqrt(0.0187 - (j * 0.011) ** 2), 0.003, 0.0104],
        0.0006,
      )
    pipe(
      bamboo,
      [
        [-0.044, 0.226, 0],
        [-0.027, 0.249, 0],
        [0.016, 0.251, 0],
        [0.04, 0.227, 0],
      ],
      0.005,
      12,
      8,
    )
  })
}

function sleeper() {
  // The cat rests with its chin on its white front paws, under the awning.
  const ginger = fur(0xd99049),
    bib = fur(0xf0dcbc)
  frame([0.869, -0.212, 0.045], [0, -0.443, 0], () => {
    disk(walnut, [0, -0.025, 0], 0.268, 0.05, 44, 0.005)
    for (let i = 0; i < 4; i++)
      frame(zero, [0, PI / 4 + (i * PI) / 2, 0], () => {
        rod(walnut, [0.21, -0.538, 0], [0.144, -0.034, 0], 0.02, 10)
      })
    ellipsoid(ginger, [0.02, 0.101, -0.048], [0.208, 0.123, 0.143], 32, 18)
    ellipsoid(ginger, [0.098, 0.088, 0.04], [0.134, 0.091, 0.123], 28, 16)
    ellipsoid(bib, [-0.092, 0.04, 0.076], [0.129, 0.046, 0.09], 24, 14)
    pipe(
      ginger,
      [
        [0.176, 0.066, -0.074],
        [0.21, 0.055, 0.072],
        [0.12, 0.036, 0.161],
        [0.047, 0.043, 0.188],
        [-0.03, 0.04, 0.179],
      ],
      0.039,
      28,
      14,
    )
    ellipsoid(bib, [-0.037, 0.04, 0.179], [0.05, 0.04, 0.039])
    for (const side of [-1, 1]) {
      ellipsoid(bib, [-0.123 + side * 0.046, 0.033, 0.157], [0.038, 0.031, 0.051])
    }
    frame([-0.123, 0.118, 0.095], [0.26, -0.055, -0.156], () => {
      ellipsoid(ginger, zero, [0.101, 0.089, 0.088], 28, 18)
      for (const s of [-1, 1]) {
        ellipsoid(bib, [s * 0.025, -0.033, 0.071], [0.039, 0.03, 0.026])
        pipe(
          black,
          [
            [s * 0.02, 0.003, 0.087],
            [s * 0.042, -0.003, 0.081],
            [s * 0.062, 0.007, 0.068],
          ],
          0.0026,
          8,
          5,
        )
        frame([s * 0.068, 0.056, 0], [0.27, 0, -s * 0.52], () => {
          sheet(ginger, 14, 5, (u, v) => {
            const r = 0.046 * (1 - v * 0.87)
            return [
              [r * sin(u * tau), 0.093 * v, r * 0.63 * cos(u * tau)],
              [sin(u * tau), 0.34, cos(u * tau)],
              v > 0.13 && cos(u * tau) > 0.62 ? fur(0xbc7859) : ginger,
            ]
          })
        })
        for (let j = 0; j < 3; j++)
          pipe(
            0xf8edce,
            [
              [s * 0.043, -0.033, 0.086],
              [s * 0.08, -0.029 - 0.006 * j, 0.099],
              [s * 0.133, -0.045 - j * 0.015, 0.118],
            ],
            0.00056,
            5,
            4,
          )
      }
      ellipsoid(0x6f3c33, [0, -0.023, 0.094], [0.011, 0.007, 0.008], 10, 5)
    })
  })
}
export const table = {
  bowl: [bowl, 0.022, 24],
  breakfast: [breakfast, 0.04, 24],
  table: [tableTop, 0.16],
  cat: [sleeper, 0.12],
}
