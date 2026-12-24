import { describe, expect, it } from 'vitest'
import { bounces } from './model'
import { bounced, incidence, stops, wayLength } from './path'

describe('the way of the light', () => {
  it('bounces as often as the sum says', () => { expect(stops.length - 3).toBe(bounces); expect(bounced(1)).toBe(0); expect(bounced(2)).toBe(1); expect(bounced(stops.length - 1)).toBe(bounces) })
  it('meets the mask at 6° and every other mirror steeply enough', () => {
    expect(incidence(stops.findIndex(s => s.id === 'mask'))).toBeCloseTo(6, 0)
    stops.forEach((s, i) => { if (i > 1 && i < stops.length - 1) expect(incidence(i), s.id + i).toBeLessThan(40) })
  })
  it('is some thirteen metres long', () => { expect(wayLength).toBeGreaterThan(12); expect(wayLength).toBeLessThan(15) })
})
