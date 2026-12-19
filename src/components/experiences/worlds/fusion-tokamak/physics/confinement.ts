/**
 * Confinement physics: the magnetic mirror, drifts in a bent field, the twist
 * (rotational transform, safety factor) and trapped ("banana") versus passing orbits.
 *
 * Formulas follow F. F. Chen, Introduction to Plasma Physics and Controlled Fusion,
 * 3rd ed. (2016), ch. 2 (drifts, magnetic moment, mirror loss cone), and J. Wesson,
 * Tokamaks, 4th ed. (2011), sec. 3.11 (trapped particles); see SOURCES.md. Every
 * function is checked against a full-orbit Boris run in confinement.test.ts.
 */
import { borisStep, createState, staggerVelocity, type Field } from './boris.ts'
import {
  fieldLineSafetyFactor,
  safetyFactorParameter,
  tokamakField,
  tokamakPsi,
  toroidalField,
  toroidalFieldStrength,
  type TokamakParams,
  type TorusParams,
  type Vec3,
} from './fields.ts'
import { ellipticKE, wrapAngle } from './math.ts'
import type { Species } from './species.ts'

// ---------------------------------------------------------------------------------
// Mirror
// ---------------------------------------------------------------------------------

/** Magnetic moment mu = m v_perp^2 / (2B), J/T: the adiabatic invariant of gyration. */
export function magneticMoment(species: Species, vPerp: number, B: number): number {
  return (species.mass * vPerp * vPerp) / (2 * B)
}

/**
 * Loss-cone half angle: a particle at the field minimum whose velocity makes an angle
 * below asin(sqrt(Bmin / Bmax)) with B is not reflected (mu and energy conserved).
 */
export function lossConeHalfAngle(mirrorRatio: number): number {
  return Math.asin(Math.sqrt(1 / mirrorRatio))
}

/**
 * Fraction of an isotropic population at the field minimum inside the two loss
 * cones: the solid-angle fraction 1 - cos(theta_c) = 1 - sqrt(1 - 1/M).
 */
export function lossConeFraction(mirrorRatio: number): number {
  return 1 - Math.sqrt(1 - 1 / mirrorRatio)
}

/** Pitch angle between velocity and field, rad (0 = along B). */
export function pitchAngle(vx: number, vy: number, vz: number, bx: number, by: number, bz: number): number {
  const v = Math.hypot(vx, vy, vz)
  const b = Math.hypot(bx, by, bz)
  const cosine = (vx * bx + vy * by + vz * bz) / (v * b)
  return Math.acos(Math.max(-1, Math.min(1, cosine)))
}

// ---------------------------------------------------------------------------------
// Drifts in a toroidal field B = B0 R0 / R
// ---------------------------------------------------------------------------------

/** Grad-B drift speed m v_perp^2 / (2 |q| R B) for B proportional to 1/R, m/s. */
export function gradBDriftSpeed(species: Species, vPerp: number, R: number, B: number): number {
  return (species.mass * vPerp * vPerp) / (2 * Math.abs(species.charge) * R * B)
}

/** Curvature drift speed m v_par^2 / (|q| R B) for field lines of radius R, m/s. */
export function curvatureDriftSpeed(species: Species, vParallel: number, R: number, B: number): number {
  return (species.mass * vParallel * vParallel) / (Math.abs(species.charge) * R * B)
}

/**
 * Total vertical drift in the vacuum toroidal field, (m / |q| R B)(v_par^2 + v_perp^2 / 2),
 * signed: positive is +z. For B along +phi, positive charges drift up and negative
 * charges down, whatever their mass. Equal energy and pitch give equal speeds for
 * an electron and a singly charged ion, in opposite directions.
 */
export function toroidalDriftVelocity(
  species: Species,
  vParallel: number,
  vPerp: number,
  R: number,
  params: TorusParams,
): number {
  const B = toroidalFieldStrength(params, R)
  const speed = gradBDriftSpeed(species, vPerp, R, B) + curvatureDriftSpeed(species, vParallel, R, B)
  return Math.sign(species.charge) * Math.sign(params.B0) * speed
}

