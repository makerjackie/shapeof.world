/**
 * The numbers behind the picture: one cell, one pack, one trip. Nothing here draws.
 * Sources and what was assumed are in SOURCE.md.
 */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
/** Reads a table of [x, y] pairs with straight lines between them. */
export function read(table: ReadonlyArray<readonly [number, number]>, x: number) {
  if (x <= table[0][0]) return table[0][1]
  for (let k = 1; k < table.length; k++) { const [b, v] = table[k], [a, u] = table[k - 1]; if (x <= b) return u + ((v - u) * (x - a)) / (b - a) }
  return table[table.length - 1][1]
}

export const WARM = 25, COLD = -20
const GAS = 8.314, FARADAY = 96485, KELVIN = 273.15, ROOM = 298.15
const ELECTRON_CHARGE = 1.602177e-19, ELECTRON_GRAMS_PER_MOL = 5.4858e-4, LITHIUM_GRAMS_PER_MOL = 6.941

/* ---------- The pack: our own car, not a copy of any model ---------- */
export const PACK = { series: 96, parallel: 44, ampHours: 5, volts: 3.6, usable: 0.96 }
export const CELLS = PACK.series * PACK.parallel
export const PACK_KWH = (CELLS * PACK.ampHours * PACK.volts) / 1000
/** Lithium that changes sides in one full charge, all cells together. */
export const MOVED_MOL = (CELLS * PACK.ampHours * 3600) / FARADAY
export const MOVED_IONS = (CELLS * PACK.ampHours * 3600) / ELECTRON_CHARGE
export const MOVED_KG = (MOVED_MOL * LITHIUM_GRAMS_PER_MOL) / 1000
/** Electrons that leave the pack, go round the motor and come back. Cells in a row share them, so only the 44 side by side count. */
export const ELECTRON_MG = ((PACK.parallel * PACK.ampHours * 3600) / FARADAY) * ELECTRON_GRAMS_PER_MOL * 1000

/** One 21700 cell, sizes in micrometres except where the name says otherwise: the LG M50 taken apart by Chen et al. (2020). */
export const CELL = { copper: 11.7, graphite: 85.2, separator: 12, cathode: 75.6, aluminium: 16.3, lengthMm: 790, rollMm: 20.3, heightMm: 70, canMm: 21, wallMm: 0.34 }
/** One turn of the roll: copper coated on both sides, separator, aluminium coated on both sides, separator. */
export const TURN = CELL.copper + 2 * CELL.graphite + 2 * CELL.separator + CELL.aluminium + 2 * CELL.cathode
/** Radius of the empty core, from the length of the foil, and the number of turns. */
export const CORE_MM = Math.sqrt((CELL.rollMm / 2) ** 2 - (CELL.lengthMm * (TURN / 1000)) / Math.PI)
export const TURNS = (CELL.rollMm / 2 - CORE_MM) / (TURN / 1000)

/* ---------- The liquid ---------- */
/** Conductivity of 1 mol/L LiPF6 in EC:EMC, mS/cm. Fit by Landesfeind and Gasteiger (2019), measured from -10 to 50 °C; below -10 it is carried on. */
export function conductivity(celsius: number) {
  const t = celsius + KELVIN, e = Math.exp(1000 / t)
  return (5.21e-1 * (1 + (t - 228)) * (1 - 1.06 + 3.53e-1 * (1 - 3.59e-3 * e))) / (1 + 1.48e-3 * e)
}
/** How easily ions move through the liquid, next to 25 °C. */
export const flow = (celsius: number) => conductivity(celsius) / conductivity(WARM)
/** How often ions get out of their coat of solvent and through the door, next to 25 °C. */
const DOOR = 50000
export const door = (celsius: number, barrier = DOOR) => Math.exp((-barrier / GAS) * (1 / (celsius + KELVIN) - 1 / ROOM))

