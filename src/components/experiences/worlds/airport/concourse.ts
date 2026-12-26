import { bridgeWalk, GATE, LOBBY } from './bridge'
import { clamp, envelope, fade, lerp, ramp, STAND } from './model'

export const TRANSIT_READ = (-40.5 + 65) / 51.5
export const BOARD_READ = .121
const PI = Math.PI

export function gateAngle(u: number) {
  return 1.54 * envelope(u, TRANSIT_READ, TRANSIT_READ + .036, .548, .606)
}

/** Ease the traveller's speed at each reader. Both ends and the instant of
 * validation are fixed, so the scan, glass wings and handset share one clock. */
export function approachReader(u: number, at: number, radius: number) {
  const a = PI * clamp((u - at) / radius, -1, 1)
  return u - .82 * radius / PI * Math.sin(a) * (.5 + .5 * Math.cos(a))
}
export function hallWalk(f: number) {
  const progress = clamp(approachReader(f, TRANSIT_READ, .108))
  const z = lerp(-65, GATE, progress)
  const x = 43.19 + .73 * fade(progress, .62, .88)
  return { x, y: LOBBY, z, yaw: -PI / 2 - 1.17 * fade(progress, .956, 1), distance: progress * 51.5 }
}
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

/** The floor lighting, seating geometry and waiting passengers share a layout. */
export const BENCHES = [-76.5, -63.1, -58.2, -52.5, -47.8, -43.5, -38.5, -33.5, -28.5,
  -23.5, -18.5, -9.1, -4.2, 1.5, 6.8, 12.5, 17.5, 23.4]
  .flatMap(z => [36.49, 50.1].map(x => ({ x, z })))
export const DESKS = [-1, 0].flatMap(i => [-1, 1].map(k => ({
  x: 37.8, z: GATE + STAND.pitch * i + k * 2.17,
})))
export const BOARDS = [-57, -26, 4]

export type Place = { x: number; z: number; yaw: number; seed: number }
/** Deterministic blue-noise spacing in waiting areas. Exclude the bridge
 * queues, columns, information screens and all moving passenger lanes. */
export function waiting() {
  let seed = 104
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const standing: Place[] = [], seated: Place[] = []
  for (const { x, z } of BENCHES) for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) {
    if (rand() > (x < 40 ? .42 : .24)) continue
    seated.push({ x: x + .61 * i, z: z + side * .37, yaw: -side * PI / 2, seed: Math.floor(rand() * 5) })
  }
  for (let i = 0; i < 800 && standing.length < 86; i++) {
    const k = i % 3
    const x = [39.57, 47.21, 52.93][k] + (rand() - .5) * (k === 1 ? .34 : .96)
    const z = -78 + 100 * rand()
    if (Math.abs(z + 39) < 3.3 || Math.abs(z - GATE) < 3 || Math.abs(z - GATE + STAND.pitch) < 3) continue
    if (k === 1 && BOARDS.some(v => Math.abs(v - z) < 2.44)) continue
    if (standing.some(o => Math.hypot(x - o.x, z - o.z) < 1.18)) continue
    const yaw = (k === 1 ? PI : 0) + (rand() - .5) * 3.1
    standing.push({ x, z, yaw, seed: Math.floor(rand() * 8) })
  }
  const staff = DESKS.map(({ x, z }, i) => ({ x: x - .948, z, seed: i % 2, yaw: 0 }))
  return { standing, seated, staff }
}

export const WAITING = waiting()
export function passage(i: number, time: number) {
  const lane = i % 3, row = Math.floor(i / 3)
  const sign = lane ? 1 : -1
  const x = [41.73, 44.65, 46.11][lane]
  const speed = [1.24, 1.32, 1.19][lane]
  const distance = speed * time
  const z = (lane === 0 ? -17.5 - row * 15.2 : lane === 1 ? [-71, -36, -13, 4][row] : -73 + row * 22) + sign * distance
  return { x, y: LOBBY, z, yaw: -sign * PI / 2, distance }
}
