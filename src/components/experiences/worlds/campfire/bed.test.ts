import { describe, expect, it } from 'vitest'
import { BUCKET, COLD, effects, freshBed, gas, HANDS, LOG_FALL, logPose, moodOf, SMOKES, tend, type Bed, type Hands } from './bed'

const run = (bed: Bed, hands: Hands, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 40) bed = tend(bed, hands, 1 / 40)
  return bed
}

describe('what hands do to the fire', () => {
  it('smokes a new log before it feeds the flames', () => {
    const hands = { ...HANDS, log: true }
    const smoking = run(freshBed(), hands, LOG_FALL + 2)
    expect(effects(smoking)).toMatchObject({ kindle: 0 })
    expect(effects(smoking).vapour).toBeGreaterThan(.9)
    const caught = run(smoking, hands, SMOKES + 2)
    expect(effects(caught).kindle).toBeGreaterThan(.95)
    expect(effects(caught).vapour).toBeLessThan(.05)
    // Then the flare-up dies down, though the log keeps burning.
    const later = run(caught, { ...HANDS, log: true }, 12)
    expect(effects(later).kindle).toBeGreaterThan(.3)
    expect(effects(later).kindle).toBeLessThan(.6)
    expect(run(caught, HANDS, .1).log).toBeNull()
  })

  it('shuts out air under the cover and keeps the coals hot enough to catch again', () => {
    const closed = run(freshBed(), { ...HANDS, lid: true }, 60)
    expect(effects(closed).cover).toBe(1)
    expect(closed.heat).toBeGreaterThan(.55)
    expect(moodOf(closed)).toBe('burning')
    expect(gas(run(closed, HANDS, 6))).toBeGreaterThan(.95)
  })

  it('needs a second bucket: after one the coals still glow and the flames return', () => {
    const once = run({ ...freshBed(), pour: BUCKET }, HANDS, BUCKET)
    expect(moodOf(once)).toBe('red')
    expect(gas(once)).toBeLessThan(.1)
    expect(gas(run(once, HANDS, 6))).toBeGreaterThan(.9)
    const twice = run({ ...once, pour: BUCKET }, HANDS, BUCKET)
    expect(twice.heat).toBeLessThan(COLD)
    expect(moodOf(twice)).toBe('out')
    const later = run(twice, HANDS, 20)
    expect(later.heat).toBe(0)
    expect(later.wet).toBe(1)
    expect(later.steam).toBeLessThan(.01)
  })

  it('lands the log where it belongs and hides it when there is none', () => {
    expect(logPose(null)[1]).toBeGreaterThan(50)
    expect(logPose(-LOG_FALL)[1]).toBeGreaterThan(1)
    for (const offset of logPose(4)) expect(Math.abs(offset)).toBeLessThan(1e-3)
  })
})
