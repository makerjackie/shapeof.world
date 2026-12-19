// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { createState, pushParticle, staggerVelocity } from './boris.ts'
import { ParticleBatch, pushBatch } from './batch.ts'
import { KEV, MEV } from './constants.ts'
import {
  bananaWidthEstimate,
  bounceTimeEstimate,
  bounceTimeThinOrbit,
  isTrapped,
  lossConeFraction,
  lossConeHalfAngle,
  magneticMoment,
  measureSafetyFactor,
  runTorusOrbit,
  toroidalDriftVelocity,
  trappedPitchBoundary,
} from './confinement.ts'
import { fieldLineSafetyFactor, mirrorField, type TokamakParams, type TorusParams } from './fields.ts'
import { seededRandom } from './math.ts'
import { ALPHA, DEUTERON, ELECTRON, PROTON, speedFromEnergy } from './species.ts'
import { gyroPeriod, gyroRadius } from './textbook.ts'

const relative = (a: number, b: number) => Math.abs(a / b - 1)

/** ITER-like analytic field (C0 section 7): R0 6.2 m, a 2.0 m, B0 5.3 T, q from 1 to 3. */
const ITER_LIKE: TokamakParams = { R0: 6.2, a: 2.0, B0: 5.3, q0: 1, qa: 3 }
/** Teaching torus for the electron-versus-ion drift scene (示意 size, see scenes.ts). */
const TEACHING_TORUS: TorusParams = { R0: 1, a: 0.3, B0: 0.1 }
const MIRROR = { B0: 0.1, mirrorRatio: 4, halfLength: 1 }

describe('magnetic mirror', () => {
  it('has a 30 degree loss cone holding 13.4 % of an isotropic population at mirror ratio 4', () => {
    expect((lossConeHalfAngle(4) * 180) / Math.PI).toBeCloseTo(30, 10)
    expect(lossConeFraction(4)).toBeCloseTo(0.134, 3)
  })

  const launch = (pitchDeg: number, duration: number) => {
    const field = mirrorField(MIRROR)
    const qm = PROTON.charge / PROTON.mass
    const v = speedFromEnergy(PROTON, 1 * KEV)
    const angle = (pitchDeg * Math.PI) / 180
    const dt = gyroPeriod(PROTON, MIRROR.B0 * MIRROR.mirrorRatio) / 40
    const state = createState(0, 0, 0, v * Math.sin(angle), 0, v * Math.cos(angle))
    staggerVelocity(state, qm, dt, field, 0)
    const out = new Float64Array(6)
    let muMin = Infinity
    let muMax = -Infinity
    let zMax = 0
    const steps = Math.ceil(duration / dt)
    for (let i = 0; i < steps; i++) {
      field(state[0], state[1], state[2], 0, out)
      const B = Math.hypot(out[3], out[4], out[5])
      const vPar = (state[3] * out[3] + state[4] * out[4] + state[5] * out[5]) / B
      const v2 = state[3] ** 2 + state[4] ** 2 + state[5] ** 2
      const mu = magneticMoment(PROTON, Math.sqrt(Math.max(0, v2 - vPar * vPar)), B)
      muMin = Math.min(muMin, mu)
      muMax = Math.max(muMax, mu)
      pushParticle(state, qm, dt, field, 0)
      zMax = Math.max(zMax, Math.abs(state[2]))
      if (Math.abs(state[2]) > MIRROR.halfLength) return { escaped: true, zMax, muSpread: muMax / muMin - 1 }
    }
    return { escaped: false, zMax, muSpread: muMax / muMin - 1 }
  }

  it('reflects a proton at 40 degrees (outside the cone) for 100 us; mu varies by under 10 % (rho / L = 0.03)', () => {
    const run = launch(40, 100e-6)
    expect(run.escaped).toBe(false)
    // Mirror point where B = B0 / sin^2(40 deg) = 2.42 B0, i.e. z = L sqrt((2.42 - 1) / 3) = 0.69 m.
    expect(run.zMax).toBeGreaterThan(0.6)
    expect(run.zMax).toBeLessThan(0.78)
    expect(run.muSpread).toBeLessThan(0.1)
  })

  it('lets a proton at 20 degrees (inside the cone) escape', () => {
    expect(launch(20, 100e-6).escaped).toBe(true)
  })

  it('loses 13.4 % +- 3 sigma of 4000 isotropic 1 keV protons (batch pusher)', () => {
    const N = 4000
    const batch = new ParticleBatch(N)
    const random = seededRandom(2026)
    const v = speedFromEnergy(PROTON, 1 * KEV)
    const qm = PROTON.charge / PROTON.mass
    for (let i = 0; i < N; i++) {
      const cosTheta = 2 * random() - 1
      const phi = 2 * Math.PI * random()
      const sinTheta = Math.sqrt(1 - cosTheta * cosTheta)
      batch.add(0, 0, 0, v * sinTheta * Math.cos(phi), v * sinTheta * Math.sin(phi), v * cosTheta, qm)
    }
    const dt = gyroPeriod(PROTON, MIRROR.B0 * MIRROR.mirrorRatio) / 40
    pushBatch(batch, { kind: 'mirror', ...MIRROR }, dt, 8000, 0, { kind: 'mirror-ends', halfLength: MIRROR.halfLength })
    const lostFraction = 1 - batch.aliveCount() / N
    const p = lossConeFraction(MIRROR.mirrorRatio)
    const sigma = Math.sqrt((p * (1 - p)) / N)
    expect(Math.abs(lostFraction - p)).toBeLessThan(3 * sigma)
  })
})

