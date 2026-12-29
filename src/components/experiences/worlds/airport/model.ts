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
export const TASKS = ['bags', 'clean', 'fuel'] as const
export type Task = typeof TASKS[number]
export interface Scenario {
  task: Task
  delay: number
  occupied: boolean
}
export const DEFAULTS: Scenario = { task: 'bags', delay: 0, occupied: false }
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

export function plan({ task, delay, occupied }: Scenario) {
  const late = Number.isFinite(delay) ? Math.round(clamp(delay, 0, 20)) : 0
  const add = (line: Task) => line === task ? late : 0
  const deplane = 2 + CAPACITY / 20
  // For this one stand, reserve the unoccupied cabin for servicing.
  const clean = 24 + add('clean'), catering = 25, fuel = 26 + add('fuel')
  const boarding = Math.max(clean, catering, fuel) + 2
  const seated = boarding + CAPACITY / 12
  const closed = seated + 2 + 1.5
  // This flight waits for the transfer bag. The cargo crew closes separately.
  const bags = 38 + add('bags')
  const ready = Math.max(closed, bags)
  const push = Math.max(TARGET, ready)
  const runwayReady = push + TAXI_OUT
  // A conflict delays early arrivals at the holding point. It does not add a
  // second penalty to a flight that reaches it after the first aircraft leaves.
  const runwaySlot = SCHEDULED_TAKEOFF + (occupied ? 3 : 0)
  const takeoff = Math.max(runwayReady, runwaySlot)
  const slip = takeoff - SCHEDULED_TAKEOFF
  const next = Math.max(0, slip - RECOVERY)
  const blocked = takeoff - runwayReady
  return {
    deplane, clean, catering, fuel, boarding, seated, closed, bags, ready, push,
    takeoff, slip, next, blocked, occupied, runwayReady, runwaySlot, late, absorbed: late - (push - TARGET),
    last: bags === closed ? 'both' as const : bags > closed ? 'bags' as const : 'cabin' as const,
  }
}
export type Plan = ReturnType<typeof plan>

const DISPATCH_START = 4
/** Direction to the sun. It stands low over the bay to the west and sinks about a
 * degree every six minutes, near enough to a spring evening at 45 degrees. */
export function sunAt(minute: number): [number, number, number] {
  const m = clamp(minute, -4, 70)
  const height = (15 - .165 * m) * Math.PI / 180, side = (31.5 - .16 * m) * Math.PI / 180
  return [-Math.cos(side) * Math.cos(height), Math.sin(height), Math.sin(side) * Math.cos(height)]
}

/** All slider changes compare the apron at the same scheduled push time. */
export function comparisonAt(p: Plan) {
  return (TARGET - DISPATCH_START) / (p.push - DISPATCH_START)
}

export function clock(offset: number, seconds = false) {
  const value = ((Math.floor((START + offset) * 60 + 1e-6) % 86400) + 86400) % 86400
  const two = (v: number) => String(Math.floor(v)).padStart(2, '0')
  return two(value / 3600) + ':' + two((value / 60) % 60) + (seconds ? ':' + two(value % 60) : '')
}

export const BOOK = [
  ['approach', 'arrival', 25],
  ['touchdown', 'arrival', 10],
  ['taxi', 'arrival', 14],
  ['dock', 'arrival', 12],
  ['transfer', 'connect', 13],
  ['sort', 'connect', 11],
  ['dispatch', 'connect', 10],
  ['service', 'turn', 15],
  ['cabin', 'turn', 10],
  ['board', 'turn', 13],
  ['load', 'turn', 11],
  ['together', 'turn', 9],
  ['delay', 'control', 16],
  ['push', 'control', 12],
  ['queue', 'control', 10],
  ['climb', 'departure', 16],
] as const
export type Shot = typeof BOOK[number][0]
export type Chapter = typeof BOOK[number][1]
export const SHOTS = BOOK.map(x => x[0])
export function duration(shot: Shot) { return BOOK.find(x => x[0] === shot)![2] }

/** Background traffic runs in screen seconds, independently of time compression. */
export const sceneSeconds = (shot: Shot, u: number) => 10 + SHOTS.indexOf(shot) * 21 + duration(shot) * u

/** Rear service road. Preserve the phase across the cut into A12. Traffic
 * approaching the crossing brakes to a stop, then accelerates once the jet
 * is clear. Distance also drives the wheels, so seeking is reversible. */
