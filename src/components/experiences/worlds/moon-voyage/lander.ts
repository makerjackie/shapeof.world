/** Flying Eagle by hand: weight, thrust and fuel are the real ones; the ship keeps itself upright when you let go. */
import { clamp } from './math'

export const GRAVITY = 1.625
/** Kilograms, newtons, metres a second. */
export const eagle = { dry: 7130, tank: 8248, push: 43900, exhaust: 3000, idle: 0.1, full: 0.6 } as const
/** What the legs were built to take, and what Armstrong did. */
export const limits = { down: 3, side: 1.2, tilt: 11, slope: 12 } as const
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
export type Pilot = { x: number; z: number; burn: boolean }
/** Where the computer hands over: 165 m up, 640 m short of the place Eagle came down, West Crater straight ahead. */
export const handover = (): Flight => ({ x: 640, y: 165, z: -78, vx: -20, vy: -4.6, vz: 0, lean: 0.12, bank: 0, fuel: 768, thrust: 0.3, time: 0, state: 'flying', why: null, hit: { down: 0, side: 0 }, since: 0 })
export const massOf = (f: Flight) => eagle.dry + f.fuel
/** Seconds of hovering left. */
export const hoverLeft = (f: Flight) => { const use = (massOf(f) * GRAVITY) / eagle.exhaust; return f.fuel / use }

/** How steep the ground is where the four feet would stand, in degrees. */
export function slopeAt(x: number, z: number, ground: (x: number, z: number) => number) { return Math.max(Math.abs(Math.atan2(ground(x + 4.7, z) - ground(x - 4.7, z), 9.4)), Math.abs(Math.atan2(ground(x, z + 4.7) - ground(x, z - 4.7), 9.4))) * 57.3 }

/** One small step. `ground` gives the height of the land; `rocky` whether a boulder lies there. */
export function fly(f: Flight, p: Pilot, dt: number, ground: (x: number, z: number) => number, rocky: (x: number, z: number) => boolean) {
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
    const slope = Math.max(Math.abs(Math.atan2(feet[0] - feet[1], 9.4)), Math.abs(Math.atan2(feet[2] - feet[3], 9.4))) * 57.3, side = Math.hypot(f.vx, f.vz), tilt = Math.hypot(f.lean, f.bank) * 57.3; f.hit = { down: Math.max(0, -f.vy), side }
    f.why = -f.vy > limits.down ? 'fast' : side > limits.side ? 'side' : slope > limits.slope ? 'slope' : rocky(f.x, f.z) ? 'rocks' : tilt > limits.tilt ? 'tilt' : null
    f.state = f.why ? 'crashed' : 'down'; f.y = floor; f.thrust = 0; if (!f.why) { f.lean = Math.atan2(feet[1] - feet[0], 9.4) * 1; f.bank = Math.atan2(feet[3] - feet[2], 9.4) }
  }
  return f
}
