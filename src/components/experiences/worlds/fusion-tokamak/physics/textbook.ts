/**
 * Textbook scenes, 人教版 2019 高中物理选择性必修第二册 第一章 安培力与洛伦兹力:
 *   1.2 磁场对运动电荷的作用力   (练习与应用 3: velocity selector, v = E / B)
 *   1.3 带电粒子在匀强磁场中的运动 (例题: r = mv / qB, T = 2 pi m / qB)
 *   1.4 质谱仪与回旋加速器       (r = (1/B) sqrt(2mU/q); cyclotron frequency and
 *                                  E_max = q^2 B^2 R^2 / 2m; relativity stops it at
 *                                  25 to 30 MeV, textbook p. 20)
 * Default parameters (TEXTBOOK_DEFAULTS) and where each comes from are listed in
 * SOURCES.md. Everything is SI and non-relativistic unless a function says otherwise.
 */
import {
  borisRotationAngle,
  createState,
  pushParticle,
  pushParticleRelativistic,
  stateGamma,
  staggerVelocity,
  type Field,
} from './boris.ts'
import { ELEMENTARY_CHARGE, PROTON_MASS, SPEED_OF_LIGHT } from './constants.ts'
import { makeSpecies, restEnergy, type Species } from './species.ts'

/**
 * The particle of the 1.3 例题 uses rounded textbook values (m = 1.67e-27 kg,
 * q = 1.6e-19 C), so the numbers reproduce the textbook answers exactly.
 */
export const TEXTBOOK_PARTICLE = makeSpecies('textbook-proton', 'p⁺', 1.67e-27, 1.6e-19 / ELEMENTARY_CHARGE)

export const TEXTBOOK_DEFAULTS = {
  /** 1.3 例题 (textbook p. 16): v = 5e5 m/s across B = 0.2 T. Answers r = 2.61e-2 m, T = 3.28e-7 s. */
  uniform: { speed: 5e5, B: 0.2 },
  /** 1.3 练习与应用 1: an electron at 1.6e6 m/s across B = 2.0e-4 T. */
  uniformElectron: { speed: 1.6e6, B: 2.0e-4 },
  /** Magnitude example, not a textbook problem (1.2 练习 3 is symbolic): passes 1e6 m/s. */
  velocitySelector: { E: 1e5, B: 0.1, length: 0.05 },
  /** Magnitude example (1.4 is symbolic): 1 kV and 0.5 T put H+ ... 4He+ 18 to 37 mm apart. */
  massSpectrometer: { voltage: 1e3, gapLength: 0.01, B: 0.5 },
  /** Magnitude example (1.4 练习 2 and 4 are symbolic): 1 T, 0.5 m dees, 20 kV, 2 cm gap. */
  cyclotron: { B: 1, radius: 0.5, gapVoltage: 2e4, gapWidth: 0.02 },
} as const

// ---------------------------------------------------------------------------------
// 1.3 Uniform field: circle and helix
// ---------------------------------------------------------------------------------

/** Gyro-radius (Larmor radius) r = m v_perp / (|q| B), m. */
export function gyroRadius(species: Species, vPerp: number, B: number): number {
  return (species.mass * Math.abs(vPerp)) / (Math.abs(species.charge) * B)
}

/** Gyro-period T = 2 pi m / (|q| B), s. Independent of speed (non-relativistic). */
export function gyroPeriod(species: Species, B: number): number {
  return (2 * Math.PI * species.mass) / (Math.abs(species.charge) * B)
}

/** Gyro-frequency f = |q| B / (2 pi m), Hz. */
export function gyroFrequency(species: Species, B: number): number {
  return 1 / gyroPeriod(species, B)
}

/** Angular gyro-frequency omega = |q| B / m, rad/s. */
export function gyroAngularFrequency(species: Species, B: number): number {
  return (Math.abs(species.charge) * B) / species.mass
}

/** Helix pitch: distance along B travelled in one gyration, |v_par| T, m. */
export function helixPitch(species: Species, vParallel: number, B: number): number {
  return Math.abs(vParallel) * gyroPeriod(species, B)
}

