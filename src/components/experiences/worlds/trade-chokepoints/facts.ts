/** Every number shown on the page, with where it comes from. The full list is in SOURCE.md. */
import { GATES, LANES, voyage, type Cargo, type Closed, type GateId, type Lane } from './network'

/** Steady speed used for every voyage. Waiting and port calls are left out. */
export const KNOTS = 14
export const KM_A_DAY = KNOTS * 1.852 * 24
export const NM = 1.852

/** Oil through each gate, million barrels a day, first half of 2025 (Panama: US fiscal year 2025). EIA, World Oil Transit Chokepoints, table 1, 3 March 2026. Suez includes the SUMED pipeline. */
export const OIL: Record<GateId, number> = { malacca: 23.2, hormuz: 20.9, danish: 4.9, suez: 4.9, bab: 4.2, bosporus: 3.7, panama: 2.3 }

/**
 * One average ship of each kind in 2018. IMO, Fourth GHG Study 2020, table 35: fuel burnt in a year by the main engine and by the
 * auxiliary engines (thousand tonnes), nautical miles sailed, and speed at sea. Rows: containers 14,500–19,999 TEU, oil tankers over
 * 200,000 dwt, gas carriers 100,000–199,999 m³, bulk carriers 60,000–99,999 dwt.
 */
const SHIP: Record<Cargo, { main: number; aux: number; miles: number; knots: number }> = {
  container: { main: 26.7, aux: 3.7, miles: 99_770, knots: 16.5 },
  crude: { main: 14.5, aux: 1.7, miles: 72_529, knots: 11.9 },
  lng: { main: 22.2, aux: 4.4, miles: 97_363, knots: 14.9 },
  grain: { main: 4.9, aux: .7, miles: 59_118, knots: 11.4 },
}
/** Tonnes of fuel for a distance at KNOTS. Fuel per mile grows with the square of speed; the auxiliary engines run by the day. */
export function fuel(cargo: Cargo, km: number) {
  const { main, aux, miles, knots } = SHIP[cargo], nm = km / NM
  return main * 1000 / miles * (KNOTS / knots) ** 2 * nm + aux * 1000 / 365 * nm / (KNOTS * 24)
}

export type Change = { lane: Lane; before: number; after: number | null; km: number; fuel: number }
const none: Closed = new Set()
/** What the shut gates do to one voyage: days before and after, extra distance and extra fuel. `after` is null when no sea route is left. */
export function change(lane: Lane, closed: Closed): Change {
  const usual = voyage(lane.from, lane.to, none)!, now = voyage(lane.from, lane.to, closed), km = now ? now.km - usual.km : 0
  return { lane, before: usual.km / KM_A_DAY, after: now && now.km / KM_A_DAY, km, fuel: fuel(lane.cargo, km) }
}
/** The voyage to talk about: the busiest one that uses the gate shut last, else the busiest one that changed at all. */
export function headline(closed: Closed, last?: GateId | null): Change | null {
  const through = last && closed.has(last) ? LANES.filter(lane => voyage(lane.from, lane.to, none)!.legs.some(({ edge }) => edge.gate === last)) : []
  const pick = (lanes: readonly Lane[]) => lanes.map(lane => change(lane, closed)).filter(c => c.after === null || c.km > 1).sort((a, b) => b.lane.weight - a.lane.weight)[0]
  return pick(through) ?? pick(LANES) ?? null
}
export const byOil = [...GATES].sort((a, b) => OIL[b] - OIL[a])
/** A sensible rounding for something worked out from a model: two figures. */
export const about = (value: number) => { const unit = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, value))) - 1); return Math.round(value / unit) * unit }
