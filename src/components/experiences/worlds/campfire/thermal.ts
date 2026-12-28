import { planck } from './engine/blackbody.js'

export const SPECTRUM_MIN = 400
export const SPECTRUM_MAX = 700
export const START_NM = 550
export const HOT_K = 1800
export const COOL_K = 1200

/** Compare spectrum shapes, not total light output. Each ideal particle is its
 * own reference at 700 nm. See SOURCES.md for the display assumptions. */
export function relativeLight(nm: number, kelvin: number) {
  return planck(nm, kelvin) / planck(SPECTRUM_MAX, kelvin)
}

export function relativeLabel(fraction: number) {
  const percent = fraction * 100
  if (percent < .01) return '<0.01%'
  if (percent === 100) return '100%'
  return percent.toFixed(percent < 1 ? 2 : 1) + '%'
}

export function wavelength(nm: number) {
  return Number.isFinite(nm)
    ? Math.round(10 * Math.max(SPECTRUM_MIN, Math.min(SPECTRUM_MAX, nm))) / 10
    : START_NM
}

export type Observation = {
  nm: number
  via: 'ready' | 'manual' | 'demo' | 'link'
}
