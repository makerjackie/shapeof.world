/**
 * Everything counted here: how fast, what the sky looks like from a fast ship, how long a trip takes.
 * Speeds are kept as rapidity (`push`): equal pushes add up, and no amount of them reaches the speed of light.
 */
export const C = 299792458
/** c / g in Julian years; c² / g is the same number of light-years. g = 9.80665 m/s². */
export const REACH = C / 9.80665 / (365.25 * 86400)

export const betaOf = (push: number) => Math.tanh(push)
export const gammaOf = (push: number) => Math.cosh(push)
export const pushOf = (beta: number) => Math.atanh(beta)
/** How far below the speed of light, as a share of it. Exact even when the speed itself would round to 1. */
export const shortOf = (push: number) => 2 / (Math.exp(2 * push) + 1)

/** Where a star at this angle from straight ahead appears from the ship. */
export const seenAt = (angle: number, push: number) => 2 * Math.atan(Math.exp(-push) * Math.tan(angle / 2))
/** By how much its light is shifted, from the angle at which it is seen. Above 1 is bluer. */
export const shiftAt = (seen: number, push: number) => 2 / (Math.exp(-push) * (1 + Math.cos(seen)) + Math.exp(push) * 2 * Math.sin(seen / 2) ** 2)

/** One of the throttle's marks. */
export const notches = [0, 0.5, 0.9, 0.99, 0.9999] as const
export const FULL = pushOf(0.9999)

// ---- light of a warm body, as the eye sees it
const gauss = (x: number, m: number, a: number, b: number) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2)
/** Fits to the CIE 1931 colour matching functions: Wyman, Sloan, Shirley (2013), JCGT 2(2). */
const eyeX = (l: number) => 1.056 * gauss(l, 599.8, 0.0264, 0.0323) + 0.362 * gauss(l, 442, 0.0624, 0.0374) - 0.065 * gauss(l, 501.1, 0.049, 0.0382)
const eyeY = (l: number) => 0.821 * gauss(l, 568.8, 0.0213, 0.0247) + 0.286 * gauss(l, 530.9, 0.0613, 0.0322)
const eyeZ = (l: number) => 1.217 * gauss(l, 437, 0.0845, 0.0278) + 0.681 * gauss(l, 459, 0.0385, 0.0725)
const planck = (l: number, t: number) => { const m = l * 1e-9, x = 0.0143877688 / m / t; return x > 700 ? 0 : 1.191042972e-16 / m ** 5 / Math.expm1(x) }
const waves = Array.from({ length: 81 }, (_, i) => 380 + i * 5), eye = waves.map(l => [eyeX(l), eyeY(l), eyeZ(l)] as const)
export type Glow = { x: number; y: number; z: number }
/** Brightness (cd/m², in y) and colour of a black body. */
export function glowOf(kelvin: number): Glow {
  let x = 0, y = 0, z = 0
  waves.forEach((l, i) => { const p = planck(l, kelvin) * 5e-9 * 683; x += p * eye[i][0]; y += p * eye[i][1]; z += p * eye[i][2] })
  return { x, y, z }
}
/** Linear sRGB with brightness 1. Colours a screen cannot show are pulled to its edge. */
export function hue({ x, y, z }: Glow): [number, number, number] {
  if (!(y > 0)) return [4.7, 0, 0]
  const c = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z].map(v => Math.max(0, v / y))
  const light = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  return [c[0] / light, c[1] / light, c[2] / light]
}
/** A star or a patch of sky at temperature t whose light is shifted by d looks exactly like a body at d × t.
 *  A point of light also shrinks by d², because the sky ahead is squeezed. Result in magnitudes; negative is brighter. */
export const starChange = (kelvin: number, d: number) => -2.5 * Math.log10(glowOf(kelvin * d).y / glowOf(kelvin).y / (d * d))

