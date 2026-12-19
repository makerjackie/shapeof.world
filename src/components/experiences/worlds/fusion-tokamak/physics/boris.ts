/**
 * The Boris pusher (J. P. Boris 1970; see Birdsall & Langdon, "Plasma Physics via
 * Computer Simulation", 1991, sec. 4-3, and Qin et al., Phys. Plasmas 20, 084503, 2013).
 *
 * Leapfrog in time: position x at step n, velocity v at n - 1/2. One step
 *   v- = v(n-1/2) + (q dt / 2m) E(x_n)          half electric kick
 *   v+ = rotate v- about B(x_n) by 2 atan(q |B| dt / 2m)
 *   v(n+1/2) = v+ + (q dt / 2m) E(x_n)          half electric kick
 *   x(n+1) = x(n) + v(n+1/2) dt
 *
 * In a pure magnetic field the rotation keeps |v| to rounding error, so a magnetic
 * field never does work in the simulation either (textbook: 洛伦兹力不做功). The
 * rotation angle per step is 2 atan(omega dt / 2) instead of omega dt, so the
 * computed gyro-period is slightly long; borisRotationAngle() gives the exact
 * discrete value and the tests check both.
 *
 * State layout: Float64Array [x, y, z, vx, vy, vz] in metres and metres per second.
 * The relativistic variant stores u = gamma v in the velocity slots instead.
 */
import { SPEED_OF_LIGHT } from './constants.ts'

/** Writes E (V/m) into out[0..2] and B (T) into out[3..5] at position (m) and time (s). */
export type Field = (x: number, y: number, z: number, t: number, out: Float64Array) => void

export function createState(x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0): Float64Array {
  return Float64Array.of(x, y, z, vx, vy, vz)
}

/** Velocity update only (kick, rotate, kick). `qm` is the signed charge-to-mass ratio, C/kg. */
export function borisVelocity(
  state: Float64Array,
  qm: number,
  dt: number,
  ex: number,
  ey: number,
  ez: number,
  bx: number,
  by: number,
  bz: number,
): void {
  const h = 0.5 * qm * dt
  const vx = state[3] + h * ex
  const vy = state[4] + h * ey
  const vz = state[5] + h * ez
  const tx = h * bx
  const ty = h * by
  const tz = h * bz
  const f = 2 / (1 + tx * tx + ty * ty + tz * tz)
  const px = vx + (vy * tz - vz * ty)
  const py = vy + (vz * tx - vx * tz)
  const pz = vz + (vx * ty - vy * tx)
  state[3] = vx + f * (py * tz - pz * ty) + h * ex
  state[4] = vy + f * (pz * tx - px * tz) + h * ey
  state[5] = vz + f * (px * ty - py * tx) + h * ez
}

/** One full Boris step with the fields already evaluated at the current position. */
export function borisStep(
  state: Float64Array,
  qm: number,
  dt: number,
  ex: number,
  ey: number,
  ez: number,
  bx: number,
  by: number,
  bz: number,
): void {
  borisVelocity(state, qm, dt, ex, ey, ez, bx, by, bz)
  state[0] += state[3] * dt
  state[1] += state[4] * dt
  state[2] += state[5] * dt
}

const scratch = new Float64Array(6)

/** Evaluate `field` at the particle and take one Boris step from time t to t + dt. */
export function pushParticle(state: Float64Array, qm: number, dt: number, field: Field, t: number): void {
  field(state[0], state[1], state[2], t, scratch)
  borisStep(state, qm, dt, scratch[0], scratch[1], scratch[2], scratch[3], scratch[4], scratch[5])
}

/**
 * Turn a velocity given at the same time as the position into v(-dt/2), the leapfrog
 * starting value: a backwards half step of the velocity only. Without it the orbit
 * starts with a phase error of half a step (harmless for pictures, visible in tests).
 */
export function staggerVelocity(state: Float64Array, qm: number, dt: number, field: Field, t: number): void {
  field(state[0], state[1], state[2], t, scratch)
  borisVelocity(state, qm, -0.5 * dt, scratch[0], scratch[1], scratch[2], scratch[3], scratch[4], scratch[5])
}

/** Exact rotation angle of one Boris step for gyro-frequency omega = |q| B / m (rad). */
export function borisRotationAngle(omega: number, dt: number): number {
  return 2 * Math.atan(0.5 * omega * dt)
}

/**
 * Relativistic Boris step. The velocity slots hold u = gamma v (m/s); `qm` uses the
 * rest mass. Rotation uses gamma at the half-kicked velocity (Boris 1970).
 */
export function relativisticBorisStep(
  state: Float64Array,
  qm: number,
  dt: number,
  ex: number,
  ey: number,
  ez: number,
  bx: number,
  by: number,
  bz: number,
): void {
  const c2 = SPEED_OF_LIGHT * SPEED_OF_LIGHT
  const h = 0.5 * qm * dt
  const ux = state[3] + h * ex
  const uy = state[4] + h * ey
  const uz = state[5] + h * ez
  const gammaMinus = Math.sqrt(1 + (ux * ux + uy * uy + uz * uz) / c2)
  const k = h / gammaMinus
  const tx = k * bx
  const ty = k * by
  const tz = k * bz
  const f = 2 / (1 + tx * tx + ty * ty + tz * tz)
  const px = ux + (uy * tz - uz * ty)
  const py = uy + (uz * tx - ux * tz)
  const pz = uz + (ux * ty - uy * tx)
  const nx = ux + f * (py * tz - pz * ty) + h * ex
  const ny = uy + f * (pz * tx - px * tz) + h * ey
  const nz = uz + f * (px * ty - py * tx) + h * ez
  state[3] = nx
  state[4] = ny
  state[5] = nz
  const gamma = Math.sqrt(1 + (nx * nx + ny * ny + nz * nz) / c2)
  state[0] += (nx / gamma) * dt
  state[1] += (ny / gamma) * dt
  state[2] += (nz / gamma) * dt
}

/** Relativistic version of pushParticle. */
export function pushParticleRelativistic(state: Float64Array, qm: number, dt: number, field: Field, t: number): void {
  field(state[0], state[1], state[2], t, scratch)
  relativisticBorisStep(state, qm, dt, scratch[0], scratch[1], scratch[2], scratch[3], scratch[4], scratch[5])
}

/** Lorentz factor of a relativistic state (u = gamma v in the velocity slots). */
export function stateGamma(state: Float64Array): number {
  const u2 = state[3] * state[3] + state[4] * state[4] + state[5] * state[5]
  return Math.sqrt(1 + u2 / (SPEED_OF_LIGHT * SPEED_OF_LIGHT))
}

/** Speed |v| of a non-relativistic state. */
export function stateSpeed(state: Float64Array): number {
  return Math.hypot(state[3], state[4], state[5])
}
