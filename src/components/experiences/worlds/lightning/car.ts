import { Batch, tint, type V, SURFACE } from './mesh'
import type { Clearing } from './places'

const { stone, zinc, enamel, glass, window: lamp } = SURFACE
const wheelbase = 2.72,
  body = tint(0xe1e1da),
  trim = tint(0x353941),
  rubber = tint(0x1d1e23),
  silver = tint(0xb7c0c8)
const wheelZ = 0.865
const rotation = -0.285
export const carScale = 1.28

export function parked(v: Clearing, p: V): V {
  const c = Math.cos(rotation),
    s = Math.sin(rotation)
  return [v.car.x + carScale * (c * p[0] + s * p[2]), carScale * p[1], v.car.y + carScale * (c * p[2] - s * p[0])]
}

function wheel(b: Batch, x: number, sign: number) {
  const y = 0.338,
    z = wheelZ * sign
  const point = (a: number, r: number, d: number): V => [x + Math.cos(a) * r, y + Math.sin(a) * r, z + sign * d]
  const rings = [
    [0, -0.115],
    [0.296, -0.115],
    [0.337, -0.072],
    [0.337, 0.071],
    [0.32, 0.105],
    [0.24, 0.111],
    [0.217, 0.117],
    [0.199, 0.095],
    [0, 0.094],
  ]
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18,
      t = a + Math.PI / 18
    for (let j = 1; j < rings.length; j++) {
      const [r, u] = rings[j - 1],
        [s, v] = rings[j]
      const color = j === 6 || j === 7 ? silver : j === 8 ? trim : rubber
      b.plane(point(a, r, u), point(t, r, u), point(t, s, v), point(a, s, v), color, j === 6 ? zinc : stone, [
        Math.cos(a) * 0.39,
        Math.sin(a) * 0.39,
        sign,
      ])
    }
    if (i % 4 === 0)
      b.plane(
        point(a, 0.04, 0.129),
        point(a + 0.11, 0.2, 0.118),
        point(t + 0.13, 0.2, 0.118),
        point(t + 0.57, 0.04, 0.129),
        silver,
        zinc,
        [0, 0.11, sign],
      )
  }
  b.pole([x, y, z + 0.098 * sign], [x, y, z + 0.134 * sign], 0.074, 0.044, tint(0x878f95), zinc, 18)
}

/** Longitudinal sections of a closed four-door car. The A- and C-pillars
 * are metal even where the windscreen appears to wrap around the body. */