/* ---------- One cell giving power ---------- */
export const CUT_OFF = 2.5
const REST: ReadonlyArray<readonly [number, number]> = [[0, 3.0], [0.1, 3.4], [0.2, 3.54], [0.3, 3.6], [0.4, 3.65], [0.5, 3.72], [0.6, 3.82], [0.7, 3.93], [0.8, 4.02], [0.9, 4.1], [1, 4.2]]
export const restVolts = (charge: number) => read(REST, charge)
const OHM = { metal: 0.005, liquid: 0.009, film: 0.003 }, KICK = 2.6, MOST = 55
/** Voltage of a cell that gives `amps`. */
export function volts(amps: number, celsius: number, charge = 0.6) {
  const t = celsius + KELVIN, u = (GAS * t) / FARADAY, k = flow(celsius), d = door(celsius)
  const wire = amps * (OHM.metal + OHM.liquid / k + OHM.film / d), gate = 2 * u * Math.asinh(amps / (2 * KICK * d)), crowd = -2 * u * Math.log(Math.max(1e-6, 1 - amps / (MOST * k)))
  return restVolts(charge) - wire - gate - crowd
}
export type Push = { amps: number; volts: number; kilowatts: number; wanted: number; held: boolean }
/** What the pack gives when the driver asks for `wanted` kilowatts. It never goes below the cut-off voltage; the car holds back instead. */
export function push(wanted: number, celsius: number, charge = 0.6): Push {
  const each = (wanted * 1000) / CELLS; let low = 0, high = MOST * flow(celsius) * 0.999
  for (let k = 0; k < 44; k++) { const mid = (low + high) / 2; if (volts(mid, celsius, charge) < CUT_OFF) high = mid; else low = mid }
  const limit = low, best = volts(limit, celsius, charge) * limit, held = best < each
  if (!held) { low = 0; high = limit; for (let k = 0; k < 44; k++) { const mid = (low + high) / 2; if (volts(mid, celsius, charge) * mid < each) low = mid; else high = mid } }
  const amps = held ? limit : low, v = volts(amps, celsius, charge)
  return { amps, volts: v, kilowatts: (amps * v * CELLS) / 1000, wanted, held }
}
export const FULL_KW = 250, CRUISE_KW = 18

/* ---------- One trip ---------- */
export type Way = 'fast' | 'city'
export type Help = { pump: boolean; seats: boolean; plug: boolean }
export const NO_HELP: Help = { pump: false, seats: false, plug: false }
export const THIEVES = ['heat', 'battery', 'air', 'tyres'] as const
export type Thief = (typeof THIEVES)[number]
type On = Record<Thief, boolean>

const CAR = { mass: 2000, drag: 0.23, area: 2.4, roll: 0.0095, wheels: 0.9, extras: 0.3 }
const WAYS = { fast: { speed: 100, stopGo: 0.03, regen: 0.04 }, city: { speed: 30, stopGo: 1.05, regen: 0.22 } } as const
/** Heat the cabin loses per degree of difference, W/K, fresh air included. Set so that the trip agrees with the AAA tests. */
const CABIN = 90, CABIN_STORE = 0.022, PACK_STORE = 0.1, PACK_LEAK = 0.012, PACK_HEATER = 3, PACK_WANTS = 10
/** Heat moved per unit of electricity. */
const PUMP: ReadonlyArray<readonly [number, number]> = [[-20, 1.05], [-10, 1.3], [0, 2.2], [10, 3], [20, 3.4]]
/** Share of the charge that comes out when the cells are this cold. */
const KEPT: ReadonlyArray<readonly [number, number]> = [[-20, 0.77], [-10, 0.86], [0, 0.93], [10, 0.97], [25, 1]]

