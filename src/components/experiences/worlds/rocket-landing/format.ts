/** Instrument-panel formatting. Numbers only; units are added by the caller. */

/** The typographic minus (U+2212), used for every negative number on screen. */
export const MINUS = '−'

/** Mission clock: T+m:ss (or T−… before liftoff); `tenths` adds the tenth of a second (T+2:24.9). */
export function missionClock(seconds: number, tenths = false): string {
  const sign = seconds < 0 ? MINUS : '+'
  if (tenths) {
    const total = Math.floor(Math.abs(seconds) * 10 + 1e-6)
    const minutes = Math.floor(total / 600)
    const rest = total - minutes * 600
    return `T${sign}${minutes}:${String(Math.floor(rest / 10)).padStart(2, '0')}.${rest % 10}`
  }
  const total = Math.floor(Math.abs(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `T${sign}${minutes}:${String(rest).padStart(2, '0')}`
}

/** Altitude: kilometres with one decimal above 1 km, whole metres below. */
export function altitudeReadout(metres: number): { value: string; unit: 'km' | 'm' } {
  const h = Math.max(0, metres)
  if (h >= 1000) return { value: (h / 1000).toFixed(1), unit: 'km' }
  return { value: Math.round(h).toString(), unit: 'm' }
}

export function fixed(value: number, digits: number): string {
  const rounded = Number(value.toFixed(digits))
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(digits).replace('-', MINUS)
}

export function thousands(value: number): string {
  // `|| 0` turns a rounded -0 into 0, so a stopped stage never reads "-0".
  return (Math.round(value) || 0).toLocaleString('en-US').replace('-', MINUS)
}

/**
 * A number with an explicit sign for the forces panel and signed speeds: "+577", "−308", "0".
 * Thousands separators; `digits` sets the decimals.
 */
export function signed(value: number, digits = 0): string {
  const rounded = Number(value.toFixed(digits))
  if (rounded === 0) return (0).toFixed(digits)
  const body = Math.abs(rounded).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return `${rounded > 0 ? '+' : MINUS}${body}`
}

/**
 * Fill the {placeholders} of a (translated) sentence with numbers from the simulation. Whole
 * sentences go through the dictionary with their placeholders, so each language keeps its own
 * word order. A missing value stays visible instead of vanishing.
 */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
}

/** The same sentence in pieces, so the screen can set the numbers in bold. */
export function templateParts(template: string, values: Record<string, string>): Array<{ text: string; value: boolean }> {
  const parts: Array<{ text: string; value: boolean }> = []
  let last = 0
  for (const match of template.matchAll(/\{(\w+)\}/g)) {
    const index = match.index ?? 0
    if (index > last) parts.push({ text: template.slice(last, index), value: false })
    const known = Object.prototype.hasOwnProperty.call(values, match[1])
    parts.push({ text: known ? values[match[1]] : match[0], value: known })
    last = index + match[0].length
  }
  if (last < template.length) parts.push({ text: template.slice(last), value: false })
  return parts
}