/** Time step that gives `stepsPerTurn` Boris steps per gyration. */
export function stepForTurn(species: Species, B: number, stepsPerTurn: number): number {
  return gyroPeriod(species, B) / stepsPerTurn
}

/**
 * Discrete Boris orbit in a uniform field: each step rotates the velocity by
 * theta = 2 atan(omega dt / 2), and the positions are corners of a regular polygon
 * with side v dt, so they lie on a circle of radius v dt / (2 sin(theta / 2)).
 */
export function borisDiscreteOrbit(species: Species, vPerp: number, B: number, dt: number) {
  const omega = gyroAngularFrequency(species, B)
  const theta = borisRotationAngle(omega, dt)
  return {
    radius: (Math.abs(vPerp) * dt) / (2 * Math.sin(0.5 * theta)),
    period: (2 * Math.PI * dt) / theta,
  }
}

// ---------------------------------------------------------------------------------
// 1.2 Velocity selector: E along -x, B along +z, particle enters along +y
// ---------------------------------------------------------------------------------

export type VelocitySelector = {
  /** Electric field strength between the plates, V/m (pointing -x). */
  E: number
  /** Magnetic field, T (pointing +z). */
  B: number
  /** Plate length along +y, m. */
  length: number
}

/** The one speed that goes straight through: qE = qvB, v = E / B. */
export function selectorPassSpeed(selector: VelocitySelector): number {
  return selector.E / selector.B
}

/** Fields of the selector: crossed E and B for 0 <= y <= length, nothing outside. */
export function velocitySelectorField(selector: VelocitySelector): Field {
  return (_x, y, _z, _t, out) => {
    const inside = y >= 0 && y <= selector.length
    out[0] = inside ? -selector.E : 0
    out[1] = 0
    out[2] = 0
    out[3] = 0
    out[4] = 0
    out[5] = inside ? selector.B : 0
  }
}

/**
 * Exact motion in uniform crossed fields E = (-E, 0, 0), B = (0, 0, B): uniform drift
 * at v_E = E x B / B^2 = (0, E/B, 0) plus a circle traced by w = v - v_E at the
 * gyro-frequency (clockwise seen from +z for a positive charge).
 * Returns the position at time t for a particle at the origin with velocity (vx, vy, 0).
 */
export function crossedFieldsExact(
  species: Species,
  selector: Pick<VelocitySelector, 'E' | 'B'>,
  vx: number,
  vy: number,
  t: number,
): { x: number; y: number } {
  const omega = (species.charge * selector.B) / species.mass
  const drift = selector.E / selector.B
  const wx = vx
  const wy = vy - drift
  // dw/dt = omega (wy, -wx): w(t) = R(-omega t) w0; integrate from 0 to t.
  const s = Math.sin(omega * t)
  const c = Math.cos(omega * t)
  const x = (wx * s + wy * (1 - c)) / omega
  const y = drift * t + (wy * s - wx * (1 - c)) / omega
  return { x, y }
}

/**
 * Push a particle through the selector with the Boris pusher and report how far it
 * has moved sideways (x) when it leaves the plates at y = length.
 */
export function simulateVelocitySelector(
  selector: VelocitySelector,
  species: Species,
  speed: number,
  stepsAcross = 4000,
): { sideways: number; time: number } {
  const field = velocitySelectorField(selector)
  const qm = species.charge / species.mass
  const dt = selector.length / speed / stepsAcross
  const state = createState(0, 0, 0, 0, speed, 0)
  staggerVelocity(state, qm, dt, field, 0)
  let t = 0
  let prevX = 0
  let prevY = 0
  for (let i = 0; i < stepsAcross * 20 && state[1] < selector.length; i++) {
    prevX = state[0]
    prevY = state[1]
    pushParticle(state, qm, dt, field, t)
    t += dt
    if (state[1] < -selector.length) break
  }
  // Interpolate to the exit plane.
  const f = state[1] === prevY ? 1 : (selector.length - prevY) / (state[1] - prevY)
  return { sideways: prevX + f * (state[0] - prevX), time: t - (1 - f) * dt }
}

