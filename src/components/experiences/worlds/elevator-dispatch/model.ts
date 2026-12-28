/**
 * Three lifts, eight floors, one morning. A discrete-event model in seconds and metres.
 * Speed, acceleration, jerk, door and transfer times are the planning values of CIBSE Guide D (see SOURCE.md).
 * The people are invented; who comes when never depends on what the lifts do, so two rules can be
 * tried on exactly the same morning.
 */
export const FLOORS = 8
export const CARS = 3
/** 630 kg car, 8 persons. */
export const CAPACITY = 8
/** Height of each floor above the lobby, in metres. */
export const LEVELS: readonly number[] = [0, 5, 8.6, 12.2, 15.8, 19.4, 23, 26.6]
export const SPEED = 1.6, ACCEL = .6, JERK = .4
export const OPEN = 1.8, CLOSE = 2.9, STEP = 1, DWELL = 2, START = .5
/** `ask`: the car that serves floors 2 to 8 from the lobby. */
export const ZONES = [0, 0, 0, 1, 1, 2, 2] as const
/** Waits past this many seconds weigh extra when the rule is `fair`. */
export const PATIENCE = 60

/**
 * nearest  the classic nearest-car rule: one call, one car, whichever is closest and heading the right way
 * total    add up everybody's wait, take the smallest sum
 * fair     the same sum, but a wait past a minute counts for more and more
 * ask      people say where they are going before they get in; neighbours share a car
 */
export const rules = ['nearest', 'total', 'fair', 'ask'] as const
export type Rule = typeof rules[number]

export type Request = { at: number; from: number; to: number }
export type Person = Request & { id: number; board: number; exit: number; car: number; wait: number; /** the car the panel names, `ask` only */ told: number }
export type Leg = { t0: number; t1: number; kind: 'move' | 'open' | 'hold' | 'close' | 'rest'; from: number; to: number; /** a move that was cut short by a closer stop runs on the clock of its own flight */ begin: number }
export type Stop = { car: number; floor: number; t: number }
export type Start = { floor: number; riders?: { to: number; at?: number }[] }
export type Run = { rule: Rule; /** where each car stood at the beginning */ from: number[]; people: Person[]; legs: Leg[][]; stops: Stop[]; trips: { car: number; t: number; people: number; stops: number }[]; end: number
  /** seconds other people lose to one decision, and when it begins to show */ late?: { at: number; by: Map<number, number> } }

// ---- one flight, jerk-limited
type Flight = { time: number; at: (t: number) => number }
const flights = new Map<string, Flight>()
export function flight(d: number, v = SPEED, a = ACCEL, j = JERK): Flight {
  const key = d.toFixed(3) + '/' + v + '/' + a + '/' + j, old = flights.get(key)
  if (old) return old
  let top = v
  const need = (u: number) => u >= a * a / j ? u * (u / a + a / j) : 2 * u * Math.sqrt(u / j)
  if (need(top) > d) { let lo = 0, hi = v; for (let k = 0; k < 48; k++) { top = (lo + hi) / 2; if (need(top) > d) hi = top; else lo = top } }
  const tj = top >= a * a / j ? a / j : Math.sqrt(top / j), peak = j * tj, ta = Math.max(0, top / peak - tj), rise = 2 * tj + ta
  const cruise = Math.max(0, (d - need(top)) / top), time = 2 * rise + cruise
  const up = (t: number) => {
    if (t < tj) return j * t ** 3 / 6
    const x1 = j * tj ** 3 / 6, v1 = j * tj * tj / 2
    if (t < tj + ta) { const s = t - tj; return x1 + v1 * s + peak * s * s / 2 }
    const x2 = x1 + v1 * ta + peak * ta * ta / 2, v2 = v1 + peak * ta, s = Math.min(t, rise) - tj - ta
    return x2 + v2 * s + peak * s * s / 2 - j * s ** 3 / 6
  }
  const half = up(rise)
  const made = { time, at: (t: number) => t <= 0 ? 0 : t >= time ? d : t < rise ? up(t) : t < rise + cruise ? half + top * (t - rise) : d - up(time - t) }
  flights.set(key, made)
  return made
}
/** Every flight between two floors, worked out once: the rules ask for these thousands of times a second. */
const hops = LEVELS.map(a => LEVELS.map(b => flight(Math.max(.001, Number(Math.abs(a - b).toFixed(3))))))
const hop = (a: number, b: number) => hops[a - 1][b - 1]
export const travel = (a: number, b: number) => a === b ? 0 : START + hop(a, b).time

