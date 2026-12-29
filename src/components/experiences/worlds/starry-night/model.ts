/** The way through this world, where the camera stands, and how a hand turns the strokes. No drawing in here. */
import { readBoolean, readOption } from '~/lib/share-state'

export const STEPS = ['sky', 'flat', 'hand', 'fly', 'whole'] as const
export type StepId = (typeof STEPS)[number]
export type Chapter = 'look' | 'hand' | 'fly'
export const chapterOf: Record<StepId, Chapter> = { sky: 'look', flat: 'look', hand: 'hand', fly: 'fly', whole: 'fly' }

/** Where a link leads. Older links carry nothing this world knows, and open at the beginning. */
export function readPlace(incoming: Record<string, string>): { step: StepId; done: boolean } {
  const step = readOption(incoming, 'step', STEPS, 'sky')
  return { step, done: step === 'flat' && readBoolean(incoming, 'level', false) }
}

/** The painting is 1 wide. Its photograph is cut at 1920 x 1520; the sky sheet reaches down to row 1250. */
export const TALL = 1520 / 1920
export const SKY = 1250 / 1920
/** From the eye to the canvas, so that the first view is the painting itself. */
export const AWAY = 1.5
/** The first whirl and the second, in painting units from the top left. */
export const WHIRL = [492 / 960, 262 / 960] as const
export const WHIRL_2 = [655 / 960, 366 / 960] as const
/** Stars and the moon: x, y, radius. */
export const LIGHTS = [
  [103, 37, 46], [222, 27, 30], [333, 32, 42], [397, 52, 30], [228, 131, 40], [590, 66, 56],
  [678, 178, 48], [314, 249, 34], [340, 404, 72], [125, 364, 34], [43, 343, 24], [868, 126, 96],
].map(([x, y, r]) => [x / 960, y / 960, r / 960] as const)

/** How far a spot of the sky stands out of the canvas (or sinks behind it). Invented: the canvas is flat. */
export function relief(x: number, y: number) {
  const fall = (at: readonly [number, number], r: number) => Math.exp(-(((x - at[0]) ** 2 + (y - at[1]) ** 2) / (r * r)))
  let z = -0.42 * fall(WHIRL, 0.085) - 0.2 * fall(WHIRL_2, 0.05) + 0.012 * Math.sin(x * 19 + 1) * Math.sin(y * 23)
  for (const [lx, ly, r] of LIGHTS) z += 0.7 * r * Math.exp(-(((x - lx) ** 2 + (y - ly) ** 2) / (r * r)))
  return z
}

type Vec3 = [number, number, number]
/** A spot of the painting moved to depth z along the line from the eye, so the first view does not change. */
export function place(x: number, y: number, z: number): Vec3 {
  const k = (AWAY - z) / AWAY
  return [(x - 0.5) * k, (TALL / 2 - y) * k, z]
}

/** What part of the painting fills the picture: middle and half the width, in painting units. */
export type Frame = { x: number; y: number; half: number }

/** Leaves the dark places of the painting, or the space under it, for the words. */
export function frameFor(width: number, height: number, step: StepId, top = 56): Frame {
  const aspect = width / height, upright = aspect < 0.95, lying = height <= 510
  // A box of the screen (in pixels) that shows a box of the painting.
  const fit = (wide: number, x: number, y: number, atX: number, atY: number): Frame => {
    const pixel = wide / width
    return { x: x + (0.5 - atX) * wide, y: y + (height / 2 - atY) * pixel, half: wide / 2 }
  }
  if (step === 'whole') {
    // Under the words, and just above the bar.
    if (upright) { const wide = height < 720 ? 1.46 : 1.07; return fit(wide, 0.5, TALL, 0.5, height - 100) }
    const high = height - top - (lying ? 80 : 156), wide = Math.min(high / TALL, width * (lying ? 0.5 : 0.62))
    return fit(width / wide, 0.5, TALL / 2, 1 - (wide / 2 + (lying ? 18 : 60)) / width, top + (lying ? 4 : 26) + high / 2)
  }
  if (upright) {
    const wide = step === 'sky' ? 0.56 : 0.5, x = step === 'sky' ? 0.69 : 0.585
    return fit(wide, x, 0.012, 0.5, step === 'sky' ? 0 : height * 0.2)
  }
  // Room is kept for the slow sway of the eye, so that the edge of the canvas never comes into view.
  const full = step === 'sky' || step === 'fly' ? 0.93 : 0.78
  const wide = Math.min(full, 0.72 * aspect)
  return fit(wide, step === 'sky' || step === 'fly' ? 0.497 : 0.57, 0.012, 0.5, 0)
}

const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n))
export const smooth = (n: number) => { const u = clamp(n); return u * u * (3 - 2 * u) }

