/** Three suns and one planet, worked out once from their start to the planet's end. Everything on screen reads from this. */
import { AU_KM, G, Integrator } from './gravity.ts'

const SUN_RADIUS = 695700 / AU_KM
/**
 * Ordinary small stars of type K0, K5 and M2. Mass, radius, light and temperature: Mamajek's table of dwarf stars (see SOURCE.md).
 * `glow` is how white light of that temperature looks next to daylight, linear, brightest channel 1.
 */
export const suns = [
  { id: 'white', mass: 0.88, radius: 0.813 * SUN_RADIUS, light: 0.4571, heat: 5270 },
  { id: 'orange', mass: 0.7, radius: 0.701 * SUN_RADIUS, light: 0.1738, heat: 4440 },
  { id: 'red', mass: 0.44, radius: 0.446 * SUN_RADIUS, light: 0.02884, heat: 3560 },
] as const
export const masses = suns.map(s => s.mass)
export const PLANET = 3
const BODIES = 4, N = BODIES * 3

/** x, y, z of the white, orange and red sun and the planet in AU, then their speeds in AU a day. */
export type Start = readonly number[]
export type End = 'thrown' | 'fell' | 'alive'

export class Course {
  /** Days at which the state is kept; closer together when bodies pass each other. */
  readonly times: Float64Array
  readonly states: Float64Array[]
  readonly end: End
  /** Day on which the planet is on its way out for good, or touches a sun. */
  readonly endsAt: number
  /** The sun it fell into. */
  readonly into: number
  readonly last: number

  /** `after` is how many days to follow a planet that was thrown out. */
  constructor(start: Start, days: number, after = 0, tolerance = 1e-13) {
    const state = Float64Array.from(start), machine = new Integrator(masses, BODIES, tolerance), times = [0], states = [state.slice()]
    let t = 0, end: End = 'alive', endsAt = days, into = -1, stop = days
    while (t < stop) {
      const step = Math.min(stop - t, this.pause(state)); machine.advance(state, step); t += step; times.push(t); states.push(state.slice())
      if (end !== 'alive') continue
      const hit = suns.findIndex((s, i) => gap(state, i, PLANET) < s.radius)
      if (hit >= 0) { end = 'fell'; endsAt = t; into = hit; break }
      if (leaving(state)) { end = 'thrown'; endsAt = t; stop = Math.min(days, t + after) }
    }
    this.times = Float64Array.from(times); this.states = states; this.end = end; this.endsAt = endsAt; this.into = into; this.last = t
  }

  /** Days until the next kept state: a small part of the time the closest pair needs to swing round each other. */
  private pause(s: Float64Array) {
    let best = 0.25
    for (let i = 0; i < PLANET; i++) for (let j = i + 1; j < BODIES; j++) { const r = gap(s, i, j), k = 0.0025 * r * r * r / (G * (masses[i] + (masses[j] ?? 0))); if (k < best) best = k }
    return Math.max(0.002, Math.sqrt(best))
  }

  /** Positions and speeds on any day, between two kept states. */
  at(day: number, out: Float64Array) {
    const { times, states } = this, t = Math.min(this.last, Math.max(0, day))
    let low = 0, high = times.length - 1
    while (high - low > 1) { const m = (low + high) >> 1; if (times[m] <= t) low = m; else high = m }
    const a = states[low], b = states[high], h = times[high] - times[low], u = h > 0 ? (t - times[low]) / h : 0, u2 = u * u, u3 = u2 * u
    for (let i = 0; i < N; i++) {
      const p = a[i], q = b[i], v = a[N + i] * h, w = b[N + i] * h
      out[i] = (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * v + (3 * u2 - 2 * u3) * q + (u3 - u2) * w
      out[N + i] = h > 0 ? ((6 * u2 - 6 * u) * (p - q) + (3 * u2 - 4 * u + 1) * v + (3 * u2 - 2 * u) * w) / h : a[N + i]
    }
    return out
  }
}

export function gap(s: Float64Array, i: number, j: number) { const x = s[i * 3] - s[j * 3], y = s[i * 3 + 1] - s[j * 3 + 1], z = s[i * 3 + 2] - s[j * 3 + 2]; return Math.sqrt(x * x + y * y + z * z) }

/** Far out and too fast for the suns to call it back. */
function leaving(s: Float64Array) {
  const x = s[9], y = s[10], z = s[11]; if (x * x + y * y + z * z < 9) return false
  let hold = 0; for (let i = 0; i < PLANET; i++) hold += (G * masses[i]) / gap(s, i, PLANET)
  return 0.5 * (s[N + 9] * s[N + 9] + s[N + 10] * s[N + 10] + s[N + 11] * s[N + 11]) > hold
}

/** The same start with one sun moved sideways by some kilometres. Everything else stays exactly the same. */
export function moved(start: Start, sun: number, km: number): Start { const s = [...start]; s[sun * 3] += km / AU_KM; return s }
