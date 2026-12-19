/**
 * Electric and magnetic field models, SI units. Every magnetic field here is
 * divergence-free by construction (checked numerically in fields.test.ts): a field
 * with a small spurious divergence makes guiding centres creep, and banana orbits
 * slowly turn into something they are not (C0 report, section 4.1).
 *
 * Coordinates: x, y horizontal, z up. For the torus models the major axis is z,
 * R = sqrt(x^2 + y^2) is the major radius, phi the toroidal angle (counter-clockwise
 * seen from +z) and r the minor radius measured from the magnetic axis (R0, 0).
 */
import type { Field } from './boris.ts'
import { VACUUM_PERMEABILITY } from './constants.ts'
import { ellipticKE } from './math.ts'

export type Vec3 = readonly [number, number, number]

const ZERO: Vec3 = [0, 0, 0]

/** Uniform, static E (V/m) and B (T). */
export function uniformField(B: Vec3, E: Vec3 = ZERO): Field {
  const [ex, ey, ez] = E
  const [bx, by, bz] = B
  return (_x, _y, _z, _t, out) => {
    out[0] = ex
    out[1] = ey
    out[2] = ez
    out[3] = bx
    out[4] = by
    out[5] = bz
  }
}

/** Sum of several fields (for example two coils, or a coil plus a uniform E). */
export function sumFields(...fields: Array<Field>): Field {
  const part = new Float64Array(6)
  return (x, y, z, t, out) => {
    out.fill(0)
    for (const field of fields) {
      field(x, y, z, t, part)
      for (let k = 0; k < 6; k++) out[k] += part[k]
    }
  }
}

// ---------------------------------------------------------------------------------
// Magnetic mirror (straight magnetic bottle)
// ---------------------------------------------------------------------------------

export type MirrorParams = {
  /** Field on axis at the centre (the minimum), T. */
  B0: number
  /** Mirror ratio Bmax / Bmin, reached on axis at z = +-halfLength. */
  mirrorRatio: number
  /** Distance from the centre to each mirror throat, m. Particles past it are lost. */
  halfLength: number
}

/**
 * Paraxial mirror: Bz = B0 (1 + (M - 1) z^2 / L^2) on and near the axis, with the
 * radial field Br = -(r / 2) dBz/dz that makes div B vanish exactly. The curl does
 * not vanish off axis (it stands for a small volume current), an error of order
 * (r / L)^2 that is negligible for gyro-radii far below L. Use coilPairField for
 * the exact vacuum field of two real coils.
 */
export function mirrorField(params: MirrorParams): Field {
  const { B0, mirrorRatio, halfLength } = params
  const k = (B0 * (mirrorRatio - 1)) / (halfLength * halfLength)
  return (x, y, z, _t, out) => {
    out[0] = 0
    out[1] = 0
    out[2] = 0
    out[3] = -k * x * z
    out[4] = -k * y * z
    out[5] = B0 + k * z * z
  }
}

/** On-axis |B| of the paraxial mirror. */
export function mirrorFieldOnAxis(params: MirrorParams, z: number): number {
  const { B0, mirrorRatio, halfLength } = params
  return B0 * (1 + ((mirrorRatio - 1) * z * z) / (halfLength * halfLength))
}

/**
 * Radius at height z of the field line that crosses the mid-plane at radius r0.
 * Flux conservation in the paraxial field: r(z) = r0 sqrt(B0 / Bz(z)), exact for
 * this field model.
 */
export function mirrorFieldLineRadius(params: MirrorParams, r0: number, z: number): number {
  return r0 * Math.sqrt(params.B0 / mirrorFieldOnAxis(params, z))
}

// ---------------------------------------------------------------------------------
// Circular current loops (exact Biot-Savart) and a two-coil mirror
// ---------------------------------------------------------------------------------

export type Loop = {
  /** Loop radius, m. */
  radius: number
  /** Current, A; positive circulates counter-clockwise seen from +z (field +z inside). */
  current: number
  /** Height of the loop plane, m (loop centred on the z axis). */
  z0: number
}

/**
 * Exact field of a thin circular loop with complete elliptic integrals
 * (Simpson, Lane, Immer & Youngquist, "Simple analytic expressions for the magnetic
 * field of a circular current loop", NASA Kennedy Space Center, 2001).
 */
export function loopField(loop: Loop): Field {
  const a = loop.radius
  const c = (VACUUM_PERMEABILITY * loop.current) / Math.PI
  const axisLimit = 1e-4 * a
  return (x, y, z, _t, out) => {
    const zeta = z - loop.z0
    const rho2 = x * x + y * y
    const rho = Math.sqrt(rho2)
    const r2 = rho2 + zeta * zeta
    out[0] = 0
    out[1] = 0
    out[2] = 0
    if (rho < axisLimit) {
      // Paraxial limit: Bz(axis) and Br = -(rho / 2) dBz/dz.
      const s2 = a * a + zeta * zeta
      const s = Math.sqrt(s2)
      const bAxis = (VACUUM_PERMEABILITY * loop.current * a * a) / (2 * s2 * s)
      const br = (0.75 * VACUUM_PERMEABILITY * loop.current * a * a * zeta) / (s2 * s2 * s)
      out[3] = br * x
      out[4] = br * y
      out[5] = bAxis
      return
    }
    const alpha2 = a * a + r2 - 2 * a * rho
    const beta2 = a * a + r2 + 2 * a * rho
    const beta = Math.sqrt(beta2)
    const m = 1 - alpha2 / beta2
    const { K, E } = ellipticKE(m)
    const common = c / (2 * alpha2 * beta)
    const bRhoOverRho = (common * zeta * ((a * a + r2) * E - alpha2 * K)) / rho2
    out[3] = bRhoOverRho * x
    out[4] = bRhoOverRho * y
    out[5] = common * ((a * a - r2) * E + alpha2 * K)
  }
}

