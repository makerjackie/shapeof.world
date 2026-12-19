// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { createState, pushParticle, staggerVelocity } from './boris.ts'
import { MEV } from './constants.ts'
import { uniformField } from './fields.ts'
import { ALPHA, DEUTERON, ELECTRON, HELIUM4_ION, NEON20_ION, NEON22_ION, PROTON, TRITON } from './species.ts'
import {
  TEXTBOOK_DEFAULTS,
  TEXTBOOK_PARTICLE,
  annularConfinementSpeeds,
  annularMaxRadius,
  crossedFieldsExact,
  cyclotronFrequency,
  cyclotronMaxEnergy,
  cyclotronTurns,
  gyroPeriod,
  gyroRadius,
  helixPitch,
  massSpectrometerLanding,
  massSpectrometerRadius,
  protonGammaAt,
  selectorPassSpeed,
  selectorSpectrometerLanding,
  simulateCyclotron,
  simulateMassSpectrometer,
  simulateVelocitySelector,
} from './textbook.ts'

const relative = (a: number, b: number) => Math.abs(a / b - 1)

describe('1.3 uniform field: the textbook example (选必二 p. 16)', () => {
  const { speed, B } = TEXTBOOK_DEFAULTS.uniform

  it('gives the textbook answers r = 2.61e-2 m and T = 3.28e-7 s, and gravity is negligible', () => {
    expect(gyroRadius(TEXTBOOK_PARTICLE, speed, B)).toBeCloseTo(2.61e-2, 4)
    expect(gyroPeriod(TEXTBOOK_PARTICLE, B)).toBeCloseTo(3.28e-7, 9)
    // Textbook: G / F = 1.03e-12.
    const ratio = (TEXTBOOK_PARTICLE.mass * 9.8) / (Math.abs(TEXTBOOK_PARTICLE.charge) * speed * B)
    expect(ratio).toBeCloseTo(1.023e-12, 14)
  })

  it('simulated circle: diameter within 0.2 % of 2r, and back at the start after T (within 1 % of r)', () => {
    const field = uniformField([0, 0, B])
    const qm = TEXTBOOK_PARTICLE.charge / TEXTBOOK_PARTICLE.mass
    const T = gyroPeriod(TEXTBOOK_PARTICLE, B)
    const dt = T / 64
    const state = createState(0, 0, 0, speed, 0, 0)
    staggerVelocity(state, qm, dt, field, 0)
    const r = gyroRadius(TEXTBOOK_PARTICLE, speed, B)
    let farthest = 0
    for (let i = 1; i <= 64; i++) {
      pushParticle(state, qm, dt, field, 0)
      farthest = Math.max(farthest, Math.hypot(state[0], state[1]))
    }
    expect(relative(farthest / 2, r)).toBeLessThan(2e-3)
    // Period independent of speed: after exactly T the particle is back (Boris lags 0.08 %).
    expect(Math.hypot(state[0], state[1]) / r).toBeLessThan(1e-2)
  })

  it('helix: pitch = v_par T, and the radius uses only v_perp', () => {
    const angle = (60 * Math.PI) / 180
    const vPar = speed * Math.cos(angle)
    const vPerp = speed * Math.sin(angle)
    const T = gyroPeriod(TEXTBOOK_PARTICLE, B)
    expect(helixPitch(TEXTBOOK_PARTICLE, vPar, B)).toBeCloseTo(vPar * T, 15)
    const field = uniformField([0, 0, B])
    const qm = TEXTBOOK_PARTICLE.charge / TEXTBOOK_PARTICLE.mass
    const steps = 400
    const dt = T / steps
    const state = createState(0, 0, 0, vPerp, 0, vPar)
    staggerVelocity(state, qm, dt, field, 0)
    for (let i = 0; i < steps; i++) pushParticle(state, qm, dt, field, 0)
    expect(relative(state[2], vPar * T)).toBeLessThan(1e-12)
    // After one period it is back over the start (Boris phase lag 1.3e-4 rad at 400 steps per turn).
    expect(Math.hypot(state[0], state[1]) / gyroRadius(TEXTBOOK_PARTICLE, vPerp, B)).toBeLessThan(5e-4)
  })

  it('练习与应用 1 (electron, 1.6e6 m/s, 2.0e-4 T): r = 4.55 cm, T = 1.79e-7 s', () => {
    const { speed: v, B: b } = TEXTBOOK_DEFAULTS.uniformElectron
    expect(gyroRadius(ELECTRON, v, b)).toBeCloseTo(4.549e-2, 4)
    expect(gyroPeriod(ELECTRON, b)).toBeCloseTo(1.786e-7, 9)
  })

  it('练习与应用 2: radius ratios p : T : alpha are 1 : 3 : 2 at equal speed and 1 : sqrt3 : sqrt2 after equal voltage', () => {
    const v = 1e6
    const b = 1
    const rp = gyroRadius(PROTON, v, b)
    // The textbook rounds the masses to 3 and 4 proton masses; real masses are within 0.7 %.
    expect(relative(gyroRadius(TRITON, v, b) / rp, 3)).toBeLessThan(3e-3)
    expect(relative(gyroRadius(ALPHA, v, b) / rp, 2)).toBeLessThan(1e-2)
    const U = 1e3
    const sp = massSpectrometerRadius(PROTON, U, b)
    expect(relative(massSpectrometerRadius(TRITON, U, b) / sp, Math.sqrt(3))).toBeLessThan(2e-3)
    expect(relative(massSpectrometerRadius(ALPHA, U, b) / sp, Math.sqrt(2))).toBeLessThan(5e-3)
  })
})

