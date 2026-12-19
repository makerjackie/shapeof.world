/** Instrument-panel formatting. Numbers only; units are added by the caller. */

/** Mission clock: T+m:ss (or T−… before liftoff). */
export function missionClock(seconds: number): string {
  const sign = seconds < 0 ? '−' : '+'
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
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(digits)
}

export function thousands(value: number): string {
  // `|| 0` turns a rounded -0 into 0, so a stopped stage never reads "-0".
  return (Math.round(value) || 0).toLocaleString('en-US')
}
