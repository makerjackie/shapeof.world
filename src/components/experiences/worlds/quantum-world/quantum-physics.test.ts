import { describe, expect, it } from 'vitest'
import {
  QuantumTDSESolver,
  barrierTransmission,
  freeGaussianSigma,
  hydrogenRadialProbability,
  hydrogenOrbitalPsi,
  infiniteWellEnergy,
  infiniteWellEnergy1D,
} from './quantum-physics'

describe('QuantumTDSESolver & analytical references', () => {
  it('conserves probability norm under closed square-well evolution', () => {
    const solver = new QuantumTDSESolver({ nx: 80, ny: 80, dx: 0.35 })
    solver.reset({ preset: 'well' })
    const norm0 = solver.computeNorm()
    solver.step(180)
    const norm1 = solver.computeNorm()

    expect(norm0).toBeCloseTo(1, 3)
    expect(Math.abs(norm1 - norm0)).toBeLessThan(0.01)
  })

  it('matches exact free Gaussian wavepacket spreading σ(t)', () => {
    const solver = new QuantumTDSESolver({ nx: 96, ny: 96, dx: 0.3 })
    const sigma0 = 1.6
    solver.initFreeGaussian(sigma0, 0, 0)
    const w0 = solver.computeWidthX()
    expect(w0).toBeCloseTo(sigma0, 1)

    solver.step(200)
    const wAnalytical = freeGaussianSigma(solver.time, sigma0)
    const wNumerical = solver.computeWidthX()

    expect(Math.abs(wNumerical - wAnalytical) / wAnalytical).toBeLessThan(0.04)
  })

  it('computes exact rectangular barrier transmission across all three regimes', () => {
    const E = 6.48
    expect(barrierTransmission(E, 0, 1.0)).toBe(1)
    const tLow = barrierTransmission(E, 1.05 * E, 1.0)
    const tMid = barrierTransmission(E, 1.25 * E, 1.0)
    const tHigh = barrierTransmission(E, 1.8 * E, 1.0)
    expect(tLow).toBeGreaterThan(tMid)
    expect(tMid).toBeGreaterThan(tHigh)
    expect(tMid).toBeGreaterThan(0)
    expect(tMid).toBeLessThan(1)
    const tCrit = barrierTransmission(E, E, 1.0)
    expect(tCrit).toBeCloseTo(1 / (1 + 0.5 * E), 6)
    const tOver = barrierTransmission(E, 0.5 * E, 1.0)
    expect(tOver).toBeGreaterThan(tCrit)
    expect(tOver).toBeLessThanOrEqual(1)
  })

  it('produces real tunneling transmission matching barrier height trend in 2D TDSE', () => {
    const runWithRatio = (ratio: number) => {
      const solver = new QuantumTDSESolver({ nx: 120, ny: 64, dx: 0.28 })
      solver.reset({ preset: 'tunneling', barrierRatio: ratio, barrierWidth: 0.9 })
      for (let i = 0; i < 160; i++) solver.step(2)
      return solver.computeMetrics()
    }

    const low = runWithRatio(0.75)
    const high = runWithRatio(1.45)
    expect(low.transmittedProb).toBeGreaterThan(high.transmittedProb)
    expect(high.transmittedProb).toBeGreaterThan(0.003)
    expect(high.reflectedProb).toBeGreaterThan(0.5)
  })

  it('returns exact infinite square well eigenvalues', () => {
    const L = Math.PI
    expect(infiniteWellEnergy1D(1, L)).toBeCloseTo(0.5, 10)
    expect(infiniteWellEnergy1D(2, L)).toBeCloseTo(2.0, 10)
    expect(infiniteWellEnergy(1, 2, L, L)).toBeCloseTo(2.5, 10)
  })

  it('peaks Hydrogen 1s radial probability exactly at Bohr radius r = a₀', () => {
    const pAt05 = hydrogenRadialProbability(1, 0, 0.5)
    const pAt10 = hydrogenRadialProbability(1, 0, 1.0)
    const pAt15 = hydrogenRadialProbability(1, 0, 1.5)
    const pAt20 = hydrogenRadialProbability(1, 0, 2.0)

    expect(pAt10).toBeGreaterThan(pAt05)
    expect(pAt10).toBeGreaterThan(pAt15)
    expect(pAt15).toBeGreaterThan(pAt20)
    expect(pAt10).toBeCloseTo(4 * Math.exp(-2), 8)
  })

  it('shows radial node for Hydrogen 2s at r = 2 a₀ and antisymmetry for 2p₀', () => {
    expect(hydrogenRadialProbability(2, 0, 2.0)).toBeCloseTo(0, 10)
    const [pos] = hydrogenOrbitalPsi(2, 1, 0, 0, 0, 2.5)
    const [neg] = hydrogenOrbitalPsi(2, 1, 0, 0, 0, -2.5)
    expect(pos).toBeGreaterThan(0)
    expect(neg).toBeCloseTo(-pos, 10)
  })
})
