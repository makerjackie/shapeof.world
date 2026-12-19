// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { KEV, MEV } from './constants.ts'
import {
  ALPHA,
  DEUTERON,
  ELECTRON,
  PROTON,
  TRITON,
  electronvoltsFromKelvin,
  energyFromSpeed,
  kelvinFromElectronvolts,
  lorentzFactorFromEnergy,
  restEnergy,
  speedFromEnergy,
} from './species.ts'

const relative = (a: number, b: number) => Math.abs(a / b - 1)

describe('species', () => {
  it('uses CODATA masses: ratios to the proton mass agree with the published ratios to 1e-9', () => {
    // CODATA 2022 mass ratios (NIST): m_e/m_p, m_d/m_p, m_t/m_p, m_alpha/m_p.
    expect(relative(PROTON.mass / ELECTRON.mass, 1836.152673426)).toBeLessThan(1e-9)
    expect(relative(DEUTERON.mass / PROTON.mass, 1.9990075012699)).toBeLessThan(1e-9)
    expect(relative(TRITON.mass / PROTON.mass, 2.99371703403)).toBeLessThan(1e-9)
    expect(relative(ALPHA.mass / PROTON.mass, 3.97259969025)).toBeLessThan(1e-9)
  })

  it('has the right charges', () => {
    expect(ELECTRON.chargeNumber).toBe(-1)
    expect(ALPHA.chargeNumber).toBe(2)
    expect(ALPHA.charge).toBeCloseTo(2 * 1.602176634e-19, 30)
  })

  it('converts energy and speed both ways (round trip 1e-14, relativistic and not)', () => {
    for (const species of [ELECTRON, PROTON, DEUTERON, TRITON, ALPHA]) {
      for (const energy of [1 * KEV, 10 * KEV, 3.5 * MEV]) {
        expect(relative(energyFromSpeed(species, speedFromEnergy(species, energy)), energy)).toBeLessThan(1e-14)
        expect(relative(energyFromSpeed(species, speedFromEnergy(species, energy, true), true), energy)).toBeLessThan(1e-9)
      }
    }
  })

  it('gives the C0 speeds: 3.5 MeV alpha 1.2992e7 m/s, 10 keV deuteron 9.79e5 m/s', () => {
    expect(relative(speedFromEnergy(ALPHA, 3.5 * MEV), 1.2992e7)).toBeLessThan(1e-4)
    expect(relative(speedFromEnergy(DEUTERON, 10 * KEV), 9.788e5)).toBeLessThan(1e-3)
    // The 3.5 MeV alpha is barely relativistic: gamma - 1 = 9.4e-4, speed 0.07 % lower.
    expect(lorentzFactorFromEnergy(ALPHA, 3.5 * MEV) - 1).toBeCloseTo(3.5 / 3727.379, 7)
    expect(relative(speedFromEnergy(ALPHA, 3.5 * MEV, true), speedFromEnergy(ALPHA, 3.5 * MEV))).toBeLessThan(1e-3)
    // 10 keV electrons are not: gamma = 1.0196 (C0 note: about 0.2 c).
    expect(lorentzFactorFromEnergy(ELECTRON, 10 * KEV)).toBeCloseTo(1.01957, 4)
    expect(restEnergy(PROTON) / MEV).toBeCloseTo(938.27209, 4)
  })

  it('converts temperature: 1 eV = 11,604.518 K, so 100 million K is 8.62 keV', () => {
    // CODATA 2022 electron volt-kelvin relationship: 1.160451812e4 K.
    expect(relative(kelvinFromElectronvolts(1), 1.160451812e4)).toBeLessThan(1e-9)
    expect(electronvoltsFromKelvin(1e8) / 1e3).toBeCloseTo(8.617, 3)
    // ITER's 150 million degrees is about 12.9 keV.
    expect(electronvoltsFromKelvin(1.5e8 + 273.15) / 1e3).toBeCloseTo(12.926, 3)
  })
})
