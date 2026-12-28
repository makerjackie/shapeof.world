/** Follows a single ray the way the shader does, to find what a point on the screen shows. Used to pin the labels. */
import type { GasView, V3 } from './engine'

/** A place on the ideal disc. Fixed in space, not attached to a gas particle. */
export type Source = { r: number; phi: number; upper: boolean }
export type Hit = Source & { far: boolean; crossing: number }
const INNER = 3, OUTER = 13

/** What the eye sees in direction n: a spot on the disc, the shadow, or the sky. */
export function follow(p: V3, n: V3, mass: number): Hit | 'shadow' | 'sky' {
  let [x, y, z] = p, r = Math.hypot(x, y, z), crossing = 0
  const s = Math.sqrt(1 - mass / r), k = (x * n[0] + y * n[1] + z * n[2]) / (r * r) * (s - 1)
  let vx = n[0] + x * k, vy = n[1] + y * k, vz = n[2] + z * k
  const h2 = (y * vz - z * vy) ** 2 + (z * vx - x * vz) ** 2 + (x * vy - y * vx) ** 2
  for (let i = 0; i < 900; i++) {
    r = Math.hypot(x, y, z)
    const out = x * vx + y * vy + z * vz
    if (r < 1.5 * mass && out < 0) return 'shadow'
    if (r > 15 && out > 0) return 'sky'
    const h = Math.max(.02, r * .03), a = -1.5 * mass * h2 / r ** 5 * h * .5
    vx += x * a; vy += y * a; vz += z * a
    const nx = x + vx * h, ny = y + vy * h, nz = z + vz * h, b = -1.5 * mass * h2 / Math.hypot(nx, ny, nz) ** 5 * h * .5
    vx += nx * b; vy += ny * b; vz += nz * b
    if (z * nz < 0) {
      crossing++
      const t = z / (z - nz), cx = x + (nx - x) * t, cy = y + (ny - y) * t, at = Math.hypot(cx, cy)
      if (at > INNER && at < OUTER) return { r: at, phi: Math.atan2(cy, cx), crossing, upper: z > 0, far: cx * p[0] + cy * p[1] < 0 }
    }
    x = nx; y = ny; z = nz
  }
  return 'sky'
}

export type Spot = { x: number; y: number }
export type Spots = Partial<Record<'over' | 'under' | 'shadow' | 'near', Spot>>

/** Places on the screen (-1..1) of the parts that carry a label. */
export function findSpots(view: GasView, aspect: number): Spots {
  const { p, f, r, u, tanY, shift, mass } = view, tanX = tanY * aspect, d = Math.hypot(...p)
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const to: V3 = [-p[0] / d, -p[1] / d, -p[2] / d], depth = dot(to, f)
  if (depth < .1) return {}
  const mid = { x: dot(to, r) / depth, y: dot(to, u) / depth }          // the hole, in tangent units
  const side = Math.sign(p[2]) || 1, l = Math.hypot(r[2], u[2]) || 1, up = { x: r[2] / l * side, y: u[2] / l * side }
  const look = (t: number, across = 0) => {
    const x = mid.x + up.x * t + up.y * across, y = mid.y + up.y * t - up.x * across, n: V3 = [f[0] + r[0] * x + u[0] * y, f[1] + r[1] * x + u[1] * y, f[2] + r[2] * x + u[2] * y], q = Math.hypot(...n)
    return { hit: follow(p, [n[0] / q, n[1] / q, n[2] / q], mass), at: { x: x / tanX + shift[0], y: y / tanY + shift[1] } }
  }
  const spots: Spots = {}, reach = 15 / d
  const band = (sign: number, wanted: (hit: Hit) => boolean, share: number) => {
    const found: Spot[] = []
    for (let i = 1; i <= 70; i++) { const { hit, at } = look(sign * reach * i / 70); if (typeof hit === 'object' && wanted(hit)) found.push(at); else if (found.length > 2) break }
    return found.length > 2 ? found[Math.floor(found.length * share)] : undefined
  }
  spots.over = band(1, hit => hit.upper === side > 0 && hit.far, .6)
  spots.under = band(-1, hit => hit.upper !== side > 0 && hit.far, .55)
  spots.near = band(-1, hit => hit.upper === side > 0 && !hit.far, .5)
  if (mass > .5) spots.shadow = look(.6 / d).at
  return spots
}
