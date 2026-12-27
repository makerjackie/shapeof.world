/**
 * A discrete-event teaching model. All positions are metres, t is seconds
 * after 08:00, money is integer fen. The renderer samples this immutable log
 * even when running backwards. No business calculation depends on frame rate.
 *
 * Sources and scope in SOURCE.md. All store-specific numbers below are
 * assumptions for this experiment, not estimates for a particular chain.
 */
export const HOURS = 12
export const CLOSE = HOURS * 3600
export const DELIVERY = 6 * 3600
export const CAPACITY = 24
export const OLD = 216
export const FRESH = 156
export const MILK = 980
export const COST = 660
export const CREW_PER_HOUR = 2600
export const TRIP_LIMIT = 16
export const BAYS = [-0.1, 5, 10.1] as const
export const REGISTERS = [-7.95, -4.25, -0.55, 3.15] as const
export const AISLES = [-10.9, -7.8, -4.7, -1.6, 1.5, 4.6] as const
export const BACK = -6.32
export const REAR = -3.63
export const FRONT = 3.16
export const TILL_Z = 8.56
export const STOCK_Z = -4.76
export const GATE = -3.55
export const EVERY = [60, 30, 15] as const
export const ARRIVALS = [37, 52, 72, 82, 75, 44, 46, 61, 72, 105, 134, 60] as const
export type Plan = { bay: 0 | 1 | 2; every: 15 | 30 | 60; lanes: 1 | 2 | 3 | 4 }
export const DEFAULT: Plan = { bay: 2, every: 60, lanes: 2 }
export const SUGGESTED: Plan = { bay: 0, every: 30, lanes: 3 }
/** Round only for display. Early wage charges can be below half a yuan. */
export function yuan(fen: number, signed = false) {
  const value = Math.round(Math.abs(fen) / 100)
  const sign = value === 0 ? '' : fen < 0 ? '−' : signed ? '+' : ''
  return sign + '¥' + value.toLocaleString('en-US')
}
export function clock(t: number) {
  const m = Math.max(0, Math.floor(t / 60)) + 8 * 60
  return [Math.floor(m / 60), m % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export type Point = { x: number; z: number }
export type Stop = Point & { t: number; yaw?: number; reach?: boolean; side?: -1 | 1 }
export type Basket = {
  id: number
  entry: number
  milk: boolean
  dry: number
  spend: number
  cost: number
  seconds: number
  aisle: number
  seed: number
  trolley: boolean
}
export type Visit = {
  basket: Basket
  stops: Stop[]
  pick: number
  got: boolean
  early: boolean
  join: number
  lane: number
  start: number
  paid: number
  exit: number
}
export type Trip = {
  leave: number
  arrive: number
  back: number
  early: number
  fresh: number
  distance: number
}
export type Ledger = {
  t: number
  received: number
  cold: number
  coldEarly: number
  onWay: number
  shelf: number
  shelfEarly: number
  carts: number
  sold: number
  missed: number
  waste: number
  expired: number
  receipts: number
  waiting: number
  started: number
  waitTotal: number
  abandoned: number
  revenue: number
  goodsCost: number
  restockCost: number
  wage: number
  earnings: number
  trips: number
  distance: number
}
export type Day = {
  plan: Plan
  log: Ledger[]
  visits: Visit[]
  trips: Trip[]
  end: number
  result: Ledger
  /** Sorted by entry. Used to skip shoppers who have already left. */
  maxDuration: number
}
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(x, b))
export function mix(a: number, b: number, f: number) {
  return a + (b - a) * f
}
export function smooth(x: number) {
  const u = clamp(x)
  return u * u * (3 - 2 * u)
}

/** Slide the dairy case into the aisle first. Move the other two bays only
 * while the case is clear, even if a drag ends directly over another shelf. */
export const RACK_OFFSET = 1.78
export function rackMotion(progress: number, initialOffset = 0) {
  const initial = clamp(initialOffset)
  const clearBy = (1 - initial) * 0.22
  const clear = clearBy ? mix(initial, 1, smooth(progress / clearBy)) : 1
  return {
    across: smooth((progress - clearBy) / (0.78 - clearBy)),
    offset: clear * (1 - smooth((progress - 0.78) / 0.22)),
  }
}

function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Common inputs are sampled once, before any decision about staffing or stock. */
export function makeBaskets(seed = 122607): Basket[] {
  const rand = random(seed)
  const shoppers: Basket[] = []
  // Stratified within each hour. Final admissions stop 18 minutes before
  // closing, so the model never sells an expired carton to a late arrival.
  ARRIVALS.forEach((n, hour) => {
    const span = hour === HOURS - 1 ? 2520 : 3600
    for (let i = 0; i < n; i++) {
      const id = shoppers.length
      const entry = hour * 3600 + ((i + rand()) * span) / n
      const milk = rand() < 0.435
      const dry = 2 + Math.floor(19 * rand())
      const spend = dry * (320 + Math.floor(rand() * 570))
      shoppers.push({
        id,
        entry,
        milk,
        dry,
        spend,
        cost: Math.round(spend * (0.68 + 0.16 * rand())),
        // Illustrative handover, bagging and per-item work, in seconds.
        seconds: 26 + dry * 3.55 + rand() * 16,
        aisle: Math.floor(rand() * AISLES.length),
        seed: Math.floor(rand() * 1e8),
        trolley: dry > 13 && rand() > 0.26,
      })
    }
  })
  return shoppers
}
export const CUSTOMERS = makeBaskets()

export function ledgerEarnings(l: Pick<Ledger, 'revenue' | 'goodsCost' | 'waste' | 'wage' | 'restockCost'>) {
  return l.revenue - l.goodsCost - l.waste * COST - l.wage - l.restockCost
}
export function meanWait(l: Pick<Ledger, 'waitTotal' | 'started'>) {
  return l.started ? l.waitTotal / l.started : 0
}
const emptyLedger = (): Ledger => ({
  t: 0,
  received: OLD + CAPACITY,
  cold: OLD,
  coldEarly: OLD,
  onWay: 0,
  shelf: CAPACITY,
  shelfEarly: CAPACITY,
  carts: 0,
  sold: 0,
  missed: 0,
  waste: 0,
  expired: 0,
  receipts: 0,
  waiting: 0,
  started: 0,
  waitTotal: 0,
  abandoned: 0,
  revenue: 0,
  goodsCost: 0,
  restockCost: 0,
  wage: 0,
  earnings: 0,
  trips: 0,
  distance: 0,
})

/** Physical path to the cabinet, including the walk through the cold-room door. */
export function routeLength(bay: number) {
  return 4.79 + BAYS[bay] - GATE
}
export function tripTimes(bay: number) {
  const distance = routeLength(bay)
  // Pull a batch, travel at 0.65 m/s, rotate stock, bring the empty cart back.
  const outbound = 40 + distance / 0.65 + 38
  return { distance, outbound, total: outbound + distance / 0.9 + 28 }
}

/** Last entry no later than t. Works for both forward play and arbitrary seeks. */
export function indexAt<T>(items: readonly T[], time: number, key: (item: T) => number) {
  let lo = 0,
    hi = items.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (key(items[mid]) <= time) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}
const at = (s: { t: number }) => s.t
const entered = (v: Visit) => v.basket.entry
const tripStart = (r: Trip) => r.leave
export function tripAt(day: Day, t: number) {
  const trip = day.trips[indexAt(day.trips, t, tripStart)]
  return trip && t <= trip.back ? trip : null
}
function laneWages(lanes: number, t: number) {
  return Math.round((lanes * CREW_PER_HOUR * clamp(t, 0, CLOSE)) / 3600)
}
export function sample(day: Day, t: number) {
  const moment = clamp(t, 0, day.end)
  const row = day.log[Math.max(0, indexAt(day.log, moment, at))]
  // Lane shifts are paid continuously, even between receipts. Sampling a
  // quiet interval never mutates the preceding inventory event.
  if (moment === row.t) return row
  const wage = laneWages(day.plan.lanes, moment)
  return { ...row, t: moment, wage, earnings: row.earnings + row.wage - wage }
}

/** A single pair of visits to inspect, not a summary of the change in demand.
 * Prefer a changed milk outcome and two completed checkouts in the busy shift.
 * Identical plans still permit replaying an identical shopping list. */
export function exampleShopper(original: Day, changed: Day) {
  let best = -Infinity,
    id = -1
  for (const a of original.visits) {
    if (!a.basket.milk) continue
    const b = changed.visits[a.basket.id]
    const both = a.lane >= 0 && b.lane >= 0
    const waitChange = Math.abs(a.start - a.join - (b.start - b.join))
    const score =
      (a.got !== b.got ? 1000 : 0) + (both ? 400 : 0) + (a.pick >= 9 * 3600 ? 200 : 0) + Math.min(180, waitChange)
    if (score > best) {
      best = score
      id = a.basket.id
    }
  }
  return id
}
export function present(day: Day, t: number, fn: (v: Visit) => void) {
  const end = indexAt(day.visits, t, entered)
  for (let i = Math.max(0, indexAt(day.visits, t - day.maxDuration, entered)); i <= end; i++) {
    const v = day.visits[i]
    if (v.exit > t) fn(v)
  }
}

function prepare(b: Basket, plan: Plan): Visit {
  const rnd = random(b.seed)
  const offset = () => (rnd() - 0.5) * 0.52
  const stops: Stop[] = [{ x: 10.96 + offset(), z: 12.76, t: b.entry }]
  const speed = 0.45 + rnd() * 0.22
  const visit = (x: number, z: number, time?: number, yaw?: number) => {
    const a = stops[stops.length - 1]
    const t = a.t + (time ?? Math.hypot(x - a.x, z - a.z) / speed)
    stops.push({ x, z, t, yaw, reach: time !== undefined })
    return t
  }
  // Travel through the entrance, choose produce and stop in the dry aisles.
  const east = 9.84 + offset() * 0.45
  const front = FRONT + offset()
  const rear = REAR + offset()
  const aisleA = b.aisle,
    aisleB = (b.aisle + 1 + Math.floor(rnd() * 4)) % 6
  const browse = 46 + b.dry * 3.2
  visit(10.96 + offset(), 9.55)
  visit(east, 6.17)
  visit(east, front)
  if (b.id % 3 !== 0) {
    const x = rnd() > 0.5 ? 11.55 : 8.06
    visit(x, front)
    visit(x, front, browse * (0.4 + rnd() * 0.7), Math.PI)
  }
  // The first pass runs up an aisle, then along the back wall to the milk.
  const xA = AISLES[aisleA] + 1.55 + offset()
  visit(xA, front)
  const a = -1.1 + rnd() * 2.45
  visit(xA, a)
  visit(xA, a, browse * (0.95 + rnd()), b.trolley ? Math.PI : -Math.PI / 2)
  if (b.trolley) stops[stops.length - 1].side = 1
  visit(xA, rear)
  const x = BAYS[plan.bay] + offset() * 3.25
  let pick = -1
  if (b.milk) {
    visit(x, rear)
    const z = b.trolley ? -4.17 : -4.96
    visit(x, z)
    pick = visit(x, z, 7 + rnd() * 16, Math.PI)
    visit(x, rear)
  }
  const xB = AISLES[aisleB] - 1.55 + offset()
  visit(xB, rear)
  const c = -0.96 + rnd() * 2.38
  visit(xB, c)
  visit(xB, c, browse * (1.15 + rnd()), b.trolley ? 0 : Math.PI / 2)
  if (b.trolley) stops[stops.length - 1].side = 1
  visit(xB, front)
  return {
    basket: b,
    stops,
    pick,
    got: false,
    early: false,
    join: stops[stops.length - 1].t + 22,
    lane: -1,
    start: 0,
    paid: 0,
    exit: 0,
  }
}

/** Choose the shortest physical queue. Equal lengths favour the nearer till. */
export function chooseLane(queues: readonly number[][], join: number, x: number) {
  let lane = -1,
    score = Infinity
  queues.forEach((line, i) => {
    while (line.length && line[0] <= join) line.shift()
    const rank = 100 * line.length + Math.abs(x - REGISTERS[i])
    if (rank < score && line.length < 4) {
      lane = i
      score = rank
    }
  })
  return lane
}
export function serviceWindow(ready: number, lastFinish: number, duration: number) {
  const start = Math.max(ready, lastFinish)
  return { start, paid: start + duration, wait: start - ready }
}
function checkout(v: Visit, queues: number[][]) {
  const { stops, join, basket } = v
  const from = stops[stops.length - 1]
  const lane = chooseLane(queues, join, from.x)
  const x = lane === -1 ? 5.6 : REGISTERS[lane]
  stops.push({ x, z: from.z, t: join - 9 })
  if (lane === -1) {
    // No queue space: dry goods are returned. Chilled goods left in an
    // unattended basket are isolated and written off in this scenario.
    v.start = v.paid = join
    stops.push({ x, z: 4.86, t: join })
  } else {
    v.lane = lane
    const line = queues[lane]
    const window = serviceWindow(join, line.at(-1) ?? 0, basket.seconds + (v.got ? 3.55 : 0))
    v.start = window.start
    // Allow time to roll forward from the last marked queue position.
    if (line.length) v.start += 2.5
    v.paid = window.paid + (v.start - window.start)
    const z = TILL_Z - line.length * 1.33
    stops.push({ x, z, t: join, yaw: 0 })
    line.forEach((end, i) => {
      const prev = stops[stops.length - 1]
      if (end > prev.t) stops.push({ x, z: prev.z, t: end, yaw: 0 })
      stops.push({ x, z: prev.z + 1.33, t: end + 2.5, yaw: 0 })
    })
    line.push(v.paid)
    stops.push({ x, z: TILL_Z, t: v.paid, yaw: 0, reach: true })
  }
  stops.push({ x, z: 10.83, t: v.paid + (lane === -1 ? 9 : 4) })
  stops.push({ x: -10.91, z: 10.83 + (basket.id % 4) * 0.16, t: v.paid + 26 })
  stops.push({ x: -10.91, z: 12.96, t: v.paid + 30 })
  v.exit = v.paid + 30
}

/**
 * Interleave inventory and till events. Pick times are known in advance,
 * so the sales schedule can be built after simulating FEFO. Only the
 * taken carton affects service time. Queueing cannot create more demand.
 */
export function simulate(plan: Plan, customers: readonly Basket[] = CUSTOMERS): Day {
  const visits = customers.map((c) => prepare(c, plan))
  const trips: Trip[] = []
  const timing = tripTimes(plan.bay)
  const events: { t: number; apply: (l: Ledger) => void }[] = []
  const record = (t: number, apply: (l: Ledger) => void) => events.push({ t, apply })
  record(DELIVERY, (l) => {
    l.received += FRESH
    l.cold += FRESH
  })
  for (let t = plan.every * 60; t + timing.total < CLOSE; t += plan.every * 60) {
    const run: Trip = {
      leave: t,
      arrive: t + timing.outbound,
      back: t + timing.total,
      distance: timing.distance * 2,
      early: 0,
      fresh: 0,
    }
    trips.push(run)
    record(run.leave, (l) => {
      const qty = Math.min(TRIP_LIMIT, CAPACITY - l.shelf, l.cold)
      run.early = Math.min(l.coldEarly, qty)
      run.fresh = qty - run.early
      l.cold -= qty
      l.coldEarly -= run.early
      l.onWay += qty
      l.trips++
      l.distance += run.distance
      // A scheduled round always costs setup and travel time, even for a check.
      l.restockCost += Math.round(((run.back - run.leave) * CREW_PER_HOUR) / 3600)
    })
    record(run.arrive, (l) => {
      const qty = run.early + run.fresh
      l.shelf += qty
      l.shelfEarly += run.early
      l.onWay -= qty
    })
  }
  for (const v of visits) {
    if (v.pick < 0) continue
    record(v.pick, (l) => {
      v.got = l.shelf > 0
      if (!v.got) {
        l.missed++
        return
      }
      v.early = l.shelfEarly > 0
      if (v.early) l.shelfEarly--
      l.shelf--
      l.carts++
    })
  }

  const chronological = (a: { t: number }, b: { t: number }) => a.t - b.t
  const inventory = emptyLedger()
  for (const event of events.sort(chronological)) event.apply(inventory)
  const queues = Array.from({ length: plan.lanes }, () => [] as number[])
  let end = CLOSE,
    maxDuration = 0
  for (const v of [...visits].sort((a, b) => a.join - b.join)) {
    checkout(v, queues)
    maxDuration = Math.max(maxDuration, v.exit - v.basket.entry)
    end = Math.max(end, v.exit)
    if (v.lane === -1) {
      record(v.join, (l) => {
        l.abandoned++
        if (v.got) {
          l.waste++
          l.carts--
        }
      })
      continue
    }
    record(v.join, (l) => {
      l.waiting++
    })
    record(v.start, (l) => {
      l.waiting--
      l.started++
      l.waitTotal += v.start - v.join
    })
    record(v.paid, (l) => {
      l.receipts++
      l.revenue += v.basket.spend
      l.goodsCost += v.basket.cost
      if (v.got) {
        l.sold++
        l.carts--
        l.revenue += MILK
        l.goodsCost += COST
      }
    })
  }
  // End-of-day withdrawal is only for the early lot. Carry the next lot.
  record(end, (l) => {
    l.expired = l.coldEarly + l.shelfEarly
    l.waste += l.expired
    l.cold -= l.coldEarly
    l.shelf -= l.shelfEarly
    l.coldEarly = l.shelfEarly = 0
  })
  const live = emptyLedger()
  const log: Ledger[] = [{ ...live }]
  for (const e of events.sort(chronological)) {
    e.apply(live)
    live.t = e.t
    live.wage = laneWages(plan.lanes, e.t)
    live.earnings = ledgerEarnings(live)
    log.push({ ...live })
  }
  return { plan: { ...plan }, log, visits, trips, maxDuration, end, result: { ...live } }
}

export type Motion = Point & { yaw: number; walk: number; phase: number; reach: number; reachSide?: -1 | 1 }
function turn(a: number, b: number, u: number) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * smooth(u)
}
function bearing(a: Stop, b: Stop) {
  return Math.hypot(b.x - a.x, b.z - a.z) < 0.001 ? (b.yaw ?? a.yaw ?? 0) : Math.atan2(b.x - a.x, b.z - a.z)
}
/** Linear strides with softened turns at the aisle corners and a short reach. */
export function pose(v: Visit, t: number): Motion {
  const { stops, basket } = v
  const i = clamp(indexAt(stops, t, at), 0, stops.length - 2)
  const a = stops[i],
    b = stops[i + 1]
  const dt = Math.max(0.001, b.t - a.t)
  const f = clamp((t - a.t) / dt)
  const dist = Math.hypot(b.x - a.x, b.z - a.z)
  const heading = bearing(a, b)
  let yaw = heading
  if (i && t - a.t < 0.72) yaw = turn(bearing(stops[i - 1], a), heading, (t - a.t) / Math.min(0.72, dt))
  const stationary = dist < 0.01
  const phase = stationary ? 0 : ((f * dist) / 1.18) * Math.PI * 2
  const walk = stationary ? 0 : Math.min(1, (dist / dt) * 1.65)
  const reach = b.reach ? Math.max(0, Math.cos((b.t - t - 0.8) * 0.65)) ** 3 : 0
  return {
    x: mix(a.x, b.x, f),
    z: mix(a.z, b.z, f),
    yaw: yaw + (stationary ? Math.sin(t * 0.55 + basket.id) * 0.075 : 0),
    walk,
    phase,
    reach,
    reachSide: b.side,
  }
}

