/**
 * One moment, seen from one spot on the planet: where each sun stands in the sky, how big and bright it is, how warm the ground is.
 * The ground view, its shadows, the thermometer and the view from space all read the same Moment, so they cannot disagree.
 */
import { PLANET, suns, type Course } from './course.ts'

export type Vec = [number, number, number]
const RAD = Math.PI / 180
/** Sunlight at the Earth, W/m². */
const SUNLIGHT = 1361
const STEFAN = 5.670374e-8

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec): Vec => { const l = Math.sqrt(dot(a, a)); return [a[0] / l, a[1] / l, a[2] / l] }

/** How the made-up planet turns, and where on it we stand. */
export type Spin = {
  /** Earth days for one turn. */
  days: number
  /** Direction of the axis in space, as longitude and latitude in degrees. */
  axis: [number, number]
  latitude: number
  /** Degrees already turned on day 0. */
  phase: number
}
export type Frame = { east: Vec; north: Vec; up: Vec }

/** Directions at our feet, seen from space. */
export function frameAt(spin: Spin, day: number): Frame {
  const [lon, lat] = spin.axis, axis: Vec = [Math.cos(lon * RAD) * Math.cos(lat * RAD), Math.sin(lon * RAD) * Math.cos(lat * RAD), Math.sin(lat * RAD)]
  const a = unit(cross(Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], axis)), b = cross(axis, a), turn = (spin.phase + (360 * day) / spin.days) * RAD, c = Math.cos(spin.latitude * RAD), s = Math.sin(spin.latitude * RAD)
  const up = [0, 1, 2].map(i => c * (Math.cos(turn) * a[i] + Math.sin(turn) * b[i]) + s * axis[i]) as Vec, east = unit(cross(axis, up))
  return { east, north: cross(up, east), up }
}

export type SunNow = {
  /** Direction from the planet: east, north, up. */
  way: Vec
  /** The same direction in space. */
  space: Vec
  /** AU. */
  away: number
  /** Width in the sky, degrees. */
  wide: number
  /** Degrees above the horizon and clockwise from north. */
  lift: number
  azimuth: number
  /** Light above the air, W/m². */
  light: number
}
export type Moment = {
  day: number
  suns: SunNow[]
  /** Suns and planet in space, AU. */
  places: Vec[]
  frame: Frame
  /** °C: the ground under our feet, and the air averaged over the whole planet. */
  ground: number
  air: number
  /** How far the land has frozen over or dried out, 0 to 1. */
  frost: number
  dry: number
  /** All light above the air, as a share of what the Earth gets. */
  light: number
}

/** Share of sunlight that comes through clear air to the ground, for a sun this many degrees up. */
export function comesThrough(lift: number) {
  if (lift <= -0.6) return 0
  const h = Math.max(lift, 0), thick = 1 / (Math.sin(h * RAD) + 0.50572 * (h + 6.07995) ** -1.6364)
  return Math.exp(-0.14 * thick ** 0.85) * Math.min(1, (lift + 0.6) / 1.2)
}

/** A course together with the spin of the planet and the heat of its ground. */
export class Sky {
  readonly course: Course
  readonly spin: Spin
  private warmth: Float32Array
  private state = new Float64Array(24)
  private step = 0.1

  /** `firstDay` is the air on day 0, °C. */
  constructor(course: Course, spin: Spin, firstDay = 24) {
    this.course = course; this.spin = spin
    // Air and shallow water of the whole planet, and a thin skin of ground where we stand.
    const n = Math.ceil(course.last / this.step) + 1, warmth = new Float32Array(n * 2); let air = firstDay + 273.15, ground = air
    for (let k = 0; k < n; k++) {
      const { all, here } = this.arriving(k * this.step)
      // Heat moves quickly when a sun is close, so the step is cut up.
      const parts = 1 + Math.min(400, Math.floor((all + here) / 300)), dt = (this.step * 86400) / parts
      for (let i = 0; i < parts; i++) {
        air += (dt * ((0.7 * all) / 4 - 0.61 * STEFAN * air ** 4)) / 1.5e7
        const skin = 3e6, gain = 0.7 * here + 12 * air, loss = 0.61 * STEFAN * ground ** 3 + 12
        ground = (ground + (dt * gain) / skin) / (1 + (dt * loss) / skin)
      }
      warmth[k * 2] = air; warmth[k * 2 + 1] = ground
    }
    this.warmth = warmth
  }

  /** Light on the planet as a whole and on our bit of ground, W/m². */
  private arriving(day: number) {
    const s = this.course.at(day, this.state), { up } = frameAt(this.spin, day); let all = 0, here = 0
    suns.forEach((sun, i) => { const x = s[i * 3] - s[9], y = s[i * 3 + 1] - s[10], z = s[i * 3 + 2] - s[11], r2 = x * x + y * y + z * z, light = (SUNLIGHT * sun.light) / r2, high = (x * up[0] + y * up[1] + z * up[2]) / Math.sqrt(r2); all += light; here += light * Math.max(0, high) * comesThrough(Math.asin(high) / RAD) })
    return { all, here }
  }

  at(day: number): Moment {
    const s = this.course.at(day, this.state), frame = frameAt(this.spin, day), places = [0, 1, 2, 3].map(i => [s[i * 3], s[i * 3 + 1], s[i * 3 + 2]] as Vec), home = places[PLANET]
    const now = suns.map((sun, i): SunNow => {
      const line: Vec = [places[i][0] - home[0], places[i][1] - home[1], places[i][2] - home[2]], away = Math.sqrt(dot(line, line)), space: Vec = [line[0] / away, line[1] / away, line[2] / away], way: Vec = [dot(space, frame.east), dot(space, frame.north), dot(space, frame.up)]
      return { way, space, away, wide: (2 * Math.asin(Math.min(1, sun.radius / away))) / RAD, lift: Math.asin(Math.max(-1, Math.min(1, way[2]))) / RAD, azimuth: ((Math.atan2(way[0], way[1]) / RAD) + 360) % 360, light: (SUNLIGHT * sun.light) / (away * away) }
    })
    const x = Math.min(this.warmth.length / 2 - 1.001, Math.max(0, day / this.step)), k = Math.floor(x), f = x - k, heat = (c: number) => this.warmth[k * 2 + c] * (1 - f) + this.warmth[k * 2 + 2 + c] * f - 273.15
    const air = heat(0), part = (from: number, to: number) => { const p = Math.min(1, Math.max(0, (air - from) / (to - from))); return p * p * (3 - 2 * p) }
    return { day, suns: now, places, frame, air, ground: heat(1), frost: part(-2, -30), dry: part(66, 104), light: now.reduce((sum, a) => sum + a.light, 0) / SUNLIGHT }
  }
}
