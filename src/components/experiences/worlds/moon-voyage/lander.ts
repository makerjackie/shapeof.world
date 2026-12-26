/** Flying Eagle by hand: weight, thrust and fuel are the real ones; the ship keeps itself upright when you let go. */
import { clamp } from './math'

export const GRAVITY = 1.625
/** Kilograms, newtons, metres a second. */
export const eagle = { dry: 7130, tank: 8248, push: 43900, exhaust: 3000, idle: 0.1, full: 0.6 } as const
/** What the legs were built for: metres a second down and sideways, degrees of tilt and slope, metres of dent or bump under one foot. */
export const limits = { down: 3, side: 1.2, tilt: 11, slope: 12, pit: 0.61 } as const
export type Flight = {
  x: number; y: number; z: number; vx: number; vy: number; vz: number
  /** Tilt in radians: `lean` tips the top toward +x, `bank` toward +z. */
  lean: number; bank: number
  /** Kilograms of fuel in the tanks. */
  fuel: number; thrust: number; time: number
  state: 'flying' | 'down' | 'crashed'; why: Why | null
  /** Metres a second at the moment of landing, and seconds since. */
  hit: { down: number; side: number }; since: number
}
export type Why = 'fast' | 'side' | 'tilt' | 'slope' | 'rocks'
/** What the pilot does: push the stick from -1 to 1 each way; hold the engine button. */
type Ground = (x: number, z: number) => number
type Hazard = (x: number, z: number) => 'rocks' | 'slope' | null
type Aim = { x: number; z: number }
export type Pilot = { x: number; z: number; burn: boolean; aim?: Aim | null }
/** Where the computer hands over: 165 m up, 640 m short of the place Eagle came down, West Crater straight ahead. */
export const handover = (): Flight => ({ x: 640, y: 165, z: -78, vx: -20, vy: -4.6, vz: 0, lean: 0.12, bank: 0, fuel: 768, thrust: 0.3, time: 0, state: 'flying', why: null, hit: { down: 0, side: 0 }, since: 0 })
export const massOf = (f: Flight) => eagle.dry + f.fuel
/** Seconds of hover left. Thrust (and fuel flow) falls with the remaining
 * mass, so the integrated rocket equation is more accurate than a fixed rate. */
export const hoverLeft = (f: Flight) => eagle.exhaust / GRAVITY * Math.log1p(f.fuel / eagle.dry)

/** Project the hands-off footprint with the same engine, braking and landing
 * gear. Look for a nearby patch with room for a small miss in any direction.
 * This runs once below 28 m. The pilot still has to fly there. */
function divert(f: Flight, ground: Ground, bad: Hazard): Aim | null {
  const projected = { ...f }, p: Pilot = { x: 0, z: 0, burn: false }
  for (let i = 0; i < 800 && projected.state === 'flying'; i++) {
    assist(p, projected, ground)
    fly(projected, p, 1 / 40, ground, () => null)
  }
  const clear = (x: number, z: number) => !bad(x, z) && !bad(x + .65, z) && !bad(x - .65, z)
    && !bad(x, z + .65) && !bad(x, z - .65)
  if (clear(projected.x, projected.z)) return null
  for (let r = 2; r <= 24; r += 2) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8
      const x = projected.x + r * Math.cos(a), z = projected.z + r * Math.sin(a)
      if (clear(x, z)) return { x, z }
    }
  }
  return null
}

function steer(distance: number, speed: number) {
  const goal = Math.sign(distance) * Math.min(2.7, Math.sqrt(.65 * Math.abs(distance)), .58 * Math.abs(distance))
  return clamp((goal - speed) * 1.85, -1, 1)
}

/** Demonstrate a controlled descent through the very same engine and contact
 * model. Stay above the ground while flying around a crater or boulder. */
export function assist(p: Pilot, f: Flight, ground: Ground, bad?: Hazard) {
  const height = Math.max(0, f.y - ground(f.x, f.z))
  let sink = clamp(Math.sqrt(1.38 * height), .85, 8)
  p.x = p.z = 0
  if (bad && p.aim === undefined && height <= 28 && height > 3) p.aim = divert(f, ground, bad)
  if (p.aim) {
    const dx = p.aim.x - f.x, dz = p.aim.z - f.z
    p.x = steer(dx, f.vx)
    p.z = steer(dz, f.vz)
    if (Math.hypot(dx, dz) > 1.3 || Math.hypot(f.vx, f.vz) > .75)
      sink = Math.min(sink, clamp((height - 9) * .35, -1, 3))
  }
  p.burn = -f.vy > sink
}

/** How steep the ground is where the four feet would stand, in degrees. */
export function slopeAt(x: number, z: number, ground: (x: number, z: number) => number) { return Math.max(Math.abs(Math.atan2(ground(x + 4.7, z) - ground(x - 4.7, z), 9.4)), Math.abs(Math.atan2(ground(x, z + 4.7) - ground(x, z - 4.7), 9.4))) * 57.3 }

/** One small step. `ground` gives the height of the land; `bad` says what is wrong with the place, if anything. */
export function fly(f: Flight, p: Pilot, dt: number, ground: Ground, bad: Hazard) {
  if (f.state !== 'flying') { f.since += dt; return f }
  f.time += dt; const mass = massOf(f), hover = (mass * GRAVITY) / eagle.push
  // Holding the button pushes 1.75 times the weight; letting go keeps a small flame, so the ship sinks gently.
  const high = Math.max(0, f.y - ground(f.x, f.z)), want = f.fuel <= 0 ? 0 : p.burn ? Math.min(eagle.full, hover * 1.75) : hover * (high < 25 ? 0.62 : 0.5)
  f.thrust += (want - f.thrust) * Math.min(1, dt * 5)
  const most = 0.42, ease = Math.min(1, dt * 2.6); f.lean += (clamp(p.x, -1, 1) * most - f.lean) * ease; f.bank += (clamp(p.z, -1, 1) * most - f.bank) * ease
  const a = (f.thrust * eagle.push) / mass, up = Math.cos(f.lean) * Math.cos(f.bank)
  // With the stick at rest the computer slowly takes off the sideways speed, as Eagle's did.
  const quiet = Math.abs(p.x) + Math.abs(p.z) < 0.05 && f.fuel > 0 ? 0.16 : 0.02
  f.vx += (Math.sin(f.lean) * a - f.vx * quiet) * dt; f.vz += (Math.sin(f.bank) * a - f.vz * quiet) * dt; f.vy += (a * up - GRAVITY) * dt
  f.fuel = Math.max(0, f.fuel - ((f.thrust * eagle.push) / eagle.exhaust) * dt); f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt
  const feet = [[4.7, 0], [-4.7, 0], [0, 4.7], [0, -4.7]].map(([x, z]) => ground(f.x + x, f.z + z)), floor = Math.max((feet[0] + feet[1]) / 2, (feet[2] + feet[3]) / 2, ground(f.x, f.z) - 0.4)
  if (f.y <= floor) {
    const side = Math.hypot(f.vx, f.vz), tilt = Math.hypot(f.lean, f.bank) * 57.3; f.hit = { down: Math.max(0, -f.vy), side }
    f.why = -f.vy > limits.down ? 'fast' : side > limits.side ? 'side' : bad(f.x, f.z) ?? (tilt > limits.tilt ? 'tilt' : null)
    f.state = f.why ? 'crashed' : 'down'; f.y = floor; f.thrust = 0; if (!f.why) { f.lean = Math.atan2(feet[1] - feet[0], 9.4) * 1; f.bank = Math.atan2(feet[3] - feet[2], 9.4) }
  }
  return f
}