/** Kilometres from full to empty, starting after a night outside. Everything not in `on` stays as on a mild day. */
function drive(out: number, way: Way, help: Help, on: On) {
  const w = WAYS[way], speed = w.speed / 3.6, air = 353 / ((on.air ? out : WARM) + KELVIN), roll = CAR.roll * (1 + (on.tyres ? 0.0078 * (WARM - out) : 0))
  const force = 0.5 * air * CAR.drag * CAR.area * speed ** 2 * (way === 'city' ? 1.9 : 1) + roll * CAR.mass * 9.81
  const steady = ((force * speed) / 1000 / CAR.wheels) * 1, stops = (way === 'city' ? 150 : 14) * w.stopGo * speed / 1000
  const cabinWants = help.seats ? 16 : 21, need = on.heat ? Math.max(0, (CABIN * (cabinWants - out) - 150) / 1000) : 0, gain = help.pump ? read(PUMP, out) : 0.95
  let pack = on.battery ? (help.plug ? Math.max(out, 20) : out) : WARM, left = PACK_KWH * PACK.usable, km = 0
  if (on.heat && !help.plug && need > 0) left -= (CABIN_STORE * (cabinWants - out)) / gain
  const step = way === 'fast' ? 0.05 : 0.2
  for (let k = 0; k < 400; k++) {
    const share = clamp((pack + 5) / 15), move = (steady + stops) * (1 + w.regen * (1 - share)), warm = pack < PACK_WANTS ? PACK_HEATER : 0
    const power = move + need / gain + (help.seats && on.heat && need > 0 ? 0.12 : 0) + CAR.extras + warm, amps = (power * 1000) / CELLS / 3.65, lost = ((3.72 - volts(amps, pack, 0.5)) / 3.72) * power
    pack += on.battery ? ((warm + lost - PACK_LEAK * (pack - out)) * step) / PACK_STORE : 0
    const kept = PACK_KWH * PACK.usable * (1 - read(KEPT, pack)), use = (power + lost) * step
    if (left - use <= kept) return km + (Math.max(0, left - kept) / use) * w.speed * step
    left -= use; km += w.speed * step
  }
  return km
}

export type Trip = { full: number; left: number; lost: Record<Thief, number> }
const NAMES = THIEVES.map((_, k) => k), WEIGHT = [1 / 4, 1 / 12, 1 / 12, 1 / 4]
const seen = new Map<string, Trip>()
/** Range on this day and who took the rest. The four causes act together, so each gets its fair share over every order of adding them (Shapley). */
export function trip(outside: number, way: Way = 'fast', help: Help = NO_HELP): Trip {
  const out = Math.round(outside * 4) / 4, key = `${out}${way}${+help.pump}${+help.seats}${+help.plug}`, old = seen.get(key); if (old) return old
  const km = Array.from({ length: 16 }, (_, bits) => drive(out, way, help, Object.fromEntries(THIEVES.map((t, k) => [t, !!(bits & (1 << k))])) as On))
  const lost = Object.fromEntries(THIEVES.map((t, k) => [t, NAMES.length && km.reduce((sum, v, bits) => { if (bits & (1 << k)) return sum; const others = bits.toString(2).split('1').length - 1; return sum + WEIGHT[others] * (v - km[bits | (1 << k)]) }, 0)])) as Record<Thief, number>
  const result = { full: km[0], left: km[15], lost }; if (seen.size > 4000) seen.clear(); seen.set(key, result); return result
}

/* ---------- Charging ---------- */
const FASTEST: ReadonlyArray<readonly [number, number]> = [[-20, 0.046], [-10, 0.11], [0, 0.25], [10, 0.56], [25, 1.5], [45, 3]]
/** The fastest charge the graphite can take in without metal forming on it, in full packs per hour (Yang et al. 2018, their thick high-energy cell; below 0 °C carried on). */
export const fastest = (celsius: number) => Math.exp(read(FASTEST.map(([t, c]) => [t, Math.log(c)] as const), celsius))
export const SLOW_KW = 7, FAST_KW = 220
export type Charge = { rate: number; limit: number; /** Share of the arriving lithium that finds the door blocked. */ stuck: number; hours: number }
export function charge(kilowatts: number, celsius: number): Charge {
  const rate = kilowatts / PACK_KWH, limit = fastest(celsius), stuck = Math.max(0, 1 - limit / rate)
  return { rate, limit, stuck, hours: 0.7 / rate }
}
/** Hours from 10 to 80 percent without harming the graphite. */
export const gentleHours = (celsius: number) => 0.7 / fastest(celsius)
/** Slider position 0 to 1 to kilowatts: equal steps multiply the power. */
export const powerAt = (v: number) => SLOW_KW * (FAST_KW / SLOW_KW) ** clamp(v)
