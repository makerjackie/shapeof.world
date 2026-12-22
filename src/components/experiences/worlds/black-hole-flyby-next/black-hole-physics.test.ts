import { describe, expect, it } from 'vitest'

import {
  beamingIntensityFactor,
  BLACK_HOLES,
  blackbodyRgb,
  circularOrbitBeta,
  classifyTidalG,
  combinedTimeDilation,
  diskTemperatureAtRadiusK,
  getBlackHoleById,
  HUMAN_HEIGHT_M,
  journeyProgressFromRadius,
  journeyRadiusFromProgress,
  kerrEquatorialShadowEdgesM,
  kerrHorizonRatioM,
  kerrIscoRatioM,
  kerrPhotonOrbitRatioM,
  massKgFromSolar,
  novikovThorneFluxNormalized,
  relativisticDopplerFactor,
  schwarzschildPhotonSphereRatioM,
  schwarzschildRadiusM,
  SOLAR_MASS_KG,
  staticTimeDilation,
  tidalAtHorizonGForce,
} from './black-hole-physics'

describe('black-hole-physics', () => {
  it('computes Schwarzschild radius accurately for 1 M_sun and catalog bodies', () => {
    const rsSunKm = schwarzschildRadiusM(SOLAR_MASS_KG) / 1000
    expect(rsSunKm).toBeCloseTo(2.953, 2)

    const cyg = getBlackHoleById('cyg-x1')
    const sgr = getBlackHoleById('sgr-a')
    const m87 = getBlackHoleById('m87')
    const ton = getBlackHoleById('ton-618')

    expect(BLACK_HOLES).toHaveLength(4)
    expect(schwarzschildRadiusM(massKgFromSolar(cyg.massSolar)) / 1000).toBeCloseTo(62.6, 0)
    expect(schwarzschildRadiusM(massKgFromSolar(sgr.massSolar)) / 1e9).toBeCloseTo(12.69, 1)
    expect(schwarzschildRadiusM(massKgFromSolar(m87.massSolar)) / 1e12).toBeCloseTo(19.2, 0)
    expect(schwarzschildRadiusM(massKgFromSolar(ton.massSolar)) / 1e12).toBeCloseTo(120.2, 0)
  })

  it('computes Kerr outer event horizon r_+ = M(1 + sqrt(1 - a_*^2))', () => {
    expect(kerrHorizonRatioM(0)).toBeCloseTo(2, 6)
    expect(kerrHorizonRatioM(0.9)).toBeCloseTo(1 + Math.sqrt(0.19), 6)
    expect(kerrHorizonRatioM(0.998)).toBeCloseTo(1 + Math.sqrt(1 - 0.998 * 0.998), 6)
    expect(kerrHorizonRatioM(0.998)).toBeLessThan(kerrHorizonRatioM(0.5))
    expect(kerrHorizonRatioM(0.5)).toBeLessThan(kerrHorizonRatioM(0))
  })

  it('matches exact Bardeen-Press-Teukolsky ISCO radii', () => {
    expect(kerrIscoRatioM(0, true)).toBeCloseTo(6, 5)
    expect(kerrIscoRatioM(0, false)).toBeCloseTo(6, 5)
    expect(kerrIscoRatioM(0.9, true)).toBeCloseTo(2.3209, 3)
    expect(kerrIscoRatioM(0.998, true)).toBeCloseTo(1.237, 2)
    expect(kerrIscoRatioM(0.998, false)).toBeCloseTo(8.994, 2)
  })

  it('matches Schwarzschild photon sphere and Kerr equatorial photon orbits', () => {
    expect(schwarzschildPhotonSphereRatioM()).toBe(3)
    expect(kerrPhotonOrbitRatioM(0, true)).toBeCloseTo(3, 5)
    expect(kerrPhotonOrbitRatioM(0, false)).toBeCloseTo(3, 5)
    expect(kerrPhotonOrbitRatioM(0.998, true)).toBeLessThan(1.2)
    expect(kerrPhotonOrbitRatioM(0.998, false)).toBeGreaterThan(3.9)
  })

  it('shifts equatorial shadow into an asymmetric D-shape with Kerr spin', () => {
    const s0 = kerrEquatorialShadowEdgesM(0)
    expect(s0.progradeM).toBeCloseTo(-3 * Math.sqrt(3), 4)
    expect(s0.retrogradeM).toBeCloseTo(3 * Math.sqrt(3), 4)
    expect(s0.centerShiftM).toBeCloseTo(0, 5)
    expect(s0.asymmetry).toBeCloseTo(0, 5)

    const s99 = kerrEquatorialShadowEdgesM(0.99)
    expect(s99.progradeM).toBeGreaterThan(-2.6)
    expect(s99.retrogradeM).toBeGreaterThan(6.8)
    expect(s99.centerShiftM).toBeGreaterThan(1.8)
    expect(s99.asymmetry).toBeGreaterThan(0.4)
  })

  it('drives gravitational and combined time dilation to 0 as r approaches r_s', () => {
    expect(staticTimeDilation(1)).toBe(0)
    expect(staticTimeDilation(1.01)).toBeLessThan(0.1)
    expect(staticTimeDilation(1.5)).toBeCloseTo(Math.sqrt(1 / 3), 5)
    expect(staticTimeDilation(1000)).toBeGreaterThan(0.999)

    const orb = combinedTimeDilation(3, circularOrbitBeta(3))
    expect(orb).toBeLessThan(staticTimeDilation(3))
    expect(orb).toBeGreaterThan(0)
  })

  it('produces strong blue/red relativistic Doppler asymmetry and g^4 beaming', () => {
    const beta = 0.5
    const gApproach = relativisticDopplerFactor(beta, 1, 0.9)
    const gRecede = relativisticDopplerFactor(beta, -1, 0.9)
    expect(gApproach).toBeGreaterThan(1.4)
    expect(gRecede).toBeLessThan(0.6)
    expect(beamingIntensityFactor(gApproach)).toBeGreaterThan(beamingIntensityFactor(gRecede) * 30)
  })

  it('enforces exact 1/M^2 tidal force scaling at Schwarzschild horizon', () => {
    const mCyg = massKgFromSolar(getBlackHoleById('cyg-x1').massSolar)
    const mTon = massKgFromSolar(getBlackHoleById('ton-618').massSolar)

    const tCyg = tidalAtHorizonGForce(mCyg, 0, HUMAN_HEIGHT_M)
    const tTon = tidalAtHorizonGForce(mTon, 0, HUMAN_HEIGHT_M)

    const ratio = tCyg / tTon
    const expectedRatio = (mTon / mCyg) * (mTon / mCyg)
    expect(ratio / expectedRatio).toBeCloseTo(1, 5)

    // Cyg X-1 spaghettifies; TON 618 is whisper-calm at horizon crossing.
    expect(tCyg).toBeGreaterThan(1e6)
    expect(classifyTidalG(tCyg).level).toBe('spaghettify')
    expect(tTon).toBeLessThan(1e-4)
    expect(classifyTidalG(tTon).level).toBe('gentle')
  })

  it('models zero-torque Novikov-Thorne disk temperature vanishing at ISCO', () => {
    const rIsco = kerrIscoRatioM(0, true)
    expect(novikovThorneFluxNormalized(rIsco, rIsco)).toBe(0)
    expect(novikovThorneFluxNormalized(rIsco - 0.5, rIsco)).toBe(0)
    expect(novikovThorneFluxNormalized(rIsco * (7 / 6) * (7 / 6), rIsco)).toBeCloseTo(1, 4)
    expect(diskTemperatureAtRadiusK(rIsco + 0.01, 0, 5000)).toBeGreaterThan(0)
    expect(diskTemperatureAtRadiusK(40, 0, 5000)).toBeLessThan(diskTemperatureAtRadiusK(8.2, 0, 5000))
  })

  it('round-trips journey progress and bounds blackbody colors', () => {
    for (const p of [0, 0.25, 0.5, 0.82, 1]) {
      const r = journeyRadiusFromProgress(p)
      expect(journeyProgressFromRadius(r)).toBeCloseTo(p, 5)
    }
    expect(journeyRadiusFromProgress(0)).toBeCloseTo(30, 5)
    expect(journeyRadiusFromProgress(1)).toBeCloseTo(1.01, 5)

    const warm = blackbodyRgb(2500)
    const hot = blackbodyRgb(14000)
    expect(warm[0]).toBeGreaterThan(warm[2])
    expect(hot[2]).toBeGreaterThanOrEqual(hot[0])
  })
})
