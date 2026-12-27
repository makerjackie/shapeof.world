// Integer seconds and one-based floors. Interpolation belongs to playback only.
export const FLOORS = 8
export const CAPACITY = 4
export const DECISION = 6
export const MARKED = 0
export const SEEDS = [10, 27, 24] as const
const TRAVEL = 2
const DOOR = 1
const HOLD = 2
const OVERDUE = 30

export type Strategy = 'nearest' | 'zone'
export type Request = {
  from: number
  to: number
  at: number
  aboard?: { car: number; board: number }
}
export type Person = Pick<Request, 'from' | 'to' | 'at'> & {
  id: number
  board: number
  exit: number
  car: number
  wait: number
}
export type Car = {
  id: number
  floor: number
  door: number
  dir: number
  target: number | null
  riders: Person[]
}
export type Frame = { time: number; cars: Car[]; waiting: Person[]; riding: Person[]; done: Person[] }
export type Event = {
  time: number
  car: number
  floor: number
  type: 'open' | 'close' | 'depart' | 'board' | 'exit'
}
export type Stats = {
  marked: number
  mean: number
  max: number
  p90: number
  unboarded: number
  histogram: number[]
}

type Start = { floor: number; closing?: boolean }
type Decision = { time: number; car: number; floor?: number }
type Segment = {
  start: number
  end: number
  from: number
  to: number
  door: number
  nextDoor: number
  target: number | null
}
export type Run = {
  seed: number
  strategy: Strategy
  floor: number | null
  options: number[]
  auto: number
  oldest: number
  duration: number
  people: Person[]
  stats: Stats
  events: Event[]
  tracks: Segment[][]
  decision?: Decision
}
type Lift = {
  id: number
  floor: number
  door: number
  path: Segment[]
  phase: 'idle' | 'move' | 'open' | 'hold' | 'close'
  pickup?: Person
  riders: Person[]
}

function summarize(people: Person[]): Stats {
  const waits = people.map(p => p.wait).sort((a, b) => a - b)
  const histogram = [0, 0, 0, 0]
  for (const wait of waits) histogram[Math.min(3, Math.floor(wait / 10))]++
  return {
    marked: people[MARKED]?.wait ?? 0,
    mean: waits.reduce((a, b) => a + b, 0) / (waits.length || 1),
    max: waits.at(-1) ?? 0,
    p90: waits[Math.ceil(0.9 * waits.length) - 1] ?? 0,
    unboarded: people.filter(p => !Number.isFinite(p.board)).length,
    histogram,
  }
}

const direction = (p: Person) => Math.sign(p.to - p.from)
const validFloor = (n: number) => Number.isInteger(n) && n >= 1 && n <= FLOORS
const zone = (floor: number) => floor <= 3 ? 0 : floor <= 6 ? 1 : 2

/** Finite demand. Each empty lift reserves one hall direction until boarding;
 * after a full load, anyone still waiting immediately becomes eligible again. */