// ---------------------------------------------------------------------------------
// 1.4 Mass spectrometer: accelerate from rest through U, then a half circle in B
// ---------------------------------------------------------------------------------

export type MassSpectrometer = {
  /** Accelerating potential difference, V. */
  voltage: number
  /** Length of the accelerating gap, m (field U / d along +y for -d <= y < 0). */
  gapLength: number
  /** Magnetic field in the half space y >= 0, T (along +z, so positive ions curve to +x). */
  B: number
}

/** Speed after the accelerating field from rest: (1/2) m v^2 = qU. */
export function massSpectrometerSpeed(species: Species, voltage: number): number {
  return Math.sqrt((2 * Math.abs(species.charge) * voltage) / species.mass)
}

/** Orbit radius r = (1/B) sqrt(2 m U / q). */
export function massSpectrometerRadius(species: Species, voltage: number, B: number): number {
  return Math.sqrt((2 * species.mass * voltage) / Math.abs(species.charge)) / B
}

/** Landing distance from the entrance slit on the plate: the diameter 2r, which grows as sqrt(m). */
export function massSpectrometerLanding(species: Species, voltage: number, B: number): number {
  return 2 * massSpectrometerRadius(species, voltage, B)
}

/**
 * Velocity-selector mass spectrometer (Bainbridge type; textbook 复习与提高 B 组 5):
 * only v = E / B1 passes, then the diameter in B2 is 2 m v / (q B2), which grows as m.
 */
export function selectorSpectrometerLanding(species: Species, selector: Pick<VelocitySelector, 'E' | 'B'>, B2: number): number {
  return (2 * species.mass * (selector.E / selector.B)) / (Math.abs(species.charge) * B2)
}

export function massSpectrometerField(spectrometer: MassSpectrometer): Field {
  const E = spectrometer.voltage / spectrometer.gapLength
  return (_x, y, _z, _t, out) => {
    const accelerating = y >= -spectrometer.gapLength && y < 0
    out[0] = 0
    out[1] = accelerating ? E : 0
    out[2] = 0
    out[3] = 0
    out[4] = 0
    out[5] = y >= 0 ? spectrometer.B : 0
  }
}

/**
 * Release a positive ion at rest at the start of the gap, accelerate it with the real
 * gap field, bend it in B and return where it crosses the plate y = 0 again.
 *
 * The gap is pushed with a much finer step (`gapSteps` across it): where a field
 * switches off inside one step the leapfrog energy is off by up to qE v dt, so the
 * step must be tiny next to the gap for the landing to come out at the micrometre level.
 */
export function simulateMassSpectrometer(
  spectrometer: MassSpectrometer,
  species: Species,
  options: { stepsPerTurn?: number; gapSteps?: number } = {},
): { landing: number; time: number; exitSpeed: number } {
  if (species.charge <= 0) throw new RangeError('the spectrometer field accelerates positive ions')
  const stepsPerTurn = options.stepsPerTurn ?? 2000
  const gapSteps = options.gapSteps ?? 200_000
  const field = massSpectrometerField(spectrometer)
  const qm = species.charge / species.mass
  const vExit = massSpectrometerSpeed(species, spectrometer.voltage)
  const gapDt = (2 * spectrometer.gapLength) / vExit / gapSteps
  const state = createState(0, -spectrometer.gapLength, 0, 0, 0, 0)
  staggerVelocity(state, qm, gapDt, field, 0)
  let t = 0
  for (let i = 0; i < gapSteps * 2 && state[1] < 0; i++) {
    pushParticle(state, qm, gapDt, field, t)
    t += gapDt
  }
  const exitSpeed = Math.hypot(state[3], state[4], state[5])
  const dt = gyroPeriod(species, spectrometer.B) / stepsPerTurn
  // The velocity is now (to within the tiny gap step) at the same time as the position:
  // re-stagger it for the coarser magnet step.
  staggerVelocity(state, qm, dt, field, t)
  let prevX = state[0]
  let prevY = state[1]
  for (let i = 0; i < stepsPerTurn * 4 && state[1] >= 0; i++) {
    prevX = state[0]
    prevY = state[1]
    pushParticle(state, qm, dt, field, t)
    t += dt
  }
  const f = prevY / (prevY - state[1])
  return { landing: prevX + f * (state[0] - prevX), time: t - (1 - f) * dt, exitSpeed }
}

