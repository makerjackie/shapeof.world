/** The recorded approach and the hands-on simulator meet at the same position,
 * attitude and velocity. Time in here is mission elapsed time, never film time. */
import { readNumber, readOption } from '~/lib/share-state'
import { eagle, GRAVITY, handover, type Flight } from './lander'
import { ease, glide, h, mix, RAD, read } from './math'
import { clockAt, descent, LANDED, legacyRide, rideSeconds } from './mission'

export function approach(get: number, ground: (x: number, z: number) => number) {
  const x = glide(descent, get, 4), high = glide(descent, get)
  // Ease the cross-range approximation back to the surveyed touchdown point.
  const z = -60 * Math.min(1, x / 700) * Math.min(1, 2000 / Math.max(x, 1)) * ease(20, 90, x)
  const y = high + (high < 400 ? mix(ground(x, z), 0, ease(0, 400, high)) : 0)
  return { x, y, z, lean: glide(descent, get, 5) * RAD }
}

/** Start no earlier than low approach. The practice physics isn't an orbital simulator. */
export function canTakeOver(ride: number) {
  const get = clockAt(ride)
  return get >= h(102, 43, 1) && get < LANDED
}

export function takeOver(ride: number, ground: (x: number, z: number) => number): Flight {
  if (!canTakeOver(ride)) return handover()
  const get = clockAt(ride)
  // Use the same range and descent speeds as the historical instruments, and
  // estimate remaining propellant from about 45 s of hover left at touchdown.
  const use = GRAVITY / eagle.exhaust
  const fuel = eagle.dry * (Math.exp((45 + LANDED - get) * use) - 1)
  return { ...handover(), ...approach(get, ground), vx: -read(descent, get, 3), vy: -read(descent, get, 2), fuel }
}

/** Legacy links saved either a fraction of the first 190 s edition or a time
 * on the 217 s edition. Its very last frame was on the surface, before lift. */
export function readRide(s: Record<string, string>) {
  const old = legacyRide(readNumber(s, 'ride', 0, { min: 0, max: 1 }))
  const at = readNumber(s, 'at', old * rideSeconds, { min: 0, max: rideSeconds })
  return (at === 217 && readOption(s, 'v', ['1', '2', '3'] as const, '1') !== '3' ? 216.999 : at) / rideSeconds
}

/** A shared approach always opens with hands off and the clock paused. */
export function writeFlight(f: Flight) {
  const { x, y, z, vx, vy, vz, lean, bank, fuel, thrust, time, since, state, hit, why } = f
  return {
    x, y, z, vx, vy, vz, lean, bank, fuel, thrust, time,
    ...(state !== 'flying' && { result: why ?? 'down', down: hit.down, side: hit.side, since: Math.min(10, since) }),
  }
}

export function readFlight(s: Record<string, string>): Flight {
  const f = handover()
  if (s.x === undefined) return f
  const get = (key: string, fallback: number, min: number, max: number) => readNumber(s, key, fallback, { min, max })
  for (const key of ['x', 'z'] as const) f[key] = get(key, f[key], -20000, 20000)
  for (const key of ['vx', 'vy', 'vz'] as const) f[key] = get(key, f[key], -350, 350)
  for (const key of ['lean', 'bank'] as const) f[key] = get(key, f[key], -.42, .42)
  f.y = get('y', f.y, -200, 20000)
  f.fuel = get('fuel', f.fuel, 0, 900)
  f.thrust = get('thrust', f.thrust, 0, eagle.full)
  f.time = get('time', f.time, 0, 500)
  const result = readOption(s, 'result', ['flying', 'down', 'fast', 'tilt', 'side', 'slope', 'rocks'] as const, 'flying')
  if (result !== 'flying') {
    f.state = result === 'down' ? 'down' : 'crashed'
    if (result !== 'down') f.why = result
    f.hit = { down: get('down', 0, 0, 350), side: get('side', 0, 0, 350) }
    f.since = get('since', 0, 0, 10)
    f.thrust = 0
  }
  return f
}
