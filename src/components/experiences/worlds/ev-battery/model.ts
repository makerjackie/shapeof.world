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
const LITHIUM_GRAMS_PER_MOL = 6.941

/* ---------- The pack: our own car, not a copy of any model ---------- */
export const PACK = { series: 96, parallel: 44, ampHours: 5, volts: 3.6, usable: 0.96 }
export const CELLS = PACK.series * PACK.parallel
export const PACK_KWH = (CELLS * PACK.ampHours * PACK.volts) / 1000
/** Lithium that changes sides in one full charge, all cells together. */
export const MOVED_MOL = (CELLS * PACK.ampHours * 3600) / FARADAY
export const MOVED_KG = (MOVED_MOL * LITHIUM_GRAMS_PER_MOL) / 1000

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

/** How often ions get out of their coat of solvent and into the graphite, next to 25 °C. */
const DOOR = 50000, door = (celsius: number) => Math.exp((-DOOR / GAS) * (1 / (celsius + KELVIN) - 1 / ROOM))

/* ---------- One cell giving power ---------- */
const REST: ReadonlyArray<readonly [number, number]> = [[0, 3.0], [0.1, 3.4], [0.2, 3.54], [0.3, 3.6], [0.4, 3.65], [0.5, 3.72], [0.6, 3.82], [0.7, 3.93], [0.8, 4.02], [0.9, 4.1], [1, 4.2]]
const OHM = { metal: 0.005, liquid: 0.009, film: 0.003 }, KICK = 2.6, MOST = 55
/** Voltage of a cell that gives `amps`. */
export function volts(amps: number, celsius: number, charge = 0.6) {
  const t = celsius + KELVIN, u = (GAS * t) / FARADAY, k = flow(celsius), d = door(celsius)
  const wire = amps * (OHM.metal + OHM.liquid / k + OHM.film / d), gate = 2 * u * Math.asinh(amps / (2 * KICK * d)), crowd = -2 * u * Math.log(Math.max(1e-6, 1 - amps / (MOST * k)))
  return read(REST, charge) - wire - gate - crowd
}

/* ---------- One trip ---------- */
export type Way = 'fast' | 'city'
export type Help = { pump: boolean; seats: boolean; plug: boolean }
export const NO_HELP: Help = { pump: false, seats: false, plug: false }
export const THIEVES = ['heat', 'battery', 'air', 'tyres'] as const
export type Thief = (typeof THIEVES)[number]
type On = Record<Thief, boolean>

const CAR = { mass: 2000, drag: 0.23, area: 2.4, roll: 0.0095, wheels: 0.9, extras: 0.3 }
const WAYS = { fast: { speed: 100, stopGo: 0.03, regen: 0.04 }, city: { speed: 30, stopGo: 1.05, regen: 0.22 } } as const
// Lumped heat capacities in kWh/K and conductances in kW/K. Moving air and ventilation increase cabin losses.
const CABIN_STORE = 0.022, CABIN_PARK = 0.036, CABIN_DRIVE = 0.09
const PACK_STORE = 0.1, PACK_LEAK = 0.018, PACK_HEATER = 3, PACK_WANTS = 10
export const NIGHT = 12, USABLE = PACK_KWH * PACK.usable
export function parked(out: number, hours: number) {
  // Start after a drive, then park with the heaters off. No standby drain is included.
  const cool = (start: number, loss: number, capacity: number) =>
    out + Math.max(0, start - out) * Math.exp(-loss * Math.max(0, hours) / capacity)
  return { pack: cool(20, PACK_LEAK, PACK_STORE), cabin: cool(21, CABIN_PARK, CABIN_STORE) }
}

