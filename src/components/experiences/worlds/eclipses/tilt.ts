import type { Vector3 } from 'three'
import { readNumber, readOption } from '~/lib/share-state'
import { createEclipseState, D_SUN, measure } from './eclipses-model'
import { meetings, type Meeting } from './ephemeris'

const TILTS = ['far', 'new', 'flat', 'full'] as const
export type StepId = (typeof TILTS)[number]

/** Keep "flat" as a shareable comparison on the same stop and camera as "new". */
export const tiltStop = (step: StepId) => step === 'flat' ? 'new' : step

export function readTilt(state: Record<string, string>, still: boolean) {
  const step = readOption(state, 'step', TILTS, 'far')
  const year = readNumber(state, 'year', still || tiltStop(step) === 'new' ? 1 : 0, { min: 0, max: 1 })
  return { step, year }
}

const years = new Map<string, Meeting[]>()
const yearNumber = (step: StepId) => step === 'full' ? 2028 : 2027
export function yearOf(step: StepId, tilt: 0 | 1): Meeting[] {
  const year = yearNumber(step), key = year + '/' + tilt
  if (!years.has(key)) years.set(key, meetings(year, step === 'full' ? 180 : 0, tilt))
  return years.get(key)!
}

export function yearTime(step: StepId, progress: number) {
  const year = yearNumber(step), start = Date.UTC(year, 0, 1)
  return start + progress * (Date.UTC(year + 1, 0, 1) - 60_000 - start)
}

const touches = (meeting: Meeting) => meeting.kind !== 'none'
const crossing = createEclipseState()

/** While the paths move, a shadow changes colour when its penumbra
 * reaches Earth, not at a preset halfway point in the transition. */
export function placeShadow(real: Meeting, level: Meeting, flat: number, position: Vector3) {
  position.lerpVectors(real.moon, level.moon, flat)
  if (flat === 0 || flat === 1) return touches(flat ? level : real)
  return measure(position, D_SUN, crossing).kind !== 'none'
}

/** The path changes, not the calendar. Always pair the same lunations,
 * even in the few minutes between the two times of closest approach. */
export function yearCounts(step: StepId, progress: number) {
  const time = yearTime(step, progress)
  const actual = yearOf(step, 1), path = step === 'flat' ? yearOf(step, 0) : actual
  const moons = actual.filter(m => m.time <= time).length
  return {
    moons, totalMoons: actual.length,
    eclipses: path.slice(0, moons).filter(touches).length,
    totalEclipses: path.filter(touches).length,
  }
}
