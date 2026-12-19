/**
 * The deep levels are drawn from physics; these tests check the physics, not the pictures.
 */
import { describe, expect, it } from 'vitest'
import { c12Nucleons, chargeRadiusFm } from './c12'
import { carbonDensity, electronsWithin, F0, orbitals, slabColumn, VDW_BOHR } from './carbon-density'

describe('carbon electron density (RHF, Slater-type basis)', () => {
  it('holds six electrons', () => {
    expect(electronsWithin(40)).toBeCloseTo(6, 3)
  })

  it('each orbital is normalised', () => {
    for (const k of ['s1', 's2', 'p2'] as const) {
      let sum = 0
      const n = 20000
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        const r = 40 * t * t
        const v = orbitals(r)[k]
        sum += v * v * r * r * 80 * t
      }
      expect(sum / n, k).toBeCloseTo(1, 3)
    }
  })

  it('has two shells: the radial density r²ρ peaks twice (1s near 0.17 a0, n=2 near 1.2 a0)', () => {
    const peaks: number[] = []
    let prev = 0
    let rising = true
    for (let i = 1; i < 4000; i++) {
      const r = i * 0.001
      const v = r * r * carbonDensity(r)
      if (rising && v < prev) peaks.push(r - 0.001)
      rising = v >= prev
      prev = v
    }
    expect(peaks.length).toBe(2)
    expect(peaks[0]).toBeGreaterThan(0.12)
    expect(peaks[0]).toBeLessThan(0.22)
    expect(peaks[1]).toBeGreaterThan(0.9)
    expect(peaks[1]).toBeLessThan(1.6)
  })

  it('the full column through the atom holds what the slab integral says', () => {
    // Integrating the full column over the disc must give all 6 electrons.
    let sum = 0
    const n = 600
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const b = 20 * t * t
      sum += 2 * Math.PI * b * slabColumn(b, 30) * 40 * t
    }
    expect(sum / n).toBeCloseTo(6, 1)
  })

  it('opacity is one half at the van der Waals radius by construction', () => {
    expect(1 - Math.exp(-slabColumn(VDW_BOHR, 40, 800) / F0)).toBeCloseTo(0.5, 6)
  })
})

describe('carbon-12 nucleus', () => {
  it('has 6 protons and 6 neutrons and the measured charge radius 2.4702 fm', () => {
    const ns = c12Nucleons()
    expect(ns.filter((n) => n.proton).length).toBe(6)
    expect(ns.filter((n) => !n.proton).length).toBe(6)
    expect(chargeRadiusFm(ns)).toBeCloseTo(2.4702, 3)
    const rMax = Math.max(...ns.map((n) => Math.hypot(...n.p)))
    expect(rMax).toBeLessThan(3.5)
  })
})
