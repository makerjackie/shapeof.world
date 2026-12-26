/**
 * Where everything is, by the mission clock (seconds after range zero, 16 July 1969 13:32:00 UT).
 * Axes: the Earth's equator and equinox of 2000, kilometres from the middle of the Earth.
 * path.json is worked out by tools/fly_path.py from the positions in the Apollo 11 Mission Report.
 */
import * as T from 'three'
import type { Bodies } from './planets'
import { mix, RAD, vec } from './math'
import path from './path.json'

export const EARTH = 6371, MOON = 1737.4
const DAY0 = 2440418.5 + (13 + 32 / 60) / 24 - 2451545

const home = path.home as number[][]
const ship = path.ship as number[][], moons = path.moon as number[][], suns = path.sun as number[][]
export const coastFrom = ship[0][0], coastTo = ship[ship.length - 1][0]
/** A Hermite interpolation between position and velocity fixes, independent
 * of frame rate. The inbound journey has its own samples near each body. */
function onArc(points: number[][], get: number, out: T.Vector3) {
  const t = Math.min(points[points.length - 1][0], Math.max(points[0][0], get))
  let i = 1
  while (i < points.length - 1 && points[i][0] < t) i++
  const a = points[i - 1], b = points[i], w = b[0] - a[0], x = (t-a[0])/w, u = x*x, v = u*x
  const value = (k: number) => (2*v-3*u+1)*a[k] + (v-2*u+x)*w*a[k+3]
    + (3*u-2*v)*b[k] + (v-u)*w*b[k+3]
  return out.set(value(1), value(2), value(3))
}
export const shipAt = (get: number, out = vec()) => onArc(ship, get, out)
export const returnAt = (get: number, out = vec()) => onArc(home, get, out)
export const returnFrom = home[0][0], returnTo = home[home.length-1][0]
/** Kilometres a second, seen from the Earth. */
export function speedAt(get: number) { const t = Math.min(coastTo - 1, Math.max(coastFrom + 1, get)); return shipAt(t + 1).distanceTo(shipAt(t - 1)) / 2 }
export function moonAt(get: number, out = vec()) {
  const x = Math.min(moons.length - 1.001, Math.max(0, get / 14400)), i = Math.floor(x), f = x - i, at = (j: number, k: number) => moons[Math.min(moons.length - 1, Math.max(0, j))][k], c = (k: number) => { const p = [at(i - 1, k), at(i, k), at(i + 1, k), at(i + 2, k)]; if (!i) p[0] = 2 * p[1] - p[2]; return p[1] + (f / 2) * (p[2] - p[0] + f * (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3] + f * (3 * (p[1] - p[2]) + p[3] - p[0]))) }
  return out.set(c(1), c(2), c(3))
}
export const sunAt = (get: number, out = vec()) => {
  const i = get <= 388800 ? 0 : 1
  const f = i ? (get - 388800) / (705600 - 388800) : get / 388800
  const value = (k: number) => mix(suns[i][k], suns[i + 1][k], f)
  return out.set(value(0), value(1), value(2)).normalize()
}

/** Greenwich sidereal angle in radians. */
export const spin = (get: number) => (((280.46061837 + 360.98564736629 * (DAY0 + get / 86400)) % 360) + 360) % 360 * RAD
export function earthTurn(get: number, out = new T.Matrix3()) { const c = Math.cos(spin(get)), s = Math.sin(spin(get)); return out.set(c, s, 0, -s, c, 0, 0, 0, 1) }
const aboutZ = (a: number) => new T.Matrix3().set(Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1), aboutX = (a: number) => new T.Matrix3().set(1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a))
/** The Moon's own axes (IAU 2009, main terms). */
export function moonTurn(get: number, out = new T.Matrix3()) {
  const d = DAY0 + get / 86400, e1 = (125.045 - 0.0529921 * d) * RAD, e2 = (250.089 - 0.1059842 * d) * RAD, e3 = (260.008 + 13.0120009 * d) * RAD
  const a = 269.9949 - 3.8787 * Math.sin(e1) - 0.1204 * Math.sin(e2) + 0.07 * Math.sin(e3), b = 66.5392 + 1.5419 * Math.cos(e1) + 0.0239 * Math.cos(e2) - 0.0278 * Math.cos(e3), w = 38.3213 + 13.17635815 * d + 3.561 * Math.sin(e1) + 0.1208 * Math.sin(e2) - 0.0642 * Math.sin(e3)
  return out.copy(aboutZ((w % 360) * RAD)).multiply(aboutX((90 - b) * RAD)).multiply(aboutZ((90 + a) * RAD))
}
const ball = (lat: number, lon: number) => vec(Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD))
export type Spot = { at: T.Vector3; east: T.Vector3; north: T.Vector3; up: T.Vector3 }
function spot(turn: T.Matrix3, lat: number, lon: number, r: number, middle?: T.Vector3): Spot { const back = turn.clone().transpose(), up = ball(lat, lon).applyMatrix3(back), east = vec(-Math.sin(lon * RAD), Math.cos(lon * RAD), 0).applyMatrix3(back), at = up.clone().multiplyScalar(r); if (middle) at.add(middle); return { at, up, east, north: up.clone().cross(east) } }
export const overEarth = (get: number, lat: number, lon: number, high: number) => spot(earthTurn(get), lat, lon, EARTH + high)
export const overMoon = (get: number, lat: number, lon: number, high: number) => spot(moonTurn(get), lat, lon, MOON + high, moonAt(get))

/** Rows: the scene's x, y and z axes. With no frame the scene uses the same axes as above. */
export const frameOf = (s: Spot) => new T.Matrix3().set(s.east.x, s.east.y, s.east.z, s.up.x, s.up.y, s.up.z, -s.north.x, -s.north.y, -s.north.z)
export function setBodies(b: Bodies, get: number, eye: T.Vector3, frame?: T.Matrix3) {
  b.earth.copy(eye).negate(); moonAt(get, b.moon).sub(eye); sunAt(get, b.sun); earthTurn(get, b.earthTurn); moonTurn(get, b.moonTurn)
  if (frame) { b.earth.applyMatrix3(frame); b.moon.applyMatrix3(frame); b.sun.applyMatrix3(frame); const back = frame.clone().transpose(); b.earthTurn.multiply(back); b.moonTurn.multiply(back) }
  return b
}
