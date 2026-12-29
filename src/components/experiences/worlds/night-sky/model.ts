import {
  BaryState, Body, C_AUDAY, Illumination, KM_PER_AU, Observer,
  Refraction, Rotation_EQJ_HOR, SiderealTime, type AstroTime,
} from 'astronomy-engine'
import { Epoch, meridianOffset, topocentric } from './ephemeris.ts'
import { RECORD } from './starRows.ts'
export { RECORD }

export const RAD = Math.PI / 180
export const SIDEREAL_MS = 86_164_091
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const wrap = (deg: number) => deg - 360 * Math.floor(deg / 360)
export type Vec = [number, number, number]
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export function unit(x: number, y: number, z: number): Vec {
  const k = 1 / Math.hypot(x, y, z)
  return [k * x, k * y, k * z]
}

/** Astronomy Engine's right-handed horizon basis is north, WEST, up. Azimuth increases east. */
export function direction(az: number, alt: number): Vec {
  const a = az * RAD, b = alt * RAD
  return [Math.cos(a) * Math.cos(b), -Math.sin(a) * Math.cos(b), Math.sin(b)]
}
export function horizontal([x, y, z]: Vec) {
  const az = wrap(Math.atan2(-y, x) / RAD)
  const alt = Math.atan2(z, Math.hypot(x, y)) / RAD
  const apparent = alt + Refraction('normal', alt)
  return { az, alt, apparent, ray: direction(az, apparent) }
}

export function skyAt(date: Date, lat: number, lon: number) {
  const time = new Epoch(date), observer = new Observer(lat, lon + meridianOffset(time), 0)
  const v = BaryState(Body.Earth, time)
  return {
    time, observer,
    // Column-major. Includes precession, nutation and apparent sidereal time.
    rotation: Rotation_EQJ_HOR(time, observer).rot.flat(),
    velocity: [v.vx / C_AUDAY, v.vy / C_AUDAY, v.vz / C_AUDAY] as Vec,
    pole: direction(0, lat),
  }
}
export type Sky = ReturnType<typeof skyAt>

export function rotate(m: number[], [x, y, z]: Vec): Vec {
  return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]
}

/** Keep the result unwrapped at the seam, including when dragging backwards. */
export function spinFrom(start: AstroTime, ms: number) {
  const delta = (SiderealTime(start.AddDays(ms / 86_400_000)) - SiderealTime(start)) / 24
  return -2 * Math.PI * (delta + Math.round(ms / SIDEREAL_MS - delta))
}

export type Star = {
  hip: number
  ra: number
  dec: number
  east: number
  north: number
  mag: number
  bv: number
}
export function readStar(view: DataView, index: number): Star {
  const i = index * RECORD
  const u24 = (at: number) => view.getUint16(at, true) + view.getUint8(at + 2) * 65536
  const photometry = view.getUint16(i + 13, true)
  return {
    hip: u24(i),
    ra: u24(i + 3) / 0xffffff * 360,
    dec: u24(i + 6) / 0xffffff * 180 - 90,
    east: view.getInt16(i + 9, true) / 4,
    north: view.getInt16(i + 11, true) / 4,
    mag: ((photometry & 1023) - 150) / 100,
    bv: ((photometry >> 10) - 8) / 20,
  }
}

/** Linear space motion in the tangent plane from Hipparcos epoch J1991.25.
 * μɑ* already includes cos(δ). Adding Earth velocity / c before normalising
 * gives annual aberration to first order. Omit radial motion and parallax. */
export function starVector(sky: Sky, star: Star): Vec {
  const a = star.ra * RAD, d = star.dec * RAD
  const step = (sky.time.tt / 365.25 + 8.75) * RAD / 3_600_000
  const x = Math.cos(a), y = Math.sin(a), z = Math.sin(d)
  const r = Math.cos(d) - z * star.north * step
  const [vx, vy, vz] = sky.velocity
  return unit(x * r - y * star.east * step + vx, y * r + x * star.east * step + vy, z + Math.cos(d) * star.north * step + vz)
}

/** Sorted by V magnitude. This is also the GPU buffer used for long exposures. */
export function catalogue(data: ArrayBuffer, sky: Sky) {
  if (data.byteLength === 0 || data.byteLength % RECORD) throw Error('Invalid star catalogue')
  const view = new DataView(data), count = data.byteLength / RECORD
  const points = new Float32Array(5 * count)
  for (let i = 0; i < count; ++i) {
    const star = readStar(view, i)
    points.set(starVector(sky, star), 5 * i)
    points[5 * i + 3] = star.mag
    points[5 * i + 4] = star.bv
  }
  return points
}

export function bodyAt(sky: Sky, body: Body) {
  const { vec, dist } = topocentric(body, sky.time, sky.observer)
  const position = rotate(sky.rotation, [vec.x, vec.y, vec.z])
  return { ...horizontal(position), position, dist }
}

/** Angle at the Moon between light source and observer. Works through new moon. */
export function lunarLight(sun: Vec, moon: Vec) {
  const towardSun = unit(sun[0] - moon[0], sun[1] - moon[1], sun[2] - moon[2])
  const towardEarth = unit(-moon[0], -moon[1], -moon[2])
  const fraction = clamp((1 + dot(towardSun, towardEarth)) * .5, 0, 1)
  return { towardSun, fraction }
}

// A colour index for display only. Magnitudes come from the ephemeris.
export const PLANETS = [[Body.Mercury, .9], [Body.Venus, .8], [Body.Mars, 1.4], [Body.Jupiter, .8], [Body.Saturn, 1]] as const
export const sunRadius = (au:number) => Math.asin(695700 / (au * KM_PER_AU))

export function lightsAt(sky: Sky) {
  const sun = bodyAt(sky, Body.Sun), moon = bodyAt(sky, Body.Moon)
  const planets = new Float32Array(PLANETS.length * 5)
  PLANETS.forEach(([body, colour], i) => {
    const { vec } = topocentric(body, sky.time, sky.observer)
    planets.set(unit(vec.x, vec.y, vec.z), i * 5)
    planets.set([Illumination(body, sky.time).mag, colour], i * 5 + 3)
  })
  return {
    sun, moon, planets, ...lunarLight(sun.position, moon.position),
    moonRadius: Math.asin(1737.4 / (moon.dist * KM_PER_AU)),
    sunRadius: sunRadius(sun.dist),
  }
}
