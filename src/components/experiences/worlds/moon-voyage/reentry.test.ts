import { describe, expect, it } from 'vitest'
import { DROGUE, ENTRY, MAINS, REEF, SM_DROP, SPLASH, UPRIGHT } from './arrival'
import { chuteAt } from './chutes'
import { clockAt, rideSeconds } from './mission'
import { entryState, UNCOVER } from './reentry'

describe('a reversible recovery sequence', () => {
  it('heats the shield in air and preserves the scorch after cooling', () => {
    expect(entryState(SM_DROP).heat).toBe(0)
    expect(entryState(ENTRY).shieldFirst).toBe(true)
    expect(entryState(ENTRY).heat).toBe(0)
    const peak = entryState(ENTRY + 95)
    expect(peak.heat).toBeGreaterThan(.85)
    expect(peak.lift).toBeGreaterThan(.93)
    expect(entryState(DROGUE).heat).toBeLessThan(.001)
    expect(entryState(SPLASH).scorch).toBe(1)
    expect(entryState(ENTRY + 95)).toEqual(peak)
  })
  it('ejects the apex before the two drogues and the three reefed mains', () => {
    expect(UNCOVER).toBeCloseTo(DROGUE - 1.6)
    expect(entryState(UNCOVER - .01).covered).toBe(true)
    expect(chuteAt('lid', UNCOVER + .32, 0).visible).toBe(true)
    for (let i = 0; i < 2; i++) {
      expect(chuteAt('drogue', DROGUE - .05, i).visible).toBe(false)
      expect(chuteAt('drogue', DROGUE + 5, i).open).toBe(1)
      expect(chuteAt('drogue', MAINS + 3, i).visible).toBe(false)
    }
    for (let i = 0; i < 3; i++) {
      expect(chuteAt('pilot', MAINS + .2, i).visible).toBe(true)
      expect(chuteAt('main', MAINS + .2, i).visible).toBe(false)
      const reefed = chuteAt('main', MAINS + REEF, i)
      const open = chuteAt('main', MAINS + REEF + 4, i)
      expect(reefed.radius).toBeLessThan(open.radius * .34)
      expect(open.radius).toBeGreaterThan(10)
      expect(open.length).toBeGreaterThan(41)
      expect(chuteAt('main', SPLASH + 4, i).visible).toBe(false)
    }
  })
  it('keeps the inflated cluster visible and waits for the bags to right Columbia', () => {
    for (let t = 288.6; t <= 293.9; t += .1) {
      const e = entryState(clockAt(t / rideSeconds))
      expect(e.mains).toBe(true)
      expect(e.reef).toBe(1)
    }
    expect(entryState(SPLASH + 20).deployed).toBe(0)
    expect(entryState(SPLASH + 20).right).toBe(0)
    expect(entryState(UPRIGHT).right).toBe(1)
    expect(entryState(UPRIGHT).deployed).toBe(1)
  })
})