export function dispatch(
  starts: Start[],
  demand: Request[],
  strategy: Strategy = 'nearest',
  decision?: Decision,
  seed = 0,
): Run {
  if (!starts.length || starts.some(s => !validFloor(s.floor))) throw new RangeError('Invalid lifts')
  if (strategy !== 'nearest' && strategy !== 'zone') throw new RangeError('Invalid strategy')
  const people: Person[] = demand.map(({ from, to, at, aboard }, id) => {
    if (!validFloor(from) || !validFloor(to) || from === to || !Number.isSafeInteger(at)) {
      throw new RangeError('Invalid request')
    }
    if (aboard && (!starts[aboard.car] || starts[aboard.car].floor !== from ||
        !Number.isSafeInteger(aboard.board) || aboard.board < at || aboard.board > 0)) {
      throw new RangeError('Invalid initial passenger')
    }
    const board = aboard?.board ?? Infinity
    return { id, from, to, at, board, exit: Infinity, car: aboard?.car ?? -1, wait: board - at }
  })
  const queue = [...people].sort((a, b) => a.at - b.at || a.id - b.id)
  const lifts: Lift[] = starts.map(({ floor, closing }, id) => {
    const riders = people.filter(p => p.car === id)
    if (riders.length > CAPACITY || riders.some(p => direction(p) !== direction(riders[0]))) {
      throw new RangeError('Invalid initial load')
    }
    return { id, floor, door: closing ? 1 : 0, phase: 'idle', riders, path: [] }
  })
  const events: Event[] = []
  let options: number[] = []
  let auto = 0
  let oldest = 0
  let time = 0
  function event(lift: Lift, type: Event['type']) {
    events.push({ time, car: lift.id, floor: lift.floor, type })
  }
  function schedule(lift: Lift, phase: Lift['phase'], seconds: number, target: number | null = null) {
    const last = lift.path.at(-1)
    if (phase === 'move' && (last?.target == null || last.end !== time)) event(lift, 'depart')
    if (phase === 'open' || phase === 'close') event(lift, phase)
    lift.phase = phase
    lift.path.push({
      start: time, end: time + seconds, from: lift.floor, door: lift.door, target,
      to: lift.floor + (target === null ? 0 : Math.sign(target - lift.floor)),
      nextDoor: phase === 'open' ? 1 : phase === 'close' ? 0 : lift.door,
    })
  }
  function available(lift: Lift, p: Person) {
    return p.at <= time && p.car === -1 && !lifts.some(c => c !== lift &&
      c.pickup?.from === p.from && direction(c.pickup) === direction(p))
  }
  // Only stop en route for a compatible direction with room after mandatory exits.
  function localCall(lift: Lift, through: Person[]) {
    if (through.length >= CAPACITY) return
    return queue.find(p => p.from === lift.floor && available(lift, p) &&
      (!through.length || direction(p) === direction(through[0])))
  }
  function transfer(lift: Lift) {
    for (const p of lift.riders) {
      if (p.to !== lift.floor) continue
      p.exit = time
      event(lift, 'exit')
    }
    lift.riders = lift.riders.filter(p => p.to !== lift.floor)
    const call = lift.pickup ?? localCall(lift, lift.riders)
    if (call) {
      for (const p of queue) {
        if (lift.riders.length === CAPACITY) break
        if (p.from !== lift.floor || direction(p) !== direction(call) || !available(lift, p)) continue
        p.board = time
        p.car = lift.id
        p.wait = time - p.at
        lift.riders.push(p)
        event(lift, 'board')
      }
    }
    lift.pickup = undefined
    schedule(lift, 'hold', HOLD)
  }
  function update(lift: Lift) {
    const leg = lift.path.at(-1)
    if (!leg || leg.end !== time) return
    lift.floor = leg.to
    lift.door = leg.nextDoor
    if (lift.phase === 'open') return transfer(lift)
    if (lift.phase === 'hold') return schedule(lift, 'close', DOOR)
    if (lift.phase === 'move') {
      const through = lift.riders.filter(p => p.to !== lift.floor)
      // An empty car committed to a pickup cannot be diverted on the way.
      if (!lift.pickup) lift.pickup = localCall(lift, through)
      if (lift.pickup?.from === lift.floor || through.length < lift.riders.length) {
        return schedule(lift, 'open', DOOR)
      }
    }
    lift.phase = 'idle'
  }
  function assign(lift: Lift) {
    const intervene = decision?.time === time && decision.car === lift.id
    const calls = queue.filter(p => available(lift, p))
    // Stable FIFO order breaks ties. At 30 s the oldest caller outranks all zones.
    const rank = (p: Person) => time - p.at >= OVERDUE ? -1 :
      Math.abs(lift.floor - p.from) + (strategy === 'zone' && zone(p.from) !== lift.id ? FLOORS : 0)
    const best = calls.reduce<Person | undefined>((a, b) => !a || rank(b) < rank(a) ? b : a, undefined)
    if (intervene) {
      options = [...new Set(calls.map(p => p.from))].sort((a, b) => a - b)
      oldest = calls[0]?.from ?? 0
      auto = best?.from ?? 0
      if (decision.floor !== undefined) {
        if (!options.includes(decision.floor)) throw new RangeError('No eligible call')
        return calls.find(p => p.from === decision.floor)
      }
    }
    return best
  }
  function send(lift: Lift) {
    if (lift.phase !== 'idle') return
    if (!lift.pickup && !lift.riders.length) lift.pickup = assign(lift)
    const target = lift.pickup?.from ?? lift.riders.map(p => p.to)
      .sort((a, b) => Math.abs(a - lift.floor) - Math.abs(b - lift.floor))[0]
    if (target === undefined) return
    if (target === lift.floor) schedule(lift, 'open', DOOR)
    else schedule(lift, 'move', TRAVEL, target)
  }

  lifts.forEach((lift, id) => {
    if (starts[id].closing) schedule(lift, 'close', DOOR)
  })
  // Advance only at an arrival, floor crossing or door transition. At a tie,
  // process stops first, then let idle lifts A, B, C reserve the remaining calls.
  const maxLeg = FLOORS * TRAVEL + HOLD + 2 * DOOR
  const limit = Math.max(0, queue.at(-1)?.at ?? 0) + (people.length * 2 + 2) * maxLeg
  while (true) {
    lifts.forEach(update)
    lifts.forEach(send)
    if (lifts.every(c => c.phase === 'idle') && people.every(p => p.exit <= time)) break
    let next = queue.find(p => p.at > time)?.at ?? Infinity
    for (const lift of lifts) {
      const leg = lift.path.at(-1)
      if (leg && leg.end > time) next = Math.min(next, leg.end)
    }
    if (next > limit || !Number.isSafeInteger(next)) throw new Error('Traffic failed to drain')
    time = next
  }
  if (decision && !options.length) throw new RangeError('Lift unavailable at decision time')
  // Idle anchors let the display interpolate without running the dispatcher again.
  for (const lift of lifts) {
    if (!lift.path.length) schedule(lift, 'idle', 1)
  }
  return {
    seed, strategy, floor: decision?.floor ?? null, options, auto, oldest, decision,
    duration: time, people, stats: summarize(people), events, tracks: lifts.map(c => c.path),
  }
}

