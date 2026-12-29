/**
 * Minutes since the A12 stop, in a fictional single-bridge turnaround.
 * The A320 Aircraft Characteristics 5-2-0 example is the starting point.
 * Waiting for the connection, slack and release times are story assumptions.
 * Distances in metres. SOURCE.md separates reference data from the scenario.
 */
export const AIRFRAME = { length: 37.57, span: 35.8, height: 11.76, wheelBase: 12.64 }
export const STAND = { z: 0, pitch: 54, door: 13.76, sill: 3.45, cargo: 10.64, loaderHeight: 1.86 }
export const TOW = { nose: 13.73, hitch: 2.89, arm: 2.89 } as const
export const RUNWAY = { x: -380, width: 45, threshold: -1500, end: 1500, touchdown: -1140 }
export const TASKS = ['bags', 'fuel'] as const
export type Task = typeof TASKS[number]
export interface Scenario {
  task: Task
  delay: number
}
export const DEFAULTS: Scenario = { task: 'bags', delay: 0 }
/** The longest anyone can hold something back, in story minutes. */
export const MOST = 20
export const CAPACITY = 150
export const TARGET = 46
export const TAXI_OUT = 8
export const RECOVERY = 4
export const SCHEDULED_TAKEOFF = TARGET + TAXI_OUT
export const START = 17 * 60
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export function ramp(v: number, a: number, b: number) { return clamp((v - a) / (b - a)) }
export function smooth(t: number) { t = clamp(t); return t * t * (3 - 2 * t) }
export function fade(v: number, a: number, b: number) { return smooth(ramp(v, a, b)) }
export function envelope(v: number, a: number, b: number, c: number, d: number) {
  return Math.min(fade(v, a, b), 1 - fade(v, c, d))
}

export function plan({ task, delay }: Scenario) {
  const late = Number.isFinite(delay) ? clamp(delay, 0, MOST) : 0
  const heldBags = task === 'bags' ? late : 0, heldFuel = task === 'fuel' ? late : 0
  const deplane = 2 + CAPACITY / 20
  // For this one stand, reserve the unoccupied cabin for servicing.
  const clean = 24, catering = 25, fuel = 26 + heldFuel
  const boarding = Math.max(clean, catering, fuel) + 2
  const seated = boarding + CAPACITY / 12
  const closed = seated + 2 + 1.5
  // This flight waits for its bags. The cargo crew closes separately.
  const bags = 38 + heldBags
  const ready = Math.max(closed, bags)
  const push = Math.max(TARGET, ready)
  const takeoff = push + TAXI_OUT
  const slip = takeoff - SCHEDULED_TAKEOFF
  const next = Math.max(0, slip - RECOVERY)
  return {
    task, late, heldBags, heldFuel, deplane, clean, catering, fuel, boarding, seated, closed, bags, ready, push,
    takeoff, slip, next, absorbed: late - (push - TARGET),
  }
}
export type Plan = ReturnType<typeof plan>
export const ON_TIME = plan(DEFAULTS)

/** Direction to the sun. It stands low over the bay to the west and sinks about a
 * degree every six minutes, near enough to a spring evening at 45 degrees. */
export function sunAt(minute: number): [number, number, number] {
  const m = clamp(minute, -12, 78)
  const height = (14 - .155 * m) * Math.PI / 180, side = (17 - .16 * m) * Math.PI / 180
  return [-Math.cos(side) * Math.cos(height), Math.sin(height), Math.sin(side) * Math.cos(height)]
}

export function clock(offset: number, seconds = false) {
  const value = ((Math.floor((START + offset) * 60 + 1e-6) % 86400) + 86400) % 86400
  const two = (v: number) => String(Math.floor(v)).padStart(2, '0')
  return two(value / 3600) + ':' + two((value / 60) % 60) + (seconds ? ':' + two(value % 60) : '')
}

export const BOOK = [
  ['counter', 'hall', 14],
  ['sort', 'below', 13],
  ['delay', 'apron', 30],
  ['fuel', 'apron', 30],
  ['load', 'hold', 11],
  ['push', 'leave', 12],
  ['climb', 'leave', 16],
] as const
export type Shot = typeof BOOK[number][0]
export type Chapter = typeof BOOK[number][1]
export const SHOTS = BOOK.map(x => x[0])
export function duration(shot: Shot) { return BOOK.find(x => x[0] === shot)![2] }

/** Two steps run on a story clock the visitor can lean on. `from` is where the
 * vehicle sets off, `arrive` when it reaches the aircraft, both in minutes on
 * the vehicle's own clock. `crawl` slows the clock while it is on the road. */