export function height(leg: Leg, t: number): number {
  const a = LEVELS[leg.from - 1]
  if (leg.kind !== 'move') return a
  return leg.to === leg.from ? a : a + Math.sign(leg.to - leg.from) * hop(leg.from, leg.to).at(t - leg.begin - START)
}

// ---- the group
type Car = {
  id: number; floor: number; dir: -1 | 0 | 1; riders: Person[]; state: Leg['kind']; until: number; begin: number; target: number
  /** landing calls this car has been given, as floor * direction */
  calls: Set<number>; taking: -1 | 0 | 1; opened: number; trip: number
}
const way = (p: Request): -1 | 1 => p.to > p.from ? 1 : -1
/** What one extra stop costs everyone inside: braking and starting again, doors, one person through them. */
export const STOP_COST = OPEN + CLOSE + DWELL + START + flight(3.6).time - 3.6 / SPEED

export type Options = { /** give this call to this car, whatever the rule says */ send?: { id: number; car: number }; starts?: Start[]; until?: number }

export function simulate(demand: readonly Request[], rule: Rule, options: Options = {}): Run {
  const starts: Start[] = options.starts ?? Array.from({ length: CARS }, () => ({ floor: 1 }))
  const people: Person[] = demand.map((r, id) => ({ ...r, id, board: Infinity, exit: Infinity, car: -1, wait: Infinity, told: -1 }))
  const legs: Leg[][] = starts.map(() => []), stops: Stop[] = [], trips: Run['trips'] = []
  const cars: Car[] = starts.map((s, id) => {
    const riders = (s.riders ?? []).map(r => { const p: Person = { at: r.at ?? -20, from: s.floor, to: r.to, id: people.length, board: 0, exit: Infinity, car: id, wait: 0, told: id }; people.push(p); return p })
    return { id, floor: s.floor, dir: riders.length ? way(riders[0]) : 0, riders, state: 'rest', until: Infinity, begin: 0, target: s.floor, calls: new Set<number>(), taking: 0, opened: 0, trip: -1 }
  })
  const later = people.filter(p => p.car < 0).sort((a, b) => a.at - b.at || a.id - b.id)
  let now = 0, waiting: Person[] = []

  const room = (c: Car) => CAPACITY - c.riders.length
  const groups = () => { const g = new Map<number, Person[]>(); for (const p of waiting) { const k = p.from * way(p); g.get(k)?.push(p) ?? g.set(k, [p]) } return g }
  const push = (c: Car, kind: Leg['kind'], seconds: number, to = c.floor) => {
    const last = legs[c.id].at(-1); if (last && last.t1 > now) last.t1 = now
    c.state = kind; c.begin = now; c.until = now + seconds; c.target = to
    legs[c.id].push({ t0: now, t1: c.until, kind, from: c.floor, to, begin: now })
  }
  /** Seconds until this car could open its doors at `floor` ready to leave in direction `d`, finishing what it has promised. */
  function eta(c: Car, floor: number, d: -1 | 1, extra: ReadonlySet<number> = c.calls): number {
    let t = 0, f = c.floor, left = c.riders
    if (c.state === 'move') { t = c.until - now; f = c.target } else if (c.state !== 'rest') t = Math.max(0, c.until - now) + (c.state === 'open' ? DWELL + CLOSE + c.riders.filter(p => p.to === f).length * STEP : c.state === 'hold' ? CLOSE : 0)
    if (c.state === 'hold' || c.state === 'open') left = left.filter(p => p.to !== f)
    const go = c.riders.length || c.dir ? c.dir || 1 : Math.sign(floor - f) || d
    let heading = left.length ? go : Math.sign(floor - f) || d
    const need = new Set(left.map(p => p.to)); for (const k of extra) if (Math.abs(k) !== floor) need.add(Math.abs(k))
    for (let turn = 0; turn < 3; turn++) {
      const ahead = [...need].filter(x => heading > 0 ? x >= f : x <= f).sort((a, b) => heading * (a - b))
      const reach = heading > 0 ? floor >= f : floor <= f
      for (const x of ahead) {
        if (reach && (heading > 0 ? x > floor : x < floor) && (heading === d || !left.some(p => heading > 0 ? p.to > floor : p.to < floor))) break
        t += travel(f, x) + (x === floor ? 0 : OPEN + DWELL + CLOSE); f = x; need.delete(x)
      }
      if (reach && (heading === d || !need.size || ![...need].some(x => heading > 0 ? x > floor : x < floor))) return t + travel(f, floor)
      heading = -heading
    }
    return t + travel(f, floor)
  }
  const calm = (c: Car) => !c.riders.length && (c.state === 'rest' || c.state === 'move' && !stopping(c))
  const stopping = (c: Car) => { const f = hop(c.floor, c.target); return now - c.begin - START > f.time / 2 }

  // ---- rules
  const forced = options.send
  function nearest() {
    // Barney's figure of suitability: approaching and same way, approaching and other way, going away.
    const g = groups(), N = FLOORS - 1
    for (const c of cars) c.calls = new Set()
    for (const [k, list] of g) {
      const floor = Math.abs(k), d = Math.sign(k) as -1 | 1
      const only = forced && list.some(p => p.id === forced.id) ? forced.car : -1
      let best = -1, score = -Infinity
      for (const c of cars) {
        if (only >= 0 && c.id !== only) continue
        const moving = c.riders.length ? c.dir : c.state === 'move' ? Math.sign(c.target - c.floor) : 0
        const here = c.state === 'move' ? nearestLevel(c) : c.floor, dist = Math.abs(floor - here)
        const toward = !moving || (moving > 0 ? floor >= here : floor <= here)
        const s = !toward ? 1 : moving && moving !== d ? N + 1 - dist : N + 2 - dist
        if (s > score || s === score && Math.abs(floor - here) < Math.abs(floor - (best < 0 ? 99 : cars[best].floor))) { score = s; best = c.id }
      }
      cars[best].calls.add(k)
    }
  }
  const nearestLevel = (c: Car) => { const y = height(legs[c.id].at(-1)!, now); let b = 0; LEVELS.forEach((v, i) => { if (Math.abs(v - y) < Math.abs(LEVELS[b] - y)) b = i }); return b + 1 }
  /** A guess at how long a car is busy once it has opened at this call. */
  const errand = (floor: number, d: number, n: number) => {
    if (d < 0) return OPEN + n * STEP + CLOSE + travel(floor, 1) + OPEN + n * STEP + CLOSE
    const above = FLOORS - floor, s = above * (1 - (1 - 1 / above) ** n), top = Math.min(FLOORS, Math.round(floor + above * (n / (n + 1)) + .5))
    return OPEN + 2 * n * STEP + CLOSE + (s) * STOP_COST + travel(floor, top)
  }
  const price = (list: Person[], in_: number, fair: boolean) => {
    let sum = 0
    for (const p of list) { const w = now + in_ - p.at; sum += in_ + (fair && w > PATIENCE ? (w - PATIENCE) ** 2 / 4 : 0) }
    return sum
  }
  function total(fair: boolean) {
    const g = groups(), calls: { k: number; list: Person[] }[] = []
    for (const [k, list] of g) for (let i = 0; i < list.length; i += CAPACITY) calls.push({ k, list: list.slice(i, i + CAPACITY) })
    calls.sort((a, b) => b.list.length - a.list.length || a.list[0].at - b.list[0].at)
    const use = calls.slice(0, 7)
    const free = cars.map(c => ({ c, open: c.state !== 'hold' && c.state !== 'open' || !!c.taking }))
    const none = new Set<number>()
    const when = cars.map(c => use.map(({ k }) => eta(c, Math.abs(k), Math.sign(k) as -1 | 1, none)))
    const clear = cars.map(c => { let f = c.floor, t = 0; const to = c.riders.map(p => p.to); if (to.length) { const far = c.dir > 0 ? Math.max(...to) : Math.min(...to); t = eta(c, far, c.dir || 1, none) + DWELL + CLOSE; f = far } else if (c.state === 'move') { t = Math.max(0, c.until - now); f = c.target } return { t, f } })
    let best = Infinity, plan: number[] = [-1, -1, -1]
    const pick = [-1, -1, -1], busy = use.map(({ k, list }) => errand(Math.abs(k), Math.sign(k), list.length))
    const score = () => {
      let cost = 0
      const done = cars.map((_, i) => {
        if (pick[i] < 0) return clear[i]
        const { k, list } = use[pick[i]], f = Math.abs(k), arrive = when[i][pick[i]]
        cost += price(list, arrive + OPEN, fair)
        // Stopping on the way down makes everyone already inside late.
        if (cars[i].riders.length) cost += cars[i].riders.length * STOP_COST
        return { t: arrive + busy[pick[i]], f: k < 0 ? 1 : Math.ceil((f + FLOORS) / 2) }
      })
      for (let q = 0; q < use.length; q++) {
        if (pick.includes(q)) continue
        // The visitor has decided: that lift goes there, whatever it costs.
        if (forced && use[q].list.some(p => p.id === forced.id)) cost += 1e6
        let b = 0, at = Infinity
        done.forEach((x, i) => { const t = x.t + travel(x.f, Math.abs(use[q].k)); if (t < at) { at = t; b = i } })
        cost += price(use[q].list, at + OPEN + 3, fair); done[b] = { t: at + busy[q], f: use[q].k < 0 ? 1 : FLOORS - 2 }
      }
      return cost
    }
    const can = (i: number, q: number) => {
      const c = cars[i], k = use[q].k, f = Math.abs(k)
      if (forced && use[q].list.some(p => p.id === forced.id) && forced.car !== i) return false
      if (!free[i].open) return false
      if (!c.riders.length) return true
      // With people inside, only on the way, same direction, and only if there is room.
      const here = c.state === 'move' ? nearestLevel(c) : c.floor
      return room(c) > 0 && Math.sign(k) === c.dir && (c.state === 'move' && f === c.target || (c.dir > 0 ? f > here : f < here))
    }
    const walk = (i: number) => {
      if (i === cars.length) { const s = score(); if (s < best - 1e-6) { best = s; plan = [...pick] } return }
      pick[i] = -1; walk(i + 1)
      for (let q = 0; q < use.length; q++) if (!pick.slice(0, i).includes(q) && can(i, q)) { pick[i] = q; walk(i + 1) }
      pick[i] = -1
    }
    walk(0)
    cars.forEach((c, i) => { c.calls = new Set(plan[i] < 0 ? [] : [use[plan[i]].k]) })
  }
  /** `ask`: a newcomer is named a car at once and the promise is kept. The car is the one whose trip is made least longer. */
  function promise(p: Person) {
    let best = 0, low = Infinity
    for (const c of cars) {
      const mates = waiting.filter(q => q !== p && q.told === c.id && q.from === p.from && way(q) === way(p)), full = Math.floor(mates.length / CAPACITY), batch = mates.slice(full * CAPACITY)
      const arrive = Math.max(0, eta(c, p.from, way(p))) + full * 62
      const set = new Set(batch.map(q => q.to)), before = [...set].filter(x => x < p.to).length, adds = !set.has(p.to)
      const above = batch.filter(q => q.to > p.to).length, ride = OPEN + (batch.length + 1) * STEP + CLOSE + before * STOP_COST + travel(p.from, p.to)
      const high = Math.max(p.from, ...batch.map(q => q.to)), climb = Math.max(0, p.to - high) * 2 * 3.6 / SPEED
      // Everyone behind waits for the longer round trip too.
      const behind = waiting.filter(q => q.from === 1 && q !== p).length / CARS
      const cost = arrive + ride + (adds ? above * STOP_COST + behind * STOP_COST : 0) + batch.length * STEP + climb * (1 + behind)
      if (cost < low - 1e-6) { low = cost; best = c.id }
    }
    // Out of the lobby every lift has floors of its own. Greedy promises fall apart when it gets busy (Peters, see SOURCE.md); zones do not.
    p.told = forced?.id === p.id ? forced.car : p.from === 1 ? ZONES[p.to - 2] : best
  }
  function ask() { for (const c of cars) c.calls = new Set(waiting.filter(p => p.told === c.id).map(p => p.from * way(p))) }

  function plan() {
    if (rule === 'nearest') nearest()
    else if (rule === 'ask') ask()
    else total(rule === 'fair')
  }
  const wants = (c: Car, p: Person) => rule !== 'ask' || p.told === c.id

  /** Where to stop next: carry on in the same direction first, then turn. */
  function nextStop(c: Car): { floor: number; dir: -1 | 0 | 1 } | null {
    const rides = c.riders.map(p => p.to), calls = [...c.calls], f = c.floor
    const look = (d: -1 | 1) => {
      const on = (x: number) => d > 0 ? x > f : x < f
      const same = [...rides.filter(on), ...(room(c) > 0 ? calls.filter(k => Math.sign(k) === d && on(Math.abs(k))).map(Math.abs) : [])]
      if (same.length) return { floor: d > 0 ? Math.min(...same) : Math.max(...same), dir: d }
      const turn = calls.filter(k => Math.sign(k) !== d && on(Math.abs(k))).map(Math.abs)
      if (turn.length && !rides.length) return { floor: d > 0 ? Math.max(...turn) : Math.min(...turn), dir: d }
      return null
    }
    if (c.dir) return look(c.dir) ?? (rides.length ? null : look(-c.dir as -1 | 1))
    if (!calls.length) return null
    const near = calls.map(Math.abs).sort((a, b) => Math.abs(a - f) - Math.abs(b - f))[0]
    return near === f ? { floor: f, dir: 0 } : look(near > f ? 1 : -1)
  }
  function open(c: Car, taking: -1 | 0 | 1) { c.taking = taking; push(c, 'open', OPEN); c.opened = now + OPEN; stops.push({ car: c.id, floor: c.floor, t: now }); if (c.floor === 1) c.trip = -1; else if (c.trip >= 0) trips[c.trip].stops++ }
  /** Which way will people be let in here? */
  function lantern(c: Car): -1 | 0 | 1 {
    const stay = c.riders.filter(p => p.to !== c.floor)
    if (stay.length) return way({ at: 0, from: c.floor, to: stay[0].to })
    const here = [...c.calls].filter(k => Math.abs(k) === c.floor).map(k => Math.sign(k) as -1 | 1)
    if (here.length) return here.includes(c.dir as 1) ? c.dir : here[0]
    const w = waiting.filter(p => p.from === c.floor && wants(c, p)); return w.length && rule !== 'nearest' ? way(w[0]) : 0
  }
  function decide(c: Car) {
    if (c.state === 'rest' || c.state === 'move') {
      if (c.state === 'rest') {
        const k = lantern(c)
        if (k && c.calls.has(c.floor * k) && room(c) > 0) { c.dir = c.riders.length ? c.dir : k; return open(c, k) }
        if (!c.riders.length) c.dir = 0
        let to = nextStop(c)
        // With nothing to do, the rules that think ahead send an empty car back to where the crowd is.
        if (!to && rule !== 'nearest' && c.floor !== 1 && !c.riders.length) to = { floor: 1, dir: -1 }
        if (to && to.floor !== c.floor) { c.dir = Math.sign(to.floor - c.floor) as -1 | 1; push(c, 'move', travel(c.floor, to.floor), to.floor) }
        return
      }
      // Already moving: a closer stop is fine while the car could still brake for it, a farther one until it starts to brake.
      const want = nextStop({ ...c, dir: Math.sign(c.target - c.floor) as -1 | 1 }), goal = want?.floor
      if (!goal || goal === c.target || Math.sign(goal - c.floor) !== Math.sign(c.target - c.floor)) return
      const s = now - c.begin - START, a = hop(c.floor, c.target), b = hop(c.floor, goal)
      if (s < b.time / 2 - .6 && Math.abs(a.at(s) - b.at(s)) < .05) { const last = legs[c.id].at(-1)!; last.to = goal; c.target = goal; c.until = c.begin + travel(c.floor, goal); last.t1 = c.until }
    }
  }
  function boarders(c: Car) { return c.taking ? waiting.filter(p => p.from === c.floor && way(p) === c.taking && wants(c, p)) : [] }
  function hold(c: Car) {
    // One person through the door per second, those getting out first.
    const out = c.riders.find(p => p.to === c.floor)
    if (out) { out.exit = now + STEP * .5; c.riders = c.riders.filter(p => p !== out); return push(c, 'hold', STEP) }
    if (!c.taking) c.taking = lantern(c)
    const next = room(c) > 0 ? boarders(c)[0] : undefined
    if (next) {
      next.board = now + STEP * .5; next.wait = next.board - next.at; next.car = c.id; c.riders.push(next); waiting = waiting.filter(p => p !== next); c.dir = c.taking
      if (c.floor === 1) { if (c.trip < 0) { c.trip = trips.length; trips.push({ car: c.id, t: now, people: 0, stops: 0 }) } trips[c.trip].people++ }
      return push(c, 'hold', STEP)
    }
    if (now < c.opened + DWELL - 1e-6) return push(c, 'hold', Math.min(.5, c.opened + DWELL - now))
    push(c, 'close', CLOSE)
  }

  const limit = options.until ?? 3600
  for (let guard = 0; guard < 200000; guard++) {
    let t = later.length ? later[0].at : Infinity
    for (const c of cars) t = Math.min(t, c.until)
    if (!Number.isFinite(t) || t > limit) break
    now = Math.max(now, t)
    let news = false
    while (later.length && later[0].at <= now + 1e-9) { const p = later.shift()!; waiting.push(p); if (rule === 'ask') promise(p); news = true }
    const due = cars.filter(c => c.until <= now + 1e-9)
    if (news || due.length) plan()
    for (const c of due) {
      if (c.state === 'move') { c.floor = c.target; c.state = 'rest'; c.until = Infinity; const k = lantern(c); if (c.riders.some(p => p.to === c.floor) || k && c.calls.has(c.floor * k)) open(c, k); else if (!c.riders.length) c.dir = 0 }
      else if (c.state === 'open' || c.state === 'hold') { hold(c); if ((c.state as Leg['kind']) === 'close') { c.taking = 0; if (!c.riders.length) c.dir = 0; plan() } }
      else if (c.state === 'close') { c.state = 'rest'; c.until = Infinity; if (!c.riders.length) c.dir = 0; plan() }
    }
    if (due.length) plan()
    for (const c of cars) decide(c)
  }
  for (const p of people) if (!Number.isFinite(p.wait) && Number.isFinite(p.board)) p.wait = p.board - p.at
  const end = Math.max(...legs.flat().map(l => l.t1).filter(Number.isFinite), 0)
  return { rule, from: starts.map(s => s.floor), people, legs, stops, trips, end }
}

