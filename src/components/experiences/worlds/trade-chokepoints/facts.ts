/** Every number shown on the page, with where it comes from. The full list is in SOURCE.md. */
import { GATES, LANES, voyage, type Closed, type GateId, type Lane } from './network'

/**
 * Steady speed used for every voyage: about the pace that lies behind the 31 and 41 days UNCTAD gives for Shenzhen to Rotterdam
 * (Review of Maritime Transport 2024, chapter 2). Waiting and port calls are left out.
 */
export const KNOTS = 13.5
export const KM_A_DAY = KNOTS * 1.852 * 24

/** Oil through each gate, million barrels a day, first half of 2025 (Panama: US fiscal year 2025). EIA, World Oil Transit Chokepoints, table 1, 3 March 2026. Suez includes the SUMED pipeline. */
export const OIL: Record<GateId, number> = { malacca: 23.2, hormuz: 20.9, danish: 4.9, suez: 4.9, bab: 4.2, bosporus: 3.7, panama: 2.3 }

export type Change = { lane: Lane; before: number; after: number | null; km: number }
const none: Closed = new Set()
/** What the shut gates do to one voyage: days before and after, and extra distance. `after` is null when no sea route is left. */
export function change(lane: Lane, closed: Closed): Change {
  const usual = voyage(lane.from, lane.to, none)!, now = voyage(lane.from, lane.to, closed), km = now ? now.km - usual.km : 0
  return { lane, before: usual.km / KM_A_DAY, after: now && now.km / KM_A_DAY, km }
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
/** Whole days later than usual, as the two rounded figures on the page say. */
export const late = ({ before, after }: Change) => after === null ? null : Math.round(after) - Math.round(before)