/** Effective heating COP, including auxiliary heating. An illustration, not a manufacturer's curve. */
const PUMP: ReadonlyArray<readonly [number, number]> = [[-20, 1.05], [-10, 1.3], [0, 2.2], [10, 3], [20, 3.4]]
/** Share of the charge accessible when the cells are this cold. */
const KEPT: ReadonlyArray<readonly [number, number]> = [[-20, 0.77], [-10, 0.86], [0, 0.93], [10, 0.97], [25, 1]]

export function heating(out: number, help: Help) {
  const target = help.seats ? 16 : 21
  const heat = Math.max(0, CABIN_DRIVE * (target - out) - 0.15)
  const cop = help.pump ? read(PUMP, out) : 0.95
  const input = heat / cop
  // Steady operation only. The initial warm-up is accounted for separately.
  return { target, heat, input, cop, air: Math.max(0, heat - input), seats: help.seats && heat > 0 ? 0.12 : 0 }
}

export type Sample = {
  km: number
  hours: number
  pack: number
  /** Energy removed from the battery, cabin and pack heating included, kWh. */
  spent: number
  cabinHeat: number
  packHeat: number
}
export type Trip = {
  full: number
  left: number
  lost: Record<Thief, number>
  route: Sample[]
  /** External energy used before departure. Never added to usable battery energy. */
  grid: number
  per100: number
}

/** Compute the departure heat budget once, using the same parked temperatures as the clock. */
function departure(out: number, hours: number, help: Help) {
  const cold = parked(out, hours), hvac = heating(out, help)
  const pack = help.plug ? Math.max(cold.pack, 20) : cold.pack
  const warmUp = Math.max(0, hvac.target - cold.cabin) * CABIN_STORE / hvac.cop
  const grid = help.plug ? (pack - cold.pack) * PACK_STORE / 0.95 + warmUp : 0
  return { pack, hvac, grid, startHeat: help.plug ? 0 : warmUp }
}

/** Kilometres from full to empty. Factors switched off by the attribution calculation stay at mild-day values. */
function drive(out: number, way: Way, start: ReturnType<typeof departure>, on: On, route?: Sample[]) {
  const w = WAYS[way], speed = w.speed / 3.6
  const air = 353 / ((on.air ? out : WARM) + KELVIN)
  const roll = CAR.roll * (1 + (on.tyres ? 0.0105 * (WARM - out) : 0))
  const force = 0.5 * air * CAR.drag * CAR.area * speed ** 2 * (way === 'city' ? 1.9 : 1) + roll * CAR.mass * 9.81
  const steady = force * speed / 1000 / CAR.wheels
  const stops = (way === 'city' ? 150 : 14) * w.stopGo * speed / 1000
  const cabinLoad = on.heat ? start.hvac.input + start.hvac.seats : 0
  let pack = on.battery ? start.pack : WARM
  let pending = on.heat ? start.startHeat : 0
  let hours = 0, spent = 0, cabinHeat = 0, packHeat = 0
  const dt = 0.05, release = 1 - Math.exp(-dt / 0.16)
  const record = () => route?.push({ km: hours * w.speed, hours, pack, spent, cabinHeat, packHeat })
  record()
  for (let i = 0; i < 720; i++) {
    const regen = clamp((pack + 5) / 15)
    const move = (steady + stops) * (1 + w.regen * (1 - regen))
    const cabin = cabinLoad + pending * release / dt
    pending *= 1 - release
    const leak = (pack - out) * PACK_LEAK
    // A thermostat tapers the heater near its set point. A hard switch here causes range jumps.
    const warm = on.battery ? clamp((PACK_WANTS - pack) * PACK_STORE / dt + leak, 0, PACK_HEATER) : 0
    const power = move + cabin + CAR.extras + warm
    const amps = power * 1000 / CELLS / 3.65
    const loss = Math.max(0, (3.72 - volts(amps, Math.min(WARM, pack), 0.5)) / 3.72) * power
    const rise = on.battery ? (warm + loss - leak) * dt / PACK_STORE : 0
    const reserve = USABLE * (1 - read(KEPT, pack + rise))
    const duration = clamp((USABLE - reserve - spent) / (power + loss), 0, dt)
    pack += rise * duration / dt
    hours += duration
    spent += (power + loss) * duration
    cabinHeat += cabin * duration
    packHeat += warm * duration
    record()
    if (duration < dt) break
  }
  return hours * w.speed
}

