/** The way through this world. The street itself is built in runtime.js. */
import { readNumber, readOption } from '~/lib/share-state'

export const STEPS = ['street', 'yellow', 'same', 'letter', 'walk'] as const
export type StepId = (typeof STEPS)[number]
export type Chapter = 'colour' | 'letter' | 'walk'
export const chapterOf: Record<StepId, Chapter> = { street: 'colour', yellow: 'colour', same: 'colour', letter: 'letter', walk: 'walk' }

/** Where a visitor can go on foot, or over the roofs. */
export const PLACES = ['table', 'street', 'lane', 'roofs'] as const
export type PlaceId = (typeof PLACES)[number]
export type ViewId = PlaceId | 'corner'
/** Where the camera stands. The last step belongs to the visitor. */
export const viewOf = (step: StepId, spot: PlaceId): ViewId => step === 'street' ? 'street' : step === 'walk' ? spot : 'corner'

/** Little enough yellow left for the sky to look dull. */
export const drained = (yellow: number) => yellow < 0.2

/** Where a link leads. Older links carry nothing this world knows, and open at the beginning. */
export function readPlace(incoming: Record<string, string>): { step: StepId; yellow: number } {
  const step = readOption(incoming, 'step', STEPS, 'street')
  return { step, yellow: step === 'yellow' ? readNumber(incoming, 'yellow', 1, { min: 0, max: 1 }) : 1 }
}

/**
 * What turning the yellow off does to one colour, the same sum as in the picture's shader. Anything warm is given the
 * colour it would have in the blue light of the street; anything blue is returned as it came.
 */
export function withoutYellow([r, g, b]: readonly [number, number, number], left: number): [number, number, number] {
  const u = Math.min(1, Math.max(0, (Math.min(r, g * 1.12) - b - 0.02) / 0.2)), warm = u * u * (3 - 2 * u) * (1 - left)
  const light = r * 0.3 + g * 0.59 + b * 0.11
  return [r + (light * 0.3 - r) * warm, g + (light * 0.49 - g) * warm, b + (light * 0.72 - b) * warm]
}
