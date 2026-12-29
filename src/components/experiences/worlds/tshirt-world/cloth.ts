/**
 * Cutting the shirt by area. The outline is the edge of the rendered cloth, in centimetres, seen from above; money
 * is measured on it, so a piece that got 17 of 29 euros has 17/29 of the cloth.
 */
import { OUTLINE } from './outline'
import { PRICE } from './model'

export type Point = readonly [number, number]
/** The side of a straight cut where x·p <= c. With `sleeve` it stops at the seam under the arm, so that it does not also take the corner of the hem. */
export type Cut = { x: number; y: number; c: number; sleeve?: boolean }

/** The middle of the left sleeve's hem and the direction from it into the sleeve: the workers' strip lies along it. */
export const CUFF = { x: -36.4, y: 10.4, nx: 0.807, ny: 0.591 }
/** The seam under that sleeve: everything with x·p >= c is sleeve or lies above it. */
export const SEAM = { x: -0.668, y: 0.744, c: 23.2 }
/** The hem at the bottom, which waves a little about this height. */
export const HEM = -35.7

const shoelace = (p: readonly Point[]) => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y }, 0) / 2
export const AREA = Math.abs(shoelace(OUTLINE))
/** Square centimetres of cloth per euro, for a shirt lying at its own size. */
export const PER_EURO = AREA / PRICE

/** The part of the outline on the near side of a cut. */
export function clip(cut: Cut, shape: readonly Point[] = OUTLINE): Point[] {
  if (cut.sleeve) shape = clip({ x: -SEAM.x, y: -SEAM.y, c: -SEAM.c }, shape)
  const out: Point[] = [], side = ([x, y]: Point) => cut.x * x + cut.y * y - cut.c
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length], p = side(a), q = side(b)
    if (p <= 0) out.push(a)
    if (p < 0 !== q < 0 && p !== q) out.push([a[0] + ((b[0] - a[0]) * p) / (p - q), a[1] + ((b[1] - a[1]) * p) / (p - q)])
  })
  return out
}
export const holds = (cut: Cut, [x, y]: Point, margin = 0) => cut.x * x + cut.y * y <= cut.c + margin && (!cut.sleeve || SEAM.x * x + SEAM.y * y >= SEAM.c - margin)
export const areaOf = (cut: Cut) => Math.abs(shoelace(clip(cut)))

/** Slides a cut of the given direction until it leaves `share` of the cloth behind it. */
export function cutAt(share: number, x: number, y: number, sleeve = false): Cut {
  let low = -80, high = 80
  for (let i = 0; i < 34; i++) { const c = (low + high) / 2; if (areaOf({ x, y, c, sleeve }) < share * AREA) low = c; else high = c }
  return { x, y, c: (low + high) / 2, sleeve }
}

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const START = Math.atan2(CUFF.ny, CUFF.nx)
/** Along the hem of the sleeve first, then turning until it runs down the shirt, a little aslant in the middle. */
export const slant = (share: number) => START * (1 - smooth(0.016, 0.037, share)) + 0.13 * smooth(0.09, 0.16, share) * (1 - smooth(0.45, 0.85, share))
const kept = new Map<number, Cut>()
export function sleeveCut(share: number): Cut {
  const key = Math.round(share * 4000), known = kept.get(key)
  if (known) return known
  const at = slant(key / 4000), cut = cutAt(key / 4000, Math.cos(at), Math.sin(at), key / 4000 < 0.037)
  kept.set(key, cut)
  return cut
}
/** How much of the cloth lies on the sleeve side of a point; the inverse of sleeveCut. */
export function shareAt(x: number, y: number) {
  let low = 0, high = 1
  for (let i = 0; i < 14; i++) { const s = (low + high) / 2, cut = sleeveCut(s); if (!holds({ ...cut, sleeve: false }, [x, y])) low = s; else high = s }
  return (low + high) / 2
}

export function middle(shape: readonly Point[]): Point {
  const a = shoelace(shape) || 1
  let x = 0, y = 0
  shape.forEach(([px, py], i) => { const [qx, qy] = shape[(i + 1) % shape.length], k = px * qy - qx * py; x += (px + qx) * k; y += (py + qy) * k })
  return [x / 6 / a, y / 6 / a]
}
/** The highest and lowest point where a cut crosses the edge of the cloth. */
export function chord(cut: Cut): [Point, Point] {
  const hits: Point[] = []
  OUTLINE.forEach((a, i) => {
    const b = OUTLINE[(i + 1) % OUTLINE.length], p = cut.x * a[0] + cut.y * a[1] - cut.c, q = cut.x * b[0] + cut.y * b[1] - cut.c
    if (p < 0 !== q < 0 && p !== q) hits.push([a[0] + ((b[0] - a[0]) * p) / (p - q), a[1] + ((b[1] - a[1]) * p) / (p - q)])
  })
  if (cut.sleeve) hits.splice(0, hits.length, ...hits.filter(([x, y]) => SEAM.x * x + SEAM.y * y >= SEAM.c - 0.6))
  hits.sort((a, b) => b[1] - a[1])
  return [hits[0] ?? [0, 0], hits[hits.length - 1] ?? [0, 0]]
}