describe('bent field only: drifts (no twist)', () => {
  it('a 3.5 MeV alpha drifts up at (m / qRB)(v_par^2 + v_perp^2 / 2) = 79.35 km/s (within 0.5 %)', () => {
    const energy = 3.5 * MEV
    const pitch = 0.7
    const v = speedFromEnergy(ALPHA, energy)
    const theory = toroidalDriftVelocity(ALPHA, pitch * v, Math.sqrt(1 - pitch * pitch) * v, ITER_LIKE.R0, ITER_LIKE)
    expect(theory).toBeCloseTo(79352, -1)
    const run = runTorusOrbit(ITER_LIKE, { species: ALPHA, energy, pitch, r0: 0 }, { duration: 20e-6, twisted: false })
    expect(relative(run.verticalDrift, theory)).toBeLessThan(5e-3)
  })

  it('and hits the wall when its guiding centre is one gyro-radius below it (24.3 us, within 0.5 us)', () => {
    const energy = 3.5 * MEV
    const pitch = 0.7
    const v = speedFromEnergy(ALPHA, energy)
    const vd = toroidalDriftVelocity(ALPHA, pitch * v, Math.sqrt(1 - pitch * pitch) * v, ITER_LIKE.R0, ITER_LIKE)
    const rho = gyroRadius(ALPHA, Math.sqrt(1 - pitch * pitch) * v, ITER_LIKE.B0)
    const run = runTorusOrbit(ITER_LIKE, { species: ALPHA, energy, pitch, r0: 0 }, { duration: 60e-6, twisted: false })
    expect(run.lostAt).not.toBeNull()
    // The guiding centre starts one gyro-radius above the particle and the top of the orbit touches first.
    expect(Math.abs((run.lostAt ?? 0) - (ITER_LIKE.a - 2 * rho) / vd)).toBeLessThan(0.5e-6)
  })

  it('a 10 keV deuteron drifts at 453 m/s (within 0.5 %)', () => {
    const energy = 10 * KEV
    const pitch = 0.7
    const v = speedFromEnergy(DEUTERON, energy)
    const theory = toroidalDriftVelocity(DEUTERON, pitch * v, Math.sqrt(1 - pitch * pitch) * v, ITER_LIKE.R0, ITER_LIKE)
    expect(theory).toBeCloseTo(453.4, 0)
    const run = runTorusOrbit(ITER_LIKE, { species: DEUTERON, energy, pitch, r0: 0 }, { duration: 200e-6, twisted: false })
    expect(relative(run.verticalDrift, theory)).toBeLessThan(5e-3)
  })

  it('electrons and ions of the same energy drift equally fast in opposite directions (within 1 %)', () => {
    const energy = 1 * KEV
    const pitch = 0.7
    const ion = runTorusOrbit(TEACHING_TORUS, { species: PROTON, energy, pitch, r0: 0 }, { duration: 8e-6, twisted: false })
    const electron = runTorusOrbit(TEACHING_TORUS, { species: ELECTRON, energy, pitch, r0: 0 }, { duration: 8e-6, twisted: false, stepsPerTurn: 24 })
    const theory = (species: typeof PROTON) => {
      const v = speedFromEnergy(species, energy)
      return toroidalDriftVelocity(species, pitch * v, Math.sqrt(1 - pitch * pitch) * v, TEACHING_TORUS.R0, TEACHING_TORUS)
    }
    expect(ion.verticalDrift).toBeGreaterThan(0)
    expect(electron.verticalDrift).toBeLessThan(0)
    expect(relative(ion.verticalDrift, theory(PROTON))).toBeLessThan(1e-2)
    expect(relative(electron.verticalDrift, theory(ELECTRON))).toBeLessThan(1e-2)
    expect(relative(-electron.verticalDrift, ion.verticalDrift)).toBeLessThan(2e-2)
    // The formula: 1.49e4 m/s for 1 keV at pitch 0.7 in 0.1 T, R = 1 m.
    expect(theory(PROTON)).toBeCloseTo(1.49e4, -2)
  })
})

