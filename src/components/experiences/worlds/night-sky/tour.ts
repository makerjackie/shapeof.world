import { AstroTime } from 'astronomy-engine'
import { camera, shiftedLens, type View } from './camera'
import { clamp, lightsAt, RAD, skyAt, type Sky } from './model'
import { dayNumber, DAY, type Site } from './calendar'
import type { Appearance } from './renderer'

export const chapters = ['tonight', 'lights', 'trails', 'south', 'seasons', 'ages', 'free'] as const
export type Chapter = (typeof chapters)[number]
export type Waypoint = { step: Chapter; lat: number; day: number; year: number }
export type Options = { lines: boolean; western: boolean; galaxy: boolean; city: boolean; red: boolean }
export type Moment = { ms: number; site: Site }

export const shanghai = { lat: 31.23333, lon: 121.46667 }
export const oldest = -5999,
  newest = 20000
export const ease = (value: number) => {
  const t = clamp(value, 0, 1)
  return t * t * (3 - 2 * t)
}
export const blend = (a: number, b: number, t: number) => a + (b - a) * t
export const seasonTime = (year: number, day: number) =>
  (dayNumber({ year, month: 1, day: 1 }) + Math.round(day)) * DAY + 13 * 3600000
export const daysInYear = (year: number) => (seasonTime(year + 1, 0) - seasonTime(year, 0)) / DAY
export function startingPoint(step: Chapter, year: number): Waypoint {
  return { step, lat: shanghai.lat, day: 28, year }
}

// The latitude experiment holds time and longitude fixed. Around October
// the southern meridian contains Crux and both Magellanic Clouds together.
export function tourSky(p: Waypoint, year: number, portrait: boolean) {
  if (p.step === 'south')
    return skyAt(new Date(dayNumber({ year, month: 10, day: 1 }) * DAY + 14 * 3600000), p.lat, shanghai.lon)
  if (p.step === 'seasons') return skyAt(new Date(seasonTime(year, p.day)), shanghai.lat, shanghai.lon)
  if (p.step !== 'ages') throw Error('Not a comparison field')
  // A fixed J2000 horizon, local sidereal angle 270 degrees. Only the mean
  // pole and proper motions evolve. Do not extrapolate the planetary theory.
  const lat = portrait ? 20 : 13.5,
    radians = lat * RAD,
    c = Math.cos(radians),
    s = Math.sin(radians)
  const sky = skyAt(new Date('2000-01-01T12:00Z'), lat, 0)
  sky.rotation = [0, -1, 0, s, 0, -c, c, 0, s]
  sky.velocity = [0, 0, 0]
  sky.time = new AstroTime((p.year - 2000) * 365.25)
  return sky
}

