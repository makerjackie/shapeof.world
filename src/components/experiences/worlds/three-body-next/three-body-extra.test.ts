import { describe, expect, it } from 'vitest'

import {
  ALPHA_CEN_PARAMS,
  SOLAR_CONSTANT,
  advanceAdaptive,
  classifyThermalBand,
  createDualSim,
  createPlanetSkySim,
  equilibriumTempK,
  getChaosPreset,
  hierarchicalPerturbationRatio,
  keplerPeriodYears,
  relativeEnergyError,
  sampleAlphaCentauri,
  stepDualSim,
  stepPlanetSkySim,
} from './three-body-extra'
import { figureEightStars, mechanicalEnergy } from './three-body-model'

describe('three-body-extra physics', () => {
  it('conserves Figure-8 energy to better than 1e-5 with adaptive RK4(5)', () => {
    const start = figureEightStars()
    const e0 = mechanicalEnergy(start)
    const stats = { accepted: 0, rejected: 0, h: 0.01 }
    const end = advanceAdaptive(start, 6.32591398, 1e-9, stats, {
      tol: 1e-10,
      minH: 1e-7,
      maxH: 0.05,
    })
    expect(relativeEnergyError(e0, end)).toBeLessThan(1e-5)
    expect(stats.accepted).toBeGreaterThan(20)
  })

  it('amplifies a 1e-9 perturbation on an unstable orbit', () => {
    const sim = createDualSim('chaotic-drop', 1e-9)
    const startLog = sim.log10Sep
    expect(startLog).toBeCloseTo(-9, 1)
    for (let i = 0; i < 160; i += 1) {
      stepDualSim(sim, 0.2)
    }
    expect(sim.log10Sep).toBeGreaterThan(startLog + 3)
    expect(sim.history.length).toBeGreaterThan(20)
    expect(sim.relErrA).toBeLessThan(1e-4)
  })

  it('amplifies a 1e-9 perturbation on Butterfly I far more than Figure-8', () => {
    const butterfly = createDualSim('butterfly-i', 1e-9)
    const fig8 = createDualSim('figure-8', 1e-9)
    for (let i = 0; i < 100; i += 1) {
      stepDualSim(butterfly, 0.25)
      stepDualSim(fig8, 0.25)
    }
    expect(butterfly.maxLog10Sep).toBeGreaterThan(fig8.maxLog10Sep)
    expect(getChaosPreset('figure-8').periodRef).toBeCloseTo(6.3259, 3)
  })

  it('scales radiative equilibrium temperature with inverse-square irradiance', () => {
    const tEarthNoGh = equilibriumTempK(SOLAR_CONSTANT, 0.30, 1.0)
    expect(tEarthNoGh).toBeGreaterThan(250)
    expect(tEarthNoGh).toBeLessThan(260)

    const tNear = equilibriumTempK(SOLAR_CONSTANT * 4, 0.30, 1.0)
    expect(tNear / tEarthNoGh).toBeCloseTo(Math.SQRT2, 3)
    expect(equilibriumTempK(0)).toBeGreaterThanOrEqual(42)

    expect(classifyThermalBand(200)).toBe('deep-freeze')
    expect(classifyThermalBand(285)).toBe('temperate')
    expect(classifyThermalBand(350)).toBe('high-heat')
    expect(classifyThermalBand(450)).toBe('extreme-heat')
  })

  it('advances planet-sky simulation with bounded temperatures and finite sun directions', () => {
    const sky = createPlanetSkySim('three-sun-dance')
    for (let i = 0; i < 60; i += 1) {
      stepPlanetSkySim(sky, 0.15)
    }
    expect(sky.tempK).toBeGreaterThanOrEqual(42)
    expect(sky.tempK).toBeLessThan(1200)
    expect(sky.suns.every((s) => Number.isFinite(s.fluxWm2) && s.fluxWm2 > 0)).toBe(true)
    expect(sky.tempHistory.length).toBeGreaterThan(10)
  })

  it('matches Alpha Centauri inner Keplerian period (~79.9 yr) and hierarchical stability ratio', () => {
    const p = keplerPeriodYears(ALPHA_CEN_PARAMS.aInnerAu, ALPHA_CEN_PARAMS.mA + ALPHA_CEN_PARAMS.mB)
    expect(p).toBeCloseTo(79.9, 1)

    const ratio = hierarchicalPerturbationRatio(ALPHA_CEN_PARAMS.aInnerAu, ALPHA_CEN_PARAMS.aOuterAu)
    expect(ratio).toBeLessThan(1e-7)

    const s0 = sampleAlphaCentauri(0)
    const sHalf = sampleAlphaCentauri(ALPHA_CEN_PARAMS.pInnerYr / 2)
    expect(s0.sepAB).toBeCloseTo(ALPHA_CEN_PARAMS.aInnerAu * (1 - ALPHA_CEN_PARAMS.eInner), 1)
    expect(sHalf.sepAB).toBeCloseTo(ALPHA_CEN_PARAMS.aInnerAu * (1 + ALPHA_CEN_PARAMS.eInner), 1)
    expect(s0.distProximaAu).toBeGreaterThan(4000)
  })
})