/** Past the cypress, over the roofs, up into the whirl. Every point looks ahead: the backs of things never show. */
const ROUTE: readonly { at: number; eye: Vec3 }[] = [
  { at: 0, eye: [0, 0, AWAY] },
  { at: 0.34, eye: [0.05, -0.1, 1.02] },
  { at: 0.6, eye: [0.075, -0.085, 0.6] },
  { at: 0.81, eye: [0.045, 0.03, 0.3] },
  { at: 1, eye: [0.0117, 0.1147, 0.1] },
]
/** The eye on its way in: 0 in front of the painting, 1 inside the whirl. */
export function flight(progress: number): { eye: Vec3; pitch: number; yaw: number; roll: number; wide: number } {
  const u = clamp(progress), i = Math.max(0, Math.min(ROUTE.length - 2, ROUTE.findIndex(stop => stop.at > u) - 1 < 0 ? ROUTE.length - 2 : ROUTE.findIndex(stop => stop.at > u) - 1))
  const a = ROUTE[Math.max(0, i - 1)], b = ROUTE[i], c = ROUTE[i + 1], d = ROUTE[Math.min(ROUTE.length - 1, i + 2)]
  const span = c.at - b.at, t = (u - b.at) / span
  const eye = b.eye.map((v, k) => {
    const m0 = i === 0 ? 0 : (c.eye[k] - a.eye[k]) / (c.at - a.at) * span, m1 = i === ROUTE.length - 2 ? 0 : (d.eye[k] - b.eye[k]) / (d.at - b.at) * span
    return (2 * t ** 3 - 3 * t ** 2 + 1) * v + (t ** 3 - 2 * t ** 2 + t) * m0 + (-2 * t ** 3 + 3 * t ** 2) * c.eye[k] + (t ** 3 - t ** 2) * m1
  }) as Vec3
  // Look at the bottom of the whirl, more firmly the closer we are.
  const goal = place(WHIRL[0], WHIRL[1], -0.4), hold = smooth(u / 0.7)
  const away = eye[2] - goal[2]
  return {
    eye, pitch: Math.atan2(goal[1] - eye[1], away) * hold, yaw: Math.atan2(goal[0] - eye[0], away) * hold,
    roll: 0.3 * smooth((u - 0.5) / 0.5), wide: smooth(u / 0.9),
  }
}

/**
 * Which way the hand last went over each spot of the sky, and how much of that is left. The painter turns each stroke
 * from Van Gogh's direction towards this one by the share `w`; when `w` runs out, his direction is back.
 */
export class HandField {
  readonly cols: number; readonly rows: number
  readonly x: Float32Array; readonly y: Float32Array; readonly w: Float32Array
  constructor(cols = 120, rows = Math.round(120 * SKY)) {
    this.cols = cols; this.rows = rows
    this.x = new Float32Array(cols * rows); this.y = new Float32Array(cols * rows); this.w = new Float32Array(cols * rows)
  }
  /** The hand went from one spot to another, in painting units. */
  push(x0: number, y0: number, x1: number, y1: number, radius = 0.07) {
    const dx = x1 - x0, dy = y1 - y0, length = Math.hypot(dx, dy)
    if (length < 1e-5) return
    const ux = dx / length, uy = dy / length, force = clamp(length / (radius * 0.35)), cell = 1 / this.cols, reach = radius * 2.1
    const c0 = Math.max(0, Math.floor((Math.min(x0, x1) - reach) / cell)), c1 = Math.min(this.cols - 1, Math.ceil((Math.max(x0, x1) + reach) / cell))
    const r0 = Math.max(0, Math.floor((Math.min(y0, y1) - reach) / cell)), r1 = Math.min(this.rows - 1, Math.ceil((Math.max(y0, y1) + reach) / cell))
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const px = (c + 0.5) * cell, py = (r + 0.5) * cell, along = clamp((px - x0) * ux + (py - y0) * uy, 0, length)
      const far = Math.hypot(px - x0 - ux * along, py - y0 - uy * along) / radius, touch = Math.exp(-(far ** 2) * 1.2) * force
      if (touch < 0.004) continue
      const i = r * this.cols + c, kept = this.w[i] * (1 - touch)
      const nx = this.x[i] * kept + ux * touch, ny = this.y[i] * kept + uy * touch, n = Math.hypot(nx, ny) || 1
      this.x[i] = nx / n; this.y[i] = ny / n; this.w[i] = Math.min(1, this.w[i] + (1 - this.w[i]) * touch)
    }
  }
  /** Lets go, a little at a time. Slower while the hand is still down. Returns what is left in the strongest spot. */
  settle(seconds: number, held: boolean) {
    const loss = seconds / (held ? 16 : 5.5); let most = 0
    for (let i = 0; i < this.w.length; i++) { const w = this.w[i] = Math.max(0, this.w[i] - loss); if (w > most) most = w }
    return most
  }
  clear() { this.w.fill(0) }
}

/** The direction a stroke takes: from its own towards the hand's, round the shorter way. */
export function turned(own: readonly [number, number], hand: readonly [number, number], share: number): [number, number] {
  const angle = Math.atan2(own[0] * hand[1] - own[1] * hand[0], own[0] * hand[0] + own[1] * hand[1]) * smooth(share)
  const c = Math.cos(angle), s = Math.sin(angle)
  return [own[0] * c - own[1] * s, own[0] * s + own[1] * c]
}

/** The hand the button borrows when nobody has touched the sky: a wide S across it, `t` from 0 to 1. */
export function borrowedHand(t: number, upright: boolean): [number, number] {
  const x = upright ? 0.4 + 0.36 * t : 0.36 + 0.5 * t
  return [x, 0.3 - 0.12 * Math.sin(t * Math.PI * 2)]
}
