import { clamp, ease, place, frequency, HIGH, LOW } from './model'

// Compare *repeated* exposure at a fixed duration. We visualise a possible injury,
// not the probability or amount of damage an individual will actually suffer.
export const QUIET = 70,
  LOUDEST = 108
export const CENTRE = Math.sqrt(3000 * 6000)
export const NOTCH_MM = place(CENTRE)
export const Q_NOTCH = 1.93
export const FILTERS = 2
export const CUT_DB = 16
export function exposure(db: number, hours = 40) {
  return (hours / 40) * 10 ** ((db - 80) / 10)
}
export function severity(db: number) {
  return ease(Math.log10(exposure(clamp(db, QUIET, LOUDEST))) / 2.56)
}
export function peakLevel(worst: number, current: number) {
  return clamp(Math.max(worst, current), QUIET, LOUDEST)
}

// Response of exactly the two Web Audio peaking sections used in sound.ts.
// Evaluate b(z)/a(z) at the sinusoid of interest, cancelling the common phase.
// The reduced-motion, audio-off and audio-on displays all use the same notch.
export function response(hz: number, loss: number, sampleRate = 48000) {
  if (loss <= 0 || hz <= 0 || hz >= sampleRate * 0.5) return 1
  const w = (2 * Math.PI * hz) / sampleRate,
    w0 = (2 * Math.PI * CENTRE) / sampleRate
  const a = 10 ** ((-CUT_DB * clamp(loss)) / 40)
  const real = Math.cos(w) - Math.cos(w0)
  const imag = (Math.sin(w0) * Math.sin(w)) / (2 * Q_NOTCH)
  return (Math.hypot(real, imag * a) / Math.hypot(real, imag / a)) ** FILTERS
}
export function remaining(mm: number, loss: number, rate = 48000) {
  return response(frequency(mm), loss, rate)
}

/** One brush column represents a sampled place. The gaps in pitch are deliberately
 * much wider than between real, immediately adjacent cells. */
export function brushPitch(column: number, centreHz: number) {
  return clamp(Math.round(centreHz * 2 ** (-Math.round(column) / 6)), LOW, HIGH)
}
export function injuryWeight(column: number) {
  const f = frequency(NOTCH_MM + column * 1.18)
  return clamp((-20 * Math.log10(response(f, 1))) / (CUT_DB * FILTERS))
}
