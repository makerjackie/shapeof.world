import { describe, expect, it } from 'vitest'

import { SHEET_SCALE } from './deck-vfx'
import { FIRE_SIDE, FIRE_TOP, PUFF } from './deck-vfx-books'
import { emitMeanAt } from './flipbook'
import { deckFireReach } from './plume'

describe('deck fire and smoke flipbooks', () => {
  it('fill their atlases frame for frame', () => {
    for (const book of [FIRE_SIDE, FIRE_TOP, PUFF]) {
      expect(book.frames).toBe(book.cols * book.rows)
      expect(book.lightScale).toBeGreaterThan(0)
    }
    expect(FIRE_SIDE.emitMean).toHaveLength(FIRE_SIDE.frames)
    expect(FIRE_TOP.emitMean).toHaveLength(FIRE_TOP.frames)
  })

  it('give the flame light of a moment between frames, wrapping round the loop', () => {
    const n = FIRE_SIDE.frames
    const list = FIRE_SIDE.emitMean
    expect(emitMeanAt(FIRE_SIDE, 3)).toBeCloseTo(list[3], 6)
    expect(emitMeanAt(FIRE_SIDE, 3.5)).toBeCloseTo((list[3] + list[4]) / 2, 6)
    // The last frame runs on into the first.
    expect(emitMeanAt(FIRE_SIDE, n - 0.5)).toBeCloseTo((list[n - 1] + list[0]) / 2, 6)
    expect(emitMeanAt(FIRE_SIDE, n + 2)).toBeCloseTo(list[2], 6)
    // Relative to the brightest frame, and no frame is dark (a steady sheet of fire).
    expect(Math.max(...list)).toBeCloseTo(1, 3)
    expect(Math.min(...list)).toBeGreaterThan(0.4)
  })

  it('grow the sheet of fire to about 13 m in radius at touchdown', () => {
    // The page scales the simulated sheet (FIRE_SIDE.reach) by SHEET_SCALE.gain x deckFireReach;
    // at touchdown (nozzle about 1.8 m up) deckFireReach is 7-8 m, three to four stage diameters
    // across, and the sheet with its licks about 13 m in radius (CRS-8 from the deck: the fire
    // runs out about three stage diameters each side), inside the allowed scale range.
    const reach = deckFireReach(1.8)
    expect(2 * reach).toBeGreaterThan(3 * 3.66)
    expect(2 * reach).toBeLessThan(4.5 * 3.66)
    const scale = (SHEET_SCALE.gain * reach) / FIRE_SIDE.reach
    expect(scale).toBeLessThanOrEqual(SHEET_SCALE.max)
    expect(FIRE_SIDE.reach * scale).toBeGreaterThan(11.5)
    expect(FIRE_SIDE.reach * scale).toBeLessThan(14)
    expect((SHEET_SCALE.gain * deckFireReach(20)) / FIRE_SIDE.reach).toBeGreaterThanOrEqual(SHEET_SCALE.min)
  })
})
