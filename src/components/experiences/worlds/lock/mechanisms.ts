import { type Point, BORE, CUTS, PIN, PLUG, STEP, TOLERANCE, clamp, ease, lower, root } from './model'

export const LEVELS = 10
export const MAX_DIFFERENCE = 7

export const excessive = (cuts: readonly number[], i: number) =>
  (i > 0 && Math.abs(cuts[i] - cuts[i - 1]) > MAX_DIFFERENCE) ||
  (i + 1 < cuts.length && Math.abs(cuts[i] - cuts[i + 1]) > MAX_DIFFERENCE)
export const legal = (cuts: readonly number[]) =>
  cuts.length === CUTS.length &&
  CUTS.every(
    (_, i) =>
      Number.isInteger(cuts[i]) &&
      cuts[i] >= 0 &&
      cuts[i] < LEVELS &&
      (!i || Math.abs(cuts[i] - cuts[i - 1]) <= MAX_DIFFERENCE),
  )

/** Count the prefixes ending at each possible depth. At a new station only
 * the last depth affects the available continuations. See scripts/lock/count.mjs
 * for the independent exhaustive check. No key-system rules beyond MACS. */
export function countDepths(length: number) {
  if (!length) return 1
  let row = Array<number>(LEVELS).fill(1)
  for (let j = 1; j < length; j++)
    row = row.map((_, d) => row.reduce((n, v, k) => n + (Math.abs(k - d) <= MAX_DIFFERENCE ? v : 0), 0))
  return row.reduce((n, k) => n + k)
}
export const RAW = LEVELS ** CUTS.length
export const USABLE = countDepths(CUTS.length)
export const distinct = (mask: number) => CUTS.reduce<number>((n, _, i) => n + ((mask >> i) & 1), 0)

// Three different tenants, two additional joints in each cylinder. A changed
// chamber has one solid lower pin and a short intermediate master pin.
export const MANAGER = 3
export const KEYS: readonly (readonly number[])[] = [[2, 2, 3, 3, 4], [2, 4, 3, 4, 4], [2, 5, 3, 1, 4], CUTS]
export function chamber(door: number, i: number) {
  const a = KEYS[door][i],
    b = KEYS[MANAGER][i]
  return { foot: lower(Math.min(a, b)), disc: Math.abs(a - b) * STEP }
}
export const jointFits = (door: number, i: number, y: number) => {
  const { foot, disc } = chamber(door, i)
  const offset = y + foot - PLUG
  return Math.min(Math.abs(offset), Math.abs(offset + disc)) <= TOLERANCE
}
export const opens = (door: number, key: readonly number[]) =>
  legal(key) && key.every((d, i) => jointFits(door, i, root(d)))
export function accepted(door: number) {
  // Enumerate every distinct joint choice, including unissued combinations.
  function count(prefix: number[]): number {
    const i = prefix.length
    if (i === CUTS.length) return Number(opens(door, prefix))
    const options = new Set([KEYS[door][i], KEYS[MANAGER][i]])
    let sum = 0
    for (const depth of options) sum += count([...prefix, depth])
    return sum
  }
  return count([])
}

// Project the relative error of two rows of bores on the tangent to the plug.
// New patterns are different samples, not a claim that scaling one fixed row
// of errors will change their order. The radius of the pins stays constant.
export const GAP_SCALE = 7
export const CLEARANCE = (BORE - PIN) * GAP_SCALE
export const SAMPLES = [
  [-0.23, 0.56, 0.01, -0.42, -0.12],
  [-0.05, -0.31, 0.038, 0.54, -0.17],
  [0.57, -0.1, -0.37, 0.018, -0.28],
  [-0.31, 0.03, 0.55, -0.05, -0.2],
  [0.04, -0.35, -0.13, -0.22, 0.59],
]
// Resolve the small angular play in the tangent plane of the sawn plug.
// Leave a little daylight even on the trailing side at the unloaded stop.
export function clearance(t: number, pressure = 1) {
  const a = clamp(t) * (SAMPLES.length - 1)
  const lo = Math.min(Math.floor(a), SAMPLES.length - 2)
  const offsets = SAMPLES[lo].map((x, i) => (x + (SAMPLES[lo + 1][i] - x) * ease(a - lo)) * CLEARANCE)
  const left = offsets.map(x => CLEARANCE - x)
  const limit = Math.min(...left)
  const play = 0.82 * (CLEARANCE + Math.min(...offsets))
  const travel = limit - (1 - clamp(pressure)) * (limit + play)
  const distances = left.map(x => x - travel)
  return { offsets, travel, distances, first: left.indexOf(limit) }
}

// An enlarged axial slice. The motion is symmetric about the waist.
// The corner at ±RIM is the extremum of the rotated profile toward the
// constraining wall. As the two bores separate it bears on both sides.
export const RIM = 1.66
export const HALF = 2.78
export const SPOOL_BORE = PIN + CLEARANCE
export const SPOOL_PROFILE: Point[] = [
  [0, -HALF],
  [PIN - 0.18, -HALF],
  [PIN - 0.056, -2.747],
  [PIN, -2.65],
  [PIN, -RIM],
  [PIN - 0.064, -1.54],
  [PIN - 0.17, -1.497],
  [1.03, -1.497],
  [0.94, -1.445],
  [0.87, -1.28],
  [0.87, 1.28],
  [0.94, 1.445],
  [1.03, 1.497],
  [PIN - 0.17, 1.497],
  [PIN - 0.064, 1.54],
  [PIN, RIM],
  [PIN, 2.65],
  [PIN - 0.056, 2.747],
  [PIN - 0.18, HALF],
  [0, HALF],
]
export function binding(progress: number) {
  const t = ease(progress)
  const tilt = 0.104 * ease((t - 0.38) / 0.62)
  const c = Math.cos(tilt),
    s = Math.sin(tilt)
  const slack = CLEARANCE * (1 - ease(t / 0.38))
  const x = SPOOL_BORE - PIN * c + RIM * s - slack
  const y = RIM * c + PIN * s
  // The supporting key pin follows the lowest point on the lower bevel.
  const base = Math.max(HALF * c + (PIN - 0.18) * s, (HALF - 0.033) * c + (PIN - 0.056) * s)
  return { tilt, x, y, base, slack }
}

// The wood reconstruction uses millimetres on the actual case. See KM 10238
// and fig. 30. The key passes in front of the stems and under their shoulders.
// A separate hand would slide the bolt only once the pegs clear its sockets.
export const TIMBER = {
  width: 87,
  height: 136,
  thick: 43,
  pins: [-27, 0, 27],
  bottom: 23,
  bolt: 19,
  notch: 8,
  lift: 12,
  keyX: 72,
  play: 1.5,
  capture: 23,
  throw: 39,
}
export function wooden(t: number) {
  const insert = ease(t / 0.32)
  const rise = ease((t - 0.32) / 0.32) * (TIMBER.lift + TIMBER.play)
  const lift = Math.max(0, rise - TIMBER.play)
  const bolt = ease((t - 0.64) / 0.31) * TIMBER.throw
  return { insert, rise, lift, bolt }
}
export function together(t: number) {
  return { wood: wooden(t), travel: ease(t / 0.615), turn: ease((t - 0.636) / 0.364) }
}
