/**
 * Batch Boris pusher for thousands of particles: structure-of-arrays Float64Array
 * storage and one specialised loop per field model, with the field written inline so
 * V8 keeps each loop monomorphic. Same update as boris.ts (checked against it in
 * batch.test.ts); no allocation inside pushBatch.
 *
 * Loop order matters: the outer loop runs over steps and the inner one over particles.
 * Consecutive iterations are then independent particles, so the CPU overlaps their
 * square roots and divisions. Running all steps of one particle first makes every step
 * wait for the previous one and was 2 to 3.5 times slower on the M1 mini (measured,
 * see the scaffold report). Throughput: physics/bench.ts.
 */

export type BatchFieldModel =
  | { kind: 'uniform'; ex: number; ey: number; ez: number; bx: number; by: number; bz: number }
  /** Paraxial mirror, see fields.ts mirrorField. */
  | { kind: 'mirror'; B0: number; mirrorRatio: number; halfLength: number }
  /** B_phi = B0 R0 / R only, see fields.ts toroidalField. */
  | { kind: 'toroidal'; R0: number; B0: number }
  /** Analytic tokamak, see fields.ts tokamakField. */
  | { kind: 'tokamak'; R0: number; a: number; B0: number; q0: number; qa: number }

export type LossBoundary =
  | { kind: 'none' }
  /** Lost once |z| > halfLength (out through a mirror throat). */
  | { kind: 'mirror-ends'; halfLength: number }
  /** Lost once the minor radius reaches a (hit the wall). */
  | { kind: 'torus-wall'; R0: number; a: number }

export class ParticleBatch {
  readonly capacity: number
  count = 0
  readonly x: Float64Array
  readonly y: Float64Array
  readonly z: Float64Array
  readonly vx: Float64Array
  readonly vy: Float64Array
  readonly vz: Float64Array
  /** Signed charge-to-mass ratio, C/kg. */
  readonly qm: Float64Array
  /** 1 while the particle is inside; 0 once a loss boundary removed it. */
  readonly alive: Uint8Array
  /** Simulation time at which the particle was found outside (NaN while alive), s. */
  readonly lostAt: Float64Array

  constructor(capacity: number) {
    this.capacity = capacity
    this.x = new Float64Array(capacity)
    this.y = new Float64Array(capacity)
    this.z = new Float64Array(capacity)
    this.vx = new Float64Array(capacity)
    this.vy = new Float64Array(capacity)
    this.vz = new Float64Array(capacity)
    this.qm = new Float64Array(capacity)
    this.alive = new Uint8Array(capacity)
    this.lostAt = new Float64Array(capacity).fill(Number.NaN)
  }

  /** Add one particle; the velocity is taken as v(n - 1/2). Returns its index. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, qm: number): number {
    if (this.count >= this.capacity) throw new RangeError('particle batch is full')
    const i = this.count++
    this.x[i] = x
    this.y[i] = y
    this.z[i] = z
    this.vx[i] = vx
    this.vy[i] = vy
    this.vz[i] = vz
    this.qm[i] = qm
    this.alive[i] = 1
    this.lostAt[i] = Number.NaN
    return i
  }

  clear(): void {
    this.count = 0
  }

  aliveCount(): number {
    let n = 0
    for (let i = 0; i < this.count; i++) n += this.alive[i]
    return n
  }

  /** Copy positions of all particles into a Float32Array (x, y, z interleaved), scaled. */
  writePositions(target: Float32Array, scale = 1): void {
    for (let i = 0; i < this.count; i++) {
      target[3 * i] = this.x[i] * scale
      target[3 * i + 1] = this.y[i] * scale
      target[3 * i + 2] = this.z[i] * scale
    }
  }
}

/** Boundary as plain numbers so the kernels test it inline. mode: 0 none, 1 mirror ends, 2 torus wall. */
type Limits = { mode: number; zLimit: number; wallR0: number; wallA2: number }

function aliveCount(alive: Uint8Array, n: number): number {
  let count = 0
  for (let i = 0; i < n; i++) count += alive[i]
  return count
}

function limits(boundary: LossBoundary): Limits {
  if (boundary.kind === 'mirror-ends') return { mode: 1, zLimit: boundary.halfLength, wallR0: 0, wallA2: 0 }
  if (boundary.kind === 'torus-wall') return { mode: 2, zLimit: 0, wallR0: boundary.R0, wallA2: boundary.a * boundary.a }
  return { mode: 0, zLimit: 0, wallR0: 0, wallA2: 0 }
}

/**
 * Advance every live particle by `steps` Boris steps of length dt, starting at time
 * t0. Fields here are static, so t0 only stamps losses. A particle is tested against
 * the boundary before each step; once outside it is frozen and lostAt records the
 * time (accurate to one step). Returns the particle-steps done.
 */