/** Use the very same travel schedule for the worker and the stock ledger. */
export function restocker(bay: number, r: Trip, t: number): Motion & { load: number } {
  const x = BAYS[bay]
  const d = routeLength(bay)
  const returning = t >= r.arrive
  const s = returning ? clamp(d - Math.max(0, t - r.arrive - 1.8) * 0.9, 0, d) : clamp((t - r.leave - 40) * 0.65, 0, d)
  const straight = Math.min(4.79, s)
  const walking = s > 0 && s < d
  const yaw = (Math.PI / 2) * smooth((s - 4.3) / 0.98) - (returning ? Math.PI * smooth((t - r.arrive) / 1.8) : 0)
  return {
    x: Math.min(x, GATE + Math.max(0, s - 4.79)),
    z: -9.55 + straight,
    yaw,
    walk: walking ? 1 : 0,
    phase: s * 5.35,
    load: ((r.early + r.fresh) / TRIP_LIMIT) * smooth((t - r.leave) / 14) * (1 - smooth((t - r.arrive + 3) / 3)),
    reach: !walking && !returning ? 0.5 + 0.48 * Math.sin(t * 1.7) : 0,
  }
}

/** A representative moment in the *actual* log for each close-up. */
export function busyTime(day: Day) {
  let best = -1,
    time = 10 * 3600
  for (const row of day.log) {
    if (row.t < 9.5 * 3600 || row.t > 11.1 * 3600) continue
    const score = row.waiting + (row.onWay > 0 ? 0.5 : 0)
    if (score > best) {
      best = score
      time = row.t
    }
  }
  return time
}
export function bareTime(day: Day) {
  const missed = day.visits.filter((v) => v.pick > 0 && !v.got && sample(day, v.pick).cold > 0)
  const v = missed.find((v) => v.pick > 8 * 3600) ?? missed[0]
  return v ? v.pick - 2 : busyTime(day)
}
