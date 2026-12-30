/**
 * James et al. (2015), eqs. (1), (2), (5), (A.5–7). Units are metres,
 * c = 1. The camera looks along increasing proper distance, from negative
 * ℓ (the garden) to positive ℓ (the pass). See SOURCES.md.
 */
export type Metric = { rho: number; a: number; M: number }
export const MOUTH: Metric = { rho: 1, a: 0.008, M: 0.018 }
export const START = -1.85
export const END = 2.8
const k = 2 / Math.PI

/** The Ellis profile (M = 0) is a separate solution used for comparison. */
export function radius(l: number, { rho, a, M }: Metric = MOUTH) {
  if (M === 0) return Math.hypot(l, rho)
  const x = k * Math.max(0, Math.abs(l) - a) / M
  return rho + M * (x * Math.atan(x) - .5 * Math.log1p(x * x))
}

/** Exterior turning point r(ℓ) = b. Rays with b < ρ have none. */
function startOfArc(b: number, m: Metric) {
  if (b <= m.rho) return m.a
  if (!m.M) return Math.sqrt(b * b - m.rho * m.rho)
  let lo = m.a, hi = m.a + b + m.M
  while (radius(hi, m) < b) hi *= 2
  for (let i = 0; i < 49; i++) {
    const mid = (lo + hi) / 2
    if (radius(mid, m) < b) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

// Gauss–Legendre nodes and weights on [0,1]. No sample falls on the turning point.
function quadrature(n: number) {
  const x = new Float64Array(n), w = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let z = Math.cos(Math.PI * (i + .75) / (n + .5)), derivative = 0
    for (let j = 0; j < 8; j++) {
      let a = 1, b = z
      for (let d = 2; d <= n; d++) [a, b] = [b, ((2 * d - 1) * z * b - (d - 1) * a) / d]
      derivative = n * (a - z * b) / (1 - z * z)
      z -= b / derivative
    }
    x[i] = (1 + z) / 2
    w[i] = 1 / ((1 - z * z) * derivative * derivative)
  }
  return { x, w }
}
const full = quadrature(48), partial = quadrature(16)

/**
 * A ray and the centre define a great circle, so only one angle is needed.
 * dφ/dℓ = ±b/(r√(r²−b²)). The substitution ℓ = ℓmin + (u/(1−u))²
 * regularises both the turning point and the infinite tail of each ray.
 */
function arc(b: number, from: number, to: number, min: number, m: Metric, { x, w } = full) {
  let sum = 0
  for (let i = 0; i < x.length; i++) {
    const u = from + (to - from) * x[i], scale = 1 / (1 - u), s = u * scale
    const r = radius(min + s * s, m)
    sum += w[i] * 2 * s * scale * scale / (r * Math.sqrt(Math.max(1e-20, (r - b) * (r + b))))
  }
  return sum * b * (to - from)
}

export function deflection(b: number, m: Metric = MOUTH) {
  if (b <= m.rho) throw new RangeError('Scattering requires b > ρ')
  return 2 * arc(b, 0, 1, startOfArc(b, m), m) - Math.PI
}

function toSky(l: number, b: number, min: number, far: number, m: Metric, rule = full) {
  const u = 1 - 1 / (1 + Math.sqrt(Math.max(0, Math.abs(l) - min)))
  if (l > m.a) return arc(b, u, 1, min, m, rule)
  const length = m.a - Math.max(l, -m.a)
  const tube = b < m.rho ? length * b / (m.rho * Math.sqrt(m.rho ** 2 - b ** 2)) : 0
  return far + tube + (l < -m.a ? arc(b, 0, u, min, m, rule) : 0)
}

/** Trace the forward hemisphere, 0 ≤ theta < π/2. Exactly on the
 * critical curve, the ray tends to a circular orbit and hits neither sky. */
export function trace(l: number, theta: number, m: Metric = MOUTH) {
  const b = radius(l, m) * Math.sin(theta)
  if (l < -m.a && Math.abs(b - m.rho) <= 2 * Number.EPSILON * m.rho) {
    throw new RangeError('A critical ray has no endpoint on either sky')
  }
  const min = startOfArc(b, m)
  const snow = l >= -m.a || b < m.rho
  return { b, snow, phi: toSky(l, b, min, arc(b, 0, 1, min, m), m) }
}

// Two independent rows. A hardware filter must never interpolate across b = ρ.
// The outer row goes out to b = ρ + RANGE. Concentrate samples quadratically
// on either side of the critical curve where an image can wrap many times.
export const RANGE = 3
export const COUNT = 768

export class SkyMap {
  readonly data = new Float32Array(COUNT * 2)
  private rays = Array.from(this.data, (_, i) => {
    const f = (i % COUNT + .125) / (COUNT - .875)
    const b = i < COUNT ? 1 - f ** 2 : 1 + RANGE * f ** 2
    const min = startOfArc(b, MOUTH)
    return { b, min, far: arc(b, 0, 1, min, MOUTH) }
  })
  private last = NaN

  update(l: number) {
    if (this.last === l) return false
    this.last = l
    const r = radius(l)
    for (let i = 0; i < this.data.length; i++) {
      const { b, min, far } = this.rays[i]
      this.data[i] = b > r ? this.data[i - 1] : toSky(l, b, min, far, MOUTH, partial)
    }
    return true
  }
}