export function pushBatch(
  batch: ParticleBatch,
  field: BatchFieldModel,
  dt: number,
  steps: number,
  t0 = 0,
  boundary: LossBoundary = { kind: 'none' },
): number {
  const bounds = limits(boundary)
  switch (field.kind) {
    case 'uniform':
      return pushUniform(batch, field, dt, steps, t0, bounds)
    case 'mirror':
      return pushMirror(batch, field, dt, steps, t0, bounds)
    case 'toroidal':
      return pushToroidal(batch, field, dt, steps, t0, bounds)
    case 'tokamak':
      return pushTokamak(batch, field, dt, steps, t0, bounds)
  }
}

function pushUniform(
  b: ParticleBatch,
  f: Extract<BatchFieldModel, { kind: 'uniform' }>,
  dt: number,
  steps: number,
  t0: number,
  bounds: Limits,
): number {
  const { x, y, z, vx, vy, vz, qm, alive, lostAt } = b
  const n = b.count
  const { mode, zLimit, wallR0, wallA2 } = bounds
  // Particle-steps done, counted from the losses rather than with a counter in the hot loop.
  let work = aliveCount(alive, n) * steps
  for (let k = 0; k < steps; k++) {
    for (let i = 0; i < n; i++) {
      if (alive[i] === 0) continue
      const px = x[i]
      const py = y[i]
      const pz = z[i]
      if (mode !== 0) {
        let outside = false
        if (mode === 1) outside = pz > zLimit || pz < -zLimit
        else {
          const d = Math.sqrt(px * px + py * py) - wallR0
          outside = d * d + pz * pz >= wallA2
        }
        if (outside) {
          alive[i] = 0
          lostAt[i] = t0 + k * dt
          work -= steps - k
          continue
        }
      }
      const h = 0.5 * qm[i] * dt
      const tx = h * f.bx
      const ty = h * f.by
      const tz = h * f.bz
      const s = 2 / (1 + tx * tx + ty * ty + tz * tz)
      const ax = vx[i] + h * f.ex
      const ay = vy[i] + h * f.ey
      const az = vz[i] + h * f.ez
      const cx = ax + (ay * tz - az * ty)
      const cy = ay + (az * tx - ax * tz)
      const cz = az + (ax * ty - ay * tx)
      const ux = ax + s * (cy * tz - cz * ty) + h * f.ex
      const uy = ay + s * (cz * tx - cx * tz) + h * f.ey
      const uz = az + s * (cx * ty - cy * tx) + h * f.ez
      vx[i] = ux
      vy[i] = uy
      vz[i] = uz
      x[i] = px + ux * dt
      y[i] = py + uy * dt
      z[i] = pz + uz * dt
    }
  }
  return work
}

function pushMirror(
  b: ParticleBatch,
  f: Extract<BatchFieldModel, { kind: 'mirror' }>,
  dt: number,
  steps: number,
  t0: number,
  bounds: Limits,
): number {
  const { x, y, z, vx, vy, vz, qm, alive, lostAt } = b
  const n = b.count
  const B0 = f.B0
  const kk = (f.B0 * (f.mirrorRatio - 1)) / (f.halfLength * f.halfLength)
  const { mode, zLimit, wallR0, wallA2 } = bounds
  // Particle-steps done, counted from the losses rather than with a counter in the hot loop.
  let work = aliveCount(alive, n) * steps
  for (let k = 0; k < steps; k++) {
    for (let i = 0; i < n; i++) {
      if (alive[i] === 0) continue
      const px = x[i]
      const py = y[i]
      const pz = z[i]
      if (mode !== 0) {
        let outside = false
        if (mode === 1) outside = pz > zLimit || pz < -zLimit
        else {
          const d = Math.sqrt(px * px + py * py) - wallR0
          outside = d * d + pz * pz >= wallA2
        }
        if (outside) {
          alive[i] = 0
          lostAt[i] = t0 + k * dt
          work -= steps - k
          continue
        }
      }
      const h = 0.5 * qm[i] * dt
      const tx = -h * kk * px * pz
      const ty = -h * kk * py * pz
      const tz = h * (B0 + kk * pz * pz)
      const s = 2 / (1 + tx * tx + ty * ty + tz * tz)
      const ux0 = vx[i]
      const uy0 = vy[i]
      const uz0 = vz[i]
      const cx = ux0 + (uy0 * tz - uz0 * ty)
      const cy = uy0 + (uz0 * tx - ux0 * tz)
      const cz = uz0 + (ux0 * ty - uy0 * tx)
      const ux = ux0 + s * (cy * tz - cz * ty)
      const uy = uy0 + s * (cz * tx - cx * tz)
      const uz = uz0 + s * (cx * ty - cy * tx)
      vx[i] = ux
      vy[i] = uy
      vz[i] = uz
      x[i] = px + ux * dt
      y[i] = py + uy * dt
      z[i] = pz + uz * dt
    }
  }
  return work
}