export function tourLens(p: Waypoint, sky: Sky, lights: ReturnType<typeof lightsAt>, aspect: number): View {
  const tall = aspect < 0.9,
    x = tall ? 0.5 : 0.623
  if (p.step === 'tonight' || p.step === 'free') return camera(sky, lights, tall, false)
  if (p.step === 'trails') return camera(sky, lights, tall, true)
  if (p.step === 'ages') {
    const alt = sky.observer.latitude + 23.4393,
      y = tall ? 0.536 : 0.438
    return {
      az: 0,
      alt,
      x,
      y,
      focal: Math.min(tall ? Math.min(aspect * 0.96, 0.442) : 1.2, (0.91 - y) / (2 * Math.tan(alt * RAD * 0.5))),
    }
  }
  if (p.step === 'south') {
    const t = ease((-p.lat - 0.4) / 29)
    const alt =
      blend(Math.max(23 + 0.39 * p.lat, 22), clamp(14 - 0.58 * p.lat, 19, 53), t) + 14 * ease((-p.lat - 54) / 36)
    const y = tall ? 0.497 : 0.455
    const crossing = 1 - ease(Math.abs(p.lat) / 34)
    const view = {
      az: 172 * t,
      alt,
      x: (tall ? 0.5 : 0.602) - 0.11 * crossing,
      y,
      focal: (0.91 - 0.143 * crossing - y) / (2 * Math.tan(alt * RAD * 0.5)),
    }
    const latitude = Math.abs(p.lat)
    if (latitude <= 35 || (tall && p.lat < 0)) return view
    // As latitude falls, Polaris must never climb in the frame, even
    // while the lens reframes from the zenith toward the horizon.
    const k = ease((latitude - 35) / (tall ? 16 : 37))
    const poleY = y - 2 * view.focal * Math.tan((latitude - alt) * RAD * 0.5)
    const targetY = tall ? 0.47 - (latitude - 35) * 0.0026 : 0.456 - (latitude - 35) * (p.lat > 0 ? 0.0047 : 0.0018)
    return shiftedLens(view, latitude, tall ? alt : blend(alt, 14, k), blend(poleY, targetY, k))
  }
  const seasonal = p.step === 'seasons'
  const alt = seasonal ? (tall ? 54.5 : 46) : tall ? 39 : 34
  const y = tall ? (seasonal ? 0.532 : 0.5) : seasonal ? 0.476 : 0.46
  const az = seasonal ? 180 : sky.observer.latitude < 0 ? 0 : 180
  return {
    az,
    alt,
    x: seasonal && tall ? 0.556 : x,
    y,
    focal: ((seasonal ? 0.918 : 0.904) - y) / (2 * Math.tan(alt * RAD * 0.5)),
  }
}

export function appearance(p: Waypoint, options: Options, tall: boolean, height: number): Appearance {
  const free = p.step === 'free',
    city = p.step === 'lights' || (free && options.city)
  const offset = height < 510 ? -0.049 : free && tall ? -0.037 : 0
  const equator = p.step === 'south' ? 1 - ease((Math.abs(p.lat) - 1.5) / 14) : 0
  return {
    city: Number(city),
    galaxy: free && !options.galaxy ? 0 : 1,
    relief: city ? 0.36 : 1 - 0.963 * equator,
    offset: offset + 0.031 * Number(city) + 0.111 * equator,
  }
}

export function betweenSkies(a: number[], b: number[], k: number) {
  if (k === 0 || k === 1) return k === 0 ? a : b
  // Axis-angle of B Aᵀ. The largest diagonal also works for a half turn.
  const m = Array.from({ length: 9 }, (_, i) => {
    const r = i % 3,
      c = Math.floor(i / 3)
    return b[r] * a[c] + b[r + 3] * a[c + 3] + b[r + 6] * a[c + 6]
  })
  const angle = Math.acos(clamp(0.5 * (m[0] + m[4] + m[8] - 1), -1, 1))
  if (angle < 1e-8) return b
  let x = m[5] - m[7],
    y = m[6] - m[2],
    z = m[1] - m[3]
  if (Math.abs(Math.PI - angle) < 1e-5) {
    const j = m[0] > m[4] ? (m[0] > m[8] ? 0 : 2) : m[4] > m[8] ? 1 : 2
    x = m[3 * j] + Number(j === 0)
    y = m[3 * j + 1] + Number(j === 1)
    z = m[3 * j + 2] + Number(j === 2)
  }
  const n = Math.hypot(x, y, z)
  if (!n) return b
  const axis = [x / n, y / n, z / n],
    c = Math.cos(k * angle),
    s = Math.sin(k * angle)
  const rotated = []
  for (let i = 0; i < 9; i += 3) {
    const dot = axis[0] * a[i] + axis[1] * a[i + 1] + axis[2] * a[i + 2]
    for (let j = 0; j < 3; ++j) {
      const u = (j + 1) % 3,
        v = (j + 2) % 3
      rotated.push(c * a[i + j] + s * (axis[u] * a[i + v] - axis[v] * a[i + u]) + (1 - c) * axis[j] * dot)
    }
  }
  return rotated
}
