/**
 * The numbers of this world. Lengths in metres, frequencies in hertz, loss in decibels.
 * Where each one comes from is written in SOURCE.md.
 */
export const C = 299_792_458
export const wavelength = (hz: number) => C / hz
export const db = (ratio: number) => 10 * Math.log10(Math.max(ratio, 1e-30))

/** Channel 6 and channel 40, the middles of the two bands of a home router. */
export const WIFI_LOW = 2.437e9, WIFI_HIGH = 5.2e9
/** A home router: 100 milliwatts, all directions counted together. */
export const ROUTER_WATTS = 0.1
/** What a household oven puts into the food. */
export const OVEN_WATTS = 1000, OVEN_HZ = 2.45e9

// ---------- walls: ITU-R P.2040-3, table 3: permittivity a·f^b and conductivity c·f^d (S/m), f in gigahertz
export type Matter = 'air' | 'concrete' | 'brick' | 'plaster' | 'wood' | 'glass' | 'tile' | 'flesh' | 'water' | 'metal'
const TABLE: Partial<Record<Matter, readonly [number, number, number, number]>> = {
  concrete: [5.24, 0, 0.0462, 0.7822], brick: [3.91, 0, 0.0238, 0.16], plaster: [2.73, 0, 0.0085, 0.9395], wood: [1.99, 0, 0.0047, 1.0718], glass: [6.31, 0, 0.0036, 1.3394],
  // Fired clay is not in the table; it is treated like the brick there.
  tile: [3.91, 0, 0.0238, 0.16],
}
export type Medium = { epsilon: number; sigma: number }
/** What a wave of this frequency meets. Flesh is muscle and water is tap water, both as a relaxation around 25 °C. */
export function medium(matter: Matter, hz: number): Medium {
  const f = hz / 1e9, row = TABLE[matter]
  if (row) return { epsilon: row[0] * f ** row[1], sigma: row[2] * f ** row[3] }
  if (matter === 'water') { const w = 2 * Math.PI * hz * 8.27e-12, d = 78.4 - 5.2, loss = (d * w) / (1 + w * w); return { epsilon: 5.2 + d / (1 + w * w), sigma: loss * 2 * Math.PI * hz * 8.854e-12 + 0.05 } }
  if (matter === 'flesh') { const w = 2 * Math.PI * hz * 7.23e-12, d = 50, loss = (d * w) / (1 + w * w); return { epsilon: 4 + d / (1 + w * w), sigma: loss * 2 * Math.PI * hz * 8.854e-12 + 0.75 } }
  return { epsilon: 1, sigma: 0 }
}
type Complex = readonly [number, number]
const mul = (a: Complex, b: Complex): Complex => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]
const over = (a: Complex, b: Complex): Complex => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d] }
const root = (a: Complex): Complex => { const m = Math.hypot(...a), re = Math.sqrt((m + a[0]) / 2); return [re, Math.sign(a[1] || 1) * Math.sqrt(Math.max(0, (m - a[0]) / 2))] }
/** Loss straight through a flat wall, with the echoes inside it (P.2040, section 2.2.2.2). */
export function wallLoss(matter: Matter, thickness: number, hz: number) {
  const { epsilon, sigma } = medium(matter, hz), n = root([epsilon, -17.98 * sigma / (hz / 1e9)]), r = over([1 - n[0], -n[1]], [1 + n[0], n[1]]), rr = mul(r, r), k = 2 * Math.PI * hz / C * thickness
  const e: Complex = [Math.exp(k * n[1]) * Math.cos(k * n[0]), -Math.exp(k * n[1]) * Math.sin(k * n[0])], t = over(mul([1 - rr[0], -rr[1]], e), [1 - mul(rr, mul(e, e))[0], -mul(rr, mul(e, e))[1]])
  return -20 * Math.log10(Math.hypot(...t))
}
/** The same over the channels around one frequency, so that a lucky echo does not decide. */
export function wallLossAround(matter: Matter, thickness: number, hz: number) {
  let sum = 0; for (let i = -10; i <= 10; i++) sum += 10 ** (-wallLoss(matter, thickness, hz * (1 + i * 0.012)) / 10); return -db(sum / 21)
}

// ---------- what a phone hears
/** Loss over the first metre between two plain aerials. */
export const firstMetre = (hz: number) => 20 * Math.log10(4 * Math.PI / wavelength(hz))
/** `light` is the strength in the picture: 1 a metre away from the router in the open. Returns dBm at the phone. */
export const heard = (light: number, hz: number) => db(ROUTER_WATTS * 1000) - firstMetre(hz) + db(light)
/** Speeds of Wi-Fi 6 with two aerials (802.11ax, MCS 0 to 11, short pause) and the signal each step needs. */
const STEPS: readonly (readonly [number, number])[] = [[-82, 1 / 2], [-79, 1], [-77, 3 / 2], [-74, 2], [-70, 3], [-66, 4], [-65, 9 / 2], [-64, 5], [-59, 6], [-57, 20 / 3], [-54, 15 / 2], [-52, 25 / 3]]
/** Megabits a second. A wider channel carries more but also lets in more noise, so every step needs 3 dB more per doubling. */
export function speed(dBm: number, hz: number) {
  const wide = hz > 4e9, tones = wide ? 980 : 234, extra = wide ? 10 * Math.log10(4) : 0; let best = 0
  for (const [need, bits] of STEPS) if (dBm >= need + extra) best = bits
  return best * tones * 2 / 13.6
}
/** Bars on the screen, 0 to 4. There is no standard for them; these steps allow for the 10 dB that a hand and a small aerial cost. */
export const bars = (dBm: number) => dBm > -45 ? 4 : dBm > -56 ? 3 : dBm > -66 ? 2 : dBm > -78 ? 1 : 0

// ---------- the oven door
/** Loss through a metal sheet full of round holes (Otoshi 1972), holes `d` wide and spaced like the ones in the door.
 *  The formula is meant for small holes; past them it is bent so that no more comes out than went in. */
export function meshLoss(d: number, hz = OVEN_HZ, sheet = 0.0005) {
  const pitch = d * 1.55, l = wavelength(hz), a = 2 * Math.PI * d ** 3 / (3 * pitch * pitch * l); return -db(a * a / (1 + a * a)) + 32 * sheet / d * Math.max(0, 1 - d / (l / 1.71))
}
/** The holes of a real door, and the watts that would come out through holes of another size. */
export const REAL_HOLE = 0.0015
export const leak = (d: number) => OVEN_WATTS * 10 ** (-meshLoss(d) / 10)

/** Watts on a square metre, a metre away from the router; and what the sun brings on a clear noon. */
export const ROUTER_AT_1M = ROUTER_WATTS / (4 * Math.PI), SUN = 1000, LIMIT = 10
