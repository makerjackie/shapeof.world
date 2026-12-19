/**
 * Where the planets and the Moon are at the world's epoch (sun.ts: 2026-10-15 02:30 UTC).
 * Science decides position: these are ephemeris formulas, not art.
 *
 * - Planets: "Keplerian Elements for Approximate Positions of the Major Planets",
 *   E. M. Standish (JPL Solar System Dynamics), Table 1 (valid 1800–2050), mean ecliptic and
 *   equinox of J2000. Errors at this date: well under 0.1° for the inner planets, ≲ 0.5° for
 *   the outer ones — far below a pixel at the scales where they are seen.
 *   https://ssd.jpl.nasa.gov/planets/approx_pos.html
 * - Moon: Meeus, "Astronomical Algorithms" (2nd ed.), ch. 47, the largest periodic terms
 *   (~0.3° in longitude, ~0.2° in latitude, ~1000 km in distance), then precessed from the
 *   ecliptic of date to J2000 by the general precession in longitude.
 * - The Earth's own place comes from the hub's subsolar point (sun.ts, spike-graph.ts), not
 *   from here; `earthBaryLongitude` is only a cross-check (it agrees to ~0.5°).
 *
 * Every vector is in metres in the J2000 ecliptic frame (x: vernal equinox, z: ecliptic north).
 */
import { DEG, type Vec3 } from './math'

export const AU_M_EPH = 149_597_870_700

/** Julian centuries since J2000.0 (TT ≈ UT here; the 69 s difference is irrelevant). */
export function centuriesSinceJ2000(jd: number): number {
  return (jd - 2_451_545.0) / 36_525
}

type Elements = readonly [a: number, e: number, I: number, L: number, peri: number, node: number]
interface PlanetElements {
  at: Elements
  rate: Elements
}

/** Standish Table 1: a (au), e, I, L, ϖ, Ω (deg) at J2000 and per Julian century. */
export const PLANET_ELEMENTS: Readonly<Record<string, PlanetElements>> = {
  mercury: { at: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081] },
  venus: { at: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], rate: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418] },
  'earth-moon': { at: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0] },
  mars: { at: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343] },
  jupiter: { at: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106] },
  saturn: { at: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794] },
  uranus: { at: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589] },
  neptune: { at: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.02508219] },
}

function elementsAt(p: PlanetElements, T: number) {
  const v = p.at.map((x, i) => x + p.rate[i] * T)
  return { a: v[0], e: v[1], I: v[2] * DEG, L: v[3] * DEG, peri: v[4] * DEG, node: v[5] * DEG }
}

/** Solve Kepler's equation M = E − e·sin E (radians). */
export function solveKepler(M: number, e: number): number {
  let m = M % (2 * Math.PI)
  if (m > Math.PI) m -= 2 * Math.PI
  if (m < -Math.PI) m += 2 * Math.PI
  let E = m + e * Math.sin(m)
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E))
  return E
}

/** Position on the orbit (orbital-plane coordinates rotated into the J2000 ecliptic) for eccentric anomaly E. */
function orbitPoint(el: ReturnType<typeof elementsAt>, E: number): Vec3 {
  const w = el.peri - el.node
  const xp = el.a * (Math.cos(E) - el.e)
  const yp = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E)
  const cw = Math.cos(w)
  const sw = Math.sin(w)
  const cO = Math.cos(el.node)
  const sO = Math.sin(el.node)
  const cI = Math.cos(el.I)
  const sI = Math.sin(el.I)
  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp
  const z = sw * sI * xp + cw * sI * yp
  return [x * AU_M_EPH, y * AU_M_EPH, z * AU_M_EPH]
}

/** Heliocentric J2000-ecliptic position (m) of a planet at a Julian date. */
export function planetHeliocentric(name: string, jd: number): Vec3 {
  const el = elementsAt(PLANET_ELEMENTS[name], centuriesSinceJ2000(jd))
  return orbitPoint(el, solveKepler(el.L - el.peri, el.e))
}

