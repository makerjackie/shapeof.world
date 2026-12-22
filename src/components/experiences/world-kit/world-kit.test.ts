import { describe, expect, it } from 'vitest'
import { freeRoom } from './FitView'

describe('room for the subject', () => {
  it('sits beside the title on a wide screen and below it on a phone', () => {
    expect(freeRoom(1440, 900, true).x).toBeGreaterThan(0.6)
    expect(freeRoom(1440, 900, false).x).toBe(0.5)
    expect(freeRoom(390, 844, true)).toEqual(freeRoom(390, 844, false))
    expect(freeRoom(390, 844, true).y).toBeGreaterThan(0.5)
  })

  it('stays inside the picture', () => {
    for (const [width, height] of [[1440, 900], [844, 390], [390, 844], [820, 1180]]) for (const beside of [true, false]) {
      const { x, y, width: w, height: h } = freeRoom(width, height, beside)
      expect(x + w / 2).toBeLessThanOrEqual(1)
      expect(x - w / 2).toBeGreaterThanOrEqual(0)
      expect(y + h / 2).toBeLessThanOrEqual(1)
      expect(y - h / 2).toBeGreaterThanOrEqual(0)
    }
  })
})
