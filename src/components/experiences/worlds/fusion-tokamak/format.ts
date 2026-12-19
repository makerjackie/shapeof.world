/** Number formatting for the readouts. Units are SI symbols, the same in both languages. */

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
}

/** 3.28×10⁻⁷ style, `digits` significant figures; plain notation from 0.01 up to 10^digits. */
export function scientific(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—'
  if (value === 0) return '0'
  const magnitude = Math.abs(value)
  if (magnitude >= 0.01 && magnitude < 10 ** digits) return value.toPrecision(digits)
  const [mantissa, exponent] = value.toExponential(digits - 1).split('e')
  const power = String(Number(exponent))
    .split('')
    .map((c) => SUPERSCRIPT[c] ?? c)
    .join('')
  return `${mantissa}×10${power}`
}

/** Length with a readable unit: m, cm, mm or μm. */
export function length(metres: number, digits = 3): string {
  const m = Math.abs(metres)
  if (m >= 1) return `${scientific(metres, digits)} m`
  if (m >= 0.01) return `${scientific(metres * 100, digits)} cm`
  if (m >= 1e-3) return `${scientific(metres * 1e3, digits)} mm`
  return `${scientific(metres * 1e6, digits)} μm`
}

/** Duration with a readable unit: s, ms, μs or ns. */
export function duration(seconds: number, digits = 3): string {
  const s = Math.abs(seconds)
  if (s >= 1) return `${scientific(seconds, digits)} s`
  if (s >= 1e-3) return `${scientific(seconds * 1e3, digits)} ms`
  if (s >= 1e-6) return `${scientific(seconds * 1e6, digits)} μs`
  return `${scientific(seconds * 1e9, digits)} ns`
}

export function speed(metresPerSecond: number, digits = 3): string {
  return `${scientific(metresPerSecond, digits)} m/s`
}

export function degrees(radians: number, digits = 0): string {
  return `${((radians * 180) / Math.PI).toFixed(digits)}°`
}

/** Slow-motion factor shown on screen, e.g. 7.6×10⁶. */
export function factor(value: number): string {
  return scientific(value, 2)
}