/** Guiding-centre position X = x + m (v x B) / (q B^2). Writes into out[0..2]. */
export function guidingCentre(
  qm: number,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  bx: number,
  by: number,
  bz: number,
  out: Float64Array | Array<number>,
): void {
  const k = 1 / (qm * (bx * bx + by * by + bz * bz))
  out[0] = x + k * (vy * bz - vz * by)
  out[1] = y + k * (vz * bx - vx * bz)
  out[2] = z + k * (vx * by - vy * bx)
}

// ---------------------------------------------------------------------------------
// Twisted field: safety factor, trapped and passing particles
// ---------------------------------------------------------------------------------

/**
 * Critical pitch v_par / v at the outboard mid-plane (R = R0 + r) below which a
 * particle on that flux surface is trapped: B_out / B_in = (R0 - r)/(R0 + r) for
 * B ~ 1/R, so lambda_c = sqrt(1 - B_out / B_in) = sqrt(2r / (R0 + r)).
 * Thin-orbit limit; particles close to it may go either way.
 */
export function trappedPitchBoundary(R0: number, r: number): number {
  return Math.sqrt((2 * r) / (R0 + r))
}

/**
 * Banana width from conservation of the canonical toroidal momentum
 * P_phi = m R v_phi + q psi between the two outboard mid-plane crossings, where v_par
 * is +-v_par0: delta psi = 2 m R v_par0 / q and dpsi/dr = B0 r / q(r), so
 * width = 2 q(r) R m v_par0 / (|q| B0 r). Thin-orbit estimate.
 */
export function bananaWidthEstimate(species: Species, vParallel0: number, r: number, params: TokamakParams): number {
  const R = params.R0 + r
  return (2 * safetyFactorParameter(params, r) * R * species.mass * Math.abs(vParallel0)) / (Math.abs(species.charge) * params.B0 * r)
}

/**
 * Bounce period of a trapped particle (Wesson, Tokamaks, sec. 3.11), large aspect
 * ratio, B = B0 (1 - eps cos theta): tau_b = 8 q R0 K(kappa) / (v sqrt(2 lambda eps)),
 * with lambda = mu B0 / E and kappa^2 = (1 - lambda (1 - eps)) / (2 lambda eps).
 * `pitch` is v_par / v at the outboard mid-plane. Uses the field-line q.
 */
export function bounceTimeEstimate(speed: number, pitch: number, r: number, params: TokamakParams): number {
  const eps = r / params.R0
  const lambda = (1 - pitch * pitch) / (1 - eps)
  const kappa2 = (1 - lambda * (1 - eps)) / (2 * lambda * eps)
  if (!(kappa2 < 1)) return Number.POSITIVE_INFINITY
  const { K } = ellipticKE(kappa2)
  const q = fieldLineSafetyFactor(params, r)
  return (8 * q * params.R0 * K) / (speed * Math.sqrt(2 * lambda * eps))
}

/**
 * Thin-orbit bounce period for tokamakField, without the large-aspect-ratio expansion.
 * On the flux surface of radius r, |B| goes exactly as 1 / (R0 + r cos theta) and the
 * field-line length per poloidal radian is the constant sqrt(q^2 R0^2 + r^2), so with
 * mu and energy conserved
 *   tau_b = 4 sqrt(q^2 R0^2 + r^2) * integral over the half orbit of d theta / |v_par|.
 * The substitution sin(theta/2) = sin(theta_b/2) sin(psi) removes the turning-point
 * singularity; 64-point Gauss-Legendre is exact to rounding here. Finite orbit width
 * (the guiding centre leaves the surface) is the only physics left out.
 */
