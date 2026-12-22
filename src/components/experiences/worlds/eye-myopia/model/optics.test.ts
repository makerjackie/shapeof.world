import { describe, expect, it } from 'vitest'
import {
  NAVARRO_1985,
  blindSpotTargetDeg,
  estimateAcuity,
  estimateMunnerlynAblationUm,
  isPointInBlindSpot,
  maxAccommodationForAge,
  simulateEyeOptics,
  type OpticalInput,
} from './optics'

const baseInput: OpticalInput = {
  axialLengthMm: NAVARRO_1985.emmetropicAxialLength,
  objectDistanceM: Infinity,
  accommodationD: 0,
  ageYears: 24,
  pupilMm: 4.0,
  cylinderD: 0,
  axisDeg: 180,
  correction: 'none',
  orthokProgress: 1.0,
  lasikProgress: 1.0,
}

describe('Navarro (1985) schematic eye optical engine', () => {
  it('focuses an unaccommodated emmetropic eye onto the retina', () => {
    const res = simulateEyeOptics(baseInput)
    expect(Math.abs(res.summary.focusOffsetMm)).toBeLessThan(0.05)
    expect(Math.abs(res.summary.ocularRefractionD)).toBeLessThan(0.15)
    expect(res.summary.totalPowerD).toBeGreaterThan(59.0)
    expect(res.summary.totalPowerD).toBeLessThan(62.0)
    expect(res.summary.blurCircleMm).toBeLessThan(0.02)
  })

  it('produces ~ -2.5 to -3.0 D myopic shift per +1.0 mm axial elongation', () => {
    const res = simulateEyeOptics({
      ...baseInput,
      axialLengthMm: NAVARRO_1985.emmetropicAxialLength + 1.0,
    })
    expect(res.summary.focusOffsetMm).toBeLessThan(-0.9)
    expect(res.summary.ocularRefractionD).toBeLessThan(-2.5)
    expect(res.summary.ocularRefractionD).toBeGreaterThan(-3.0)
    expect(res.summary.blurCircleMm).toBeGreaterThan(0.18)
  })

  it('produces hyperopic shift when axial length is shortened by 1.0 mm', () => {
    const res = simulateEyeOptics({
      ...baseInput,
      axialLengthMm: NAVARRO_1985.emmetropicAxialLength - 1.0,
    })
    expect(res.summary.focusOffsetMm).toBeGreaterThan(0.9)
    expect(res.summary.ocularRefractionD).toBeGreaterThan(2.5)
    expect(res.summary.ocularRefractionD).toBeLessThan(3.5)
  })

  it('restores near focus via crystalline lens accommodation and clamps for presbyopia', () => {
    const unacc = simulateEyeOptics({ ...baseInput, objectDistanceM: 0.25, accommodationD: 0 })
    const youngAcc = simulateEyeOptics({ ...baseInput, objectDistanceM: 0.25, ageYears: 20, accommodationD: 4.0 })
    const olderAcc = simulateEyeOptics({ ...baseInput, objectDistanceM: 0.25, ageYears: 60, accommodationD: 4.0 })
    expect(Math.abs(youngAcc.summary.focusOffsetMm)).toBeLessThan(Math.abs(unacc.summary.focusOffsetMm))
    expect(olderAcc.summary.effectiveAccommodationD).toBeLessThanOrEqual(maxAccommodationForAge(60) + 1e-6)
    expect(Math.abs(olderAcc.summary.focusOffsetMm)).toBeGreaterThan(Math.abs(youngAcc.summary.focusOffsetMm))
  })

  it('corrects myopia with concave glasses, Ortho-K flattening, and LASIK reshaping', () => {
    const myopic: OpticalInput = { ...baseInput, axialLengthMm: 25.4 }
    const none = simulateEyeOptics(myopic)
    const glasses = simulateEyeOptics({ ...myopic, correction: 'glasses' })
    const orthok = simulateEyeOptics({ ...myopic, correction: 'orthok', orthokProgress: 1.0 })
    const lasik = simulateEyeOptics({ ...myopic, correction: 'lasik', lasikProgress: 1.0 })

    expect(none.summary.ocularRefractionD).toBeLessThan(-3.0)
    expect(Math.abs(glasses.summary.focusOffsetMm)).toBeLessThan(0.12)
    expect(Math.abs(orthok.summary.focusOffsetMm)).toBeLessThan(0.15)
    expect(Math.abs(lasik.summary.focusOffsetMm)).toBeLessThan(0.10)
    expect(lasik.summary.corneaAntEffectiveR).toBeGreaterThan(NAVARRO_1985.corneaAntR)
    expect(estimateMunnerlynAblationUm(none.summary.ocularRefractionD, 6.5)).toBeGreaterThan(40)
  })

  it('splits astigmatic eye into two separate meridian focal lines', () => {
    const res = simulateEyeOptics({ ...baseInput, cylinderD: -2.5, axisDeg: 180 })
    const sep = Math.abs(res.summary.focusMeridianXZMm - res.summary.focusMeridianYZMm)
    expect(sep).toBeGreaterThan(0.5)
    expect(res.summary.residualAstigD).toBeGreaterThan(1.8)
  })

  it('shows longitudinal chromatic aberration with blue focusing anterior to red', () => {
    const res = simulateEyeOptics(baseInput)
    expect(res.summary.chromaticShiftMm).toBeGreaterThan(0.2)
    expect(res.summary.chromaticShiftD).toBeGreaterThan(0.7)
    expect(res.summary.chromaticShiftD).toBeLessThan(2.0)
  })

  it('estimates physiological blind spot at ~15 deg temporal and acuity trend', () => {
    const od = blindSpotTargetDeg('OD')
    expect(od.xDeg).toBeCloseTo(15.0, 1)
    expect(isPointInBlindSpot('OD', 15.0, -1.5)).toBe(true)
    expect(isPointInBlindSpot('OD', -15.0, -1.5)).toBe(false)
    expect(isPointInBlindSpot('OS', -15.0, -1.5)).toBe(true)
    expect(estimateAcuity(0).decimal).toBeGreaterThan(estimateAcuity(-3.0).decimal)
  })
})
