import { describe, expect, it } from 'vitest'

import { burnNeed, DEFAULT_LANDING, guidedBurn, ignitionWindow, simulateIgnition } from './landing-burn'
import { referenceBurnThrottle } from './ignition-compare'
import { QUOTED_OFFSETS, referenceFall, referenceWindow, referenceWindowWithDrag, WINDOW_DT, windowPoint } from './ignition-window'
import { buildReferenceMission } from './mission'
import { GUIDE_STOPS } from './RocketGuide'
import { LANDING, MERLIN_DERIVED } from './vehicle-spec'

const mission = buildReferenceMission()
const window = referenceWindow(mission)
const fall = referenceFall(mission)
const fine = { ...DEFAULT_LANDING, dt: 0.02 }

/**
 * Thresholds (this model, 示意; the panel quotes the numbers):
 * - a soft landing is speed and height reaching zero together (within 1 m and 1 m/s) for one burn
 *   at a constant throttle, or at most LANDING.safeTouchdownSpeed (3 m/s) for the guidance;
 * - the throttle can go from MERLIN_DERIVED.minThrottle (60 %) to 1 (100 %);
 * - the propellant is what the reference flight still carries when it lights (about 7.8 t).
 */
describe('the ignition window around the reference landing burn', () => {
  it('is many seconds wide: from about 9 s early to about 10 s late', () => {
    expect(window.early).toBeGreaterThan(-10.5)
    expect(window.early).toBeLessThan(-7.5)
    expect(window.late).toBeGreaterThan(9)
    expect(window.late).toBeLessThan(12)
    expect(window.late - window.early).toBeGreaterThan(15)
    // In height: lit anywhere between about 8.4 km and 1.9 km up (the reference lights at 5.0 km).
    expect(window.ignitionAltitude).toBeCloseTo(5_000, -1)
    expect(window.earlyAltitude).toBeGreaterThan(7_500)
    expect(window.lateAltitude).toBeLessThan(2_500)
  })

  it('is closed late by full throttle and early by the propellant, not by the lowest setting', () => {
    expect(window.lateLimit).toBe('late')
    expect(window.earlyLimit).toBe('propellant')
    for (const point of window.points) expect(point.throttle).toBeGreaterThan(MERLIN_DERIVED.minThrottle)
  })

  it('needs its own throttle at every moment: the later the ignition, the harder the burn', () => {
    const inside = window.points.filter((point) => point.verdict === 'ok')
    expect(inside.length).toBeGreaterThan(15)
    for (let i = 1; i < inside.length; i++) expect(inside[i].throttle).toBeGreaterThan(inside[i - 1].throttle)
    expect(inside.at(-1)!.throttle - inside[0].throttle).toBeGreaterThan(0.3)
    // The numbers quoted on screen.
    const percent = (offset: number) => Math.round(windowPoint(window, offset)!.throttle * 100)
    expect(QUOTED_OFFSETS.map(percent)).toEqual([67, 71, 97])
    expect(percent(0)).toBe(69)
  })

  it('agrees with the reference flight at its own ignition', () => {
    const atReference = windowPoint(window, 0)!
    expect(Math.abs(atReference.throttle - referenceBurnThrottle(mission))).toBeLessThan(0.015)
    expect(atReference.propellantOnBoard).toBeCloseTo(window.propellantOnBoard, 6)
  })

  it('lands with that throttle, propellant included, everywhere inside', () => {
    for (const point of window.points.filter((p) => p.verdict === 'ok')) {
      const state = fall.stateAt(point.offset)
      const result = simulateIgnition(state, state.h, { ...DEFAULT_LANDING, throttle: point.throttle, dt: WINDOW_DT })
      expect(result.outcome, `offset ${point.offset}`).toBe('landed')
      expect(result.stopAltitude).toBeLessThan(1)
      expect(result.impactSpeed).toBeLessThan(1)
    }
  })

  it('fails just outside: late even full throttle hits the deck; early the propellant runs out', () => {
    const late = fall.stateAt(window.late + 0.5)
    const full = simulateIgnition(late, late.h, { ...fine, throttle: 1 })
    expect(full.outcome).toBe('crash')
    expect(full.impactSpeed).toBeGreaterThan(LANDING.safeTouchdownSpeed)

    const early = fall.stateAt(window.early - 0.5)
    const need = burnNeed(early, fine)
    expect(need.throttle).toBeGreaterThan(MERLIN_DERIVED.minThrottle)
    expect(need.throttle).toBeLessThan(1)
    expect(need.propellantNeeded).toBeGreaterThan(need.propellantOnBoard)
    const dry = simulateIgnition(early, early.h, { ...fine, throttle: need.throttle })
    expect(dry.outcome).toBe('crash')
  })

  it('is what the guidance of the reference flight can fly: soft from anywhere inside, not from far outside', () => {
    for (let offset = -8; offset <= 10; offset += 2) {
      const result = guidedBurn(fall.stateAt(offset), fine)
      expect(result.outcome, `offset ${offset}`).toBe('landed')
      expect(result.impactSpeed).toBeLessThanOrEqual(LANDING.safeTouchdownSpeed)
      expect(result.impactSpeed).toBeGreaterThan(1)
    }
    for (const offset of [-14, 12]) {
      const result = guidedBurn(fall.stateAt(offset), fine)
      expect(result.outcome, `offset ${offset}`).toBe('crash')
    }
  })

  it('is quoted in the tour with the same rounded numbers', () => {
    const act = GUIDE_STOPS.find((stop) => stop.panel === 'compare')!
    expect(act.body).toContain(`提前约 ${Math.round(-window.early)} 秒`)
    expect(act.body).toContain(`推迟约 ${Math.round(window.late)} 秒`)
    expect(act.body).toContain('60% 到 100%')
    expect(Math.round(MERLIN_DERIVED.minThrottle * 100)).toBe(60)
  })

  it('finds the same ends on a finer grid with the finer step (within 0.1 s)', () => {
    const finer = ignitionWindow(fall.stateAt, fine, { from: -10, to: 12, step: 0.25 })
    expect(Math.abs(finer.early - window.early)).toBeLessThan(0.1)
    expect(Math.abs(finer.late - window.late)).toBeLessThan(0.1)
  })
})

describe('how much the early end leans on the drag model (r4 science review)', () => {
  it('closes on the propellant with 25 % of the drag kept, and on the lowest setting with 50 %', () => {
    expect(window.earlyLimit).toBe('propellant')
    const half = referenceWindowWithDrag(mission, 0.5)
    expect(half.earlyLimit).toBe('early')
    expect(half.early).toBeGreaterThan(-2)
    expect(half.early).toBeLessThan(-0.5)
    expect(half.late).toBeGreaterThan(10.8)
    expect(half.late).toBeLessThan(11.6)
    // The late end barely moves: it is full throttle that runs out there.
    expect(Math.abs(half.late - window.late)).toBeLessThan(1.2)
  })
})
