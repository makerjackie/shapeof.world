/** Where the Sun is, and which way a person on Earth looks, from today to the end. */
import type { V3 } from './orbit'
import { END, pullAt, STEP, type Dance } from './dance'
import { circular, galaxies } from './galaxies'
import { KMS } from './orbit'

const RAD = Math.PI / 180, STEPS = Math.round(END / STEP) + 1
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** Distance of the Sun from the centre of the Milky Way, kpc. */
export const HOME = 8.122

export type Stand = {
  /** The Sun, three numbers a step. */
  sun: Float32Array
  /** The way up on the picture at Andromeda, three numbers a step. */
  over: Float32Array
}

/**
 * `phase` is where in its circle the Sun is when the galaxies meet. Nobody can know that: the Sun goes round about
 * twenty times before then. Those turns are left out, so before the meeting the sky only drifts.
 */
export function stand(dance: Dance, phase: number, tilt: number): Stand {
  const { path } = dance, sun = new Float32Array(STEPS * 3), over = new Float32Array(STEPS * 3), start = Math.min(STEPS - 1, Math.round(dance.from / STEP)), speed = circular(galaxies[0], HOME), rate = speed * KMS / HOME
  // Backwards from the meeting: at full speed at first, then only as much as is needed to end at today's place.
  const slow = 0.12, whirl = (t: number) => rate * slow * (1 - Math.exp(-(dance.from - t) / slow)), need = Math.PI - (phase + whirl(0)), rest = Math.atan2(Math.sin(need), Math.cos(need))
  for (let i = 0; i <= start; i++) { const t = i * STEP, a = phase + whirl(t) + rest * (dance.from - t) / dance.from; sun[i * 3] = path[i * 6] + HOME * Math.cos(a); sun[i * 3 + 1] = path[i * 6 + 1] + HOME * Math.sin(a); sun[i * 3 + 2] = path[i * 6 + 2] }
  const x: V3 = [sun[start * 3], sun[start * 3 + 1], sun[start * 3 + 2]], a: V3 = [0, 0, 0], k = 1 / (2 * STEP * KMS), p = start * 6
  const v: V3 = [(path[p + 6] - path[p - 6]) * k + speed * Math.sin(phase), (path[p + 7] - path[p - 5]) * k - speed * Math.cos(phase), (path[p + 8] - path[p - 4]) * k], parts = 4, h = STEP / parts
  for (let i = start; i < STEPS; i++) {
    sun.set(x, i * 3)
    for (let s = 0; s < parts; s++) { pullAt(path, i, x, 0, a); for (let c = 0; c < 3; c++) { v[c] += a[c] * h * KMS; x[c] += v[c] * h * KMS } }
  }
  // The picture is turned so that Andromeda stays put and only the rest of the sky moves around it.
  let up: V3 = [0, 0, 0]
  for (let i = 0; i < STEPS; i++) {
    const m = toward(dance, sun, i)
    if (!i) { const q = unit(add([0, 0, 1], m, -m[2])), s = cross(m, q); up = unit(add([q[0] * Math.cos(tilt * RAD), q[1] * Math.cos(tilt * RAD), q[2] * Math.cos(tilt * RAD)], s, Math.sin(tilt * RAD))) } else up = unit(add(up, m, -dot(up, m)))
    over.set(up, i * 3)
  }
  return { sun, over }
}
function toward(dance: Dance, sun: Float32Array, i: number): V3 { const { path } = dance; return unit([path[i * 6 + 3] - sun[i * 3], path[i * 6 + 4] - sun[i * 3 + 1], path[i * 6 + 5] - sun[i * 3 + 2]]) }
const between = (list: Float32Array, time: number): V3 => { const s = Math.min(STEPS - 1.001, Math.max(0, time / STEP)), i = s | 0, k = s - i; return [0, 1, 2].map(c => list[i * 3 + c] + (list[i * 3 + 3 + c] - list[i * 3 + c]) * k) as V3 }

export type Frame = { eye: V3; /** Straight up from the ground, and the way the picture faces along the ground. */ up: V3; front: V3; /** Direction of Andromeda. */ there: V3 }
/** The ground under our feet: Andromeda stands `height` degrees above the horizon and `aside` degrees right of the middle. */
export function frameAt(s: Stand, dance: Dance, time: number, height: number, aside: number): Frame {
  const eye = between(s.sun, time), q = Math.min(STEPS - 1.001, Math.max(0, time / STEP)), i = q | 0, k = q - i, at = [3, 4, 5].map(c => dance.path[i * 6 + c] + (dance.path[i * 6 + 6 + c] - dance.path[i * 6 + c]) * k) as V3
  const there = unit(add(at, eye, -1)), o = between(s.over, time), over = unit(add(o, there, -dot(o, there))), e = height * RAD
  const up: V3 = [0, 1, 2].map(c => there[c] * Math.sin(e) + over[c] * Math.cos(e)) as V3, flat = unit(add(there, up, -dot(there, up))), side = cross(flat, up), a = -aside * RAD
  return { eye, up, front: add([flat[0] * Math.cos(a), flat[1] * Math.cos(a), flat[2] * Math.cos(a)], side, Math.sin(a)), there }
}

/** The picture itself: `pitch` degrees up, `yaw` degrees to the side, `fov` degrees from top to bottom. */
export function viewFrom(f: Frame, pitch: number, yaw: number, fov: number, aspect: number, shift: [number, number]) {
  const side = cross(f.front, f.up), a = yaw * RAD, b = pitch * RAD, flat = add([f.front[0] * Math.cos(a), f.front[1] * Math.cos(a), f.front[2] * Math.cos(a)], side, Math.sin(a)), right = unit(cross(flat, f.up)), ahead = unit(add([flat[0] * Math.cos(b), flat[1] * Math.cos(b), flat[2] * Math.cos(b)], f.up, Math.sin(b))), s = Math.tan(fov * RAD / 2)
  return { eye: f.eye, right, over: cross(right, ahead), ahead, slope: [s * aspect, s] as [number, number], shift }
}
