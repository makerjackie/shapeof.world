import { clamp, mix, smooth, type Point } from './model.ts'
import type { Frame } from './layout'

// Relative half-widths read from the split oak from crown to floor.
// Revolve the piecewise-linear profile. The scale is chosen for a 40 L example.
const radius = [0, 0.234, 0.285, 0.365, 0.405, 0.439, 0.454, 0.439, 0.366, 0.284, 0]
const TOP = 0.043,
  BOTTOM = 0.944
const W = 128,
  H = 192,
  FOOT = 6,
  GOAL = 1330
export function capacity(height: number) {
  const dy = height / (radius.length - 1)
  let sum = 0
  for (let i = 1; i < radius.length; i++) {
    const scale = height / (1.5 * (BOTTOM - TOP))
    const a = radius[i - 1] * scale,
      b = radius[i] * scale
    sum += (Math.PI * dy * (a * a + a * b + b * b)) / 3
  }
  return sum * 1000
}
export const HEIGHT = Math.cbrt(40 / capacity(1))
export const LITRES = Math.round(capacity(HEIGHT))

export function inside(x: number, y: number) {
  const t = clamp((y - TOP) / (BOTTOM - TOP), 0.075, 0.91) * (radius.length - 1)
  const i = Math.floor(t)
  const r = mix(radius[i], radius[i + 1], t - i) - 0.068
  return { x: clamp(x, 0.5 - r, 0.5 + r), y: TOP + (t * (BOTTOM - TOP)) / (radius.length - 1) }
}

export function hollow(frame: Frame, reveal: number, pan: Point) {
  const { width: w, height: h, portrait, low } = frame
  const k = smooth(reveal)
  const height = mix(
    portrait ? Math.min(h * 1.15, w * 1.78) : h * 1.59,
    Math.min(w * (portrait ? 1.37 : 0.916), h * (portrait ? (h < 710 ? 0.59 : 0.635) : low ? 0.741 : 0.826)),
    k,
  )
  const x = w * (portrait ? 0.502 : mix(0.657, 0.693, k)) + pan.x * 0.4
  const y = h * (portrait ? mix(0.573, h < 710 ? 0.548 : 0.553, k) : mix(0.504, low ? 0.463 : 0.477, k)) + pan.y * 0.4
  return { x, y, width: height / 1.5, height }
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const encode = (x: number) => alphabet[Math.round(63 * clamp(x))]
const start = { x: 0.28, y: 0.517 }
export const tour = [
  [0.28, 0.517],
  [0.46, 0.36],
  [0.64, 0.43],
  [0.71, 0.635],
  [0.62, 0.7],
  [0.46, 0.737],
  [0.34, 0.7],
  [0.228, 0.53],
]

/** UV coordinates belong to the wood, independent of zoom, phone rotation
 * and pointer sampling frequency. Coverage is the union of the footprints. */
export class Walk {
  readonly w = W
  readonly h = H
  readonly map = new Uint8Array(W * H)
  private seen = 0
  private record = ''
  private sample = start
  point = start
  angle = 0.67
  get reveal() {
    return this.seen >= GOAL
  }
  get progress() {
    return clamp(this.seen / GOAL)
  }
  get trail() {
    return this.record
  }
  constructor(trail = '', finished = false) {
    if (trail.length <= 192 && /^(?:[A-Za-z0-9_-]{2})*$/.test(trail)) {
      for (let i = 0; i < trail.length; i += 2)
        this.visit(alphabet.indexOf(trail[i]) / 63, alphabet.indexOf(trail[i + 1]) / 63)
    }
    if (finished) this.seen = GOAL
  }
  private print(u: number, v: number) {
    const x = u * W,
      y = v * H
    for (let i = Math.floor(x) - FOOT; i <= x + FOOT; i++)
      for (let j = Math.floor(y) - FOOT; j <= y + FOOT; j++) {
        const d2 = (i - x) ** 2 + (j - y) ** 2
        if (d2 > FOOT * FOOT) continue
        const value = Math.round(255 * Math.exp(-d2 / 16))
        const id = j * W + i
        if (this.map[id] === 0) this.seen++
        this.map[id] = Math.max(this.map[id], value)
      }
  }
  visit(u: number, v: number) {
    if (this.reveal) return
    const point = inside(u, v),
      old = this.point
    const dx = (point.x - old.x) * W,
      dy = (point.y - old.y) * H
    if (Math.hypot(dx, dy) < 0.1) return
    this.angle = Math.atan2(dx, -dy)
    const n = Math.ceil(Math.hypot(dx, dy) / 1.8)
    for (let k = 0; k <= n; k++) {
      const p = inside(mix(old.x, point.x, k / n), mix(old.y, point.y, k / n))
      this.print(p.x, p.y)
    }
    this.point = point
    if (Math.hypot((this.sample.x - point.x) * W, (this.sample.y - point.y) * H) > 3.25 || this.reveal) {
      this.sample = point
      this.record += encode(point.x) + encode(point.y)
      if (this.record.length > 192) {
        // Redundant backtracking can be long. Thin uniformly, retaining both ends.
        this.record = this.record
          .match(/.{2}/g)!
          .filter((_, i) => i % 2 === 0)
          .join('')
      }
    }
  }
  demonstrate(t: number) {
    const place = clamp(t) * (tour.length - 1)
    const i = Math.min(tour.length - 2, Math.floor(place))
    this.visit(mix(tour[i][0], tour[i + 1][0], place - i), mix(tour[i][1], tour[i + 1][1], place - i))
  }
  complete() {
    for (const [u, v] of tour) this.visit(u, v)
  }
}