export function hardtop() {
  const b = new Batch(),
    backlight = tint(0x853833),
    screen = tint(0x3b4e60)
  const profiles = [
    [-2.27, 0.761, 0.74],
    [-2.19, 0.893, 0.863],
    [-2.04, 0.949, 0.906],
    [-1.79, 0.984, 0.913],
    [-1.49, 1.16, 0.922],
    [-1.13, 1.394, 0.923],
    [-0.955, 1.447, 0.92],
    [-0.51, 1.486, 0.922],
    [0.138, 1.474, 0.92],
    [0.35, 1.441, 0.92],
    [0.49, 1.39, 0.92],
    [1.14, 0.978, 0.918],
    [1.33, 0.932, 0.911],
    [1.76, 0.87, 0.898],
    [2.036, 0.804, 0.869],
    [2.21, 0.705, 0.793],
    [2.24, 0.601, 0.768],
  ]
  const section = ([x, y, z]: number[], side: number) => {
    const waist = Math.min(y - 0.083, 0.942 - x * 0.014)
    const radius = z - (y - waist) * 0.2
    return [
      [x, y, 0],
      [x, y - 0.014, side * radius * 0.62],
      [x, y - 0.044, side * (radius - 0.075)],
      [x, y - 0.081, side * (radius - 0.027)],
      [x, waist, side * (z - 0.035)],
      [x, waist - 0.029, side * z],
      [x, 0.684 - 0.054 * Math.abs(x / 2.26) ** 4, side * (z + 0.015)],
      [x, 0.378, side * (z - 0.012)],
      [x, 0.244, side * (z - 0.071)],
      [x, 0.205, side * (z - 0.154)],
      [x, 0.205, 0],
    ] as V[]
  }
  for (const side of [-1, 1]) {
    wheel(b, -wheelbase / 2, side)
    wheel(b, wheelbase / 2, side)
    for (let i = 0; i < profiles.length; i++) {
      const first = section(profiles[i], side)
      if (i === 0 || i === profiles.length - 1) {
        const front = i > 0
        for (let q = 1; q < first.length - 1; q++)
          b.plane(first[0], first[q], first[q + 1], first[0], body, enamel, [front ? 1 : -1, 0, 0])
      }
      if (!i) continue
      const last = section(profiles[i - 1], side)
      for (let j = 1; j < first.length; j++) {
        const roofGlass = (i === 4 || i === 5 || i === 11) && j <= 2
        const pane = j === 4 && i >= 5 && i <= 11
        const lower = j >= 9
        const c = pane || roofGlass ? screen : lower ? trim : body
        const slope = (profiles[i - 1][1] - profiles[i][1]) / (profiles[i][0] - profiles[i - 1][0])
        const n: V =
          j <= 2
            ? [slope, 1, side * (j === 1 ? 0.04 : 0.14)]
            : [0.04 * profiles[i][0] ** 3, [0, 0, 0, 0.78, 0.31, 0.48, 0.06, -0.05, -0.32, -0.8, -1][j], side]
        b.plane(last[j - 1], first[j - 1], first[j], last[j], c, pane || roofGlass ? glass : lower ? stone : enamel, n)
      }
      b.pole(last[4], first[4], 0.016, 0.016, silver, zinc)
      if (i >= 5 && i <= 11) b.pole(last[3], first[3], 0.021, 0.021, trim, stone)
    }
    for (const x of [-wheelbase / 2, wheelbase / 2]) {
      const arch = (a: number, d: number): V => [x + 0.374 * Math.cos(a), 0.332 + Math.sin(a) * 0.374, side * d]
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 24,
          f = a + Math.PI / 24
        b.pole(arch(a, 0.954), arch(f, 0.954), 0.026, 0.024, trim)
      }
    }
    for (const [x, y, u] of [
      [-1.36, 1.31, -1.02],
      [-0.19, 1.412, -0.21],
      [1.12, 1.374, 0.414],
    ]) {
      const base: V = [x, 0.927, side * 0.909],
        top: V = [u, y, side * 0.81]
      b.pole(base, top, 0.039, 0.047, trim, zinc, 8)
      b.pole(base, [x, 0.728, side * 0.939], 0.01, 0.01, trim)
      b.pole([x, 0.728, side * 0.939], [x * 0.972, 0.331, side * 0.923], 0.009, 0.01, trim)
    }
    b.pole([-0.226, 0.959, side * 0.909], [-0.244, 1.42, 0.819 * side], 0.028, 0.027, trim)
    b.pole([-0.95, 0.286, side * 0.937], [0.95, 0.286, side * 0.937], 0.021, 0.024, silver, zinc)
    for (const x of [-0.968, 0.022]) b.box([x, 0.825, side * 0.938], [0.206, 0.04, 0.029], silver, zinc)
    b.pole([0.915, 0.94, side * 0.885], [0.847, 0.993, side * 1.047], 0.035, 0.037, trim)
    b.pole([0.847, 1.017, side * 1.023], [0.829, 1.052, side * 1.153], 0.069, 0.047, body, enamel, 9)
    // Lamps and beams follow the rake of each bumper.
    b.pole([2.253, 0.637, side * 0.513], [2.126, 0.664, side * 0.849], 0.079, 0.039, silver, zinc, 10)
    b.pole([-2.265, 0.712, side * 0.428], [-2.225, 0.73, side * 0.853], 0.082, 0.06, backlight, lamp, 10)
  }
  b.box([2.245, 0.489, 0], [0.014, 0.27, 1.22], trim)
  for (let j = 0; j < 4; j++) b.box([2.257, 0.392 + 0.052 * j, 0], [0.013, 0.013, 1.16], silver, zinc)
  b.box([2.268, 0.446, 0], [0.012, 0.146, 0.411], tint(0x425777), enamel)
  const geometry = b.geometry()
  geometry.rotateY(rotation)
  geometry.scale(carScale, carScale, carScale)
  return geometry
}
