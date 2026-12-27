import { firstSplit } from './ascent'
import { clamp } from './math'
import { chapterAt, chapters, massAt, rideSeconds } from './mission'

// Both intervals use mission seconds one-to-one. Do not include the
// compressed cut between S-IC separation and interstage jettison.
export const FPS = 30
const origin = chapters[0].seconds + chapters[1].seconds
export const splitTime = origin + firstSplit - chapters[2].clock[0][1]
export const drop = massAt(firstSplit - .01) - massAt(firstSplit)
export function windowAt(ride: number) {
  const { chapter, seconds } = chapterAt(ride)
  if (chapter.id === 'pad') return { first: 0, last: chapter.seconds * FPS - 1 }
  if (chapter.id === 'stage' && seconds < chapter.clock[1][0]) {
    return { first: origin * FPS, last: (origin + chapter.clock[1][0]) * FPS - 1 }
  }
}
export function frameAt(ride: number, offset = 0) {
  const range = windowAt(ride)
  const frame = Math.round(ride * rideSeconds * FPS) + offset
  return range ? clamp(frame, range.first, range.last) : frame
}
export const atFrame = (frame: number) => frame / FPS / rideSeconds
