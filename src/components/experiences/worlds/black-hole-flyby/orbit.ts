/**
 * Hovering, falling and passing by. The black hole does not spin (Schwarzschild).
 * Distances are counted in black-hole radii from its centre, times in radii of light travel.
 */
import type { V3 } from './engine'

/** The mass the Event Horizon Telescope measured for the black hole in M87. */
export const SUNS = 6.5e9
const G = 6.6743e-11, C = 299792458, SUN = 1.98847e30
export const RADIUS_KM = 2 * G * SUNS * SUN / C ** 2 / 1000
/** Hours that light needs to cross one radius: the unit of time in all of this. */
export const UNIT_HOURS = RADIUS_KM * 1000 / C / 3600

/** Engine push needed to hover, in units of what we weigh on Earth. */
export const weightAt = (r: number) => C ** 2 / (2 * RADIUS_KM * 1000 * 9.80665) / (r * r * Math.sqrt(1 - 1 / r))
/** How much faster a far-away clock runs than one hovering here. */
export const hoverClock = (r: number) => 1 / Math.sqrt(1 - 1 / r)
/** Half the angle the shadow covers in the sky of someone hovering at r. */
export const shadowAngle = (r: number) => {
  const half = Math.asin(Math.min(1, 1.5 * Math.sqrt(3) / r * Math.sqrt(1 - 1 / r)))
  return r < 1.5 ? Math.PI - half : half
}

export type Fall = { r: number; rate: number; angle: number; time: number; readonly energy: number; readonly spin: number }

/** Engine off at distance r, with the given speed (light speeds, as someone hovering there sees it), aimed `off` radians beside the centre. */
export function letGo(r: number, speed: number, off: number): Fall {
  const gamma = 1 / Math.sqrt(1 - speed * speed), s = Math.sqrt(1 - 1 / r)
  return { r, rate: -gamma * speed * Math.cos(off) * s, angle: 0, time: 0, energy: gamma * s, spin: gamma * speed * Math.sin(off) * r }
}

/** Follows the straightest path through curved spacetime for `time` (far-away clock). Returns a new state. */
export function fall(from: Fall, time: number): Fall {
  const { energy, spin } = from
  let { r, rate, angle } = from
  const slope = (r: number, rate: number): V3 => { const u = 1 / r; return [rate, u * u * (spin * spin * (2 - 3 * u) * u - 1) / 2, spin * u * u] }
  let left = time
  while (left > 1e-9 && r > 1.02) {
    const clock = energy / (1 - 1 / r), step = Math.min(left, r * .02), h = step / clock
    const a = slope(r, rate), b = slope(r + a[0] * h / 2, rate + a[1] * h / 2), c = slope(r + b[0] * h / 2, rate + b[1] * h / 2), d = slope(r + c[0] * h, rate + c[1] * h)
    const sum = (i: 0 | 1 | 2) => (a[i] + 2 * b[i] + 2 * c[i] + d[i]) * h / 6
    r += sum(0); rate += sum(1); angle += sum(2); left -= step
  }
  return { r, rate, angle, time: from.time + time, energy, spin }
}

/** Speed along and around, as someone hovering there sees it, and the pace of a far-away clock. */
export const speedOf = (f: Fall) => ({ out: f.rate / f.energy, around: f.spin / f.r * Math.sqrt(1 - 1 / f.r) / f.energy })
export const fallClock = (f: Fall) => f.energy / (1 - 1 / f.r)

/** Round and round: launched so that it stays outside the gas and never falls in. */
export const drift = { r: 18, speed: .18, off: 1.3, tilt: 24, start: 40 } as const
/** One pass: in from far away, round the back, out again. */
export const pass = { r: 40, speed: .2, off: .4, tilt: 13, start: 0, end: 60 } as const

/** The whole pass, worked out once so that it can be dragged back and forth. */
export function trackPass() {
  const track = [letGo(pass.r, pass.speed, pass.off)]
  while (track.length < 4000) { const next = fall(track[track.length - 1], .5); track.push(next); if (next.r > pass.end && next.rate > 0) break }
  const nearest = track.reduce((best, f, i) => f.r < track[best].r ? i : best, 0)
  return { track, nearest: nearest / (track.length - 1), hours: track[track.length - 1].time * UNIT_HOURS }
}

export function onTrack(track: readonly Fall[], share: number): Fall {
  const x = Math.min(1, Math.max(0, share)) * (track.length - 1), i = Math.min(track.length - 2, Math.floor(x)), t = x - i, a = track[i], b = track[i + 1]
  return { ...a, r: a.r + (b.r - a.r) * t, rate: a.rate + (b.rate - a.rate) * t, angle: a.angle + (b.angle - a.angle) * t, time: a.time + (b.time - a.time) * t }
}

/** Place and velocity in space for a path whose plane is tilted against the disc; `peak`: the angle at which it stands highest above it. */
export function inSpace(f: Fall, tilt: number, peak: number, turn = 0): { p: V3; beta: V3 } {
  const t = tilt * Math.PI / 180, a = f.angle - peak, c = Math.cos(a), s = Math.sin(a), v = speedOf(f)
  // along the highest point, and a quarter turn on from it; the gas and the ship go round the same way
  const flat = (x: number, y: number, z: number): V3 => { const q = turn * Math.PI / 180; return [x * Math.cos(q) - y * Math.sin(q), x * Math.sin(q) + y * Math.cos(q), z] }
  const out = flat(c * Math.cos(t), s, c * Math.sin(t)), on = flat(-s * Math.cos(t), c, -s * Math.sin(t))
  return { p: [out[0] * f.r, out[1] * f.r, out[2] * f.r], beta: [out[0] * v.out + on[0] * v.around, out[1] * v.out + on[1] * v.around, out[2] * v.out + on[2] * v.around] }
}
