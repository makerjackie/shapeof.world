import { describe, expect, it } from 'vitest'

import {
  abeamAberrationAngleRad,
  beamingIntensity,
  blackbodyToRgb,
  computeGpsRelativity,
  computeMuonSurvival,
  computeTwinParadox,
  createProceduralStarCatalog,
  dopplerFactorFromObservedCos,
  dopplerFactorFromRestCos,
  inverseAberrationCos,
  lorentzFactor,
  MUON_DEFAULT_ALTITUDE_KM,
  MUON_DEFAULT_BETA,
  relativisticAberrationCos,
  shiftedTemperature,
  terrellRetardedPosition,
  terrellRotationAngleRad,
} from './relativity-physics'

describe('special relativity kinematics & optics', () => {
  it('computes exact Lorentz factor γ across velocities', () => {
    expect(lorentzFactor(0)).toBeCloseTo(1, 10)
    expect(lorentzFactor(0.6)).toBeCloseTo(1.25, 10)
    expect(lorentzFactor(0.8)).toBeCloseTo(5 / 3, 10)
    expect(lorentzFactor(0.85)).toBeCloseTo(1.898316, 5)
    expect(lorentzFactor(0.994)).toBeCloseTo(9.1424, 3)
  })

  it('collapses 90° abeam stars tightly forward at 0.9c (relativistic aberration)', () => {
    const beta = 0.9
    const cosPrime = relativisticAberrationCos(0, beta)
    expect(cosPrime).toBeCloseTo(0.9, 10)
    const angleDeg = (abeamAberrationAngleRad(beta) * 180) / Math.PI
    expect(angleDeg).toBeCloseTo(25.8419, 3)

    for (const cosRest of [-0.95, -0.5, 0, 0.4, 0.98]) {
      const obs = relativisticAberrationCos(cosRest, beta)
      expect(inverseAberrationCos(obs, beta)).toBeCloseTo(cosRest, 10)
    }
  })

  it('maintains exact Doppler identity, forward blueshift, and aft redshift', () => {
    const beta = 0.85
    const dAhead = dopplerFactorFromRestCos(1, beta)
    const dBehind = dopplerFactorFromRestCos(-1, beta)

    expect(dAhead).toBeCloseTo(Math.sqrt((1 + beta) / (1 - beta)), 10)
    expect(dBehind).toBeCloseTo(Math.sqrt((1 - beta) / (1 + beta)), 10)
    expect(dAhead).toBeGreaterThan(1)
    expect(dBehind).toBeLessThan(1)
    expect(dAhead * dBehind).toBeCloseTo(1, 10)

    for (const cosRest of [-0.9, -0.3, 0, 0.5, 0.95]) {
      const cosObs = relativisticAberrationCos(cosRest, beta)
      expect(dopplerFactorFromObservedCos(cosObs, beta)).toBeCloseTo(
        dopplerFactorFromRestCos(cosRest, beta),
        10,
      )
    }

    expect(beamingIntensity(dAhead)).toBeCloseTo(dAhead ** 3, 8)
    expect(shiftedTemperature(5800, dAhead)).toBeCloseTo(5800 * dAhead, 8)
  })

  it('maps blueshifted & redshifted blackbody temperatures to visible RGB', () => {
    const red = blackbodyToRgb(1800, true, 0)
    const white = blackbodyToRgb(6000, true, 0)
    const blue = blackbodyToRgb(25000, true, 0)
    expect(red.r).toBeGreaterThan(red.b)
    expect(blue.b).toBeGreaterThan(blue.r)
    expect(Math.abs(white.r - white.b)).toBeLessThan(0.25)
  })

  it('computes exact Terrell-Penrose retarded-time light cone and reveals cube rear face', () => {
    const beta = 0.85
    const rearInner = terrellRetardedPosition({ x: 3, y: 0, z: -1 }, beta)
    const rearOuter = terrellRetardedPosition({ x: 5, y: 0, z: -1 }, beta)

    const rApparent = Math.hypot(
      rearOuter.apparentPos.x,
      rearOuter.apparentPos.y,
      rearOuter.apparentPos.z,
    )
    expect(rApparent).toBeCloseTo(Math.abs(rearOuter.ctRetObserver), 10)

    expect(rearOuter.apparentPos.z).toBeGreaterThan(rearInner.apparentPos.z)
    const rearTiltRad = Math.atan2(
      rearOuter.apparentPos.z - rearInner.apparentPos.z,
      rearOuter.apparentPos.x - rearInner.apparentPos.x,
    )
    expect(rearTiltRad).toBeGreaterThan(0.6)
    expect((terrellRotationAngleRad(beta) * 180) / Math.PI).toBeCloseTo(58.21, 1)
  })

  it('generates a deterministic procedural Harvard O–M star catalog', () => {
    const stars = createProceduralStarCatalog(2000, 42)
    expect(stars).toHaveLength(2000)
    const oOrB = stars.filter((s) => s.temperatureK > 10500).length
    const kOrM = stars.filter((s) => s.temperatureK < 5200).length
    expect(oOrB).toBeGreaterThan(100)
    expect(kOrM).toBeGreaterThan(600)
    for (let i = 0; i < 20; i++) {
      const s = stars[i]
      expect(Math.hypot(s.dx, s.dy, s.dz)).toBeCloseTo(1, 6)
    }
  })
})

