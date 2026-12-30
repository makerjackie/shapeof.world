import { END, MOUTH, radius, START } from './model'

export type Chapter = 'court' | 'walk' | 'cross'
export type Pose = { yaw: number; travel: number; compare: number; centre: number }
export const HOME: Pose = { yaw: 0, travel: 0, compare: 0, centre: 0 }
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export const lerp = (a: number, b: number, t: number) => a + t * (b - a)
export function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// Clipped area of a centred circle in the positive quadrant of a rectangle.
// Integrate y = sqrt(r² - x²) only after it falls below the top of the box.
function quarter(x: number, y: number, r: number) {
  const hi = Math.min(x, r), lo = Math.min(hi, Math.sqrt(Math.max(0, r * r - y * y)))
  if (hi === lo) return lo * y
  const area = (s: number) => (s * Math.sqrt(Math.max(0, r * r - s * s)) + r * r * Math.asin(s / r)) / 2
  return lo * y + area(hi) - area(lo)
}

export function coverage(w: number, h: number, x: number, y: number, r: number) {
  if (r <= 0) return 0
  const area = quarter(x, y, r) + quarter(w - x, y, r) + quarter(x, h - y, r) + quarter(w - x, h - y, r)
  return clamp(area / (w * h))
}

export function frame(width: number, height: number, pose: Pose) {
  const { travel, yaw, compare, centre } = pose
  const tall = width < height * .9, short = height <= 510 && !tall
  const small = tall && height < 710
  const l = lerp(START, END, travel)
  const r = radius(l)
  // Shift the film plane rather than aiming away from the hole. Its exact
  // circle on the observer's sky then stays a circle on the display as well.
  const mainX = tall ? .585 : .637
  const openY = tall ? (small ? .569 : .542) : short ? .44 : .426
  const size = Math.min(width * (tall ? .336 : .241), height * (tall ? small ? .219 : .243 : short ? .299 : .306))
  const pair = Math.min(width * (tall ? .284 : .207), height * (tall ? .202 : short ? .27 : .294))
  const q = smooth(0, .47, travel)
  const head = smooth(.25, .90, travel)
  const cx = width * lerp(lerp(mainX, .5, Math.max(q, centre)), tall ? .666 : .653, compare)
  const top = lerp(lerp(openY, tall ? .537 : .49, centre), tall ? .531 : .482, compare)
  const cy = height * (1 - lerp(top, tall ? .58 : .581, head))
  const f0 = lerp(size, pair, compare) * Math.sqrt(radius(START) ** 2 - 1)
  const f = lerp(f0, Math.min(height * (tall ? .63 : .673), width * 1.12), head)
  // The caption sits above the comparison on a wide screen. Keep room
  // for a wrapped title and clear the bamboo chair on the right.
  const lift = tall ? Math.min(pair * .58, height * .079) : height * (short ? -.027 : .025)
  const flat = [width * (tall ? .17 : .159), cy + lift,
    pair * (tall ? .467 : .543) * Math.max(.0001, compare), compare]
  const angle = yaw + (tall ? .126 : -.095)
  const fraction = l >= -MOUTH.a ? 1 : coverage(width, height, cx, cy, f / Math.sqrt(r * r - 1))
  return { l, r, f, cx, cy, width, height, flat, angle, yaw, fraction }
}
export type Frame = ReturnType<typeof frame>
