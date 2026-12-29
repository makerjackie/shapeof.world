/** The way through this world, and where everything stands in the picture. No drawing in here. */
import { readBoolean, readOption } from '~/lib/share-state'

export const STEPS = ['sky', 'falcon', 'follow', 'space', 'stay', 'seven'] as const
export type StepId = (typeof STEPS)[number]
export type Chapter = 'dusk' | 'rules' | 'one'
export const chapterOf: Record<StepId, Chapter> = { sky: 'dusk', falcon: 'dusk', follow: 'rules', space: 'rules', stay: 'rules', seven: 'one' }

/** What each bird does about its neighbours. */
export type Rules = { follow: boolean; space: boolean; stay: boolean }
export type RuleId = keyof Rules
export const isRule = (step: StepId): step is RuleId => step === 'follow' || step === 'space' || step === 'stay'

/** One rule is off at most: the one this step is about, once it has been switched off. */
export function rulesAt(step: StepId, done: boolean): Rules {
  const off = done && isRule(step) ? step : null
  return { follow: off !== 'follow', space: off !== 'space', stay: off !== 'stay' }
}

/** Where a link leads. Older links carry nothing this world knows, and open at the beginning. */
export function readPlace(incoming: Record<string, string>): { step: StepId; done: boolean } {
  const step = readOption(incoming, 'step', STEPS, 'sky')
  return { step, done: isRule(step) && readBoolean(incoming, 'off', false) }
}

/** How many birds: 128 in a row of the texture, as many rows as this device can carry. */
export const WIDE = 128
export const ROWS = [192, 128, 96, 64, 44, 30] as const
export const rowsFor = (width: number, height: number, touch: boolean) => (Math.min(width, height) < 560 || (touch && width < 900) ? 3 : 0)

/** Metres from the shore to the middle of the flock, and from the water to the eye. */
export const AWAY = 110
export const EYE = 1.9

export type View = {
  /** Where the middle of the flock stands and where the lake begins, as shares of the picture from the top left. */
  x: number; y: number; horizon: number
  /** Pixels for one metre at the flock. */
  metre: number
  /** Metres to the one bird, when the camera is with it. */
  near: number
  /** How far the flock strays from its middle, in metres. */
  reach: readonly [x: number, y: number, z: number]
}

/**
 * Leaves room for the words: beside the flock on a wide screen, above it on an upright one. `words` is where they
 * end, in pixels from the top; `one` is true while the camera is with a single bird.
 */
export function viewFor(width: number, height: number, count: number, step: StepId, words = 0, one = false): View {
  const upright = width / height < 0.9, lying = height <= 510, horizon = upright ? 0.715 : lying ? 0.71 : 0.72
  // The same air around every bird: fewer birds, smaller flock.
  const size = Math.cbrt(count / 16384)
  const reach = upright ? [22 * size, 15 * size, 19 * size] as const : [27 * size, 11 * size, 19 * size] as const
  const sky = horizon * height - words - 10
  const metre = upright ? Math.min(width * 0.96 / (reach[0] * 2.7), height * 0.42 / (reach[1] * 2.6), Math.max(sky, 120) / (reach[1] * 2.05)) : Math.min(width * 0.72 / (reach[0] * 2.7), height * (lying ? 0.54 : 0.5) / (reach[1] * 2.7))
  const x = upright ? 0.5 : lying ? 0.7 : step === 'sky' ? 0.63 : 0.6
  const between = (low: number, high: number, y: number) => Math.min(high, Math.max(low, y))
  const y = upright ? (one ? between(0.5, 0.7, (words + height - 84) / 2 / height) : between(0.45, 0.6, (horizon - sky / 2 / height))) : lying ? 0.41 : 0.43
  const room = upright ? Math.min(width * 0.5, height * 0.22) : Math.min(width * 0.26, height * (lying ? 0.32 : 0.3))
  return { x, y, horizon, metre, near: (metre * AWAY * 1.45) / room, reach }
}

/** How much the birds agree on where to go: 0 every way at once, 1 all the same way. `v` holds x, y, z, and one more for each. */
export function agreement(v: ArrayLike<number>, count = v.length / 4) {
  let x = 0, y = 0, z = 0
  for (let i = 0; i < count; i++) { const a = v[i * 4], b = v[i * 4 + 1], c = v[i * 4 + 2], l = Math.hypot(a, b, c) || 1; x += a / l; y += b / l; z += c / l }
  return Math.hypot(x, y, z) / Math.max(1, count)
}