/** Table for the shaders: colour, and log2 of brightness against a body at 5,772 K, over log10 of temperature. */
export const TABLE = { from: 2.6, to: 7.6, size: 512 }
export function warmth() {
  const out = new Float32Array(TABLE.size * 4), sun = glowOf(5772).y
  for (let i = 0; i < TABLE.size; i++) { const g = glowOf(10 ** (TABLE.from + (TABLE.to - TABLE.from) * i / (TABLE.size - 1))), c = hue(g); out.set([...c, Math.max(-60, Math.log2(g.y / sun))], i * 4) }
  return out
}

/** Light of a zero-magnitude star, in lux. */
const ZERO = 2.54e-6
export const CMB = 2.7255
/** The afterglow of the Big Bang, seen from the ship: magnitude of the patch ahead and its colour. */
export function afterglow(push: number) {
  const sum = { x: 0, y: 0, z: 0 }, wide = Math.min(Math.PI, 30 / Math.cosh(push)), n = 160
  for (let i = 0; i < n; i++) { const a = wide * (i + 0.5) / n, g = glowOf(CMB * shiftAt(a, push)), w = 2 * Math.PI * Math.sin(a) * wide / n; sum.x += g.x * w; sum.y += g.y * w; sum.z += g.z * w }
  return { lux: sum.y, magnitude: sum.y > 0 ? -2.5 * Math.log10(sum.y / ZERO) : 99, hue: hue(sum), hottest: CMB * Math.exp(push) }
}
/** All the starlight in the sky within `near` radians of straight ahead, against the whole sky at rest. Stars taken as evenly spread, 5,000 K. */
export function starlight(push: number, near = Math.PI, kelvin = 5000) {
  const n = 600, still = glowOf(kelvin).y; let sum = 0
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = near * u ** 3; sum += glowOf(kelvin * shiftAt(a, push)).y / still * Math.sin(a) * near * 3 * u * u / n / 2 }
  return sum
}

// ---- a trip under a steady push of 1 g, turning round halfway
export const places = {
  proxima: 4.2465,
  centre: 26670,
  andromeda: 2.5e6,
} as const
export type PlaceId = keyof typeof places
/** Where to look for them: right ascension, declination, and how the sky is rolled in the window; degrees. */
export const headings: Record<PlaceId, readonly [number, number, number]> = { proxima: [217.429, -62.68, 0], centre: [266.417, -29.008, 0], andromeda: [10.685, 41.269, 0] }
export function trip(lightYears: number) {
  const half = 1 + lightYears / 2 / REACH, push = Math.acosh(half)
  return { push, gamma: half, ship: 2 * REACH * push, earth: 2 * REACH * Math.sqrt(half * half - 1) }
}
/** Somewhere along that trip; `share` is how much of the time on board has passed. */
export function along(lightYears: number, share: number) {
  const whole = trip(lightYears), ship = whole.ship * share, back = share > 0.5, push = (back ? whole.ship - ship : ship) / REACH, earth = REACH * Math.sinh(push), gone = REACH * 2 * Math.sinh(push / 2) ** 2
  return { ship, push, braking: back, earth: back ? whole.earth - earth : earth, gone: back ? lightYears - gone : gone }
}
/** Tonnes at the start for every tonne that arrives and stops, with the best rocket physics allows: all fuel turned into light. */
export const fuelFor = (lightYears: number) => Math.exp(2 * trip(lightYears).push)
/** Watts on each square metre of the bow from hydrogen, one atom per cubic centimetre. */
export const hydrogen = (push: number) => 1e6 * 1.67353e-27 * C ** 3 * gammaOf(push) * (gammaOf(push) - 1) * betaOf(push)

// ---- words for numbers
/** 99.99999974: as many nines as it takes to show what is still missing. */
export function percent(push: number) {
  const missing = shortOf(push) * 100
  if (missing > 1.5) return String(Math.round((100 - missing) * 10) / 10)
  const digits = Math.ceil(-Math.log10(missing) - 1e-6) + 1, unit = 10 ** digits, left = String(100n * BigInt(unit) - BigInt(Math.round(missing * unit)))
  return `${left.slice(0, -digits)}.${left.slice(-digits)}`.replace(/\.?0+$/, '')
}
