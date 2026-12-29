import { bridgeWalk, GATE, LOBBY } from './bridge'
import { clamp, fade, lerp, ramp, STAND } from './model'

export const BOARD_READ = .121
const PI = Math.PI

/** Ease the traveller's speed at the gate reader, with both ends fixed. */
export function approachReader(u: number, at: number, radius: number) {
  const a = PI * clamp((u - at) / radius, -1, 1)
  return u - .82 * radius / PI * Math.sin(a) * (.5 + .5 * Math.cos(a))
}
export type Place = { x: number; y: number; z: number; yaw: number }
export function gateWalk(time: number) {
  const f = approachReader(time, BOARD_READ, .075)
  if (f < .268) {
    const x = lerp(43.92, 32, f / .268)
    return { x, z: GATE, y: LOBBY, yaw: -PI, distance: 43.92 - x }
  }
  const pose = f < .95 ? bridgeWalk((f - .268) / .682)
    : { x: lerp(13.76, 11.66, ramp(f, .95, 1)), z: 0, y: 3.45, yaw: -PI / 2 }
  pose.yaw = lerp(-PI, pose.yaw, fade(f, .268, .288))
  pose.yaw = lerp(pose.yaw, -PI, fade(f, .931, .967))
  return { ...pose, distance: 11.92 + 28.8 * ramp(f, .268, .95) + 2.1 * ramp(f, .95, 1) }
}

/** The floor lighting and the seats share a layout. The bay in front of the
 * window at A12 is left open for the bag desk. */
export const BENCHES = [-76.5, -63.1, -58.2, -52.5, -47.8, -43.5, -38.5, -33.5, -28.5,
  -23.5, -18.5, -9.1, -4.2, 1.5, 6.8, 12.5, 17.5, 23.4]
  .flatMap(z => [36.49, 50.1].map(x => ({ x, z })))
  .filter(({ x, z }) => x > 40 || z < -8 || z > 9)
export const DESKS = [-1, 0].flatMap(i => [-1, 1].map(k => ({
  x: 37.8, z: GATE + STAND.pitch * i + k * 2.17,
})))
export const BOARDS = [-57, -26, 4]
