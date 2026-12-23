/**
 * Where the Sun and Moon really are on any date (Astronomy Engine, MIT licence),
 * and how close each new or full Moon comes to an eclipse.
 *
 * Scene axes, shared with eclipses-model: the Earth sits at the origin and one unit is
 * its radius; the Sun lies far off along -x, y points north of the Earth's yearly
 * path, and the Moon circles anticlockwise seen from +y.
 */
import { Body, EclipticGeoMoon, Equator, Illumination, KM_PER_AU, MakeTime, Observer, SearchMoonPhase, SiderealTime, SunPosition } from 'astronomy-engine'
import { Matrix4, Vector3 } from 'three'
import { coveredShare } from './besselian'
import { KM_PER_UNIT, R_EARTH_SHADOW, R_SUN, createEclipseState, measure, type EclipseKind } from './eclipses-model'
import type { Star } from './sky'

const RAD = Math.PI / 180
export type Place = { /** Moon in the scene. */ moon: Vector3; /** Distance to the Sun, Earth radii. */ sun: number; /** Moon ahead of the Sun, radians, 0 to 2 pi. */ phase: number }

/** `tilt` 1 is the real orbit; 0 lays it flat in the plane of the Earth's path. */
export function placeAt(time: number, tilt = 1, out = new Vector3()): Place {
  const at = MakeTime(new Date(time)), m = EclipticGeoMoon(at), s = SunPosition(at)
  const ahead = (m.lon - s.elon) * RAD, up = m.lat * RAD * tilt, far = m.dist * KM_PER_AU / KM_PER_UNIT
  out.set(-Math.cos(ahead) * Math.cos(up), Math.sin(up), Math.sin(ahead) * Math.cos(up)).multiplyScalar(far)
  return { moon: out, sun: Math.hypot(s.vec.x, s.vec.y, s.vec.z) * KM_PER_AU / KM_PER_UNIT, phase: ((ahead % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) }
}

/** Turns directions fixed to the spinning Earth (x to 0° E, z to the north pole) into the scene. */
export function earthTurn(time: number, out = new Matrix4()): Matrix4 {
  const at = MakeTime(new Date(time)), spin = SiderealTime(at) * 15 * RAD, tilt = (23.4393 - 0.0130042 * at.tt / 36525) * RAD, sun = SunPosition(at).elon * RAD
  const ce = Math.cos(tilt), se = Math.sin(tilt), cl = Math.cos(sun), sl = Math.sin(sun)
  const place = (x: number, y: number, z: number) => {
    const ex = Math.cos(spin) * x - Math.sin(spin) * y, ey = Math.sin(spin) * x + Math.cos(spin) * y, qy = ce * ey + se * z, qz = -se * ey + ce * z
    return new Vector3(-(cl * ex + sl * qy), qz, -sl * ex + cl * qy)
  }
  return out.makeBasis(place(1, 0, 0), place(0, 1, 0), place(0, 0, 1))
}

/** One new or full Moon at its closest to an eclipse. */
export type Meeting = { time: number; kind: EclipseKind; /** How far the shadow passes from its target's centre, Earth radii, north positive. */ miss: number; moon: Vector3 }

/** Every new Moon (0) or full Moon (180) of a year. */
export function meetings(year: number, phase: 0 | 180, tilt = 1): Meeting[] {
  const list: Meeting[] = [], end = Date.UTC(year + 1, 0, 1), s = createEclipseState()
  for (let from = Date.UTC(year, 0, 1); ;) {
    const found = SearchMoonPhase(phase, new Date(from), 40)
    if (!found || found.date.getTime() >= end) return list
    const centre = found.date.getTime()
    const look = (t: number) => { const p = placeAt(t, tilt); measure(p.moon, p.sun, s); return phase ? s.shadowOffset : s.axisMiss }
    let a = centre - 5 * 3_600_000, b = centre + 5 * 3_600_000
    for (let i = 0; i < 36; i++) { const p = a + (b - a) * 0.382, q = a + (b - a) * 0.618; if (look(p) < look(q)) b = q; else a = p }
    const time = (a + b) / 2, miss = look(time), place = placeAt(time, tilt)
    list.push({ time, kind: s.kind, miss: miss * Math.sign(place.moon.y || 1), moon: place.moon })
    from = centre + 20 * 86_400_000
  }
}

/** Sidereal angle at Greenwich, radians. */
export const siderealAngle = (time: number) => SiderealTime(MakeTime(new Date(time))) * 15 * RAD

const shade = createEclipseState()
/** How far a lunar eclipse has got: share of the Moon in the dark shadow, and share of the Sun hidden from the middle of the Moon. */
export function moonShade(time: number): { dark: number; hidden: number } {
  const { moon, sun } = placeAt(time), long = moon.length(), size = R_SUN / (sun + long) * long
  return { dark: measure(moon, sun, shade).umbralCoverage, hidden: moon.x > 0 ? coveredShare(Math.hypot(moon.y, moon.z) / size, R_EARTH_SHADOW / size) : 0 }
}
/** Whether the Earth and its air hide the whole Sun from the middle of the Moon. */
export const sunGone = (time: number) => moonShade(time).hidden >= 1
/** The moment between `lit` and `dark` when the last of the Sun goes behind the Earth. */
export function sunGoesAt(lit: number, dark: number): number {
  for (let i = 0; i < 24; i++) { const middle = (lit + dark) / 2; if (sunGone(middle)) dark = middle; else lit = middle }
  return dark
}

/** The five planets the eye can see, as extra stars. */
export function planetsAt(time: number): Star[] {
  const at = MakeTime(new Date(time)), here = new Observer(0, 0, 0)
  return ([[Body.Mercury, 0.4], [Body.Venus, 0.1], [Body.Mars, 1], [Body.Jupiter, 0.45], [Body.Saturn, 0.6]] as const).map(([body, warm]) => {
    const q = Equator(body, at, here, true, true)
    return { ra: q.ra * 15 * RAD, dec: q.dec * RAD, mag: Illumination(body, at).mag, warm }
  })
}
