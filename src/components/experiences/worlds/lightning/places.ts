import { clamp, mix, type Point } from './model'
import type { Location } from './acoustics'

/** One drawing of the suggested current paths, in display seconds. */
export const CURRENT_SECONDS = 2.18
export const SPOTS = ['house', 'car', 'tree', 'field', 'river'] as const
export type Spot = (typeof SPOTS)[number]

export function upright(w: number, h: number) {
  return w / h < 0.9 || (w <= 720 && h > 510)
}
export function mapFrame(w: number, h: number) {
  const tall = upright(w, h)
  return {
    x: w * (tall ? 0.485 : 0.614),
    y: h * (tall ? 0.598 : 0.524),
    s: tall ? Math.min(w / 3240, h / 6190) : Math.min(w / 6910, h / 4410),
  }
}
export function landing(w: number, h: number, p: Point): Location {
  const frame = mapFrame(w, h)
  return { east: Math.round((p.x - frame.x) / frame.s), north: Math.round((frame.y - p.y) / frame.s) }
}
export function locate(w: number, h: number, q: Location) {
  const frame = mapFrame(w, h)
  return { x: frame.x + q.east * frame.s, y: frame.y - q.north * frame.s }
}
export const FIRST: Location = { east: 962, north: 365 }

// Orthographic view in metres. Y in the layout plane is the foreshortened
// coordinate along the ground. Project the feet, not the roofs, when dragging.
export const SIN = 0.546,
  COS = Math.sqrt(1 - SIN * SIN)
export type Clearing = ReturnType<typeof clearing>
export function clearing(w: number, h: number) {
  const tall = upright(w, h)
  const unit = tall ? Math.min(w / 22.85, (h * 0.535) / 24) : Math.min((w * 0.664) / 35.3, (h * 0.7) / 18.7)
  const x = w * (tall ? 0.494 : 0.658),
    y = h * (tall ? 0.589 : 0.536)
  const at = (u: number, v: number) => ({ x: u, y: v / SIN })
  const house = at(tall ? -4.75 : -10.6, tall ? -5.16 : -2.03)
  const tree = at(tall ? 5.45 : 9.3, tall ? -4.7 : -0.73)
  const car = at(tall ? -4.9 : -4.97, tall ? 1.41 : 3.74)
  const field = at(tall ? 2.74 : 1.47, tall ? 2.17 : -0.59)
  const bank = (u: number) => (tall ? 8.05 : 6.8) - 0.175 * u + 0.55 * Math.sin(0.49 * u + 0.7) + 0.14 * Math.sin(u * 2.11)
  const river = at(tall ? -0.4 : 6.4, bank(tall ? -0.4 : 6.4) - 0.39)
  const door = { x: house.x, y: house.y + 2.72 }
  const targets = { house: door, car, tree: { x: tree.x - 2.035, y: tree.y + 1.86 }, field, river }
  const screen = (p: Point, height = 0) => ({ x: x + p.x * unit, y: y + (p.y * SIN - height * COS) * unit })
  const ground = (p: Point) => ({
    x: clamp((p.x - x) / unit, tall ? -9.65 : -16.88, tall ? 9.65 : 15.5),
    y: clamp((p.y - y) / unit, tall ? -8.2 : -5, tall ? 9 : 7) / SIN,
  })
  const near = (p: Point, hit = false): Spot => {
    let best = Infinity,
      choice: Spot = 'field'
    for (const spot of SPOTS) {
      const q = targets[spot]
      let d = Math.hypot((p.x - q.x) * unit, (p.y - q.y) * unit * SIN)
      if (hit) {
        if (spot === 'tree')
          d =
            Math.hypot(Math.max(0, Math.abs(p.x - tree.x) - 2.78), Math.max(0, Math.abs((p.y - tree.y) * SIN + 2.98) - 4.23)) *
            unit
        if (spot === 'house')
          d =
            Math.hypot(
              Math.max(0, Math.abs(p.x - house.x) - 4.13),
              Math.max(0, Math.abs((p.y - house.y) * SIN + 1.28) - 2.58),
            ) * unit
        if (spot === 'car')
          d =
            Math.hypot(Math.max(0, Math.abs(p.x - car.x) - 2.08), Math.max(0, Math.abs((p.y - car.y) * SIN + 0.72) - 1.05)) *
            unit
      }
      if (spot === 'river') d = Math.max(0, bank(p.x) - p.y * SIN - 0.92) * unit * 1.7
      if (d < best) {
        best = d
        choice = spot
      }
    }
    return choice
  }
  return { unit, x, y, w, h, tall, house, tree, car, field, river, targets, bank, near, screen, ground }
}
export const between = (p: Point, q: Point, t: number) => ({ x: mix(p.x, q.x, t), y: mix(p.y, q.y, t) })
