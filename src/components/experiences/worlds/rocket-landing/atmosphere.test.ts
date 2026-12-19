import { describe, expect, it } from 'vitest'

import {
  ambientPressure,
  geometricAltitude,
  geopotentialAltitude,
  LAYERS,
  standardAtmosphere,
} from './atmosphere'

/**
 * Reference values, geometric altitude. 0-80 km: U.S. Standard Atmosphere, 1976, Table I, as
 * reproduced to four significant figures in the PDAS SI table
 * (https://www.pdas.com/atmosTable1SI.html). 86 km: the standard's own top-of-model values
 * (P = 0.37338 Pa, rho = 6.958e-6 kg/m³, T_M = 186.946 K), which the upper-atmosphere part of
 * the standard starts from; PDAS rounds these about 0.05 % low.
 * Temperatures are the molecular-scale temperature T_M in K, pressure in Pa, density in kg/m³,
 * speed of sound in m/s.
 */
const TABLE: ReadonlyArray<readonly [km: number, temperature: number, pressure: number, density: number, sound: number]> = [
  [0, 288.15, 101_325, 1.225, 340.3],
  [10, 223.3, 2.65e4, 4.135e-1, 299.5],
  [20, 216.6, 5.529e3, 8.891e-2, 295.1],
  [30, 226.5, 1.197e3, 1.841e-2, 301.7],
  [50, 270.6, 7.977e1, 1.027e-3, 329.8],
  [70, 219.6, 5.22, 8.281e-5, 297.1],
  [80, 198.6, 1.052, 1.845e-5, 282.5],
  [86, 186.946, 3.7338e-1, 6.958e-6, 274.1],
]

function relative(actual: number, expected: number) {
  return Math.abs(actual - expected) / Math.abs(expected)
}

describe('U.S. Standard Atmosphere 1976', () => {
  it('reproduces the tabulated layer-base pressures and temperatures (Table 4)', () => {
    // Table 4 of the standard, as listed to six figures (e.g. on the Wikipedia page for the
    // U.S. Standard Atmosphere); six-figure rounding allows up to 5e-6 relative.
    const basePressures = [101_325, 22_632.1, 5_474.89, 868.019, 110.906, 66.9389, 3.95642]
    const baseTemperatures = [288.15, 216.65, 216.65, 228.65, 270.65, 270.65, 214.65, 186.946]
    basePressures.forEach((pressure, index) => {
      expect(relative(LAYERS[index].basePressure, pressure), `P_${index}`).toBeLessThan(5e-6)
    })
    baseTemperatures.forEach((temperature, index) => {
      expect(LAYERS[index].baseTemperature, `T_${index}`).toBeCloseTo(temperature, 3)
    })
  })

  it('matches the standard table at sample altitudes', () => {
    for (const [km, temperature, pressure, density, sound] of TABLE) {
      const state = standardAtmosphere(km * 1000)
      // Table values carry four significant figures, so allow their rounding.
      expect(relative(state.temperature, temperature), `${km} km T`).toBeLessThan(6e-4)
      expect(relative(state.pressure, pressure), `${km} km p`).toBeLessThan(6e-4)
      expect(relative(state.density, density), `${km} km rho`).toBeLessThan(6e-4)
      expect(relative(state.speedOfSound, sound), `${km} km a`).toBeLessThan(6e-4)
      expect(state.extrapolated).toBe(false)
    }
  })

  it('converts between geometric and geopotential altitude', () => {
    expect(geopotentialAltitude(86_000)).toBeCloseTo(84_852, 0)
    expect(geometricAltitude(geopotentialAltitude(55_555))).toBeCloseTo(55_555, 6)
  })

  it('is continuous across layer boundaries', () => {
    for (const layer of LAYERS.slice(1)) {
      const boundary = geometricAltitude(layer.baseHeight)
      const below = standardAtmosphere(boundary - 0.01)
      const above = standardAtmosphere(boundary + 0.01)
      expect(relative(above.pressure, below.pressure)).toBeLessThan(1e-5)
      expect(Math.abs(above.temperature - below.temperature)).toBeLessThan(1e-3)
    }
  })

  it('falls monotonically and stays finite above 86 km (marked as extrapolated)', () => {
    let previous = Infinity
    for (let altitude = 0; altitude <= 140_000; altitude += 500) {
      const pressure = ambientPressure(altitude)
      expect(pressure).toBeLessThan(previous)
      expect(Number.isFinite(pressure)).toBe(true)
      previous = pressure
    }
    const high = standardAtmosphere(100_000)
    expect(high.extrapolated).toBe(true)
    // The real 1976 table gives 3.2011e-2 Pa at 100 km; the isothermal extension is within 5 %.
    expect(relative(high.pressure, 3.2011e-2)).toBeLessThan(0.05)
  })
})
