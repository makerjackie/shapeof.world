/** Pick an emitting region in the Ring chapter and find it again as the lens or eye moves. */
import { clamp } from './camera'
import type { GasView } from './engine'
import { follow, type Source, type Spot } from './trace'
import { dot, sum, unit, type V3 } from './turns'

export type Pick = Source | 'shadow' | 'sky' | 'multiple'

/** In Ring the camera hovers (beta = 0). This is the inverse of the shader's dirAt. */
export function pick(view: GasView, aspect: number, at: Spot): Pick {
  const { p, r, u, f, shift, tanY, mass } = view
  const n = unit(sum([1, f], [(at.x - shift[0]) * tanY * aspect, r], [(at.y - shift[1]) * tanY, u]))
  const hit = follow(p, n, mass)
  if (typeof hit === 'string') return hit
  // Only the primary and secondary images have a single matching path here.
  if (hit.crossing > 2) return 'multiple'
  return { r: hit.r, phi: hit.phi, upper: hit.upper }
}

export function sampleSource(eyeAzimuth: number): Source {
  const a = eyeAzimuth + Math.PI
  return { r: 4.8, phi: Math.atan2(Math.sin(a), Math.cos(a)), upper: true }
}

function project(view: GasView, aspect: number, n: V3): Spot | null {
  const depth = dot(n, view.f)
  if (depth <= .001) return null
  const { shift, r, u, tanY } = view
  return { x: dot(n, r) / depth / tanY / aspect + shift[0], y: dot(n, u) / depth / tanY + shift[1] }
}

/**
 * In the plane containing the hole, source and eye, a Schwarzschild light ray
 * obeys u'' = -u + 3 M u²/2, u = 1/r. Here M is the slider's mass fraction,
 * lengths use the full-mass Schwarzschild radius. Integrate along angle from
 * the eye, stopping if the ray escapes or falls inward past the photon sphere.
 */
function shoot(mass: number, arc: number, start: number, slope: number, samples?: Spot[]) {
  const steps = Math.ceil(arc / .04), h = arc / steps
  const acceleration = (u: number) => u * (1.5 * mass * u - 1)
  let u = start, v = slope
  for (let i = 0; i < steps; i++) {
    if (samples && !(i % 2)) samples.push({ x: -Math.cos(arc - i * h) / u, y: Math.sin(arc - i * h) / u })
    const a = acceleration(u), b = acceleration(u + v * h / 2)
    const c = acceleration(u + (v + a * h / 2) * h / 2), d = acceleration(u + (v + b * h / 2) * h)
    u += h * (v + (a + b + c) * h / 6)
    v += h * (a + 2 * b + 2 * c + d) / 6
    if (u <= 0) return 0
    if (1.5 * mass * u >= 1 && v > 0) return Infinity
  }
  return u
}

export type ImagePath = {
  /** Apparent position, and where the same disc location would appear without bending. */
  image: Spot | null
  straight: Spot | null
  /** Angular separation on the observer's sky, in degrees. */
  offset: number
  /** A section through the source, centre and eye, with the disc on the x axis. */
  section: Spot[]
  far: boolean
}

/** The two shortest paths. Occluded or unresolved lower images have no marker. */
export function locate(view: GasView, aspect: number, source: Source): ImagePath | null {
  const { p, mass } = view, { r, phi, upper } = source
  if (!upper && mass < .001) return null
  const eye = unit(p), radius = Math.hypot(...p), radial: V3 = [Math.cos(phi), Math.sin(phi), 0]
  const cosine = clamp(dot(radial, eye), -1, 1)
  const angle = Math.acos(cosine), arc = upper ? angle : Math.PI * 2 - angle
  const direct = unit(sum([r, radial], [-1, p]))
  // Launch more steeply inwards to hit a smaller radius. The upper ray is
  // bounded by the straight solution at the Ring camera's 4.5° minimum tilt.
  let lo = -2, hi = upper ? 8 : .5 / mass
  for (let i = 0; i < 29; i++) {
    const slope = (lo + hi) / 2
    if (shoot(mass, arc, 1 / radius, slope) < 1 / r) lo = slope
    else hi = slope
  }
  const section: Spot[] = []
  const end = shoot(mass, arc, 1 / radius, hi, section)
  if (Math.abs(end * r - 1) > .01) return null
  section.push({ x: -r, y: 0 })
  if (!upper) for (const point of section) point.y *= -1
  const tangent = unit(sum([1, radial], [-cosine, eye]))
  const ray = mass === 0 ? direct : unit(sum([-hi * radius / Math.sqrt(1 - mass / radius), eye], [upper ? 1 : -1, tangent]))
  if (!upper) {
    // A ray from below can run into the near side first. Do not pin another
    // image just because it lies a fraction of a pixel away from this one.
    const hit = follow(p, ray, mass)
    if (typeof hit === 'string' || hit.crossing !== 2 || Math.abs(hit.r - r) > .25) return null
  }
  return {
    image: project(view, aspect, ray), straight: project(view, aspect, direct), section, far: cosine < 0,
    offset: Math.acos(clamp(dot(ray, direct), -1, 1)) * 180 / Math.PI,
  }
}
