import { cases, spotOf, ZHOU, type Change } from './model'
import { bays, FLOORS, placeOf, route, type Place, type Point } from './places'
import { nightOf } from './story'

const lift = (p: Point, by: number): Point => [p[0], p[1] + by, p[2]]
export type Rest = { id: 'chair' | 'bed'; at: Point; minutes: number }
const trails = new Map<Change, { way: Point[]; rests: Rest[]; end: Point }>()
/** Everywhere Zhou went, and the two places where he mostly waited. */
export function trailOf(change: Change) {
  let t = trails.get(change)
  if (!t) {
    const z = nightOf(change).paths[ZHOU], stops = [z.arrive, z.sit, z.enter, ...(z.scan ?? []), z.left].map(m => placeOf(spotOf(z, m + .01)))
    const way: Point[] = [[-14.5, .05, -.95]]
    let from: Place = { floor: 1, x: -14.5, z: -.95 }
    for (const to of stops) { way.push(...route(from, null, to).slice(1).map(p => lift(p, .05))); from = to }
    const spot = (p: Place, up: number): Point => [p.x, FLOORS[p.floor] + up, p.z]
    trails.set(change, t = {
      way, end: spot(stops[stops.length - 1], .8),
      rests: [{ id: 'chair', at: spot(stops[1], .8), minutes: z.enter - z.sit }, { id: 'bed', at: spot(stops[2], .8), minutes: z.left - z.decided }],
    })
  }
  return t
}

/** The tube of blood goes ahead of him: up to the laboratory, and only the answer comes back. */
export function bloodOf(change: Change, minute: number) {
  const z = nightOf(change).paths[ZHOU], c = cases[ZHOU], drawn = change === 'early' ? z.sit - 2 : z.enter + c.see, back = z.decided - c.decide
  if (minute < drawn || minute > back + 14) return null
  const x = change === 'early' ? -10.9 : bays[Math.min(z.bay, bays.length - 1)] + .95
  const way: Point[] = [[x, 1.05, -5.6], [x, 3.45, -5.6], [-6.4, 3.45, -5.6], [-6.4, 4.98, -4.6]]
  const k = minute < drawn + 14 ? (minute - drawn) / 14 : minute < back ? 1 : 1 - (minute - back) / 14
  return { way, k, answer: minute >= back, waiting: minute >= drawn + 14 && minute < back }
}