function pushToroidal(
  b: ParticleBatch,
  f: Extract<BatchFieldModel, { kind: 'toroidal' }>,
  dt: number,
  steps: number,
  t0: number,
  bounds: Limits,
): number {
  const { x, y, z, vx, vy, vz, qm, alive, lostAt } = b
  const n = b.count
  const F = f.B0 * f.R0
  const { mode, zLimit, wallR0, wallA2 } = bounds
  // Particle-steps done, counted from the losses rather than with a counter in the hot loop.
  let work = aliveCount(alive, n) * steps
  for (let k = 0; k < steps; k++) {
    for (let i = 0; i < n; i++) {
      if (alive[i] === 0) continue
      const px = x[i]
      const py = y[i]
      const pz = z[i]
      const R2 = px * px + py * py
      if (mode !== 0) {
        let outside = false
        if (mode === 1) outside = pz > zLimit || pz < -zLimit
        else {
          const d = Math.sqrt(R2) - wallR0
          outside = d * d + pz * pz >= wallA2
        }
        if (outside) {
          alive[i] = 0
          lostAt[i] = t0 + k * dt
          work -= steps - k
          continue
        }
      }
      const g = (0.5 * qm[i] * dt * F) / R2
      const tx = -g * py
      const ty = g * px
      const s = 2 / (1 + tx * tx + ty * ty)
      const ux0 = vx[i]
      const uy0 = vy[i]
      const uz0 = vz[i]
      const cx = ux0 - uz0 * ty
      const cy = uy0 + uz0 * tx
      const cz = uz0 + (ux0 * ty - uy0 * tx)
      const ux = ux0 - s * cz * ty
      const uy = uy0 + s * cz * tx
      const uz = uz0 + s * (cx * ty - cy * tx)
      vx[i] = ux
      vy[i] = uy
      vz[i] = uz
      x[i] = px + ux * dt
      y[i] = py + uy * dt
      z[i] = pz + uz * dt
    }
  }
  return work
}

function pushTokamak(
  b: ParticleBatch,
  f: Extract<BatchFieldModel, { kind: 'tokamak' }>,
  dt: number,
  steps: number,
  t0: number,
  bounds: Limits,
): number {
  const { x, y, z, vx, vy, vz, qm, alive, lostAt } = b
  const n = b.count
  const F = f.B0 * f.R0
  const R0 = f.R0
  const B0 = f.B0
  const q0 = f.q0
  const c = (f.qa - f.q0) / (f.a * f.a)
  const { mode, zLimit, wallR0, wallA2 } = bounds
  // Particle-steps done, counted from the losses rather than with a counter in the hot loop.
  let work = aliveCount(alive, n) * steps
  for (let k = 0; k < steps; k++) {
    for (let i = 0; i < n; i++) {
      if (alive[i] === 0) continue
      const px = x[i]
      const py = y[i]
      const pz = z[i]
      const R = Math.sqrt(px * px + py * py)
      if (mode !== 0) {
        let outside = false
        if (mode === 1) outside = pz > zLimit || pz < -zLimit
        else {
          const d = R - wallR0
          outside = d * d + pz * pz >= wallA2
        }
        if (outside) {
          alive[i] = 0
          lostAt[i] = t0 + k * dt
          work -= steps - k
          continue
        }
      }
      const h = 0.5 * qm[i] * dt
      const dR = R - R0
      const kq = B0 / ((q0 + c * (dR * dR + pz * pz)) * R)
      const BR = -kq * pz
      const cxR = px / R
      const cyR = py / R
      const Bphi = F / R
      const tx = h * (BR * cxR - Bphi * cyR)
      const ty = h * (BR * cyR + Bphi * cxR)
      const tz = h * kq * dR
      const s = 2 / (1 + tx * tx + ty * ty + tz * tz)
      const ux0 = vx[i]
      const uy0 = vy[i]
      const uz0 = vz[i]
      const cx = ux0 + (uy0 * tz - uz0 * ty)
      const cy = uy0 + (uz0 * tx - ux0 * tz)
      const cz = uz0 + (ux0 * ty - uy0 * tx)
      const ux = ux0 + s * (cy * tz - cz * ty)
      const uy = uy0 + s * (cz * tx - cx * tz)
      const uz = uz0 + s * (cx * ty - cy * tx)
      vx[i] = ux
      vy[i] = uy
      vz[i] = uz
      x[i] = px + ux * dt
      y[i] = py + uy * dt
      z[i] = pz + uz * dt
    }
  }
  return work
}
