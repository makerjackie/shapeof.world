import { dollyPose } from './dolly'
import { clamp, envelope, fade, lerp, ramp, smooth, type Plan } from './model'

const pi = Math.PI
export const beltY = .875
const turn = pi * 1.5
export const routeLength = 23 + turn + 8.3
export const SCAN_AT = (16.93 - 8) / (routeLength - 8)

export function beltPose(distance: number, branch = true) {
  const a = clamp((distance - 23) / 3, 0, pi / 2)
  const x = !branch ? 44 : 41 + 3 * Math.cos(a) - Math.max(0, distance - 23 - turn)
  const z = !branch || distance < 23 ? distance - 47 : -24 + 3 * Math.sin(a)
  return { x, y: beltY, z, yaw: branch ? -pi / 2 - a : -pi / 2 }
}

// The paddle runs tangent to the outside of the three-metre bend. Give
// neighbouring bags a little more headway during its out-and-back stroke.
export const diverter = (d: number) => -.38 * envelope(d, 21.8, 23.22, 25.06, 26.25)
export const neighbour = (d: number, index: number) => d + index * 2.35 + Math.sign(index) * 1.4

export const CLEAR_CHUTE = .22
/** A short roller bed drops 16 cm onto an open-sided dolly. The transfer
 * case turns through 90 degrees on the rollers, before the tractor moves. */
export function handoff(u: number) {
  const t = ramp(u, 0, CLEAR_CHUTE - .034)
  const x = lerp(32.7, 25.7, t * (1.38 - .38 * t))
  const y = lerp(.715, beltY, ramp(x, 26.58, 28.9))
  const yaw = lerp(-pi, -pi / 2, fade(t, .2, .67))
  return { x, y, z: -21, yaw, tilt: .069 * fade(x, 26.51, 26.99) * (1 - fade(x, 28.68, 29)) }
}

export function firstDolly(train: ReturnType<typeof baggageTrain>) {
  const load = dollyPose(train.angles, 0)
  const c = Math.cos(train.yaw), s = Math.sin(train.yaw)
  return {
    x: train.x + c * load.x + s * load.z, y: .715,
    z: train.z - s * load.x + c * load.z, yaw: train.yaw + load.yaw,
  }
}

const straight = 21.8, radius = 6.5, bend = radius * pi / 2
const total = straight + bend + 12.06
const heading = (d: number) => -pi / 2 - clamp((d - straight) / radius, 0, pi / 2)

/** Arc-length parametrisation keeps the heading tangent through the corner.
 * Each following axle takes its cue from a station farther back on the path. */
export function baggageTrain(f: number) {
  const distance = total * smooth(ramp(f, CLEAR_CHUTE, 1))
  const a = clamp((distance - straight) / radius, 0, pi / 2)
  const yaw = heading(distance)
  return {
    x: 25.7 - radius * (1 - Math.cos(a)) - Math.max(0, distance - straight - bend),
    z: -17.5 + Math.min(distance, straight) + radius * Math.sin(a),
    yaw, distance,
    angles: drawbarAngles(distance, heading),
  }
}

function drawbarAngles(distance: number, tangent: (d: number) => number) {
  const yaw = tangent(distance)
  return [3.32, 6.52, 9.72].map(offset => tangent(distance - offset) - yaw)
}

// Both trains return via the terminal-side road. A straight exit to the west
// would cross the fuel hose when refuelling outlasts baggage handling.
const start = baggageTrain(1)
const loopRadius = 4.36, loop = pi * loopRadius
const roadRadius = 5.2, road = roadRadius * pi / 2
const straightEnd = loop + 25.7 - roadRadius - start.x
const route = straightEnd + road + 24
function outbound(d: number) {
  return -pi + clamp(d / loopRadius, 0, pi) - clamp((d - straightEnd) / roadRadius, 0, pi / 2)
}
export function returnTrain(f: number) {
  const d = route * smooth(f)
  const a = Math.min(pi, d / loopRadius)
  const b = clamp((d - straightEnd) / roadRadius, 0, pi / 2)
  return {
    x: start.x - loopRadius * Math.sin(a) + clamp(d - loop, 0, straightEnd - loop) + roadRadius * Math.sin(b),
    z: start.z + loopRadius * (1 - Math.cos(a)) + roadRadius * (1 - Math.cos(b)) + Math.max(0, d - straightEnd - road),
    yaw: outbound(d), distance: start.distance + d, angles: drawbarAngles(d, outbound),
  }
}

/** The bags leave the sorting hall five minutes before they reach the hold. */
export const dispatchAt = (m: number, p: Plan) => ramp(m, 13 + p.heldBags, 18 + p.heldBags)

/** The belt stops short until the cargo door is up, then advances the last
 * 1.63 m at sill height. Withdraw the nose before tipping the bed down. */
export function equipmentAt(m: number, p: Plan) {
  const c = p.bags
  const advance = 9.37 * envelope(m, .52, 1.53, c - .38, c - .06)
    + 1.63 * envelope(m, 2.3, 2.64, c - .98, c - .75)
  const lift = envelope(m, .86, 1.82, p.catering - .66, p.catering - .01)
  const tanker = envelope(m, 8 + p.heldFuel, 9.1 + p.heldFuel, p.fuel - .65, p.fuel)
  return { advance, lift, tanker }
}

/** The empty high-loader backs out, turns before the equipment racks and
 * parks beside the tanker outside the wing-tip envelope. The two vehicles
 * keep separate bays, including when one operation runs late. */
export const STAGING = { x: -28.86, tanker: 20.6, catering: 24.65 }
const turnIn = 10.19, bendRadius = 7.89, straightAfter = 10.24
const highLoaderTravel = turnIn + pi * bendRadius * .5 + straightAfter
export function highLoaderPose(f: number) {
  const d = highLoaderTravel * (1 - clamp(f))
  const a = clamp((d - turnIn) / bendRadius, 0, pi / 2)
  return {
    x: -10.73 - bendRadius * (1 - Math.cos(a)) - Math.max(0, d - turnIn - pi * bendRadius * .5),
    z: 6.57 + Math.min(d, turnIn) + bendRadius * Math.sin(a),
    yaw: pi / 2 - a, travel: highLoaderTravel - d,
  }
}