export const LABS = {
  delay: { task: 'bags', from: 15.5, arrive: 17.75, crawl: .32 },
  fuel: { task: 'fuel', from: 7.95, arrive: 9.02, crawl: .2 },
} as const
export type Lab = keyof typeof LABS
export const isLab = (shot: Shot): shot is Lab => shot in LABS
const SPAN = 60, BACKING = 2.2
/** The lab is over once the aircraft has visibly left its place. */
export const over = (p: Plan) => p.push + BACKING
export const momentAt = (shot: Lab, minute: number) => clamp((minute - LABS[shot].from) / SPAN)
/** Still on the way to the aircraft, so there is something to hold. */
export const onRoad = (shot: Lab, minute: number, p: Plan) => minute - p.late < LABS[shot].arrive

/** Story minutes per second: slow on the road and at the pushback, where the
 * eye has something to follow, and a brisk time lapse in between. */
export function pace(shot: Lab, minute: number, p: Plan, held: boolean) {
  if (held) return 1.7
  const { arrive, crawl } = LABS[shot], own = minute - p.late
  return Math.min(lerp(crawl, 3.3, fade(own, arrive - .1, arrive + 1.3)), lerp(3.3, .62, fade(minute, p.push - 2.6, p.push - .1)))
}

/** Background traffic runs in screen seconds, independently of time compression. */
export const sceneSeconds = (shot: Shot, u: number) => 10 + SHOTS.indexOf(shot) * 21 + duration(shot) * u

/** Rear service road. Vehicles brake to a stop short of A12 while the jet backs
 * across, then pull away. Distance also drives the wheels, so seeking is reversible. */
export function rearRoad(index: number, shot: Shot, u: number) {
  const speed = 6, circuit = 680
  const start = 137 * index + 1698, t = duration(shot) * u
  let travel = start + t * speed
  if (shot === 'push') {
    const release = .83 * duration('push')
    // The centre of the vehicle stops 38 m before A12. At 2 m/s² the
    // braking and acceleration ramps each take 3 s and cover 9 m.
    const stopLine = circuit / 2 - 50 - 38
    const stop = stopLine + circuit * Math.ceil((start - stopLine) / circuit)
    const brake = (stop - 9 - start) / speed
    if (brake >= 0 && brake + 3 <= release && t > brake) {
      const before = Math.max(0, brake + 3 - t)
      const after = clamp(t - release, 0, 3)
      travel = stop - before ** 2 + after ** 2 + speed * Math.max(0, t - release - 3)
    }
  }
  const z = (index % 2 ? 1 : -1) * ((travel + 50) % circuit - circuit / 2)
  return { travel, z }
}

/** Edited time: separate shots can replay the same minutes from another angle. */
export function minuteAt(shot: Shot, u: number, p: Plan) {
  u = clamp(u)
  switch (shot) {
    case 'counter': return lerp(2.6, 5, u)
    case 'sort': return lerp(10, 13, u)
    case 'delay': case 'fuel': return LABS[shot].from + u * SPAN
    case 'load': return lerp(p.bags - 4, p.bags - 1, u)
    case 'push': return p.push + u * 1.4
    case 'climb': return lerp(p.takeoff - .55, p.takeoff + .35, u)
  }
}

/** A deterministic snapshot of the stand. */
export function ground(minute: number, p: Plan) {
  const m = minute
  const board = ramp(m, p.boarding, p.seated)
  const exit = ramp(m, 2, p.deplane)
  return {
    bridge: envelope(m, .25, 1.95, p.closed - .95, p.closed),
    doors: envelope(m, 1.95, 2, p.closed - 1.5, p.closed - 1),
    cargo: envelope(m, .65, 1.6, p.bags - .38, p.bags),
    catering: envelope(m, 1.88, 4, p.catering - 1.9, p.catering - .69),
    cleaner: envelope(m, p.deplane, 11.4, p.clean - 1, p.clean),
    fuel: envelope(m, 9.2 + p.heldFuel, 10 + p.heldFuel, p.fuel - 1.35, p.fuel - .69),
    belt: envelope(m, 1.66, 2.28, p.bags - .72, p.bags - .41),
    transfer: ramp(m, p.bags - 4, p.bags - 1),
    board, exit,
    passengers: Math.round(CAPACITY * (1 - exit + board)),
    departing: m >= p.push,
  }
}

/** Smooth planar path on explicit straight and circular taxiway segments.
 * Heading follows +X at zero and -Z at π/2 (Three.js Y rotation).
 */