describe('1.2 velocity selector (练习与应用 3)', () => {
  const selector = TEXTBOOK_DEFAULTS.velocitySelector
  const exactSideways = (speed: number) => {
    // Solve y(t) = L for the exact crossed-field orbit with Newton's method.
    let t = selector.length / speed
    for (let i = 0; i < 50; i++) {
      const p = crossedFieldsExact(PROTON, selector, 0, speed, t)
      const h = 1e-15
      const slope = (crossedFieldsExact(PROTON, selector, 0, speed, t + h).y - p.y) / h
      t -= (p.y - selector.length) / slope
    }
    return crossedFieldsExact(PROTON, selector, 0, speed, t).x
  }

  it('passes v = E / B = 1e6 m/s straight through (sideways < 1 nm)', () => {
    expect(selectorPassSpeed(selector)).toBe(1e6)
    expect(Math.abs(simulateVelocitySelector(selector, PROTON, 1e6).sideways)).toBeLessThan(1e-9)
  })

  it('bends slower ions one way and faster ions the other, matching the exact orbit to 0.1 um', () => {
    const slow = simulateVelocitySelector(selector, PROTON, 0.8e6).sideways
    const fast = simulateVelocitySelector(selector, PROTON, 1.2e6).sideways
    expect(slow).toBeLessThan(-3e-3)
    expect(fast).toBeGreaterThan(1.5e-3)
    expect(Math.abs(slow - exactSideways(0.8e6))).toBeLessThan(1e-7)
    expect(Math.abs(fast - exactSideways(1.2e6))).toBeLessThan(1e-7)
  })
})

describe('1.4 mass spectrometer', () => {
  const spectrometer = TEXTBOOK_DEFAULTS.massSpectrometer

  it('lands every ion at 2r = (2/B) sqrt(2mU/q) to 1 um after a real accelerating gap', () => {
    for (const species of [PROTON, DEUTERON, TRITON, HELIUM4_ION, NEON20_ION, NEON22_ION]) {
      const run = simulateMassSpectrometer(spectrometer, species)
      const theory = massSpectrometerLanding(species, spectrometer.voltage, spectrometer.B)
      expect(Math.abs(run.landing - theory), species.id).toBeLessThan(1e-6)
    }
  })

  it('reproduces the C0 landing points (18.278, 25.842, 31.625, 36.432 mm for H+, D+, T+, 4He+)', () => {
    const mm = (species: typeof PROTON) => 1e3 * massSpectrometerLanding(species, spectrometer.voltage, spectrometer.B)
    expect(mm(PROTON)).toBeCloseTo(18.278, 3)
    expect(mm(DEUTERON)).toBeCloseTo(25.842, 3)
    expect(mm(TRITON)).toBeCloseTo(31.625, 3)
    expect(mm(HELIUM4_ION)).toBeCloseTo(36.432, 3)
    // The fuel pair D and T lands 5.8 mm apart.
    expect(mm(TRITON) - mm(DEUTERON)).toBeCloseTo(5.78, 2)
  })

  it('landing grows as sqrt(m): 练习与应用 1, a 1.08 : 1 diameter ratio is a 1.1664 : 1 mass ratio', () => {
    expect(relative(massSpectrometerLanding(DEUTERON, 1e3, 0.5) / massSpectrometerLanding(PROTON, 1e3, 0.5), Math.sqrt(DEUTERON.mass / PROTON.mass))).toBeLessThan(1e-12)
    expect(1.08 ** 2).toBeCloseTo(1.1664, 10)
  })

  it('with a velocity selector in front (复习与提高 B5) the landing grows as m instead', () => {
    const ratio = selectorSpectrometerLanding(DEUTERON, { E: 1e5, B: 0.1 }, 0.5) / selectorSpectrometerLanding(PROTON, { E: 1e5, B: 0.1 }, 0.5)
    expect(relative(ratio, DEUTERON.mass / PROTON.mass)).toBeLessThan(1e-12)
  })

  it('D+ and alpha (He2+) have nearly the same q/m and land 0.08 mm apart', () => {
    const gap = 1e3 * (massSpectrometerLanding(DEUTERON, 1e3, 0.5) - massSpectrometerLanding(ALPHA, 1e3, 0.5))
    expect(gap).toBeGreaterThan(0.07)
    expect(gap).toBeLessThan(0.09)
  })
})