describe('twin paradox, GPS relativity & cosmic-ray muons', () => {
  it('computes exact Twin Paradox age gap and turnaround simultaneity jump', () => {
    const proxima = computeTwinParadox(4.24, 0.8)
    expect(proxima.earthTotalYears).toBeCloseTo(10.6, 8)
    expect(proxima.shipTotalYears).toBeCloseTo(6.36, 8)
    expect(proxima.ageGapYears).toBeCloseTo(4.24, 8)
    expect(proxima.earthSimultaneousAfterTurn - proxima.earthSimultaneousBeforeTurn).toBeCloseTo(
      proxima.simultaneityJumpYears,
      8,
    )
    expect(proxima.simultaneityJumpYears).toBeGreaterThan(0)

    const galactic = computeTwinParadox(26670, 0.995)
    expect(galactic.earthTotalYears).toBeGreaterThan(53000)
    expect(galactic.shipTotalYears).toBeLessThan(5500)
  })

  it('reproduces GPS daily relativistic clock drift (+38.7 ± 0.4 μs/day)', () => {
    const gps = computeGpsRelativity()
    expect(Math.abs(gps.srDriftUsPerDay - -7.2)).toBeLessThan(0.2)
    expect(Math.abs(gps.grDriftUsPerDay - 45.9)).toBeLessThan(0.2)
    expect(Math.abs(gps.netDriftUsPerDay - 38.7)).toBeLessThan(0.4)
    expect(Math.abs(gps.positionErrorKmPerDay - 11.6)).toBeLessThan(0.15)
  })

  it('agrees across Earth & muon frames and explains atmospheric muon survival', () => {
    const muon994 = computeMuonSurvival(MUON_DEFAULT_BETA, MUON_DEFAULT_ALTITUDE_KM)
    expect(muon994.contractedAltitudeKm).toBeCloseTo(1.64, 1)
    expect(muon994.survivalNewtonian).toBeLessThan(1e-9)
    expect(muon994.survivalRelativistic).toBeCloseTo(0.0816, 2)
    expect(muon994.enhancementRatio).toBeGreaterThan(1e8)

    const muonFrameP = Math.exp(-muon994.muonTravelTimeUs / muon994.restLifetimeUs)
    expect(muonFrameP).toBeCloseTo(muon994.survivalRelativistic, 12)

    const muon999 = computeMuonSurvival(0.999, 15)
    expect(muon999.survivalRelativistic).toBeGreaterThan(0.3)
    expect(muon999.survivalNewtonian).toBeLessThan(1e-9)
  })
})
