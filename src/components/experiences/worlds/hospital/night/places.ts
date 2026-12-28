import layout from './layout.json'
import { BEDS, SEATS, type Spot } from './model'

/** Floors by storey: 0 is the basement, 1 the emergency department, 4 and 5 the wards. Metres. */
export const FLOORS: readonly number[] = [-3.9, 0, 4, 7.7, 11.4, 15.1]
export const LIFT = 10.2
export const bays = layout.bays
export type Place = {
  floor: number; x: number; z: number
  /** Facing: 0 looks at the reader, a quarter turn looks right. */
  yaw?: number
  pose?: 'stand' | 'sit' | 'lie' | 'work' | 'gone'
  /** Height above the floor, and which side the head lies on. */
  lift?: number; flip?: number
  /** Turns taken between the corridor and here. */
  by?: readonly (readonly [number, number])[]
}
/** Where people walk along each floor. */
export const lane = (floor: number) => floor === 1 ? -.95 : -1.3

export const extraBay = { floor: 1, x: -7.1, z: -1.75 }
/** The bed put up on the ward stands in front of the nurses' desk, where it can be seen whole. */
export const wardOf = (n: number) => n === BEDS ? { floor: 4, x: layout.extra[0], z: -2.2, flip: 1 }
  : { floor: n < 6 ? 4 : 5, x: bays[n % 6], z: layout.bedZ, flip: n % 2 ? -1 : 1 }

export function placeOf(spot: Spot): Place {
  switch (spot.at) {
    case 'away': return { floor: 1, x: -29, z: -1.7, pose: 'gone' }
    case 'desk': return { floor: 1, x: -10.35, z: -4.05, yaw: -Math.PI / 2 }
    case 'seat': {
      if (spot.n >= SEATS) return { floor: 1, x: -10 + .56 * (spot.n - SEATS), z: -1.9, yaw: .3 }
      const [x, z] = layout.seats[spot.n]
      return { floor: 1, x, z: z - .02, pose: 'sit', by: spot.n < 6 ? undefined : [[-10.45, -4.35], [x, -4.35]] }
    }
    case 'bay': return spot.n >= bays.length ? { ...extraBay, pose: 'lie' } : { floor: 1, x: bays[spot.n], z: layout.bedZ, pose: 'lie' }
    case 'scan': return { floor: 0, x: -2.2, z: -2.62, yaw: -Math.PI / 2, lift: .27, pose: 'lie' }
    case 'ward': return { ...wardOf(spot.n), pose: 'lie' }
  }
}

export type Point = [x: number, y: number, z: number]
/** Along the corridor, by lift if it is another floor, never through a wall. */
export function route(from: Place, at: Point | null, to: Place): Point[] {
  const a = lane(from.floor), b = lane(to.floor), y0 = FLOORS[from.floor], y1 = FLOORS[to.floor]
  const start: Point = at ?? [from.x, y0, from.z], out: Point[] = [start]
  if (!at) for (const [x, z] of [...(from.by ?? [])].reverse()) out.push([x, y0, z])
  out.push([out[out.length - 1][0], y0, a])
  if (from.floor !== to.floor) out.push([LIFT, y0, a], [LIFT, y0, -3.45], [LIFT, y1, -3.45], [LIFT, y1, b])
  const last = to.by?.[0]?.[0] ?? to.x
  out.push([last, y1, b])
  for (const [x, z] of to.by ?? []) out.push([x, y1, z])
  out.push([to.x, y1, to.z])
  return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1], p[2] - out[i - 1][2]) > .01)
}
export function lengthOf(points: Point[]) {
  let sum = 0
  for (let i = 1; i < points.length; i++) sum += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2])
  return sum
}
/** The point a given distance along, and the way it is heading there. */
export function along(points: Point[], s: number): { p: Point; dir: Point } {
  let left = Math.max(0, s)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (left <= d || i === points.length - 1) {
      const k = d ? Math.min(1, left / d) : 1
      return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], dir: [(b[0] - a[0]) / (d || 1), (b[1] - a[1]) / (d || 1), (b[2] - a[2]) / (d || 1)] }
    }
    left -= d
  }
  return { p: points[0], dir: [0, 0, 1] }
}

const probe = Uint8Array.from(atob(layout.probe), c => c.charCodeAt(0))
const COLUMNS = 33, ROWS = [-1.25, -3.1, -4.7]
/** Light falling on the floor here, from the bake: room lamps, the nurses' lamp, the sky. */
export function lightAt(floor: number, x: number, z: number, out: Float32Array, o: number) {
  const outside = x < -12.2
  const u = Math.min(COLUMNS - 1.001, Math.max(0, (Math.min(11.8, Math.max(-11.8, x)) + 12) / .75)), i = Math.floor(u), f = u - i
  const v = z > ROWS[1] ? Math.min(1, Math.max(0, (ROWS[0] - z) / (ROWS[0] - ROWS[1]))) : 1 + Math.min(1, (ROWS[1] - z) / (ROWS[1] - ROWS[2])), j = Math.min(1, Math.floor(v)), g = v - j
  for (let k = 0; k < 3; k++) {
    const at = (c: number, r: number) => (probe[((floor * 3 + r) * COLUMNS + c) * 3 + k] / 255) ** 2.2
    out[o + k] = (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
  }
  if (outside) { const far = Math.min(1, (-12.2 - x) / 7); out[o] *= 1 - far * .92; out[o + 2] = .5 }
}