// ---------------------------------------------------------------------------------
// 1.4 Cyclotron: two D-shaped boxes, an alternating gap voltage, a uniform B
// ---------------------------------------------------------------------------------

export type Cyclotron = {
  /** Magnetic field, T (along +z). */
  B: number
  /** Dee radius: the particle is extracted when it reaches it, m. */
  radius: number
  /** Peak gap voltage, V. */
  gapVoltage: number
  /** Gap width, m (the gap is |x| < gapWidth / 2). */
  gapWidth: number
}

/** Cyclotron (gyro) frequency f = qB / (2 pi m): the gap voltage frequency, Hz. */
export function cyclotronFrequency(species: Species, B: number): number {
  return gyroFrequency(species, B)
}

/** Maximum kinetic energy q^2 B^2 R^2 / 2m, J. Depends on B and R only, not on the voltage. */
export function cyclotronMaxEnergy(species: Species, B: number, radius: number): number {
  const p = Math.abs(species.charge) * B * radius
  return (p * p) / (2 * species.mass)
}

/** Turns needed at the voltage peak: two gap crossings of qU per turn. */
export function cyclotronTurns(species: Species, cyclotron: Cyclotron): number {
  return cyclotronMaxEnergy(species, cyclotron.B, cyclotron.radius) / (2 * Math.abs(species.charge) * cyclotron.gapVoltage)
}

/** Gap field E_x = (U / g) cos(2 pi f t + phase) in |x| < g / 2, uniform B everywhere. */
export function cyclotronField(cyclotron: Cyclotron, frequency: number, phase = 0): Field {
  const E0 = cyclotron.gapVoltage / cyclotron.gapWidth
  const omega = 2 * Math.PI * frequency
  const half = 0.5 * cyclotron.gapWidth
  return (x, _y, _z, t, out) => {
    out[0] = Math.abs(x) < half ? E0 * Math.cos(omega * t + phase) : 0
    out[1] = 0
    out[2] = 0
    out[3] = 0
    out[4] = 0
    out[5] = cyclotron.B
  }
}

export type CyclotronRun = {
  /** True if the particle reached the dee radius. */
  extracted: boolean
  /** Kinetic energy when it left (or at the end of the run), J. */
  energy: number
  /** Highest kinetic energy reached, J. */
  maxEnergy: number
  /** Turns completed (time times the drive frequency). */
  turns: number
  /** Time in the machine, s. */
  time: number
}

/**
 * Accelerate a positive ion from rest at the centre. The drive frequency defaults to
 * the non-relativistic cyclotron frequency. With `relativistic` the relativistic
 * Boris pusher is used, so the revolution frequency falls as gamma grows and the
 * particle slips out of step with the fixed-frequency voltage (textbook p. 20).
 */