describe('1.4 cyclotron', () => {
  const cyclotron = TEXTBOOK_DEFAULTS.cyclotron

  it('runs at 15.25 MHz for protons in 1 T and gives E_max = q^2 B^2 R^2 / 2m = 11.97 MeV at R = 0.5 m', () => {
    expect(cyclotronFrequency(PROTON, 1) / 1e6).toBeCloseTo(15.245, 3)
    expect(cyclotronMaxEnergy(PROTON, 1, 0.5) / MEV).toBeCloseTo(11.9735, 3)
    expect(cyclotronTurns(PROTON, cyclotron)).toBeCloseTo(299.3, 1)
  })

  it('simulated: extracted within 0.5 % of E_max after about 300 turns (2 % ), in about 19.7 us', () => {
    const run = simulateCyclotron(PROTON, cyclotron)
    const Emax = cyclotronMaxEnergy(PROTON, cyclotron.B, cyclotron.radius)
    expect(run.extracted).toBe(true)
    expect(relative(run.energy, Emax)).toBeLessThan(5e-3)
    expect(relative(run.turns, cyclotronTurns(PROTON, cyclotron))).toBeLessThan(2e-2)
    expect(run.time * 1e6).toBeGreaterThan(19.2)
    expect(run.time * 1e6).toBeLessThan(20.2)
  })

  it('the exit energy hardly depends on the voltage (10 to 40 kV within 5 %), the number of turns goes as 1/U', () => {
    // What is left is the orbit-centre offset of a centred source with a finite gap: the
    // orbit reaches the dee edge a few millimetres early, more so at high voltage
    // (simulated 0.998, 0.998, 0.967 of E_max at 10, 20, 40 kV). The textbook ignores it.
    const Emax = cyclotronMaxEnergy(PROTON, cyclotron.B, cyclotron.radius)
    const runs = [1e4, 2e4, 4e4].map((U) => ({ U, run: simulateCyclotron(PROTON, { ...cyclotron, gapVoltage: U }) }))
    for (const { U, run } of runs) {
      expect(run.extracted, `${U} V`).toBe(true)
      expect(relative(run.energy, Emax), `${U} V`).toBeLessThan(0.05)
      expect(relative(run.turns, cyclotronTurns(PROTON, { ...cyclotron, gapVoltage: U })), `${U} V`).toBeLessThan(0.05)
    }
  })

  it('with relativity a fixed frequency falls out of step: at 20 kV it stalls near 3.4 MeV, 200 kV gets out', () => {
    // 12 MeV protons have gamma = 1.0128, so the turn takes 1.3 % longer than at rest. The
    // lag per turn is about 2 pi (gamma - 1); with 20 kV it reaches 90 degrees after about
    // 110 turns (hand estimate 3.4 MeV, Fresnel integral). Fewer turns, less slip.
    expect(protonGammaAt(12 * MEV)).toBeCloseTo(1.0128, 4)
    const Emax = cyclotronMaxEnergy(PROTON, cyclotron.B, cyclotron.radius)
    const slow = simulateCyclotron(PROTON, cyclotron, { relativistic: true, stepsPerTurn: 1000 })
    expect(slow.extracted).toBe(false)
    expect(slow.maxEnergy / MEV).toBeGreaterThan(3.0)
    expect(slow.maxEnergy / MEV).toBeLessThan(3.8)
    const fast = simulateCyclotron(PROTON, { ...cyclotron, gapVoltage: 2e5 }, { relativistic: true, stepsPerTurn: 1000 })
    expect(fast.extracted).toBe(true)
    expect(fast.energy).toBeGreaterThan(0.85 * Emax)
    expect(fast.energy).toBeLessThan(Emax)
  })
})

describe('环形磁场约束 problem (annulus R1 = 0.5 m, R2 = 1 m, B = 1 T, q/m = 4e7 C/kg)', () => {
  const R1 = 0.5
  const R2 = 1
  const B = 1
  const qm = 4e7
  const speeds = annularConfinementSpeeds(R1, R2, B, qm)

  it('gives 1.5e7 m/s for radial entry and 1.0e7 m/s for any direction', () => {
    expect(speeds.radial).toBeCloseTo(1.5e7, 0)
    expect(speeds.anyDirection).toBeCloseTo(1.0e7, 0)
  })

  it('Boris agrees: 1 % slower stays inside R2, 1 % faster gets out', () => {
    expect(annularMaxRadius(R1, R2, B, qm, 0.99 * speeds.radial, 0)).toBeLessThan(R2)
    expect(annularMaxRadius(R1, R2, B, qm, 1.01 * speeds.radial, 0)).toBeGreaterThan(R2)
    // Tangential entry bending outwards is the worst direction.
    expect(annularMaxRadius(R1, R2, B, qm, 0.99 * speeds.anyDirection, Math.PI / 2)).toBeLessThan(R2)
    expect(annularMaxRadius(R1, R2, B, qm, 1.01 * speeds.anyDirection, Math.PI / 2)).toBeGreaterThan(R2)
  })
})
