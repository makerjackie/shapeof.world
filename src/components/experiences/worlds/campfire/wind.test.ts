import { describe, expect, it } from 'vitest'
import { GUST_SECONDS, gustEnvelope, windSetting } from './wind'

describe('imposed wind in the fire scene', () => {
  it('follows an eight-second pulse in simulation time', () => {
    expect(GUST_SECONDS).toBe(8)
    expect(windSetting(8)).toBe(0)
    expect(windSetting(6)).toBeCloseTo(windSetting(2))
    expect(windSetting(4)).toBeCloseTo(1.48661, 5)
    expect(gustEnvelope(4)).toBe(1)
    expect(windSetting(0)).toBe(0)
    expect(windSetting(-1)).toBe(0)
    expect(windSetting(Infinity)).toBe(0)
  })
})
