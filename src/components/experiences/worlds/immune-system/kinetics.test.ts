import { describe, expect, it } from 'vitest'
import {
  advanceHour,
  phaseAtHour,
  readImmuneStateFromSearch,
  sampleAtHour,
  simulateImmuneTimeline,
  TOTAL_HOURS,
  writeImmuneStateToSearch,
} from './kinetics'

describe('immune-system kinetics model', () => {
  it('simulates a complete rise-and-decline naive viral trajectory over 7 days', () => {
    const naive = simulateImmuneTimeline({ dose: 'medium', vaccinated: false })
    expect(naive.samples).toHaveLength(TOTAL_HOURS + 1)
    expect(naive.peakViralLog10).toBeGreaterThan(3.5)
    expect(naive.peakHour).toBeGreaterThan(24)
    expect(naive.peakHour).toBeLessThan(150)
    const end = sampleAtHour(naive, TOTAL_HOURS)
    expect(end.antibody).toBeGreaterThan(0.35)
    expect(end.memory).toBeGreaterThan(0.15)
    expect(end.virus).toBeLessThan(sampleAtHour(naive, naive.peakHour).virus)
    for (const s of naive.samples) {
      expect(Number.isFinite(s.virus)).toBe(true)
      expect(Number.isFinite(s.antibody)).toBe(true)
      expect(s.target).toBeGreaterThanOrEqual(0)
      expect(s.target).toBeLessThanOrEqual(1)
    }
  })

  it('produces faster antibody surge and lower viral peak under vaccinated recall response', () => {
    const naive = simulateImmuneTimeline({ dose: 'medium', vaccinated: false })
    const vax = simulateImmuneTimeline({ dose: 'medium', vaccinated: true })
    expect(vax.peakViralLog10).toBeLessThan(naive.peakViralLog10)
    expect(sampleAtHour(vax, 48).antibody).toBeGreaterThan(sampleAtHour(naive, 48).antibody)
    expect(vax.peakAntibody).toBeGreaterThan(naive.peakAntibody)
    expect(sampleAtHour(vax, 0).memory).toBeGreaterThan(0.6)
    for (const dose of ['low', 'medium', 'high'] as const) {
      const n = simulateImmuneTimeline({ dose, vaccinated: false })
      const v = simulateImmuneTimeline({ dose, vaccinated: true })
      expect(v.peakViralLog10).toBeLessThan(n.peakViralLog10)
      expect(v.clearanceHour!).toBeLessThan(n.clearanceHour!)
      expect(sampleAtHour(v, TOTAL_HOURS).viralLog10).toBeLessThanOrEqual(sampleAtHour(n, TOTAL_HOURS).viralLog10)
    }
  })

  it('shifts peak earlier or higher for a higher initial viral dose', () => {
    const low = simulateImmuneTimeline({ dose: 'low', vaccinated: false })
    const high = simulateImmuneTimeline({ dose: 'high', vaccinated: false })
    const fasterOrHigher = high.peakHour <= low.peakHour || high.peakViralLog10 >= low.peakViralLog10
    expect(fasterOrHigher).toBe(true)
  })

  it('classifies the three educational phases accurately', () => {
    expect(phaseAtHour(0)).toBe('innate')
    expect(phaseAtHour(23.9)).toBe('innate')
    expect(phaseAtHour(24)).toBe('expansion')
    expect(phaseAtHour(95.9)).toBe('expansion')
    expect(phaseAtHour(96)).toBe('clearance')
    expect(phaseAtHour(168)).toBe('clearance')
  })

  it('clamps timeline advancement cleanly and validates URL query state', () => {
    expect(advanceHour(167.5, 5, 4)).toBe(TOTAL_HOURS)
    const search = writeImmuneStateToSearch({
      scale: 'molecular',
      hour: 112.4,
      dose: 'high',
      vaccinated: true,
      speed: 2,
      playing: false,
    }, '?lang=en')
    expect(search).toContain('lang=en')
    expect(readImmuneStateFromSearch(search)).toEqual({
      scale: 'molecular',
      hour: 112,
      dose: 'high',
      vaccinated: true,
      speed: 2,
      playing: false,
    })
    expect(readImmuneStateFromSearch('?scale=__proto__&dose=mega&h=9999&vax=maybe&speed=99')).toEqual({
      hour: TOTAL_HOURS,
    })
  })
})
