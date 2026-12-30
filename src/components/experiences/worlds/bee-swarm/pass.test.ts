import { describe, expect, it } from 'vitest'
import { framing } from './layout'
import { nearSound, passes, type FlybyPose } from './pass'

const sizes = [
  [1440, 900],
  [390, 844],
  [360, 640],
  [844, 390],
  [667, 375],
]

describe('the four near workers', () => {
  it.each(sizes)('crosses the lens without popping in or out at %i by %i', (width, height) => {
    const frame = framing(width, height)
    const paths = new Map<number, FlybyPose[]>()
    let max = 0
    for (let tick = 300; tick < 970; tick++) {
      const batch = passes(frame, tick / 100)
      max = Math.max(max, batch.length)
      for (const [i, bee] of batch.entries()) {
        if (i && batch[i - 1].distance < bee.distance) throw new Error('Foreground drawn before background')
        const trace = paths.get(bee.phase) ?? []
        trace.push(bee)
        paths.set(bee.phase, trace)
      }
    }
    expect(max).toBeLessThanOrEqual(3)
    expect(paths.size).toBe(4)
    for (const trace of paths.values()) {
      const start = trace[0],
        end = trace.at(-1)!
      const centre = trace.find((bee) => bee.x >= width / 2)!
      const edge = trace.find((bee) => bee.x >= width)!
      expect(start.x).toBeLessThan(-start.length)
      expect(end.x).toBeGreaterThan(width + end.length)
      expect(trace.every((bee, i) => !i || (bee.distance < trace[i - 1].distance && bee.x > trace[i - 1].x))).toBe(
        true,
      )
      expect(centre.blur).toBeLessThan(0.25)
      expect(edge.blur).toBeGreaterThan(centre.blur)
      expect(centre.length).toBeGreaterThan(start.length * 2)
      for (const key of ['pitch', 'bank'] as const) {
        const angles = trace.map((bee) => bee[key])
        expect(Math.max(...angles) - Math.min(...angles)).toBeGreaterThan(0.08)
      }
    }
  })
  it('pans with the passing worker and falls silent outside the four passes', () => {
    const frame = framing(1440, 900)
    const silent = { turn: 0, sweep: 0 }
    expect(nearSound(frame, 2.9)).toEqual(silent)
    expect(nearSound(frame, 10)).toEqual(silent)
    const approach = nearSound(frame, 4.12)
    const close = nearSound(frame, 4.94)
    const right = nearSound(frame, 5.4)
    expect(approach.turn).toBeLessThan(0)
    expect(right.turn).toBeGreaterThan(0)
    expect(close.sweep).toBeGreaterThan(approach.sweep)
    expect(close.sweep).toBeLessThanOrEqual(1)
  })
})