export function rearRoad(index: number, shot: Shot, u: number) {
  const speed = 6, circuit = 680
  const start = 137 * index + speed * sceneSeconds(shot === 'dock' ? 'taxi' : shot, 0)
  const t = (shot === 'dock' ? duration('taxi') : 0) + duration(shot) * u
  let travel = start + t * speed
  if (shot === 'taxi' || shot === 'dock' || shot === 'push') {
    const release = shot === 'push' ? .83 * duration('push') : duration('taxi') + .3 * duration('dock')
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

/** Edited time: separate shots can replay concurrent work from another angle. */
export function minuteAt(shot: Shot, u: number, p: Plan) {
  u = clamp(u)
  switch (shot) {
    case 'approach': return -(TAXI_TIME + DOCK_TIME + LANDING_TIME + 3 * (1 - u)) / 60
    case 'touchdown': return -(TAXI_TIME + DOCK_TIME + LANDING_TIME * (1 - u)) / 60
    case 'taxi': return -(DOCK_TIME + TAXI_TIME - taxiTime(u)) / 60
    case 'dock': return u < .3 ? lerp(-DOCK_TIME / 60, 0, u / .3) : lerp(0, 4, (u - .3) / .7)
    case 'transfer': return lerp(4, 10, u)
    case 'sort': return lerp(10, 13, u)
    case 'dispatch': return lerp(13, 18, u)
    case 'service': return lerp(10, Math.max(p.clean, p.fuel, p.catering), u)
    case 'cabin': return lerp(12, p.clean, u)
    case 'board': return lerp(p.boarding, p.seated, u)
    case 'load': return lerp(p.bags - 4, p.bags - 1, u)
    case 'together': return lerp(Math.max(p.seated, p.bags - 1), p.ready, u)
    case 'delay': return lerp(DISPATCH_START, p.push, u)
    case 'push': return p.push + u * 1.4
    case 'queue': {
      const release = releaseAt(p)
      // Extra waiting is edited separately from the two takeoff rolls.
      const wait = release - BASE_RELEASE
      if (u < wait) return lerp(p.runwayReady - 1.7, p.takeoff - 1.7, u / wait)
      return u < release ? lerp(p.takeoff - 1.7, p.takeoff - 1.23, (u - wait) / BASE_RELEASE)
        : lerp(p.takeoff - 1.23, p.takeoff - .55, ramp(u, release, 1))
    }
    case 'climb': return lerp(p.takeoff - .55, p.takeoff + .35, u)
  }
}

/** A deterministic snapshot, used by both the dispatch strip and the apron. */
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
    fuel: envelope(m, 9.2, 10, p.fuel - 1.35, p.fuel - .69),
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

// 68 m/s is close to the 131.5 kt reference in Airbus AC §3. The following
// straight-line deceleration and speeds are illustrative, not performance data.
const APPROACH_SPEED = 68, TURN_SPEED = 9, STAND_SPEED = 4
const DOCK_TIME = 15, ROLL_END = -380
const DECEL = (APPROACH_SPEED ** 2 - TURN_SPEED ** 2) / (2 * (ROLL_END - RUNWAY.touchdown))
const FIRST_ROLL = -720 - RUNWAY.touchdown, NOSE_DOWN = 160
const parked = taxiIn.rolling(1)
const DOCK_WHEELS = parked.wheelTravel + FIRST_ROLL + 30
const DOCK_NOSE = parked.noseTravel + FIRST_ROLL - NOSE_DOWN + 30
const EXIT_SPEED = Math.sqrt(APPROACH_SPEED ** 2 - 2 * DECEL * FIRST_ROLL)
const GAP = 156 / APPROACH_SPEED
const LANDING_TIME = GAP + (APPROACH_SPEED - EXIT_SPEED) / DECEL
export const TOUCH_AT = GAP / LANDING_TIME
const BRAKE_TIME = (EXIT_SPEED - TURN_SPEED) / DECEL
const CRUISE_TIME = (taxiIn.metres - 340) * 2 / (TURN_SPEED + STAND_SPEED)
const TAXI_TIME = BRAKE_TIME + CRUISE_TIME
const taxiTime = (u: number) => TAXI_TIME * u * (.31 + .69 * u)

/** Residual conflict only. The 41-second line-up is compressed separately. */
const BASE_RELEASE = .41
export const releaseAt = (p: Plan) => BASE_RELEASE + .082 * p.blocked

/** Keep the departure pan with the preceding flight when the queue grows. */
export function queuePan(u: number, p: Plan) {
  const release = releaseAt(p)
  return u < release ? Math.max(0, u - (release - BASE_RELEASE))
    : lerp(BASE_RELEASE, 1, ramp(u, release, 1))
}

/** A common takeoff path. At release the previous flight is airborne,
 * leaving the time for line-up and takeoff roll before BY 218 lifts off. */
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

export function preceding(minute: number, p: Plan) {
  // Retiming BY 218 cannot retime the aircraft ahead. Once the other
  // aircraft is past the far end of the shot, drop it from the scene.
  const seconds = (minute - (p.runwaySlot - 1.23)) * 60 + 33
  return { ...takeoffPath(Math.min(76, seconds)), visible: seconds < 76 }
}
export function taxiPose(u: number) {
  const t = taxiTime(u)
  const rolling = t <= BRAKE_TIME
  const start = rolling ? EXIT_SPEED : TURN_SPEED
  const speed = rolling ? start - DECEL * t : lerp(start, STAND_SPEED, (t - BRAKE_TIME) / CRUISE_TIME)
  const d = (rolling ? 0 : 340) + (start + speed) * .5 * (rolling ? t : t - BRAKE_TIME)
  const f = d / taxiIn.metres, wheels = taxiIn.rolling(f)
  return {
    ...taxiIn(f), speed, steering: wheels.steering,
    wheelTravel: FIRST_ROLL + wheels.wheelTravel,
    noseTravel: FIRST_ROLL - NOSE_DOWN + wheels.noseTravel,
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

/** Main gear follows a flare; the pitch rotation pivots about the main axle. */
export function flight(shot: Shot, f: number, p: Plan) {
  const u = clamp(f)
  const s = {
    x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, gear: 1,
    flaps: 0, power: 0, speed: 0,
    wheelTravel: DOCK_WHEELS, noseTravel: DOCK_NOSE, steering: 0,
  }
  if (shot === 'approach' || shot === 'touchdown') {
    const landing = shot === 'touchdown'
    const elapsed = LANDING_TIME * u, rollTime = Math.max(0, elapsed - GAP)
    const dist = landing ? -156 + APPROACH_SPEED * elapsed - .5 * DECEL * rollTime ** 2 : lerp(-360, -156, u)
    s.x = RUNWAY.x; s.z = RUNWAY.touchdown + dist; s.yaw = -quarter
    s.y = dist < -70 ? -dist * .0524 - 1.59 : dist < 0 ? dist * dist * (2.078 / 4900) : 0
    s.pitch = (.038 + .036 * fade(dist, -100, -8)) * (1 - fade(dist, 18, NOSE_DOWN))
    s.wheelTravel = Math.max(0, dist)
    s.noseTravel = Math.max(0, dist - NOSE_DOWN)
    s.roll = .012 * Math.sin(2.3 + dist * .027) * (1 - fade(dist, -170, -35))
    s.flaps = 1
    s.power = .5 - .29 * fade(dist, -85, -10) + .42 * fade(dist, 35, 108) - .29 * fade(dist, 250, 440)
    s.speed = APPROACH_SPEED - (landing ? DECEL * rollTime : 0)
  } else if (shot === 'taxi') {
    Object.assign(s, taxiPose(u))
    s.flaps = 1 - fade(u, .32, .65)
    s.power = .26
  } else if (shot === 'dock') {
    const t = ramp(u, 0, .3)
    s.x = -30 * (1 - t) ** 2
    s.wheelTravel += s.x
    s.noseTravel += s.x
    s.speed = 4 * (1 - t)
    s.power = .25 * (1 - fade(u, .27, .37))
  } else if (shot === 'push') {
    const r = ramp(u, 0, .88)
    const pose = towOut(smooth(r))
    Object.assign(s, pose, towOut.rolling(smooth(r), true)); s.yaw -= Math.PI
    s.speed = 6 * r * (1 - r) * towOut.metres / (84 * .88)
    s.power = .26 * fade(u, .52, .95)
  } else if (shot === 'queue') {
    const r = ramp(u, releaseAt(p), 1)
    Object.assign(s, lineUp(smooth(r)), lineUp.rolling(smooth(r)))
    s.speed = 6 * r * (1 - r) * lineUp.metres / 40.8
    s.power = .24 + .12 * u; s.flaps = .43
  } else if (shot === 'climb') {
    const t = u * 54 / 33
    Object.assign(s, takeoffPath(u * 54))
    // Free rotation decays after the respective legs lift clear.
    const rotation = (until: number) => t <= until ? s.z + 1370
      : 1220 * until ** 2 + 65 * until * (1 - Math.exp(-(t - until) * 37.54))
    const start = lineUp.rolling(1)
    s.wheelTravel = start.wheelTravel + rotation(1)
    s.noseTravel = start.noseTravel + rotation(.89)
    s.x = RUNWAY.x; s.yaw = -quarter
    s.roll = -.072 * fade(t, 1.29, 1.68)
    s.flaps = .43 * (1 - fade(t, 1.31, 1.68))
    s.power = .38 + .6 * fade(u, 0, .07)
  }
  s.y -= 1.09 * Math.sin(s.pitch)
  return s
}
