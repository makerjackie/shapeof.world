/**
 * Tidewater Bay is a fictional subcatchment. There is no survey behind these
 * capacities. For discharge, clogging and hysteresis see SOURCE.md, "Storm".
 * All stored volumes are m³. Flow rates are m³/s and time is in seconds.
 */
export const catchment = {
  area: 4320, runoff: .84, bottomArea: 190, spread: 1450, kerb: .19,
  inlet: .178, obstructed: .022, wetWell: 16, pumpOn: 8, pumpOff: 3.2,
  pump: .087, gravity: .148, highTailwater: .014, secondsPerSecond: 30,
} as const

export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export function smooth(a: number, b: number, x: number) {
  const r = clamp((x - a) / (b - a))
  return r * r * (3 - 2 * r)
}
export type Weather = {
  rain: number   // mm/h
  clear: boolean
  tide: number   // 0..1, relative tailwater
}
export type Drainage = {
  street: number
  well: number
  pumping: boolean
  time: number
  rainTotal: number
  outTotal: number
  spillTotal: number
  inletTotal: number
  inletRate: number
  pumpRate: number
  outletRate: number
}
// This teaching solver accepts a generous stress-test range. The free
// slider is 0–160 mm/h. Reject corrupt values before they reach the stores.
export const rainRate = (rain: number) => (Number.isFinite(rain) ? clamp(rain, 0, 10_000) : 0)
  * catchment.area * catchment.runoff / 3_600_000
/** Widening pool. Area grows linearly with depth until the low point spills. */
export const poolVolume = (d: number) => d * (catchment.bottomArea + d * catchment.spread / 2)
export function depth(s: Pick<Drainage, 'street'>) {
  const { bottomArea: a, spread: b } = catchment
  return (Math.sqrt(a * a + 2 * b * Math.max(0, s.street)) - a) / b
}
export function initialDrainage(mm = 6, well: number = 2.4): Drainage {
  const d = Number.isFinite(mm) ? clamp(mm / 1000, 0, catchment.kerb) : 0
  const stored = Number.isFinite(well) ? clamp(well, 0, catchment.wetWell) : 0
  return {
    street: poolVolume(d), well: stored, pumping: stored >= catchment.pumpOn,
    time: 0, rainTotal: 0, outTotal: 0, spillTotal: 0, inletTotal: 0,
    inletRate: 0, pumpRate: 0, outletRate: 0,
  }
}

/**
 * Two connected stores and a parallel pump. At high tide the flap gates
 * restrict gravity discharge. Water cannot disappear into a full sewer.
 * The gutter with a covered grate still intercepts a little runoff.
 */
export function advance(s: Drainage, weather: Weather, seconds: number): Drainage {
  // A single call never spans a day. Avoid an unbounded loop on corrupt input.
  if (!(seconds > 0) || seconds > 86_400) return s
  const c = catchment
  const rain = rainRate(weather.rain)
  const tide = Number.isFinite(weather.tide) ? weather.tide : 1
  const gate = mix(c.gravity, c.highTailwater, smooth(0, 1, tide))
  const capacity = weather.clear ? c.inlet : c.obstructed
  const bound = poolVolume(c.kerb)
  const steps = Math.ceil(seconds / .5)
  const dt = seconds / steps
  let { well, street, pumping } = s
  let inlet = 0, pump = 0, out = 0, spill = 0
  for (let i = 0; i < steps; i++) {
    if (well >= c.pumpOn) pumping = true
    if (well <= c.pumpOff) pumping = false
    const q = Math.min(well, gate * dt * Math.min(1, Math.sqrt(well / 2.5)))
    const lift = pumping ? Math.min(well - q, c.pump * dt) : 0
    well -= q + lift
    street += rain * dt
    const transfer = Math.min(street, c.wetWell - well, capacity * dt * Math.min(1, Math.sqrt(street / .68)))
    well += transfer
    street -= transfer
    spill += Math.max(0, street - bound)
    street = Math.min(bound, street)
    inlet += transfer
    pump += lift
    out += q + lift
  }
  return {
    street, well, pumping, time: s.time + seconds, rainTotal: s.rainTotal + rain * seconds,
    outTotal: s.outTotal + out, spillTotal: s.spillTotal + spill,
    inletTotal: s.inletTotal + inlet, inletRate: inlet / seconds,
    pumpRate: pump / seconds, outletRate: out / seconds,
  }
}
export function responses(s: Drainage) {
  const d = depth(s)
  return {
    depthMm: Math.round(d * 1000),
    slowdown: smooth(.01, .135, d),
    barrier: smooth(.056, .068, d),
    pump: s.pumpRate / catchment.pump,
    fullness: s.well / catchment.wetWell,
    spill: s.street >= poolVolume(catchment.kerb) - 1e-6,
  }
}
/** Illustrative feeder demand. The station and the lamp have separate circuits. */
export const pumpPower = (rate: number) => 1000 * 9.81 * rate * 5.5 / .72 / 1000 // kW
/** A closed chilled-water loop. A share of the load can move to stored ice. */
export function coolingDemand(ice: boolean) {
  const heat = 4.18 * 12 * (12 - 7) // kW, kg/s × kJ/(kg K) × K
  const fromStore = ice ? .6 * heat : 0
  return { heat, fromStore, electric: (heat - fromStore) / 5 + 8 }
}
