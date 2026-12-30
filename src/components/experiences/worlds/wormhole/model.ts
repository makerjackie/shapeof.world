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
export function startOfArc(b: number, m: Metric) {
  if (b <= m.rho) return m.a
  if (!m.M) return Math.sqrt(b * b - m.rho * m.rho)
  // Invert y = x atan x − log(1+x²)/2. The derivative is atan x.
  // Start with the small-x expansion. Convexity puts the first Newton
  // update on the upper side of the root, then it converges from above.
  const y = (b - m.rho) / m.M
  let x = Math.sqrt(2*y)
  for (let i = 0; i < 7; i++) {
    const next = (y + .5*Math.log1p(x*x)) / Math.atan(x)
    if (next === x) break
    x = next
  }
  return m.a + x * m.M / k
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
function arc(b: number, from: number, to: number, min: number, m: Metric, { x, w } = full, nodes?: Float64Array) {
  let sum = 0
  for (let i = 0; i < x.length; i++) {
    const u = from + (to - from) * x[i], scale = 1 / (1 - u), s = u * scale
    let r = nodes?.[i]
    if (!r) {
      r = radius(min + s * s, m)
      if (nodes) nodes[i] = r
    }
    sum += w[i] * 2 * s * scale * scale / (r * Math.sqrt(Math.max(1e-20, (r - b) * (r + b))))
  }
  return sum * b * (to - from)
}

export function deflection(b: number, m: Metric = MOUTH) {
  if (b <= m.rho) throw new RangeError('Scattering requires b > ρ')
  return 2 * arc(b, 0, 1, startOfArc(b, m), m) - Math.PI
}

function toSky(l: number, b: number, min: number, far: number, m: Metric, rule = full, nodes?: Float64Array) {
  const u = 1 - 1 / (1 + Math.sqrt(Math.max(0, Math.abs(l) - min)))
  if (l > m.a) return arc(b, u, 1, min, m, rule, nodes)
  const length = m.a - Math.max(l, -m.a)
  const tube = b < m.rho ? length * b / (m.rho * Math.sqrt(m.rho ** 2 - b ** 2)) : 0
  return far + tube + (l < -m.a ? arc(b, 0, u, min, m, rule, nodes) : 0)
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
export const RANGE = 5
export const COUNT = 768

export class SkyMap {
  readonly data = new Float32Array(COUNT * 2)
  private readonly rays = Array.from(this.data, (_, i) => {
    const f = (i % COUNT + .125) / (COUNT - .875)
    return { b: i < COUNT ? 1 - f ** 2 : 1 + RANGE * f ** 2, min: 0, far: 0 }
  })
  // At b < 1 every ray starts its integral at ℓmin = 0. Within each
  // interval all 768 rays sample r(ℓ) at the same quadrature nodes.
  private readonly nodes = new Float64Array(full.x.length)
  private prepared = 0
  private last = NaN
  private width = NaN
  private halfLength = NaN
  private exterior = NaN

  // Work in units of ρ. The two curved exteriors simply translate when
  // the tube is pulled longer. Only the straight segment's angle changes.
  update(l: number, a = MOUTH.a, M = MOUTH.M) {
    if (this.last === l && this.width === M && this.halfLength === a) return false
    const metric = { rho: 1, M, a: 0 }
    if (this.width !== M) {
      this.prepared = 0
      this.width = M
      this.exterior = NaN
    }
    const station = Math.sign(l) * Math.max(0, Math.abs(l) - a)
    const length = Math.min(2 * a, Math.max(0, a - l))
    const r = radius(station, metric)
    if (this.exterior !== station) {
      // b = r sin θ. The outer row is sorted, so extend it only up to
      // the tangent ray, even while the bend is changing every frame.
      this.nodes.fill(0)
      while (this.prepared < this.rays.length && this.rays[this.prepared].b <= r) {
        const ray = this.rays[this.prepared++]
        ray.min = startOfArc(ray.b, metric)
        ray.far = arc(ray.b, 0, 1, ray.min, metric, full, ray.b < 1 ? this.nodes : undefined)
      }
      this.nodes.fill(0)
      for (let i = 0; i < this.data.length; i++) {
        const { b, min, far } = this.rays[i]
        this.angles[i] = b > r ? this.angles[i - 1]
          : toSky(station, b, min, far, metric, partial, b < 1 ? this.nodes : undefined)
      }
      if (Math.abs(station) > .01) {
        const rp = k * Math.atan(k * Math.abs(station) / M)
        this.grazing = [arc(r, 0, 1, Math.abs(station), metric), 1 / rp]
      }
      this.exterior = station
    }
    this.data.set(this.angles)
    if (length > 0) {
      for (let i = 0; i < COUNT; i++) {
        const { b } = this.rays[i]
        this.data[i] += length * b / Math.sqrt(1 - b * b)
      }
    }
    this.last = l
    this.halfLength = a
    return true
  }

  private angles = new Float32Array(COUNT * 2)

  // The two half-skies have equal φ at a grazing ray. With b as the
  // table coordinate the slope there is infinite. Interpolate in the
  // local direction instead, with dφ/dψ = 1/r′ at the tangent.
  grazing = [0, 1]
}

// Angular length from the turning point, or from ℓ = 0 for a transmitted
// ray. This finite version is shared by the camera and the shooting problem.
function distanceTo(b: number, l: number, min: number, m: Metric) {
  const u = 1 - 1 / (1 + Math.sqrt(Math.max(0, l - min)))
  const tube = b < m.rho ? Math.min(l, m.a) * b / (m.rho * Math.sqrt(m.rho ** 2 - b ** 2)) : 0
  return tube + arc(b, 0, u, min, m, partial)
}

/** Direct image of an object at a finite distance, not a point on the sky.
 * For endpoints on the same side, the shortest ray either stays on one
 * radial leg or goes around a turning point. Return its impact parameter
 * and whether it leaves the eye headed towards the throat. */
export function between(eye: number, target: number, angle: number, m: Metric = MOUTH) {
  const a = Math.abs(eye), b = Math.abs(target), near = Math.min(a, b)
  const opposite = eye * target <= 0
  const upper = opposite ? m.rho : radius(near, m)
  const tangent = opposite || near <= m.a ? Infinity : distanceTo(upper, Math.max(a, b), near, m)
  const wraps = angle > tangent
  let lo = wraps ? m.rho : 0, hi = upper
  if (!opposite && !wraps && angle > 0 && upper > m.rho) {
    // At b = ρ each leg measured from the throat is divergent, but
    // their difference is finite. Do not subtract two singular integrals.
    const safe = (l: number) => 1 - 1 / (1 + Math.sqrt(Math.max(0, l - m.a)))
    const grazing = Math.abs(arc(m.rho, safe(a), safe(b), m.a, m, full))
    if (angle > grazing) lo = m.rho
    else hi = m.rho
  }
  // The last secant also gives |db/dβ| for the meridional size of
  // a small object. It costs no additional quadratures.
  let previous = 0, angular = 0, derivative = 0
  for (let i = 0; i < 24; i++) {
    const impact = (lo + hi) / 2
    const start = startOfArc(impact, m)
    const first = distanceTo(impact, a, start, m)
    const last = distanceTo(impact, b, start, m)
    const delta = opposite || wraps ? first + last : Math.abs(first - last)
    if (i === 23 && delta !== angular) derivative = Math.abs((impact - previous) / (delta - angular))
    previous = impact
    angular = delta
    if ((delta < angle) !== wraps) lo = impact
    else hi = impact
  }
  return { impact: (lo + hi) / 2, inward: opposite || wraps || a >= b, derivative }
}