type Segment = { length: number; from: [number, number]; yaw: number; bend: number }
function track(x: number, z: number, yaw: number, parts: [number, number][]) {
  const segments: Segment[] = []
  function at(s: Segment, f: number) {
    const a = s.yaw, b = a + s.bend * f
    const r = s.length / (s.bend || 1)
    return {
      x: s.from[0] + (s.bend ? r * (Math.sin(b) - Math.sin(a)) : f * r * Math.cos(a)),
      z: s.from[1] + (s.bend ? r * (Math.cos(b) - Math.cos(a)) : -f * r * Math.sin(a)),
      yaw: b,
    }
  }
  for (const [length, bend] of parts) {
    const s: Segment = { from: [x, z], length, yaw, bend }
    segments.push(s)
    const end = at(s, 1)
    x = end.x; z = end.z; yaw = end.yaw
  }
  const total = segments.reduce((n, s) => n + s.length, 0)
  const sample = (t: number) => {
    let d = total * clamp(t)
    for (const s of segments) {
      if (d <= s.length) return at(s, d / s.length)
      d -= s.length
    }
    return at(segments[segments.length - 1], 1)
  }
  // Integrate each wheel path, not frame deltas. The nose describes a
  // slightly longer arc. Smooth steering near the ends of every bend.
  const rolling = (f: number, reverse = false) => {
    const d = total * clamp(f), direction = reverse ? -1 : 1
    let from = 0, steering = 0, nose = 0
    for (const s of segments) {
      const to = from + s.length
      const lateral = AIRFRAME.wheelBase * s.bend / s.length
      nose += clamp(d - from, 0, s.length) * Math.hypot(1, lateral)
      if (s.bend) {
        const steer = fade(d, Math.max(0, from - 3.2), from + 3.2) * (1 - fade(d, to - 3.2, Math.min(total, to + 3.2)))
        steering += steer * Math.atan(lateral)
      }
      from = to
    }
    return { wheelTravel: d * direction, noseTravel: nose * direction, steering: direction * steering }
  }
  return Object.assign(sample, { metres: total, rolling })
}
const quarter = Math.PI / 2
// (-380,-720) → (-380,-380) → (-190,-320) → (-130,-260) → (-80,0)
export const taxiIn = track(RUNWAY.x, -720, -quarter, [
  [340, 0], [60 * quarter, quarter], [130, 0], [60 * quarter, -quarter],
  [210, 0], [50 * quarter, quarter], [50, 0],
])
// Tow backwards until the nose points toward the departure threshold.
export const towOut = track(0, 0, Math.PI, [[80, 0], [50 * quarter, quarter]])
export const lineUp = track(-278, -1420, Math.PI, [[52, 0], [50 * quarter, quarter]])

function takeoffPath(seconds: number) {
  const t = Math.max(0, seconds / 33)
  return {
    z: -1370 + (t < 1 ? 1220 * t * t : 1220 + (t - 1) * 2440),
    pitch: .21 * fade(t, .89, 1.09),
    y: Math.max(0, t - 1) ** 1.36 * 345,
    gear: 1 - fade(t, 1.1, 1.34),
    speed: (2440 / 33) * Math.min(1, t),
  }
}

/** The towbar clevis follows the steerable nose axle through the entire bend. */
export function tugPose(s: { x: number; z: number; yaw: number; steering: number }, separation = 0) {
  const heading = s.yaw + s.steering
  const arm = TOW.hitch + TOW.arm + separation
  return {
    x: s.x + TOW.nose * Math.cos(s.yaw) + arm * Math.cos(heading),
    z: s.z - TOW.nose * Math.sin(s.yaw) - arm * Math.sin(heading),
    yaw: heading + Math.PI,
  }
}

/** The labs end after the first thirty metres or so of the pushback path. */
const BACK = .21
/** How far through its first metres of pushback the jet is, from 0 to 1. */
export const onStand = (minute: number, leaves: number) => fade(minute, leaves, leaves + BACKING)
export function pushedBack(f: number) {
  const s = towOut(BACK * f)
  return { ...s, yaw: s.yaw - Math.PI }
}

export function flight(shot: Shot, f: number, p: Plan) {
  const u = clamp(f)
  const s = {
    x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, gear: 1,
    flaps: 0, power: 0, speed: 0, wheelTravel: 0, noseTravel: 0, steering: 0,
    /** Where the jet that left on time is by now, along the stand. */
    lead: 0,
  }
  if (isLab(shot)) {
    const minute = minuteAt(shot, u, p), f = onStand(minute, p.push)
    s.lead = pushedBack(onStand(minute, TARGET)).x
    if (f > 0) Object.assign(s, pushedBack(f), towOut.rolling(BACK * f, true))
  } else if (shot === 'push') {
    const r = ramp(u, 0, .88)
    const pose = towOut(smooth(r))
    Object.assign(s, pose, towOut.rolling(smooth(r), true)); s.yaw -= Math.PI
    s.speed = 6 * r * (1 - r) * towOut.metres / (84 * .88)
    s.power = .26 * fade(u, .52, .95)
  } else if (shot === 'climb') {
    const t = u * 54 / 33
    Object.assign(s, takeoffPath(u * 54))
    // Free rotation decays after the respective legs lift clear.
    const rotation = (until: number) => t <= until ? s.z + 1370
      : 1220 * until ** 2 + 65 * until * (1 - Math.exp(-(t - until) * 37.54))
    s.wheelTravel = rotation(1)
    s.noseTravel = rotation(.89)
    s.x = RUNWAY.x; s.yaw = -quarter
    s.roll = -.072 * fade(t, 1.29, 1.68)
    s.flaps = .43 * (1 - fade(t, 1.31, 1.68))
    s.power = .38 + .6 * fade(u, 0, .07)
  }
  s.y -= 1.09 * Math.sin(s.pitch)
  return s
}