export function bounceTimeThinOrbit(speed: number, pitch: number, r: number, params: TokamakParams): number {
  const { R0 } = params
  const cosBounce = ((1 - pitch * pitch) * (R0 + r) - R0) / r
  if (cosBounce <= -1) return Number.POSITIVE_INFINITY
  const k = Math.sqrt(0.5 * (1 - cosBounce))
  const q = safetyFactorParameter(params, r)
  let integral = 0
  for (let i = 0; i < GAUSS_NODES.length; i++) {
    const psi = 0.25 * Math.PI * (GAUSS_NODES[i] + 1)
    const s2 = Math.sin(psi) ** 2
    const R = R0 + r * (1 - 2 * k * k * s2)
    integral += GAUSS_WEIGHTS[i] * Math.sqrt(R / (2 * r)) / Math.sqrt(1 - k * k * s2)
  }
  integral *= 0.25 * Math.PI
  return ((4 * Math.sqrt(q * q * R0 * R0 + r * r) * 2) / speed) * integral
}

/** 64-point Gauss-Legendre nodes and weights on [-1, 1], computed once by Newton's method. */
const { nodes: GAUSS_NODES, weights: GAUSS_WEIGHTS } = gaussLegendre(64)

function gaussLegendre(n: number): { nodes: Float64Array; weights: Float64Array } {
  const nodes = new Float64Array(n)
  const weights = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5))
    let derivative = 0
    for (let iteration = 0; iteration < 100; iteration++) {
      let p0 = 1
      let p1 = x
      for (let k = 2; k <= n; k++) {
        const p2 = ((2 * k - 1) * x * p1 - (k - 1) * p0) / k
        p0 = p1
        p1 = p2
      }
      derivative = (n * (x * p1 - p0)) / (x * x - 1)
      const step = p1 / derivative
      x -= step
      if (Math.abs(step) < 1e-16) break
    }
    nodes[i] = x
    weights[i] = 2 / ((1 - x * x) * derivative * derivative)
  }
  return { nodes, weights }
}

/** Canonical toroidal momentum P_phi = m (x v_y - y v_x) + q psi, kg m^2/s (conserved: the field is axisymmetric). */
export function canonicalToroidalMomentum(
  species: Species,
  params: TokamakParams,
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
): number {
  return species.mass * (x * vy - y * vx) + species.charge * tokamakPsi(params, Math.hypot(x, y), z)
}

/**
 * Follow a field line with classical 4th-order Runge-Kutta on dx/ds = B / |B|.
 * Calls `visit` with every point; stops after `steps` steps or when it returns false.
 */
