/**
 * The optics behind the picture: where one photon can land, how likely each place is, and fair draws from that.
 * Wavelengths in nanometres, everything else in millimetres. Formulas and sources are in SOURCE.md.
 */
export const DISTANCE = 1000
/** Half the width and half the height of the piece of screen on show. */
export const HALF_WIDE = 14, HALF_TALL = 7.875
export const PHOTONS = 100_000
/** Room for the stray photons that keep landing after an exposure is done. */
export const SEATS = PHOTONS + 2_000
export const START = { wavelength: 480, gap: 0.25, width: 0.05 } as const
export const RANGE = { wavelength: [400, 700], gap: [0.15, 0.45], width: [0.02, 0.1] } as const

export type Open = 'both' | 'left' | 'right'
export type Slits = {
  wavelength: number
  /** Between the middles of the two slits. */
  gap: number
  width: number
  open: Open
  /** How well the detector can tell the two ways apart: 0 not at all, 1 always. */
  knows: number
}

export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
const sinc = (v: number) => (Math.abs(v) < 1e-7 ? 1 : Math.sin(v) / v)
/** Sine of the angle at which light leaves the slits to reach `x` on the screen. */
const slant = (x: number) => x / Math.hypot(x, DISTANCE)

/** What is left of the stripes when the ways can be told apart this well: V² + D² = 1. */
export const visibility = (knows: number) => Math.sqrt(Math.max(0, 1 - knows * knows))
/** How often the detector names the right slit; 1/2 is a guess. */
export const rightGuess = (knows: number) => (1 + knows) / 2
/** From one bright stripe to the next. */
export const stripe = ({ wavelength, gap }: Pick<Slits, 'wavelength' | 'gap'>) => (wavelength * 1e-6 * DISTANCE) / gap
/** From the middle to where the light of one slit alone first drops to nothing. */
export const spread = ({ wavelength, width }: Pick<Slits, 'wavelength' | 'width'>) => (wavelength * 1e-6 * DISTANCE) / width
/** How many waves longer one way to `x` is than the other. */
export const wavesApart = ({ wavelength, gap }: Pick<Slits, 'wavelength' | 'gap'>, x: number) => (gap * slant(x)) / (wavelength * 1e-6)

/** The broad patch behind a single slit, 1 in the middle. */
export function patch({ wavelength, width }: Pick<Slits, 'wavelength' | 'width'>, x: number) {
  return sinc((Math.PI * width * slant(x)) / (wavelength * 1e-6)) ** 2
}
/** Chance of landing at `x`, where 1 is the middle of the patch behind one open slit. */
export function chance(slits: Slits, x: number) {
  const { gap, open } = slits
  if (open !== 'both') return patch(slits, x - (open === 'left' ? -gap / 2 : gap / 2))
  return 2 * patch(slits, x) * (1 + visibility(slits.knows) * Math.cos(2 * Math.PI * wavesApart(slits, x)))
}

const BINS = 4096
/** Turns even random numbers into places on the screen, as often as `chance` says. */
export class Draw {
  /** All the light that reaches the screen, in the units of `chance` × millimetres. */
  total = 0
  private sums = new Float64Array(BINS + 1)
  private first = new Uint16Array(BINS + 1)
  constructor(slits?: Slits) { if (slits) this.set(slits) }
  set(slits: Slits) {
    const { sums, first } = this, step = (2 * HALF_WIDE) / BINS
    for (let i = 0; i < BINS; i++) sums[i + 1] = sums[i] + chance(slits, (i + 0.5) * step - HALF_WIDE) * step
    this.total = sums[BINS]
    for (let i = 0; i <= BINS; i++) sums[i] /= this.total
    for (let i = 0, bin = 0; i <= BINS; i++) { while (bin < BINS - 1 && sums[bin + 1] <= i / BINS) bin++; first[i] = bin }
  }
  at(u: number) {
    const { sums, first } = this; let bin = first[Math.floor(u * BINS)]
    while (bin < BINS - 1 && sums[bin + 1] <= u) bin++
    const wide = sums[bin + 1] - sums[bin]
    return ((bin + (wide > 0 ? (u - sums[bin]) / wide : 0.5)) / BINS) * 2 * HALF_WIDE - HALF_WIDE
  }
}

/** Up and down the light is even, with soft ends: an assumption, the slits say nothing about it. */
export function heightAt(u: number) { const s = 2 * u - 1; return HALF_TALL * 0.8 * (s + 0.16 * s ** 7) }

/** Small and quick random numbers, the same for the same seed. */
export function dice(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** The dark stripe next to the middle one, and how far to either side we count. */
export const darkAt = (slits: Pick<Slits, 'wavelength' | 'gap'>) => stripe(slits) / 2
export const DARK_HALF = 0.1

/** Colour of light of one wavelength as linear sRGB, brightest channel 1. Fit of the CIE 1931 curves by Wyman and others (2013). */
export function colourOf(nm: number): [number, number, number] {
  const lobe = (at: number, below: number, above: number) => Math.exp(-0.5 * ((nm - at) * (nm < at ? below : above)) ** 2)
  const x = 0.362 * lobe(442, 0.0624, 0.0374) + 1.056 * lobe(599.8, 0.0264, 0.0323) - 0.065 * lobe(501.1, 0.049, 0.0382)
  const y = 0.821 * lobe(568.8, 0.0213, 0.0247) + 0.286 * lobe(530.9, 0.0613, 0.0322)
  const z = 1.217 * lobe(437, 0.0845, 0.0278) + 0.681 * lobe(459, 0.0385, 0.0725)
  const c = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z]
  // A pure spectral colour lies outside what a screen can show: go a little toward white, more so in the blue, and cut off the rest.
  const lift = -Math.min(0, ...c) * 0.62 * clamp(c[2] / Math.max(...c)), top = Math.max(...c) + lift
  return c.map(v => Math.max(0, v + lift) / top) as [number, number, number]
}
