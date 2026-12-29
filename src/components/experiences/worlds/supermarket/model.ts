/**
 * One milk shelf over one trading day. Time is minutes after 08:00.
 *
 * People who want milk arrive at fixed moments. The shelf holds 24 cartons, a
 * trip from the cold room fills it up again. The only thing that ever changes
 * is when those trips are made, so every difference on screen comes from that.
 * Demand, stock and shelf size are teaching assumptions, see SOURCE.md.
 */
export const LANES = 8
export const DEEP = 3
export const SHELF = LANES * DEEP
export const DAY = 12 * 60
/** Cartons in the building at opening time, the shelf included. */
export const MORNING = 480
/** Shoppers per hour from 08:00. The hour after work is the busiest. */
export const ARRIVALS = [37, 52, 72, 82, 75, 44, 46, 61, 72, 105, 134, 60] as const
const WANT_MILK = 0.435
/** When somebody watches the shelf: load a cart at this many cartons left, arrive this much later. */
export const CALL_AT = 5
export const WALK = 4

export const SHORTEST = 10
export const LONGEST = 120
export const EVERY_STEP = 5

export type Plan = { every: number; watch: boolean }
export const HOURLY: Plan = { every: 60, watch: false }
/** The shortest-paced timetable at which nobody leaves without milk. */
export const ENOUGH = 20

export type Moment = {
  t: number
  /** Cartons in each lane, seen from the front. */
  lanes: readonly number[]
  trips: number
  /** People who found the shelf empty. */
  missed: number
  sold: number
  /** What is still in the cold room. */
  cold: number
}
export type Day = { plan: Plan; log: Moment[]; end: Moment }

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

/** Everyone who wants a carton, in order of arrival. The same people every day. */
export const BUYERS: readonly number[] = (() => {
  const random = randomStream(122607)
  const at: number[] = []
  ARRIVALS.forEach((people, hour) => {
    for (let i = 0; i < people; i++) {
      const t = hour * 60 + ((i + random()) * 60) / people
      if (random() < WANT_MILK) at.push(t)
    }
  })
  return at
})()

/** Someone reaches for any lane that still has a carton at the front. */
function take(lanes: number[], random: () => number) {
  const stocked = lanes.flatMap((n, lane) => (n > 0 ? [lane] : []))
  if (!stocked.length) return false
  lanes[stocked[Math.floor(random() * stocked.length)]]--
  return true
}

export function simulate(plan: Plan): Day {
  const random = randomStream(4711)
  const lanes = Array.from({ length: LANES }, () => DEEP)
  const count = () => lanes.reduce((sum, n) => sum + n, 0)
  let trips = 0, missed = 0, sold = 0, cold = MORNING - SHELF
  const log: Moment[] = []
  const note = (t: number) => log.push({ t, lanes: [...lanes], trips, missed, sold, cold })
  const fill = (t: number) => {
    cold -= SHELF - count()
    lanes.fill(DEEP)
    trips++
    note(t)
  }
  let next = plan.watch ? Infinity : plan.every
  note(0)
  for (const t of BUYERS) {
    while (next <= t) {
      fill(next)
      next = plan.watch ? Infinity : next + plan.every
    }
    if (take(lanes, random)) sold++
    else missed++
    note(t)
    if (plan.watch && next === Infinity && count() <= CALL_AT) next = t + WALK
  }
  for (; next < DAY; next += plan.every) {
    fill(next)
    if (plan.watch) break
  }
  return { plan, log, end: log[log.length - 1] }
}

const days = new Map<string, Day>()
export function dayOf(plan: Plan): Day {
  const key = plan.watch ? 'watch' : String(plan.every)
  let day = days.get(key)
  if (!day) days.set(key, (day = simulate(plan)))
  return day
}

/** The state of the shop at any minute, forwards or backwards. */
export function momentAt(day: Day, t: number): Moment {
  let lo = 0, hi = day.log.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (day.log[mid].t <= t) lo = mid
    else hi = mid
  }
  return day.log[lo]
}

/** The first moment in the evening rush when the hourly shelf stands empty. */
export const BARE = (() => {
  const row = dayOf(HOURLY).log.find(m => m.t > 9 * 60 && m.lanes.every(n => n === 0))
  return row ?? dayOf(HOURLY).end
})()

export function clock(t: number) {
  const m = Math.floor(Math.max(0, Math.min(DAY, t))) + 8 * 60
  return [Math.floor(m / 60), m % 60].map(n => String(n).padStart(2, '0')).join(':')
}

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export const smooth = (x: number) => {
  const u = clamp(x)
  return u * u * (3 - 2 * u)
}
