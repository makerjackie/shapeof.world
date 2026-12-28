/** Pen, ink and paper for the drawings under the page. The same three colours as the page itself. */
import { random } from './layers'

export const INK = '#17181a', RED = '#cf1f2b', PAPER = '#f4f5f3', WHITE = '#ffffff', PALE = '#c6cbce'
export const HEAVY = '"Shape Heavy", "Songti SC", "Noto Serif SC", Georgia, serif'
let type = 0
/** Counts up when the typeface has arrived, so that words measured before are measured again. */
export const typeset = () => type, setType = () => { type++ }
export type P = readonly [number, number]
export interface Room { x: number; y: number; w: number; h: number }

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Slow, fast, slow. */
export const sway = (t: number) => { const x = clamp(t); return x * x * x * (x * (x * 6 - 15) + 10) }
export const settle = (t: number) => 1 - (1 - clamp(t)) ** 3

/** A straight line the way a hand draws it: it wanders by less than a pixel and never quite repeats. */
export function hand(path: Path2D, a: P, b: P, seed: number, amp = .7, move = true) {
  const next = random(seed), long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(long / 38))
  const nx = -(b[1] - a[1]) / (long || 1), ny = (b[0] - a[0]) / (long || 1)
  let px = a[0], py = a[1]
  if (move) path.moveTo(px, py)
  for (let i = 1; i <= n; i++) {
    const t = i / n, off = i === n ? 0 : (next() - .5) * 2 * amp, x = mix(a[0], b[0], t) + nx * off, y = mix(a[1], b[1], t) + ny * off
    path.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2)
    px = x; py = y
  }
  path.lineTo(b[0], b[1])
}
/** A closed shape of hand-drawn sides. */
export function shape(points: readonly P[], seed: number, amp = .7) {
  const path = new Path2D()
  points.forEach((p, i) => hand(path, p, points[(i + 1) % points.length], seed + i * 31, amp, i === 0))
  path.closePath()
  return path
}
export function polygon(points: readonly P[]) {
  const path = new Path2D()
  points.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y))
  path.closePath()
  return path
}
