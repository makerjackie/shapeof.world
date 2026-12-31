import { parked } from './car'
import { Lines } from './lines'
import type { V } from './mesh'
import { random } from './model'
import { SIN, type Spot, type Clearing } from './places'

/** Examples of current paths only. A viewer moves the witness, never
 * the current. Paths end before contact with a person. */
export function currents(v: Clearing, spot: Spot, lines: Lines) {
  const r = random(7593)
  const { unit: u, targets, tree, house, river } = v
  const screen = ([x, h, z]: V) => v.screen({ x, y: z }, h)
  const width = Math.max(1.37, Math.min(2.15, u * 0.062))
  const arc = (points: V[], at = 0, w = 1, weight = 1, waver = 0.106) =>
    lines.path(points.map(screen), w * width, weight, waver * u, at)
  const start = (tip: V) => {
    const [x, h, z] = tip
    const points: V[] = []
    const scale = spot === 'tree' ? 1.09 : 1.58
    for (let j = 0; j < 14; j++) {
      const t = j / 14
      points.push([
        x + scale * (1 - t) + (0.45 + r() * 0.2) * Math.sin(9 * t) * (1 - t) + 0.48 * (r() - 0.5),
        h + 4 * (1 - t),
        z,
      ])
    }
    points.push(tip)
    arc([points[4], [x + 1.9, h + 2.68, z], [x + 2.17, h + 2.24, z], [x + 2.7, h + 2.02, z]], u * 0.86, 0.45, 0.61, 0.14)
    return arc(points, 0, 1.06, 1, 0.161)
  }
  const spread = ([x, _, z]: V, at: number, size: number) => {
    for (let j = 0; j < 7; j++) {
      const a = (2 * Math.PI * j) / 7 + 0.51 * r()
      const dx = Math.cos(a) * size,
        dz = Math.sin(a) * size
      const p: V[] = Array.from({ length: 5 }, (_, i) => [x + dx * i * 0.25 + r() * 0.08, 0.04, z + dz * i * 0.25 + r() * 0.08])
      arc(p, at, 0.55, 0.67, 0.13)
    }
  }
  lines.begin(v.w, v.h)
  if (spot === 'car') {
    const hull = (x: number, h: number, z: number) => parked(v, [x, h, z])
    const a = hull(-0.29, 1.5, 0)
    const first = start(a)
    for (const side of [-1, 1]) {
      const tip = hull(-0.27, 1.47, side * 0.682)
      const above = arc([a, tip], first, 0.93, 0.9, 0.032)
      for (const front of [-1, 1]) {
        const base = hull(front * 1.84, 0.021, side * 1.02)
        const edge = hull(front * 2.18, 0.68, side * 0.851)
        const route = [
          tip,
          hull(front > 0 ? 0.432 : -0.951, 1.39, side * 0.796),
          hull(front > 0 ? 1.146 : -1.778, 0.974, side * 0.888),
          hull(front * 2.11, 0.814, side * 0.847),
          edge,
          hull(front * 2.18, 0.314, side * 0.804),
        ]
        const end = arc(route, above, side > 0 ? 0.91 : 0.67, side > 0 ? 1.04 : 0.69, 0.028)
        const down = arc([route[5], base], end, 0.79, 0.81)
        if (side > 0) spread(base, down, 1.18)
      }
    }
  } else if (spot === 'house') {
    const { x, y: z } = house
    const tip: V = [x, 5.57, z]
    const joint: V = [x, 4.23, z]
    const first = arc([tip, joint], start(tip))
    for (const s of [-1, 1]) {
      const u = x + s * 4.35,
        base: V = [u, 0.06, z + 2.519]
      const down = arc([joint, [u, 4.23, z], [u, 3, z + 2.519], base], first, 0.83, 0.95, 0.051)
      spread(base, down, 1.42)
    }
  } else if (spot === 'tree') {
    const { x, y: z } = tree
    const tip: V = [x - 0.02, 8.11, z],
      knot: V = [x + 0.027, 1.722, z + 0.12],
      base: V = [x, 0.05, z + 0.1]
    const down = arc(
      [tip, [x + 0.13, 6.98, z], [x - 0.26, 5.37, z], [x - 0.83, 4.51, z - 0.35], [x - 0.21, 3.08, z], knot],
      start(tip),
      1,
      1,
      0.219,
    )
    const jump: V = [targets.tree.x + 0.69, 1.86, targets.tree.y + 0.04]
    arc([knot, [x - 0.21, 1.43, z + 0.38], [x - 0.74, 1.66, z + 0.87], [x - 0.91, 1.69, z + 1.18], jump], down, 1, 1.61, 0.13)
    const end = arc([knot, base], down, 0.76, 0.87)
    spread(base, end, 2.15)
  } else if (spot === 'field') {
    const { x, y: z } = targets.field,
      base: V = [x + 2.34, 0.08, z - 0.56]
    const first = start(base)
    spread(base, first, 1.93)
    const near: V = [x + 0.178, 0.064, z + 0.14],
      far: V = [x - 0.188, 0.064, z - 0.14]
    const foot = arc([base, [x + 1.51, 0.068, z + 0.08], near], first, 0.99)
    // A potential difference across a stride, indicated on the ground.
    arc([near, far, [x - 0.856, 0.044, z - 0.6], [x - 2.33, 0.035, z + 0.174]], foot, 0.87, 1.18, 0.082)
    for (let j = 0; j < 4; j++) {
      const pts: V[] = [],
        r = 0.94 + j * 0.68
      for (let i = 0; i <= 41; i++) {
        const a = (i * Math.PI) / 20
        pts.push([base[0] + r * Math.cos(a), 0.06, base[2] + r * Math.sin(a)])
      }
      arc(pts, first + u * r, 0.51, 0.47, 0.021)
    }
  } else {
    const tip: V = [river.x + 3.2, 0.123, v.bank(river.x + 3.2) / SIN + 1.54]
    const down = start(tip)
    for (let j = 0; j < 9; j++) {
      const to = river.x - 6.17 + 12.59 * r()
      const p: V[] = [tip]
      for (let i = 1; i <= 13; i++) {
        const t = i / 13,
          x = tip[0] + (to - tip[0]) * t
        const z = v.bank(x) / SIN + 1.54 + Math.sin(x + j * 0.3) * 0.51 + t * (j / 2.7 - 1.36)
        p.push([x, 0.02, z])
      }
      arc(p, down, 0.49 + 0.41 * r(), 0.49 + 0.49 * r(), 0.21)
    }
  }
  lines.end()
}