/** Two equal coaxial loops at z = +-separation / 2 carrying the same current. */
export function coilPairField(radius: number, current: number, separation: number): Field {
  return sumFields(
    loopField({ radius, current, z0: -0.5 * separation }),
    loopField({ radius, current, z0: 0.5 * separation }),
  )
}

// ---------------------------------------------------------------------------------
// Tori
// ---------------------------------------------------------------------------------

export type TorusParams = {
  /** Major radius of the magnetic axis, m. */
  R0: number
  /** Minor radius of the plasma boundary (the wall in these models), m. */
  a: number
  /** Toroidal field at R0, T. Positive points along +phi. */
  B0: number
}

/**
 * Toroidal field only: B_phi = B0 R0 / R, the vacuum field of an ideal toroidal
 * solenoid (coils evenly spread, no ripple). Its gradient and the curvature of the
 * field lines make ions and electrons drift vertically in opposite directions.
 */
export function toroidalField(params: TorusParams): Field {
  const F = params.B0 * params.R0
  return (x, y, _z, _t, out) => {
    const R2 = x * x + y * y
    out[0] = 0
    out[1] = 0
    out[2] = 0
    // B_phi phi-hat with phi-hat = (-y, x, 0) / R and B_phi = F / R.
    out[3] = (-F * y) / R2
    out[4] = (F * x) / R2
    out[5] = 0
  }
}

export type TokamakParams = TorusParams & {
  /** Safety factor on the magnetic axis. */
  q0: number
  /** Safety-factor parameter at r = a (see safetyFactorParameter). */
  qa: number
}

/**
 * Analytic, circular-cross-section tokamak field (a teaching model, not a solved
 * equilibrium). Toroidal part B0 R0 / R as above; poloidal part from a flux function
 * psi(r) with dpsi/dr = B0 r / q(r):
 *   B_R = -(1/R) dpsi/dZ = -B0 Z / (q R),   B_Z = (1/R) dpsi/dR = B0 (R - R0) / (q R)
 * so div B = 0 exactly and the flux surfaces are circles about (R0, 0). With
 * q(r) = q0 + (qa - q0)(r/a)^2 the true field-line safety factor is
 * q(r) / sqrt(1 - (r/R0)^2) (fieldLineSafetyFactor). Same construction as the C0
 * feasibility script and GinyuSpecialForce/tokamak (MIT).
 */
export function tokamakField(params: TokamakParams): Field {
  const { R0, a, B0, q0, qa } = params
  const F = B0 * R0
  const c = (qa - q0) / (a * a)
  return (x, y, z, _t, out) => {
    const R2 = x * x + y * y
    const R = Math.sqrt(R2)
    const dR = R - R0
    const q = q0 + c * (dR * dR + z * z)
    const k = B0 / (q * R)
    const BR = -k * z
    const BZ = k * dR
    const cx = x / R
    const cy = y / R
    const Bphi = F / R
    out[0] = 0
    out[1] = 0
    out[2] = 0
    out[3] = BR * cx - Bphi * cy
    out[4] = BR * cy + Bphi * cx
    out[5] = BZ
  }
}

/** q(r) = q0 + (qa - q0)(r/a)^2, the parameter profile of tokamakField. */
export function safetyFactorParameter(params: TokamakParams, r: number): number {
  return params.q0 + ((params.qa - params.q0) * r * r) / (params.a * params.a)
}

/**
 * Field-line safety factor of tokamakField on the flux surface of minor radius r:
 * (1/2pi) times the integral of B_phi / (R B_p) along the poloidal circle, which for
 * this model is q(r) R0 / sqrt(R0^2 - r^2). Toroidal turns per poloidal turn.
 */
export function fieldLineSafetyFactor(params: TokamakParams, r: number): number {
  return safetyFactorParameter(params, r) / Math.sqrt(1 - (r / params.R0) ** 2)
}

/** Poloidal flux function psi (T m^2 per radian) of tokamakField; zero on the axis. */
export function tokamakPsi(params: TokamakParams, R: number, Z: number): number {
  const { R0, a, B0, q0, qa } = params
  const r2 = (R - R0) ** 2 + Z * Z
  const c = (qa - q0) / (a * a)
  if (Math.abs(c) < 1e-300) return (B0 * r2) / (2 * q0)
  return (B0 / (2 * c)) * Math.log((q0 + c * r2) / q0)
}

/** Major radius R and minor radius r of a point. */
export function torusCoordinates(R0: number, x: number, y: number, z: number): { R: number; r: number } {
  const R = Math.hypot(x, y)
  return { R, r: Math.hypot(R - R0, z) }
}

/** |B| of the toroidal part alone at major radius R. */
export function toroidalFieldStrength(params: TorusParams, R: number): number {
  return (params.B0 * params.R0) / R
}