describe('twisted field: safety factor, trapped and passing orbits (ITER-like)', () => {
  it('field-line tracing gives q = q(r) / sqrt(1 - (r/R0)^2): 1.1287, 1.5199, 2.1901 (to 1e-5)', () => {
    for (const [r, expected] of [
      [0.5, 1.1287],
      [1.0, 1.5199],
      [1.5, 2.1901],
    ]) {
      const measured = measureSafetyFactor(ITER_LIKE, r)
      expect(relative(measured, fieldLineSafetyFactor(ITER_LIKE, r))).toBeLessThan(1e-5)
      expect(measured).toBeCloseTo(expected, 4)
    }
  })

  it('the same alpha that hit the wall in 24 us stays inside for 200 us once the field is twisted', () => {
    const run = runTorusOrbit(ITER_LIKE, { species: ALPHA, energy: 3.5 * MEV, pitch: 0.7, r0: 0 }, { duration: 200e-6 })
    expect(run.lostAt).toBeNull()
  })

  it('a 3.5 MeV alpha at r = 0.8 m is trapped below v_par / v = 0.478 and passing above it', () => {
    expect(trappedPitchBoundary(ITER_LIKE.R0, 0.8)).toBeCloseTo(0.478, 3)
    for (const pitch of [0.2, 0.3]) {
      const run = runTorusOrbit(ITER_LIKE, { species: ALPHA, energy: 3.5 * MEV, pitch, r0: 0.8 }, { duration: 60e-6 })
      expect(isTrapped(run), `pitch ${pitch}`).toBe(true)
    }
    for (const pitch of [0.7, 0.9]) {
      const run = runTorusOrbit(ITER_LIKE, { species: ALPHA, energy: 3.5 * MEV, pitch, r0: 0.8 }, { duration: 60e-6 })
      expect(isTrapped(run), `pitch ${pitch}`).toBe(false)
      expect(run.lostAt).toBeNull()
    }
  })

  it('alpha banana: 0.37 m wide (P_phi estimate 0.35 m, within 10 %), bounce 18.9 us (thin-orbit 18.3 us, within 5 %)', () => {
    const energy = 3.5 * MEV
    const pitch = 0.3
    const r0 = 0.8
    const v = speedFromEnergy(ALPHA, energy)
    const run = runTorusOrbit(ITER_LIKE, { species: ALPHA, energy, pitch, r0 }, { duration: 200e-6 })
    const width = run.minorRadiusRange[1] - run.minorRadiusRange[0]
    const estimate = bananaWidthEstimate(ALPHA, pitch * v, r0, ITER_LIKE)
    expect(estimate).toBeCloseTo(0.352, 2)
    expect(relative(width, estimate)).toBeLessThan(0.1)
    expect(run.lostAt).toBeNull()
    // Wide orbit (half the minor radius it sits on), so finite-width effects are a few per cent.
    expect(relative(run.bouncePeriod, bounceTimeThinOrbit(v, pitch, r0, ITER_LIKE))).toBeLessThan(0.05)
    expect(relative(run.bouncePeriod, bounceTimeEstimate(v, pitch, r0, ITER_LIKE))).toBeLessThan(0.15)
    expect(run.energyError).toBeLessThan(1e-10)
    expect(run.momentumError).toBeLessThan(1e-4)
  })

  it('10 keV deuteron banana: 2.7 cm wide (within 5 %), bounce period within 1 % of the thin-orbit integral', () => {
    const energy = 10 * KEV
    const pitch = 0.3
    const r0 = 0.8
    const v = speedFromEnergy(DEUTERON, energy)
    const tau = bounceTimeThinOrbit(v, pitch, r0, ITER_LIKE)
    const run = runTorusOrbit(ITER_LIKE, { species: DEUTERON, energy, pitch, r0 }, { duration: 2.2 * tau })
    const width = run.minorRadiusRange[1] - run.minorRadiusRange[0]
    const estimate = bananaWidthEstimate(DEUTERON, pitch * v, r0, ITER_LIKE)
    expect(estimate).toBeCloseTo(0.0267, 3)
    expect(relative(width, estimate)).toBeLessThan(0.05)
    expect(isTrapped(run)).toBe(true)
    expect(relative(run.bouncePeriod, tau)).toBeLessThan(0.01)
    // The large-aspect-ratio formula is first order in r / R0 = 0.13: 7 % short here.
    expect(relative(run.bouncePeriod, bounceTimeEstimate(v, pitch, r0, ITER_LIKE))).toBeLessThan(0.1)
  })

  it('thin-orbit bounce integral tends to the large-aspect-ratio formula as r / R0 -> 0', () => {
    const params = { R0: 100, a: 2, B0: 5, q0: 1, qa: 3 }
    // Ratio is 1 + O(r / R0): 1.008 at r / R0 = 0.008.
    expect(relative(bounceTimeThinOrbit(1e6, 0.02, 0.8, params), bounceTimeEstimate(1e6, 0.02, 0.8, params))).toBeLessThan(0.01)
  })
})