export function traceFieldLine(
  field: Field,
  start: Vec3,
  ds: number,
  steps: number,
  visit: (x: number, y: number, z: number, index: number) => boolean | void,
): void {
  const out = new Float64Array(6)
  const unit = (x: number, y: number, z: number, k: Float64Array) => {
    field(x, y, z, 0, out)
    const n = Math.hypot(out[3], out[4], out[5])
    k[0] = out[3] / n
    k[1] = out[4] / n
    k[2] = out[5] / n
  }
  const k1 = new Float64Array(3)
  const k2 = new Float64Array(3)
  const k3 = new Float64Array(3)
  const k4 = new Float64Array(3)
  let [x, y, z] = start
  if (visit(x, y, z, 0) === false) return
  for (let i = 1; i <= steps; i++) {
    unit(x, y, z, k1)
    unit(x + 0.5 * ds * k1[0], y + 0.5 * ds * k1[1], z + 0.5 * ds * k1[2], k2)
    unit(x + 0.5 * ds * k2[0], y + 0.5 * ds * k2[1], z + 0.5 * ds * k2[2], k3)
    unit(x + ds * k3[0], y + ds * k3[1], z + ds * k3[2], k4)
    x += (ds / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])
    y += (ds / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
    z += (ds / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
    if (visit(x, y, z, i) === false) return
  }
}

/**
 * Measure the safety factor by tracing: start on the outboard mid-plane at minor
 * radius r0, follow the line for `poloidalTurns` poloidal turns and divide the
 * toroidal angle travelled by the poloidal angle travelled.
 */
export function measureSafetyFactor(params: TokamakParams, r0: number, poloidalTurns = 3, ds = 0.005): number {
  const field = tokamakField(params)
  let toroidal = 0
  let poloidal = 0
  let prevPhi = 0
  let prevTheta = 0
  const target = 2 * Math.PI * poloidalTurns
  traceFieldLine(field, [params.R0 + r0, 0, 0], ds, 50_000_000, (x, y, z, index) => {
    const phi = Math.atan2(y, x)
    const theta = Math.atan2(z, Math.hypot(x, y) - params.R0)
    if (index > 0) {
      toroidal += wrapAngle(phi - prevPhi)
      poloidal += wrapAngle(theta - prevTheta)
    }
    prevPhi = phi
    prevTheta = theta
    return Math.abs(poloidal) < target
  })
  return Math.abs(toroidal / poloidal)
}

// ---------------------------------------------------------------------------------
// Full-orbit diagnostics in the torus models
// ---------------------------------------------------------------------------------

export type OrbitStart = {
  species: Species
  /** Kinetic energy, J. */
  energy: number
  /** v_par / v at the start, -1 to 1. */
  pitch: number
  /** Start on the outboard mid-plane at this minor radius, m (0 = on the magnetic axis). */
  r0: number
}

export type OrbitSample = { t: number; R: number; Z: number; phi: number; vParallel: number }

export type OrbitReport = {
  steps: number
  time: number
  /** Time when the particle (not its guiding centre) first touched r = a, or null. */
  lostAt: number | null
  /** Guiding-centre vertical velocity: least-squares slope of Z(t) over the run, m/s. */
  verticalDrift: number
  /** Range of the guiding-centre minor radius after the first gyrations, m. */
  minorRadiusRange: [number, number]
  /** Number of bounces: reversals of v_par counted with hysteresis (see below). */
  bounces: number
  /** Mean time between bounces, s (NaN if fewer than three). */
  bouncePeriod: number
  /** max |E/E0 - 1| over the run. */
  energyError: number
  /** max |P_phi - P_phi0| / |q psi(a)|, tokamak field only (NaN otherwise). */
  momentumError: number
  /** Guiding-centre path in the poloidal plane, decimated to about `keep` points. */
  path: Array<OrbitSample>
}

/**
 * Launch a particle on the outboard mid-plane and push it with Boris in a torus field.
 * The velocity is v_par b + v_perp e, e perpendicular to b in the horizontal plane;
 * the guiding centre is shifted from the start point by one gyro-radius.
 *
 * Bounces are counted on the guiding-centre parallel velocity with hysteresis
 * (|v_par| must exceed 5 % of v between reversals): near a mirror point v_par
 * jitters through zero at the gyro-frequency, and counting raw sign changes
 * overcounts bounces several times over.
 */
export function runTorusOrbit(
  params: TorusParams | TokamakParams,
  start: OrbitStart,
  options: { duration: number; stepsPerTurn?: number; keep?: number; twisted?: boolean },
): OrbitReport {
  const twisted = options.twisted ?? 'q0' in params
  const field = twisted ? tokamakField(params as TokamakParams) : toroidalField(params)
  const { species } = start
  const qm = species.charge / species.mass
  const Bmax = (params.B0 * params.R0) / (params.R0 - params.a)
  const dt = (2 * Math.PI * species.mass) / (Math.abs(species.charge) * Bmax) / (options.stepsPerTurn ?? 40)
  const speed = Math.sqrt((2 * start.energy) / species.mass)
  const x0 = params.R0 + start.r0
  const f = new Float64Array(6)
  field(x0, 0, 0, 0, f)
  const bn = Math.hypot(f[3], f[4], f[5])
  const b = [f[3] / bn, f[4] / bn, f[5] / bn]
  const en = Math.hypot(b[0], b[1])
  const e = [b[1] / en, -b[0] / en, 0]
  const vPar = start.pitch * speed
  const vPerp = Math.sqrt(1 - start.pitch * start.pitch) * speed
  const state = createState(x0, 0, 0, vPar * b[0] + vPerp * e[0], vPar * b[1] + vPerp * e[1], vPar * b[2] + vPerp * e[2])
  staggerVelocity(state, qm, dt, field, 0)

  const tokamak = twisted ? (params as TokamakParams) : null
  const psiScale = tokamak ? Math.abs(species.charge * tokamakPsi(tokamak, tokamak.R0 + tokamak.a, 0)) : 1
  const momentum = () => {
    if (!tokamak) return Number.NaN
    // v is at n + 1/2: evaluate psi at x(n + 1/2) = x(n + 1) - v dt / 2 so both are centred.
    const hx = state[0] - 0.5 * dt * state[3]
    const hy = state[1] - 0.5 * dt * state[4]
    const hz = state[2] - 0.5 * dt * state[5]
    return canonicalToroidalMomentum(species, tokamak, hx, hy, hz, state[3], state[4])
  }
  const p0 = momentum()
  const steps = Math.ceil(options.duration / dt)
  const keep = options.keep ?? 4000
  const every = Math.max(1, Math.floor(steps / keep))
  const gc = new Float64Array(3)
  const path: Array<OrbitSample> = []
  let lostAt: number | null = null
  let rMin = Number.POSITIVE_INFINITY
  let rMax = Number.NEGATIVE_INFINITY
  // Least-squares sums for Z(t); the guiding-centre formula wobbles at the gyro-frequency
  // by about rho^2 / R, which a two-point difference would pick up.
  let sumT = 0
  let sumZ = 0
  let sumTT = 0
  let sumTZ = 0
  let energyError = 0
  let momentumError = 0
  let sign = Math.sign(vPar) || 1
  const reversals: Array<number> = []
  const threshold = 0.05 * speed
  let t = 0
  let i = 0
  for (; i < steps; i++) {
    // Field at x(n); diagnostics use x(n) with v(n - 1/2), then one Boris step.
    field(state[0], state[1], state[2], t, f)
    guidingCentre(qm, state[0], state[1], state[2], state[3], state[4], state[5], f[3], f[4], f[5], gc)
    const Rg = Math.hypot(gc[0], gc[1])
    const rg = Math.hypot(Rg - params.R0, gc[2])
    const vParNow = (state[3] * f[3] + state[4] * f[4] + state[5] * f[5]) / Math.hypot(f[3], f[4], f[5])
    if (sign > 0 ? vParNow < -threshold : vParNow > threshold) {
      sign = -sign
      reversals.push(t)
    }
    sumT += t
    sumZ += gc[2]
    sumTT += t * t
    sumTZ += t * gc[2]
    if (i > 2 * (options.stepsPerTurn ?? 40)) {
      rMin = Math.min(rMin, rg)
      rMax = Math.max(rMax, rg)
    }
    if (i % every === 0) path.push({ t, R: Rg, Z: gc[2], phi: Math.atan2(gc[1], gc[0]), vParallel: vParNow })
    borisStep(state, qm, dt, f[0], f[1], f[2], f[3], f[4], f[5])
    t += dt
    const v = Math.hypot(state[3], state[4], state[5])
    energyError = Math.max(energyError, Math.abs((v * v) / (speed * speed) - 1))
    if (tokamak) momentumError = Math.max(momentumError, Math.abs(momentum() - p0) / psiScale)
    const R = Math.hypot(state[0], state[1])
    if (Math.hypot(R - params.R0, state[2]) >= params.a) {
      lostAt = t
      i++
      break
    }
  }
  const bouncePeriod =
    reversals.length >= 3 ? (2 * (reversals[reversals.length - 1] - reversals[0])) / (reversals.length - 1) : Number.NaN
  const n = i
  const denominator = n * sumTT - sumT * sumT
  return {
    steps: i,
    time: t,
    lostAt,
    verticalDrift: n > 1 && denominator > 0 ? (n * sumTZ - sumT * sumZ) / denominator : 0,
    minorRadiusRange: [rMin, rMax],
    bounces: Math.floor(reversals.length / 2),
    bouncePeriod,
    energyError,
    momentumError: tokamak ? momentumError : Number.NaN,
    path,
  }
}

/** Trapped if the guiding-centre parallel velocity reversed at least twice. */
export function isTrapped(report: OrbitReport): boolean {
  return report.bounces >= 1
}