// ---- looking at a run
export type CarView = { y: number; door: number; dir: -1 | 0 | 1; floor: number }
export function carAt(legs: readonly Leg[], start: number, t: number): CarView {
  if (!legs.length || t < legs[0].t0) return { y: LEVELS[start - 1], door: 0, dir: 0, floor: start }
  let lo = 0, hi = legs.length
  while (lo + 1 < hi) { const m = lo + hi >> 1; if (legs[m].t0 <= t) lo = m; else hi = m }
  const l = legs[lo], u = Math.min(1, Math.max(0, (t - l.t0) / Math.max(1e-6, l.t1 - l.t0))), done = t >= l.t1
  const y = done ? LEVELS[(l.kind === 'move' ? l.to : l.from) - 1] : height(l, t)
  const door = l.kind === 'open' ? u : l.kind === 'hold' ? 1 : l.kind === 'close' ? 1 - u : 0
  return { y, door, dir: l.kind === 'move' && !done ? Math.sign(l.to - l.from) as -1 | 1 : 0, floor: l.kind === 'move' ? l.to : l.from }
}

/** The same dice for every rule. `rush` is people per five minutes. */
export function morning(seed: number, rush: number, seconds: number, mix = { down: .08, between: .04 }): Request[] {
  let s = seed >>> 0 || 1
  const dice = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }
  for (let k = 0; k < 8; k++) dice()
  const out: Request[] = []
  for (let t = 0; ;) {
    t += -Math.log(1 - dice()) * 300 / rush
    if (t > seconds) return out
    const u = dice(), a = 2 + Math.floor(dice() * (FLOORS - 1)), b = 2 + Math.floor(dice() * (FLOORS - 2))
    if (u < mix.down) out.push({ at: t, from: a, to: 1 })
    else if (u < mix.down + mix.between) out.push({ at: t, from: a, to: b >= a ? b + 1 : b })
    else out.push({ at: t, from: 1, to: a })
  }
}

export function waits(run: Run, people = run.people, until = Infinity) {
  const w = people.map(p => Math.min(p.board, until) - p.at).filter(x => x >= 0).sort((a, b) => a - b)
  return { mean: w.reduce((a, b) => a + b, 0) / (w.length || 1), max: w.at(-1) ?? 0, p90: w[Math.ceil(.9 * w.length) - 1] ?? 0, list: w }
}
