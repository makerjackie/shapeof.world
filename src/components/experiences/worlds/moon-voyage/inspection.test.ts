import { describe, expect, it } from 'vitest'
import { deploymentAt, firstSplit, ignition, release } from './ascent'
import { atFrame, drop, FPS, frameAt, splitTime, windowAt } from './inspection'
import { chapterAt, clockAt, massAt, rideSeconds } from './mission'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { readRide } from './crew'

describe('a single launch and staging playhead', () => {
  it('holds every inspected frame across a link, including the two sides of the mass drop', () => {
    for (const second of [0, 43]) {
      const { first, last } = windowAt(second / rideSeconds)!
      for (let i = first; i <= last; i++) {
        const link = encodeShareState({ v: 3, go: true, detail: true, at: i / FPS })
        expect(frameAt(readRide(decodeShareState(link)))).toBe(i)
        expect(chapterAt(atFrame(i)).chapter.id).toBe(second ? 'stage' : 'pad')
      }
    }
    expect(windowAt(49.51 / rideSeconds)).toBeUndefined()
    expect(windowAt(200 / rideSeconds)).toBeUndefined()
  })
  it('stays on the same physical events when scrubbing either way', () => {
    const index = Math.round(splitTime * FPS)
    const before = clockAt(atFrame(index - 1)), split = clockAt(atFrame(index))
    expect(split).toBeCloseTo(firstSplit, 9)
    expect(massAt(before)).toBe(832)
    expect(massAt(split)).toBeCloseTo(660, 0)
    expect(drop).toBeCloseTo(172, 0)
    expect(deploymentAt(before).first).toBe(0)
    expect(deploymentAt(clockAt(atFrame(index + 1))).first).toBeGreaterThan(0)
    for (const instant of [ignition, release]) expect(clockAt(atFrame(Math.round((9 + instant) * FPS)))).toBeCloseTo(instant, 9)
  })
})
