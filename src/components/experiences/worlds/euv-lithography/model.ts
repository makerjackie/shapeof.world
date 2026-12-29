/** Numbers and formulas. Where each comes from is written down in SOURCE.md. */
import { clamp } from './math'

/** Wavelengths, nanometres. */
export const wavelength = { euv: 13.5, duv: 193 } as const

/* ---- One drop of tin: micrometres and microseconds, so a speed in metres a second reads the same. ---- */

export const drop = {
  radius: 13.5, speed: 80, perSecond: 50_000, density: 6.9,
  /** The first pulse sits on a spot this wide, the main pulse on this one. */
  firstSpot: 100, mainSpot: 400,
  /** From the first pulse to the main one, from the picture in the 2019 slides: about 300 µm further along the flight. */
  gap: 3.6,
} as const
/** How far apart two drops fly, micrometres. */
export const spacing = drop.speed / drop.perSecond * 1e6
export const dropVolume = 4 / 3 * Math.PI * drop.radius ** 3

/** The sheet spreads at about 86 m/s and surface tension pulls it back over some ten microseconds. */
const spread = { speed: 86, back: 16 }
export function sheetRadius(since: number, push = 1) {
  if (since <= 0) return drop.radius
  const t = Math.min(since, spread.back)
  return drop.radius + push * spread.speed * t * (1 - t / spread.back) ** 2
}
/** Mean thickness in nanometres if all the tin stays in the sheet. */
export const sheetThickness = (radius: number) => dropVolume / (Math.PI * radius * radius) * 1000

/**
 * Share of the laser light that comes out as usable EUV. Measured: about 1 % on a round drop, about 6 % on a target
 * as wide as the beam. In between a straight line, and beyond the beam only the part of the tin inside it counts.
 */
export function yieldOf(target: { radius: number; tilt: number; flattened: boolean }) {
  if (!target.flattened) return 0.01
  const wide = target.radius * 2 / drop.mainSpot
  return (0.01 + 0.05 * clamp((wide - 0.07) / 0.93)) * Math.min(1, 1 / wide ** 2) * Math.cos(target.tilt) ** 2
}

/** Tin still in the sheet: after some four microseconds more and more of it leaves through the rim as beads. Our own simple rule. */
export const kept = (since: number) => clamp(1 - 0.16 * (since - 3.8), 0.25, 1)

/** The blast in thin hydrogen: tin flies freely at first, then the Taylor–Sedov law. Millimetres after `since` microseconds. */
export function blastRadius(since: number, joules = 0.1, pascal = 100) {
  if (since <= 0) return 0
  const t = since * 1e-6, density = pascal * 2.016e-3 / (8.314 * 300), mass = dropVolume * 1e-18 * drop.density * 1000
  const free = Math.sqrt(2 * joules / mass) * t, sedov = 1.03 * (joules * t * t / density) ** 0.2
  return (free ** -4 + sedov ** -4) ** -0.25 * 1000
}

/* ---- Mirrors ---- */

/** What one good multilayer mirror sends on. Production mirrors reach 65 to 70 %. */
export const perMirror = 0.7
/** Bounces between the focus where the light enters the scanner and the wafer: four to light the mask, the mask, six to shrink the picture. */
export const bounces = 11
export const left = (count: number, each: number = perMirror) => each ** count

type Complex = readonly [number, number]
const mul = ([a, b]: Complex, [c, d]: Complex): Complex => [a * c - b * d, a * d + b * c]
const add = ([a, b]: Complex, [c, d]: Complex): Complex => [a + c, b + d]
const sub = ([a, b]: Complex, [c, d]: Complex): Complex => [a - c, b - d]
const div = (x: Complex, [c, d]: Complex): Complex => { const s = c * c + d * d; const [a, b] = mul(x, [c, -d]); return [a / s, b / s] }
/** n + ik at 13.5 nm from the CXRO scattering factors, and the thickness of each layer in nanometres. */
export const layers = { molybdenum: { n: [0.9238, 0.00644] as Complex, thick: 2.78 }, silicon: { n: [0.999, 0.00183] as Complex, thick: 4.17 } }
/** Reflectivity of a stack of molybdenum and silicon pairs, light falling straight on. */
export function stackReflectivity(pairs: number) {
  const { molybdenum: mo, silicon: si } = layers, k = 2 * Math.PI / wavelength.euv
  let r: Complex = [0, 0], under = si.n
  const through = (n: Complex, thick: number) => {
    const face = div(sub(n, under), add(n, under)), whole = div(add(face, r), add([1, 0], mul(face, r)))
    const turn = 2 * k * n[0] * thick, fade = Math.exp(-2 * k * n[1] * thick)
    r = mul(whole, [Math.cos(turn) * fade, Math.sin(turn) * fade]); under = n
  }
  for (let i = 0; i < pairs; i++) { through(mo.n, mo.thick); through(si.n, si.thick) }
  const face = div(sub([1, 0], under), add([1, 0], under)), [a, b] = div(add(face, r), add([1, 0], mul(face, r)))
  return a * a + b * b
}

/** Depth at which a third (1/e) of the light is left, metres. Worked out from the CXRO scattering factors. */
export const fades = { air: 1.44e-4, glass: 1.0e-7, hydrogen: 8.3 } as const

/* ---- The picture on the wafer ---- */

/** The three machines: wavelength and aperture, the finest lines the makers quote, and the smallest a lens could ever do (k₁ = 0.25). */
export const machines = {
  duv: { wave: wavelength.duv, aperture: 1.35, finest: 38 },
  low: { wave: wavelength.euv, aperture: 0.33, finest: 13 },
  high: { wave: wavelength.euv, aperture: 0.55, finest: 8 },
} as const
export type Machine = keyof typeof machines
export const rayleigh = (k1: number, wave: number, aperture: number) => k1 * wave / aperture

/** Photons landing on one square nanometre. */
export const photons = (millijoules: number, wave: number) => millijoules * 1e-3 / (1.98645e-16 / wave) / 1e14

/* ---- How thin is thin: metres ---- */
export const sizes = { finger: 1.6e-2, chip: 1e-2, hair: 7e-5, cell: 7.8e-6, virus: 1.2e-7, line: 1.3e-8 } as const

/** Compare widths, with no space between the lines. In the printed grating there is also a gap per line. */
export const hairWidths = Math.round(sizes.hair / sizes.line / 100) * 100
