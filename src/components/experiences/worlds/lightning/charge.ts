import { clamp, random, smooth } from './model'
import type { Lens } from './view'
import { upright } from './places'

/** Projected opening inside the tower, in CSS pixels. The density perturbation
 * at its edge is applied to the clouds, not to the actual collision locations. */
export function aperture(l: Lens, opening: number) {
  const tall = upright(l.width, l.height)
  const x = l.cx - (tall ? 0 : l.width * 0.018),
    y = l.skyBase - l.skyScale * 0.49
  const w = Math.min(l.width * (tall ? 0.436 : 0.277), l.skyScale * 0.855) * (0.14 + smooth(opening) * 0.86)
  const h = l.skyScale * (tall ? 0.54 : 0.485) * (0.74 + 0.26 * opening)
  return { x, y, w, h }
}
export function seeds() {
  const r = random(7874)
  return Array.from({ length: 21 }, (_, i) => ({
    x: ((i % 4) - 1.5) * 0.365 + 0.25 * (r() - 0.5),
    y: ((Math.floor(i / 4) % 3) - 1) * 0.2 + 0.15 * (r() - 0.5),
    direction: r() < 0.5 ? -1 : 1,
    size: i < 4 ? 0.93 + r() * 0.19 : i < 8 ? 0.54 + r() * 0.27 : 0.24 + 0.24 * r(),
    when: (i * 0.2673 + 0.057) % 1,
    speed: 0.76 + r() * 0.43,
    twist: r() * Math.PI * 2,
  }))
}
export type Pair = ReturnType<typeof seeds>[number]
/** Strands of rising air and heavier falling graupel. At t = 0.48 the two
 * particles occupy the same point. Both leave with an equal opposite charge. */
export function collision(pair: Pair, age: number) {
  const t = age - 0.48,
    k = pair.direction
  const turn = t * 0.45 + Math.sin(t * 4.1) * 0.12
  const crystal = { x: pair.x + k * (turn * 0.59 + Math.sin(t * 8) * 0.034), y: pair.y - t * 1.93 }
  const pellet = { x: pair.x - k * (turn * 0.38 + Math.max(t, 0) * 0.31), y: pair.y + t * 1.76 }
  const spark = 1 - smooth(Math.abs(t) / 0.063)
  const transferred = smooth(t / 0.051)
  return { crystal, pellet, spark, transferred, opacity: smooth(age / 0.16) * smooth((1 - age) / 0.2) }
}
export function advanceCloud(charge: number, wind: number, elapsed: number) {
  // A saturating number of separated pairs; an illustrative fraction, not coulombs.
  return clamp(1 - (1 - charge) * Math.exp(-wind * elapsed * 1.26))
}
export function crown(width: number, height: number) {
  const tall = upright(width, height)
  const size = Math.min(width * (tall ? 0.249 : 0.117), height * (tall ? 0.147 : 0.19))
  return { x: width * (tall ? 0.998 : 0.984), y: height - (tall ? Math.min(90, height * 0.137) : 0.092 * size), size }
}
