/** Positions are frozen at the shared observation date. Camera coordinates are Earth radii. */
import { Vector3 } from 'three'
import { BODIES, PLANET_IDS, type BodyId } from './bodies'
import { AU, LIGHT, placeOf, UNIT_KM } from './model'
import { moonPoint } from './satellites'

export const DESTINATIONS = ['sun', ...PLANET_IDS, 'moon'] as const
export type Destination = typeof DESTINATIONS[number]
export const destination = (id: BodyId): id is Destination => (DESTINATIONS as readonly string[]).includes(id)
export const LIGHT_MARK = .08
export const speedFor = (throttle: number) => throttle > 0 ? 10 ** (Math.max(0, throttle - LIGHT_MARK) * 4 / (1 - LIGHT_MARK)) : 0
export const throttleFor = (speed: number) => speed <= 0 ? 0 : Math.min(1, LIGHT_MARK + (1 - LIGHT_MARK) * Math.max(0, Math.log10(speed)) / 4)
export type Flight = {
  at: Record<Destination, Vector3>
  target: Destination | null
  throttle: number
  speed: number
  demo: number | null
  arrived: boolean
  travelled: number
  /** View direction in free flight. */
  yaw: number
  pitch: number
}
const axis = new Vector3(), side = new Vector3(), relative = new Vector3(), direct = new Vector3(), steer = new Vector3()
const up = new Vector3(0, 1, 0), across = new Vector3(1, 0, 0)
const radius = (id: Destination) => BODIES[id].km / UNIT_KM
const clearance = (id: Destination) => radius(id) * (id === 'saturn' || id === 'uranus' ? 2.6 : 1.3)
export const standOff = (id: Destination, narrow = 1) => radius(id) * (id === 'saturn' ? 9 : id === 'uranus' ? 6.8 : 5.2) * narrow

export function makeFlight(days: number): Flight {
  const at = { sun: new Vector3() } as Flight['at']
  for (const id of PLANET_IDS) at[id] = new Vector3(...placeOf(id, days)).multiplyScalar(AU)
  at.moon = moonPoint(new Vector3(), 'moon', days).add(at.earth)
  return { at, target: 'jupiter', throttle: 0, speed: 0, demo: null, arrived: false, travelled: 0, yaw: 0, pitch: 0 }
}

export function aim(f: Flight, target: Destination | null) {
  f.target = target; f.demo = null; f.arrived = false; f.travelled = 0
}

export function startAtEarth(f: Flight, eye: Vector3, tall: boolean) {
  aim(f, 'jupiter')
  const ahead = axis.copy(f.at.jupiter).sub(f.at.earth).normalize()
  side.set(-ahead.z, 0, ahead.x).normalize()
  eye.copy(f.at.earth).addScaledVector(ahead, tall ? -15 : -12)
    .addScaledVector(side, tall ? 1.42 : -1.78).addScaledVector(up, tall ? .14 : -.23)
  f.throttle = f.speed = 0
  f.yaw = Math.atan2(-ahead.x, -ahead.z); f.pitch = -Math.asin(ahead.y)
}
/** A static arrival for reduced-motion tours. The manual throttle remains available. */
export function arrive(f: Flight, eye: Vector3, narrow: number) {
  const { target } = f
  if (!target) return
  axis.copy(eye).sub(f.at[target]).normalize()
  const distance = Math.min(eye.distanceTo(f.at[target]), standOff(target, narrow))
  f.travelled += eye.distanceTo(f.at[target]) - distance
  eye.copy(f.at[target]).addScaledVector(axis, distance)
  f.arrived = true; f.throttle = f.speed = 0; f.demo = null
}
export const insideObstacle = (f: Flight, eye: Vector3) => DESTINATIONS.some(id => eye.distanceTo(f.at[id]) < clearance(id) * .9999)
export const distanceLeft = (f: Flight, eye: Vector3) => f.target ? eye.distanceTo(f.at[f.target]) : 0

/** Length up to the first intersection of a swept ray and a safety sphere. */
export function rayRoom(p: Vector3, dir: Vector3, r: number) {
  const along = p.dot(dir)
  if (along <= 0) return Infinity
  const delta = r * r - (p.lengthSq() - along * along)
  return delta <= 0 ? Infinity : Math.max(0, along - Math.sqrt(delta))
}

/** Keep a locked route outside intervening globes, including the departure planet on a return trip. */
function detour(f: Flight, eye: Vector3, distance: number, direction: Vector3) {
  let closest = distance, hit: Destination | null = null
  for (const id of DESTINATIONS) {
    if (id === f.target) continue
    const room = rayRoom(relative.copy(f.at[id]).sub(eye), direction, clearance(id) * 1.04)
    if (room < closest) { closest = room; hit = id }
  }
  if (!hit) return
  relative.copy(f.at[hit]).sub(eye)
  const margin = Math.min(.9999, clearance(hit) * 1.08 / relative.length())
  relative.normalize()
  side.copy(direction).addScaledVector(relative, -relative.dot(direction))
  if (side.lengthSq() < 1e-10) side.crossVectors(relative, Math.abs(relative.y) > .8 ? up : across)
  direction.copy(relative).multiplyScalar(Math.sqrt(1 - margin ** 2)).addScaledVector(side.normalize(), margin).normalize()
}

/**
 * In free flight the camera moves where the visitor looks. With a lock, the
 * integration is independent of camera damping and will never step through a
 * target. Time compression tends back to zero for the last few radii.
 */
export function advance(f: Flight, eye: Vector3, forward: Vector3, dt: number, narrow = 1) {
  const target = f.target
  let range = Infinity, stop = 0
  if (target) {
    direct.copy(f.at[target]).sub(eye)
    range = direct.length()
    stop = standOff(target, narrow)
    steer.copy(direct).normalize()
    detour(f, eye, range, steer)
  } else steer.copy(forward).normalize()
  if (f.demo !== null) {
    f.demo += dt
    // Three seconds at c. Then compress the remaining journey to a few seconds.
    const k = Math.max(0, Math.min(1, (f.demo - 3) / 1.3))
    const cruise = Math.min(10000, Math.max(1, (range + f.travelled) / LIGHT / 4.5))
    f.throttle = throttleFor(1 + (cruise - 1) * k ** 3)
  }
  if (f.throttle <= 0 || dt <= 0) { f.speed = 0; return }
  const left = Math.max(0, range - stop)
  let step = Math.min(speedFor(f.throttle) * LIGHT * dt, left * (1 - Math.exp(-dt * 2.65)))
  for (const id of DESTINATIONS) {
    if (id !== target) step = Math.min(step, rayRoom(relative.copy(f.at[id]).sub(eye), steer, clearance(id)))
  }
  if (target && left < stop * .003) {
    f.throttle = f.speed = 0; f.demo = null; f.arrived = true
    return
  }
  if (step < 1e-8) { f.throttle = f.speed = 0; f.demo = null; return }
  eye.addScaledVector(steer, step)
  f.speed = step / LIGHT / dt; f.travelled += step
}