const WEIGHT = [1 / 4, 1 / 12, 1 / 12, 1 / 4]
const seen = new Map<string, Trip>()
const FACTORS = Array.from({ length: 16 }, (_, bits) =>
  Object.fromEntries(THIEVES.map((name, i) => [name, !!(bits & (1 << i))])) as On)

/** Average each factor's marginal range loss across all possible orderings (Shapley value). */
export function trip(outside: number, way: Way = 'fast', help: Help = NO_HELP, hours = NIGHT): Trip {
  const out = Math.round(outside * 4) / 4, parkedHours = Math.round(clamp(hours, 0, NIGHT) * 60) / 60
  const key = [out, parkedHours, way, +help.pump, +help.seats, +help.plug].join('/')
  const old = seen.get(key)
  if (old) return old
  const route: Sample[] = [], start = departure(out, parkedHours, help)
  const km = FACTORS.map((on, i) => drive(out, way, start, on, i === 15 ? route : undefined))
  const lost = Object.fromEntries(THIEVES.map((name, k) => {
    const loss = km.reduce((sum, value, bits) => {
      if (bits & (1 << k)) return sum
      const others = bits.toString(2).split('1').length - 1
      return sum + WEIGHT[others] * (value - km[bits | (1 << k)])
    }, 0)
    return [name, loss]
  })) as Record<Thief, number>
  const result = { full: km[0], left: km[15], lost, route, grid: start.grid, per100: 100 * route[route.length - 1].spent / km[15] }
  if (seen.size >= 96) seen.clear()
  seen.set(key, result)
  return result
}

/** Lithium that a cold battery cannot give up before its voltage is too low, after a night outside. It comes back with the warmth. */
export const stranded = (outside: number) => 1 - read(KEPT, parked(outside, NIGHT).pack)

/* ---------- Plugged in ---------- */
/**
 * Charger power by charge, in kW: Tesla Model 3 Long Range (2017 to 2023), as collected by EVKX, every few percent.
 * They count 75 usable kWh and a loss of 5 %.
 */
const CURVE: ReadonlyArray<readonly [number, number]> = [[10, 250], [15, 250], [18, 238], [21, 228], [25, 209], [26, 190], [28, 167], [35, 165], [37, 150], [40, 137], [43, 124], [46, 111], [50, 96], [54, 85], [58, 80], [62, 77], [66, 70], [70, 63], [75, 55], [80, 46], [85, 39], [90, 33], [91, 29], [95, 26], [97, 25], [98, 22], [99, 18], [100, 13]]
const CURVE_KWH = 75, INTO = 0.95
/** Minutes on the charger, percent by percent, from 10 on. */
const CLOCK = (() => { const out: Array<[number, number]> = [[0, 10]]; let t = 0; for (let p = 10; p < 100; p++) { t += (CURVE_KWH / 100 / INTO / read(CURVE, p + 0.5)) * 60; out.push([t, p + 1]) } return out })()
export const LONGEST = Math.round(CLOCK[CLOCK.length - 1][0])
export function plugged(minutes: number) { const percent = read(CLOCK, minutes); return { soc: percent / 100, kw: read(CURVE, percent) } }
/** Minutes from one charge to another, in percent. */
export const minutesFor = (from: number, to: number) => CLOCK[to - 10][0] - CLOCK[from - 10][0]

/* ---------- Years ---------- */
/** Capacity lost per year, averaged over 22,700 cars of 21 models (Geotab 2026). */
export const FADE = 0.023, OLDEST = 10
export const ageing = (years: number) => 1 - FADE * years
