/** All drawing coordinates are millimetres. Model, measurement limits and conventions in SOURCES.md. */
export const CANAL = 25,
  DRUM = 9,
  LENGTH = 35,
  TURNS = 2.64
export const SECTIONS = 512
export const TAU = 2 * Math.PI
export const LOW = 90,
  HIGH = 8000
export const DRUM_SLOW = 500,
  DRUM_GAIN = 500_000_000,
  THRESHOLD_PM = 1
export const DRUM_MM = THRESHOLD_PM * 1e-9 * DRUM_GAIN
export const SPEED_MM_S = 343_000,
  AIR_SLOW = 400,
  SHORTEN = 100
export const WAVE_MM = 2,
  WIDEN = 8
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const mix = (a: number, b: number, t: number) => a + t * (b - a)
export function ease(x: number) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

/** Greenwood (1990). Distances here start at the oval window, his fraction starts at the apex. */
export function frequency(mm: number) {
  return 165.4 * (10 ** (2.1 * (1 - mm / LENGTH)) - 0.88)
}
export function place(hz: number) {
  return LENGTH * (1 - Math.log10(hz / 165.4 + 0.88) / 2.1)
}
export const width = (s: number) => mix(0.15, 0.5, s)
export function airPhase(hz: number, mm: number, seconds: number) {
  return TAU * hz * (seconds / AIR_SLOW - (mm * SHORTEN) / SPEED_MM_S)
}
export function umbo(hz: number, seconds: number) {
  return DRUM_MM * Math.sin((TAU * hz * seconds) / DRUM_SLOW)
}

// Elliott & Ni, eqs. 10–12 and 20–24, Table 1. Uniform fluid channels, locally reacting partition.
// The *uncoupled* resonance is above the frequency of maximal response of the fluid-loaded line.
// Two constants fitted across the audible band against Greenwood. One fixed cochlea for ALL inputs.
export const AREA = 0.84e-6,
  RHO = 1000,
  MASS = 0.28,
  Q = 2.5
export const HEIGHT = (Math.PI ** 2 * AREA) / (8 * width(0.5) * 0.001)
export function resonance(mm: number) {
  const f = frequency(mm)
  return f * (1 + (0.425 * f) / (f + 190))
}

export type Solution = {
  hz: number
  real: Float64Array
  imag: Float64Array
  magnitude: Float64Array
  peak: number
  peakMM: number
}

/**
 * Displacement relative to a unit basal pressure difference, exp(+iωt), positive into scala tympani.
 * D = m(ω₀² - ω² + iωω₀/Q), ξ = p / D, p'' = -2ρω² ξ / h.
 * Eliminate from the pressure-release end using ratios r[j] = p[j]/p[j-1].
 * This avoids both a dense matrix solve and the exponentially growing reverse wave.
 */
export function solve(hz: number, n = SECTIONS): Solution {
  const omega = TAU * hz,
    dx = (LENGTH * 0.001) / n,
    k = (2 * RHO * (omega * dx) ** 2) / HEIGHT
  const row = () => new Float64Array(n + 1)
  const rr = row(),
    ri = row(),
    real = row(),
    imag = row(),
    magnitude = row()
  // r[n] = 0 at the helicotrema.
  for (let j = n - 1; j >= 0; j--) {
    const w = TAU * resonance((j * LENGTH) / n)
    const a = MASS * (w * w - omega * omega),
      b = (MASS * omega * w) / Q
    const inv = 1 / (a * a + b * b)
    real[j] = a * inv
    imag[j] = -b * inv
    const x = 2 - k * real[j] - rr[j + 1],
      y = -k * imag[j] - ri[j + 1]
    const scale = 1 / (x * x + y * y)
    rr[j] = x * scale
    ri[j] = -y * scale
  }
  let pr = 1,
    pi = 0,
    peak = 0
  for (let j = 0; j < n; j++) {
    const x = real[j],
      y = imag[j]
    real[j] = pr * x - pi * y
    imag[j] = pr * y + pi * x
    magnitude[j] = Math.hypot(real[j], imag[j])
    if (magnitude[j] > magnitude[peak]) peak = j
    const next = pr * rr[j + 1] - pi * ri[j + 1]
    pi = pr * ri[j + 1] + pi * rr[j + 1]
    pr = next
  }
  return { hz, real, imag, magnitude, peak, peakMM: (peak * LENGTH) / n }
}

/** A switched-on tone, by Fourier synthesis at the oval window. No spatial window or animation of the peak.
 *  The 24-cycle periodic input is high for 12 cycles, with its step smoothed by a 0.48-cycle Gaussian.
 *  Only the attack is needed: after settling, keep the carrier alone. */
export function strike(hz: number) {
  const carrier = solve(hz)
  const norm = 1 / carrier.magnitude[carrier.peak]
  const partials = [{ ratio: 1, gain: 0.5, response: carrier }]
  for (let k = -19; k <= 19; k += 2) {
    const ratio = 1 + k / 24
    const gain = (Math.sin((k * Math.PI) / 2) / (k * Math.PI)) * Math.exp(-0.5 * ((0.48 * TAU * k) / 24) ** 2)
    partials.push({ ratio, gain, response: solve(hz * ratio) })
  }
  const size = SECTIONS + 1
  const displacement = new Float32Array(size),
    strength = new Float32Array(size),
    quadrature = new Float32Array(size)
  function sample(cycles: number) {
    displacement.fill(0)
    quadrature.fill(0)
    const settled = ease((cycles - 6) / 2)
    for (const { ratio, gain, response } of partials) {
      if (ratio !== 1 && settled === 1) break
      const phase = TAU * ((cycles - 6) * ratio)
      const scale = mix(gain, ratio === 1 ? 1 : 0, settled) * norm
      const x = scale * Math.cos(phase),
        y = scale * Math.sin(phase)
      for (let j = 0; j < size; j++) {
        displacement[j] += x * response.real[j] - y * response.imag[j]
        quadrature[j] += y * response.real[j] + x * response.imag[j]
      }
    }
    for (let j = 0; j < size; j++) strength[j] = Math.hypot(displacement[j], quadrature[j])
  }
  return { hz, sample, displacement, strength, peakMM: carrier.peakMM }
}
