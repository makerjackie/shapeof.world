import type { Point } from './model'

/**
 * Poincaré section of the classical Lorenz flow. On the plate the GPU records
 * a sample of upward passages. In the loupe we need much finer resolution than one
 * float per coordinate. The worker shoots from an earlier stretch of a live
 * orbit and separates arrivals by the wings visited on the two preceding laps.
 * No guessed distance between sheets is used to place a point.
 */
export const BOTTOM = 12, TOP = 37
export const sectionX = (z: number) => .35 * z + 1.75

export type Section = {
  z: number
  x: number
  heights: number[]
  error: number
  // Coordinates relative to (x, heights[0]). Subtract before reducing to floats.
  strands: Float32Array[]
}

// In-place classical RK4 for the inner loop in the worker. Compared with rk4()
// in section.test.ts, including a fractional step that lands on the section.
export function advance(p: Point, h: number) {
  const [x, y, z] = p
  const ax = 10 * (y - x), ay = x * (28 - z) - y, az = x * y - 8 / 3 * z
  const u = x + h * .5 * ax, v = y + h * .5 * ay, w = z + h * .5 * az
  const bx = 10 * (v - u), by = u * (28 - w) - v, bz = u * v - 8 / 3 * w
  const i = x + h * .5 * bx, j = y + h * .5 * by, k = z + h * .5 * bz
  const cx = 10 * (j - i), cy = i * (28 - k) - j, cz = i * j - 8 / 3 * k
  const r = x + h * cx, s = y + h * cy, t = z + h * cz
  p[0] = x + h * (ax + 10 * (s - r) + 2 * (bx + cx)) / 6
  p[1] = y + h * (ay + r * (28 - t) - s + 2 * (by + cy)) / 6
  p[2] = z + h * (az + r * s - 8 / 3 * t + 2 * (bz + cz)) / 6
}

const lag = 2.1
const refinedStep = 1 / 1600
type Seed = { start: Point; near: number }
type Root = { start: Point; y: number; slope: number }

// The first pass finds nearby *orbits*, not the final points. Keep several
// seeds per itinerary because the map has folds and a singular return time.
function candidates(z: number, x: number, laps: 2 | 3, startTime: number) {
  const p: Point = [.23, .45, 16], h = 1 / 320, n = Math.round(startTime / h)
  const past = new Float64Array(3 * n)
  const groups: Seed[][] = Array.from({ length: 1 << laps }, () => [])
  let code = 0
  for (let i = 0; i < 2100 / h; i++) {
    const j = i % n * 3
    const a = p[0], b = p[1], c = p[2]
    advance(p, h)
    if (c < z && p[2] >= z && p[0] > 0 && i > 20 / h) {
      const near = Math.abs(a + (p[0] - a) * (z - c) / (p[2] - c) - x)
      groups[code].push({ start: [past[j], past[j + 1], past[j + 2]], near })
    }
    if (a * b > 8 / 3 * c && p[0] * p[1] <= 8 / 3 * p[2] && p[2] > 26) {
      code = (code >> 1) | (p[0] < 0 ? 1 << (laps - 1) : 0)
    }
    past[j] = a; past[j + 1] = b; past[j + 2] = c
  }
  for (const group of groups) group.sort((a, b) => a.near - b.near)
  return groups
}

// Newton iteration in *time* inside the very last RK4 interval. A linear
// interpolation here is already coarser than the second split.
function crossing([a, b, c]: Point, z: number, h: number, startTime = lag): Point | null {
  const p: Point = [a, b, c]
  for (let i = 0; i < (startTime + .24) / h; i++) {
    const x = p[0], y = p[1], w = p[2]
    advance(p, h)
    if (i * h < startTime - .24 || p[0] < 0 || w >= z || p[2] < z) continue
    let dt = h * (z - w) / (p[2] - w)
    for (let j = 0; j < 4; j++) {
      p[0] = x; p[1] = y; p[2] = w
      advance(p, dt)
      dt += (z - p[2]) / (p[0] * p[1] - 8 / 3 * p[2])
    }
    return Math.abs(p[2] - z) < 1e-10 ? p : null
  }
  return null
}

// Secant iteration in the initial x. The only free variable is the launch
// point, never the final y. A failed solve is discarded, not moved into place.
function shoot(start: Point, z: number, x: number, h: number, startTime: number): Root | null {
  let a = start[0], q = crossing(start, z, h, startTime)
  if (!q) return null
  const from: Point = [a + 1e-6, start[1], start[2]]
  for (let i = 0; i < 12; i++) {
    const p = crossing(from, z, h, startTime)
    if (!p || p[0] === q[0]) return null
    const slope = (from[0] - a) / (p[0] - q[0])
    if (Math.abs(p[0] - x) < 1e-11) return { start: from, y: p[1], slope }
    a = from[0]; q = p
    from[0] += (x - p[0]) * slope
  }
  return null
}

// One extra return lets us test the precision boundary against the next
// pair of strands with the very same solver used for the two visible splits.
export function measureSplits(z: number, laps: 2 | 3) {
  const x = sectionX(z), startTime = laps === 2 ? lag : lag + .75
  const roots: Root[] = []
  let error = 0
  for (const group of candidates(z, x, laps, startTime)) {
    for (const seed of group.slice(0, 12)) {
      const fine = shoot(seed.start, z, x, refinedStep, startTime)
      const coarse = shoot(seed.start, z, x, 2 * refinedStep, startTime)
      if (!fine || !coarse || !Number.isFinite(fine.slope)) continue
      roots.push(fine)
      error = Math.max(error, Math.abs(fine.y - coarse.y))
      break
    }
  }
  if (roots.length !== (1 << laps)) return null
  roots.sort((a, b) => a.y - b.y)
  return { x, roots, error }
}

export function resolveSection(height: number, samples = 360): Section | null {
  const z = Math.max(BOTTOM, Math.min(TOP, height))
  const measured = measureSplits(z, 2)
  if (!measured) return null
  const { x, roots, error } = measured
  const heights = roots.map(r => r.y)
  const gap = heights[1] - heights[0]
  if (gap <= 10 * error || heights[2] - heights[1] < 10 * gap) return null
  const strands = roots.map(({ start, slope, y }) => {
    const points = [[0, y - heights[0]]]
    // Denser launches around the focus. Every sample is propagated all the
    // way to the plane. The secant gives a spacing estimate, not a position.
    const extent = Math.log(1.6 / (gap * .002))
    for (const sign of [-1, 1]) {
      for (let i = 0; i < samples; i++) {
        const dx = sign * 1.6 * Math.exp(-extent * i / samples)
        const hit = crossing([start[0] + slope * dx, start[1], start[2]], z, refinedStep)
        if (hit && Math.abs(hit[0] - x - dx) < .34 * Math.abs(dx) + 2e-11) {
          points.push([hit[0] - x, hit[1] - heights[0]])
        }
      }
    }
    return Float32Array.from(points.sort((a, b) => a[0] - b[0]).flat())
  })
  return { z, x, heights, error, strands }
}