export function simulateCyclotron(
  species: Species,
  cyclotron: Cyclotron,
  options: { stepsPerTurn?: number; relativistic?: boolean; maxTurns?: number; frequency?: number; phase?: number } = {},
): CyclotronRun {
  if (species.charge <= 0) throw new RangeError('the cyclotron field accelerates positive ions')
  const stepsPerTurn = options.stepsPerTurn ?? 2000
  const frequency = options.frequency ?? cyclotronFrequency(species, cyclotron.B)
  const maxTurns = options.maxTurns ?? 4 * cyclotronTurns(species, cyclotron) + 50
  const field = cyclotronField(cyclotron, frequency, options.phase ?? 0)
  const qm = species.charge / species.mass
  const dt = 1 / frequency / stepsPerTurn
  const state = createState()
  staggerVelocity(state, qm, dt, field, 0)
  const relativistic = options.relativistic ?? false
  const rest = restEnergy(species)
  const energyOf = () =>
    relativistic
      ? (stateGamma(state) - 1) * rest
      : 0.5 * species.mass * (state[3] * state[3] + state[4] * state[4] + state[5] * state[5])
  let t = 0
  let maxEnergy = 0
  const limit = Math.ceil(maxTurns * stepsPerTurn)
  const r2 = cyclotron.radius * cyclotron.radius
  for (let i = 0; i < limit; i++) {
    if (relativistic) pushParticleRelativistic(state, qm, dt, field, t)
    else pushParticle(state, qm, dt, field, t)
    t += dt
    if ((i & 63) === 0) maxEnergy = Math.max(maxEnergy, energyOf())
    if (state[0] * state[0] + state[1] * state[1] >= r2) {
      const energy = energyOf()
      return { extracted: true, energy, maxEnergy: Math.max(maxEnergy, energy), turns: t * frequency, time: t }
    }
  }
  const energy = energyOf()
  return { extracted: false, energy, maxEnergy: Math.max(maxEnergy, energy), turns: t * frequency, time: t }
}

// ---------------------------------------------------------------------------------
// A classic 环形磁场约束 problem: the textbook's bridge to the tokamak
// ---------------------------------------------------------------------------------

/**
 * Field B (along +z) fills the annulus R1 <= r <= R2, nothing inside R1. A particle
 * leaves the inner circle into the field. Largest speed that never crosses r = R2:
 *   radial entry: the orbit is tangent to the outer circle, r = (R2^2 - R1^2) / (2 R2)
 *   any direction: worst case is tangential entry bending outwards, r = (R2 - R1) / 2
 * and v = (q/m) B r. With R1 = 0.5 m, R2 = 1.0 m, B = 1 T, q/m = 4e7 C/kg the answers
 * are 1.5e7 m/s and 1.0e7 m/s (exam problem quoted in the C0 report, [C11]).
 */
export function annularConfinementSpeeds(R1: number, R2: number, B: number, qm: number) {
  return {
    radial: Math.abs(qm) * B * ((R2 * R2 - R1 * R1) / (2 * R2)),
    anyDirection: Math.abs(qm) * B * ((R2 - R1) / 2),
  }
}

export function annularField(R1: number, R2: number, B: number): Field {
  return (x, y, _z, _t, out) => {
    const r2 = x * x + y * y
    out[0] = 0
    out[1] = 0
    out[2] = 0
    out[3] = 0
    out[4] = 0
    out[5] = r2 >= R1 * R1 && r2 <= R2 * R2 ? B : 0
  }
}

/**
 * Start on the inner circle at (R1, 0) with speed v in direction `angle` (rad, from +x),
 * push for `turns` gyro-periods and return the largest distance from the centre.
 */
export function annularMaxRadius(
  R1: number,
  R2: number,
  B: number,
  qm: number,
  speed: number,
  angle: number,
  turns = 3,
  stepsPerTurn = 20_000,
): number {
  const field = annularField(R1, R2, B)
  const period = (2 * Math.PI) / (Math.abs(qm) * B)
  const dt = period / stepsPerTurn
  const state = createState(R1, 0, 0, speed * Math.cos(angle), speed * Math.sin(angle), 0)
  staggerVelocity(state, qm, dt, field, 0)
  let maxR = R1
  for (let i = 0; i < turns * stepsPerTurn; i++) {
    pushParticle(state, qm, dt, field, i * dt)
    maxR = Math.max(maxR, Math.hypot(state[0], state[1]))
    if (maxR > 2 * R2) break
  }
  return maxR
}

/** Gamma of a proton at kinetic energy E (J); 12 MeV gives about 1.013. */
export function protonGammaAt(kineticEnergy: number): number {
  return 1 + kineticEnergy / (PROTON_MASS * SPEED_OF_LIGHT * SPEED_OF_LIGHT)
}
