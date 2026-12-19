/**
 * Readouts: the field of view as a power of ten and in a human unit.
 * Pure functions (tested in format.test.ts).
 */
import { AU_M } from './engine/spike-graph'

export const LIGHT_YEAR_M = 9.4607304725808e15

/** Height of the field of view (m) at log10 distance s and vertical fov. */
export function fieldHeightM(s: number, fovY: number): number {
  return 2 * Math.tan(fovY / 2) * 10 ** s
}

/** A length in the unit a person would use (Chinese counts light years in 万 / 亿). */
export function humanLength(m: number, locale: 'zh' | 'en' = 'en'): string {
  const abs = Math.abs(m)
  if (abs < 1e-12) return `${sig(m * 1e15)} fm`
  if (abs < 1e-10) return `${sig(m * 1e12)} pm`
  if (abs < 1e-6) return `${sig(m * 1e9)} nm`
  if (abs < 1e-3) return `${sig(m * 1e6)} µm`
  if (abs < 1e-2) return `${sig(m * 1e3)} mm`
  if (abs < 1) return `${sig(m * 1e2)} cm`
  if (abs < 1e3) return `${sig(m)} m`
  if (abs < 1e7) return `${sig(m / 1e3)} km`
  if (abs < 0.1 * AU_M) return locale === 'zh' ? sig(m / 1e7) + ' 万公里' : `${sig(m / 1e9)} million km`
  if (abs < 0.05 * LIGHT_YEAR_M) return sig(m / AU_M) + (locale === 'zh' ? ' 天文单位' : ' au')
  const ly = m / LIGHT_YEAR_M
  if (locale === 'zh') {
    if (ly < 1e4) return sig(ly) + ' 光年'
    if (ly < 1e8) return sig(ly / 1e4) + ' 万光年'
    return sig(ly / 1e8) + ' 亿光年'
  }
  if (ly < 1e3) return `${sig(ly)} light years`
  if (ly < 1e6) return `${sig(ly / 1e3)} thousand light years`
  if (ly < 1e9) return `${sig(ly / 1e6)} million light years`
  return `${sig(ly / 1e9)} billion light years`
}

function sig(v: number): string {
  if (v >= 100) return Math.round(v).toLocaleString('en-US')
  if (v >= 10) return v.toFixed(0)
  if (v >= 1) return v.toFixed(1).replace(/\.0$/, '')
  return String(Number(v.toPrecision(2)))
}

/** "10^n" with one decimal of the exponent, as parts for <sup>. */
export function powerOfTen(m: number): { mantissa: string; exponent: string } {
  const e = Math.log10(m)
  const r = Math.round(e * 10) / 10
  return { mantissa: '10', exponent: (r < 0 ? '−' : '') + Math.abs(r).toFixed(1) }
}