/** The planet's whole orbit (osculating at jd) as `n` points (m), starting at its current position. */
export function planetOrbit(name: string, jd: number, n: number): Vec3[] {
  const el = elementsAt(PLANET_ELEMENTS[name], centuriesSinceJ2000(jd))
  const E0 = solveKepler(el.L - el.peri, el.e)
  const out: Vec3[] = []
  for (let i = 0; i < n; i++) out.push(orbitPoint(el, E0 + (i / n) * 2 * Math.PI))
  return out
}

/** Heliocentric ecliptic longitude (rad) of the Earth–Moon barycentre (cross-check of the Earth's place). */
export function earthBaryLongitude(jd: number): number {
  const p = planetHeliocentric('earth-moon', jd)
  return Math.atan2(p[1], p[0])
}

/** Geocentric J2000-ecliptic position of the Moon (m), Meeus ch. 47 main terms. */
export function moonGeocentric(jd: number): Vec3 {
  const T = centuriesSinceJ2000(jd)
  const Lp = 218.3164477 + 481267.88123421 * T
  const D = (297.8501921 + 445267.1114034 * T) * DEG
  const M = (357.5291092 + 35999.0502909 * T) * DEG
  const Mp = (134.9633964 + 477198.8675055 * T) * DEG
  const F = (93.272095 + 483202.0175233 * T) * DEG
  const lon =
    Lp + 6.289 * Math.sin(Mp) + 1.274 * Math.sin(2 * D - Mp) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * Mp) - 0.186 * Math.sin(M) - 0.114 * Math.sin(2 * F)
  const lat = 5.128 * Math.sin(F) + 0.281 * Math.sin(Mp + F) + 0.278 * Math.sin(Mp - F) + 0.173 * Math.sin(2 * D - F)
  const distKm = 385001 - 20905 * Math.cos(Mp) - 3699 * Math.cos(2 * D - Mp) - 2956 * Math.cos(2 * D) - 570 * Math.cos(2 * Mp)
  // Ecliptic of date → J2000: subtract the general precession in longitude (5029.0966″ per century).
  const l = (lon - (5029.0966 / 3600) * T) * DEG
  const b = lat * DEG
  const r = distKm * 1000
  return [r * Math.cos(b) * Math.cos(l), r * Math.cos(b) * Math.sin(l), r * Math.sin(b)]
}

/** Planet data used by the solar-system level (NSSDCA fact sheet: equatorial radius, geometric albedo). */
export const PLANETS: readonly { id: string; zh: string; en: string; radiusM: number; albedo: number; rgb: [number, number, number] }[] = [
  { id: 'mercury', zh: '水星', en: 'Mercury', radiusM: 2.4397e6, albedo: 0.142, rgb: [0.62, 0.58, 0.54] },
  { id: 'venus', zh: '金星', en: 'Venus', radiusM: 6.0518e6, albedo: 0.689, rgb: [0.95, 0.88, 0.72] },
  { id: 'mars', zh: '火星', en: 'Mars', radiusM: 3.3962e6, albedo: 0.17, rgb: [0.85, 0.5, 0.32] },
  { id: 'jupiter', zh: '木星', en: 'Jupiter', radiusM: 7.1492e7, albedo: 0.538, rgb: [0.9, 0.8, 0.66] },
  { id: 'saturn', zh: '土星', en: 'Saturn', radiusM: 6.0268e7, albedo: 0.499, rgb: [0.92, 0.84, 0.64] },
  { id: 'uranus', zh: '天王星', en: 'Uranus', radiusM: 2.5559e7, albedo: 0.488, rgb: [0.7, 0.86, 0.9] },
  { id: 'neptune', zh: '海王星', en: 'Neptune', radiusM: 2.4764e7, albedo: 0.442, rgb: [0.55, 0.68, 0.95] },
]