export function frameAt(run: Run, seconds: number): Frame {
  const time = Number.isNaN(seconds) ? 0 : Math.max(0, Math.min(run.duration, seconds))
  const waiting: Person[] = []
  const riding: Person[] = []
  const done: Person[] = []
  for (const p of run.people) {
    if (time < p.at) continue
    if (time < p.board) waiting.push(p)
    else if (time < p.exit) riding.push(p)
    else done.push(p)
  }
  const cars = run.tracks.map((path, id): Car => {
    let i = 0
    let end = path.length
    while (i + 1 < end) {
      const mid = (i + end) >> 1
      if (path[mid].start <= time) i = mid
      else end = mid
    }
    const s = path[i]
    const mix = Math.max(0, Math.min(1, (time - s.start) / (s.end - s.start)))
    const deciding = time === run.decision?.time && id === run.decision.car
    const target = !deciding && time >= s.start && time < s.end ? s.target : null
    return {
      id, floor: s.from + mix * (s.to - s.from), door: s.door + mix * (s.nextDoor - s.door),
      dir: target === null ? 0 : Math.sign(s.to - s.from), target,
      riders: riding.filter(p => p.car === id),
    }
  })
  return { time, cars, waiting, riding, done }
}

// Reproducible synthetic traffic, not measured building data.
// The opening and decision are common to every seed. The subsequent stream is
// generated in advance so that dispatch never changes the arrival sequence.
export function morning(seed: number): Request[] {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid seed')
  let state = seed
  const draw = (n: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor(state / 0x100000000 * n)
  }
  const demand: Request[] = [
    { at: 0, from: 1, to: 8 },
    { at: -8, from: 7, to: 1 },
    { at: 2, from: 3, to: 6 },
    { at: 2, from: 1, to: 5 },
    { at: 4, from: 1, to: 7 },
  ]
  function initial(car: number, from: number, board: number, stops: number[]) {
    stops.forEach((to, i) => demand.push({ at: board - 8 + i, from, to, aboard: { car, board } }))
  }
  initial(0, 1, -2, [5, 6, 6, 8])
  initial(1, 3, -3, [4])
  initial(2, 8, -3, [2, 2, 1, 1])
  let at = DECISION
  for (let i = 0; i < 16; i++) {
    at += 1 + draw(4)
    const from = draw(4) ? 1 : 2 + draw(FLOORS - 1)
    const to = from === 1 ? 2 + draw(FLOORS - 1) : 1
    demand.push({ at, from, to })
  }
  return demand
}

export function simulate(seed: number, strategy: Strategy = 'nearest', floor?: number): Run {
  return dispatch(
    [{ floor: 1, closing: true }, { floor: 3 }, { floor: 8 }],
    morning(seed), strategy, { time: DECISION, car: 1, floor }, seed,
  )
}

/** A retrospective comparison, not an oracle available to the dispatcher. */
export function recommend(run: Run, goal: 'mean' | 'oldest') {
  if (goal === 'oldest') return run.oldest
  let best = simulate(run.seed, run.strategy)
  for (const floor of run.options) {
    const candidate = simulate(run.seed, run.strategy, floor)
    if (candidate.stats.mean < best.stats.mean) best = candidate
  }
  return best.floor ?? best.auto
}
