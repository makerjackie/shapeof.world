/**
 * A star on a circular way round a black hole, and the two rivers of gas that leave it. Lengths are in radii of the
 * Sun, masses in Suns, G = 1: one unit of time is 26.5 minutes. The hole sits at the origin.
 *
 * The rivers are followed as "streaklines" (Küpper, Lane and Heggie 2012, there for star clusters): parcels are let go
 * one after the other at the two points where star and hole pull equally, and then fall under the pull of both.
 */
export type V2 = [number, number]
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Share of the star's mass inside x radii, for a density that falls exponentially. With 10.7 half of it lies inside a quarter of the radius, as in the Sun. */
const CORE = 10.7
const raw = (x: number) => { const k = CORE * x; return 1 - (1 + k + (k * k) / 2) * Math.exp(-k) }
export const inside = (x: number) => raw(clamp(x)) / raw(1)
/** Radius that holds a share m of the star's mass. */
export function holds(m: number) { let a = 0, b = 1; for (let i = 0; i < 22; i++) { const x = (a + b) / 2; if (inside(x) < m) a = x; else b = x } return (a + b) / 2 }

/** Distance from the star to the two points where its pull and the tide are equal (Hill 1878). */
export const hill = (a: number, suns: number, mass = 1) => a * Math.cbrt(mass / (3 * suns))
/** Radius of the room that belongs to the star (Eggleton 1983). */
export function room(a: number, suns: number, mass = 1) { const q = Math.cbrt(mass / suns); return (a * 0.49 * q * q) / (0.6 * q * q + Math.log1p(q)) }

/**
 * Ratio of volume-equivalent radius to the side radius of a closed Hill surface.
 * Each point is the cube root of the solid-angle mean of the cubed *inner*
 * root of 1 + (8/27) t (x²/2 − z²/6) s³ = s, for unit directions (x,y,z).
 * t runs from zero (sphere) to one (two saddles) in steps of .05. Using
 * this small table keeps the changing apparent volume consistent with the
 * model's mass. See model.test.ts for a second, independent integration.
 */
const VOLUME = [
  1, 1.001683, 1.003444, 1.005288, 1.007221, 1.009250, 1.011384,
  1.013632, 1.016005, 1.018516, 1.021182, 1.024021, 1.027056, 1.030319,
  1.033846, 1.037691, 1.041927, 1.046660, 1.052073, 1.058517, 1.067206,
] as const
const LAST = VOLUME.length - 1
const FILL = VOLUME.map((v, i) => (i / LAST) * (v / VOLUME[LAST]) ** 3)

export function envelope(fill: number) {
  const fraction = clamp(fill) ** 3
  let i = 1
  while (i < LAST && FILL[i] < fraction) i++
  const t = (fraction - FILL[i - 1]) / (FILL[i] - FILL[i - 1])
  return { tide: (i - 1 + t) / LAST, size: 1 / mix(VOLUME[i - 1], VOLUME[i], t) }
}

export const PARCELS = 128, POINTS = PARCELS + 1
type River = { side: 1 | -1; x: Float64Array; y: Float64Array; u: Float64Array; v: Float64Array; wide: Float32Array; full: Float32Array; born: Float64Array; count: number }

export class Star {
  angle = 0
  /** Which way the picture faces: with the star for as long as there is one, then it comes to rest. */
  frame = 0
  private grip = 1
  time = 0
  mass = 1
  /** Radius the star would have if nothing pulled at it. */
  body = 1
  /** How far the star reaches out of its room: 0 when nothing spills, up to 1. */
  over = 0
  /** Past the tearing line there is no way back: it swells and pours out until nothing is left. */
  doomed = false
  /** Smoothed distance to the points of balance: the size of the shape on the picture. */
  reach = 1
  /** What pours out, smoothed: half the width of a river where it leaves the star. */
  private mouth = 0
  /** Lagging response of the extended envelope, not a change in the Roche radius. */
  private strain = 0
  /**
   * A critical Roche equipotential has a volume-equivalent radius about 1.06 times
   * its equatorial side radius. Outside the lobe we use the weak-tide limit.
   * Overflow is not an equilibrium surface. Approximate its deformation by an
   * affine strain with determinant one, then let the luminous core recede.
   */
  get shape() {
    const fill = clamp(this.body / room(this.a, this.suns, Math.max(this.mass, .02)))
    const { tide, size } = envelope(fill)
    const base = this.body * size
    const long = 1 + this.strain
    const shear = .24 * this.over + .80 * ease(.05, 1.95, this.strain)
    return { axes: [base * long, base / Math.sqrt(long), base / Math.sqrt(long)], tide, shear }
  }
  readonly rivers: River[]
  private wait = 0
  constructor(public suns: number, public a: number) {
    const river = (side: 1 | -1): River => ({ side, x: new Float64Array(PARCELS), y: new Float64Array(PARCELS), u: new Float64Array(PARCELS), v: new Float64Array(PARCELS), wide: new Float32Array(PARCELS), full: new Float32Array(PARCELS), born: new Float64Array(PARCELS), count: 0 })
    this.rivers = [river(-1), river(1)]; this.reach = hill(a, suns)
  }
  get turning() { return Math.sqrt(this.suns / this.a ** 3) }
  get gone() { return this.mass <= 0 }
  /** Where in the frame the star is. */
  get turned() { return this.angle - this.frame }

  /** Brings the star to another distance. A star and its rivers look the same at every distance, only larger or smaller, so the gas comes along: places grow by k, speeds by 1/√k. */
  move(a: number) {
    const k = a / this.a, slow = 1 / Math.sqrt(k); this.a = a; this.reach *= k
    for (const r of this.rivers) for (let i = 0; i < r.count; i++) { r.x[i] *= k; r.y[i] *= k; r.u[i] *= slow; r.v[i] *= slow }
  }
  /**
   * Recover a shared, partly torn star at its current distance. Replaying from a
   * fresh core also repopulates the streams. A link retains the remaining mass
   * and radius, not the full history of the user's hand or every gas parcel.
   */
  restoreFragment(fraction: number) {
    const target = clamp(fraction, .03, 1)
    this.doomed = true
    // The loss rate is between .8 and 1.4 in units of the spend parameter.
    // Bound the final substep from above so it cannot erase the last core.
    for (let i = 0; i < 256 && this.mass - target > 1e-6; i++) {
      this.step(Math.min(.012, (this.mass - target) / (1.4 * .62)), .62)
    }
  }
  /** Moves on by `span`. `spend`: how fast the star loses what it cannot hold. */
  step(span: number, spend = 0, fine = 0.012) {
    const parts = Math.max(1, Math.ceil(span / fine)), dt = span / parts
    for (let n = 0; n < parts; n++) {
      const w = this.turning; this.fall(dt); this.angle += w * dt; this.time += dt; if (this.gone) this.grip *= Math.exp(-dt * 0.9); else this.grip = 1; this.frame += w * dt * this.grip
      const own = room(this.a, this.suns, Math.max(this.mass, 0.02)); this.over = this.gone ? 0 : Math.max(this.doomed ? 0.4 : 0, clamp(1 - own / this.body)); this.reach = mix(this.reach, hill(this.a, this.suns, Math.max(this.mass, 0.02)), 1 - Math.exp(-dt * 5))
      if (this.doomed && !this.gone) { this.mass -= dt * spend * (0.4 + this.over); if (this.mass < 0.03) this.mass = 0; this.body = mix(this.body, 1.12 * Math.cbrt(Math.max(this.mass, 0.03)), 1 - Math.exp(-dt * 3)) }
      else if (spend > 0 && this.over > 0) { this.mass = Math.max(0.05, this.mass - dt * spend * this.over ** 1.5); this.body = mix(this.body, .80 * Math.cbrt(this.mass) + .20 * holds(this.mass), 1 - Math.exp(-dt * 2.5)) }
      const lost = this.doomed ? 1 - this.mass : 0
      const stretch = this.over * .45 + 1.72 * ease(.01, .86, lost)
      this.strain = mix(this.strain, stretch, 1 - Math.exp(-dt * 4))
      const throat = (.028 + .32 * this.over + .105 * lost) * ease(0, .075, this.over)
      this.mouth = mix(this.mouth, this.body * throat, 1 - Math.exp(-w * dt * 5))
      this.wait += w * dt
      if (this.wait >= .082 && !this.gone) { this.wait -= .082; this.shed(w) }
    }
  }
  private shed(w: number) {
    const c = Math.cos(this.angle), s = Math.sin(this.angle), L = this.reach
    for (const r of this.rivers) {
      for (const list of [r.x, r.y, r.u, r.v, r.wide, r.full, r.born]) list.copyWithin(1, 0)
      const d = this.a + r.side * L * 1.02, out = r.side * 0.42 * L * w; r.count = Math.min(PARCELS, r.count + 1)
      r.x[0] = d * c; r.y[0] = d * s; r.u[0] = -d * w * s + out * c; r.v[0] = d * w * c + out * s; r.born[0] = this.time
      r.wide[0] = this.mouth; r.full[0] = ease(0, 0.04, this.over)
    }
  }
  /**
   * Velocity Verlet with the star evaluated at both ends of this step. Retaining
   * a velocity half a frame behind the parcel produces kinks when the user
   * drags the star or the display changes frame rate.
   */
  private fall(dt: number) {
    const next = this.angle + this.turning * dt
    const sx = this.a * Math.cos(this.angle), sy = this.a * Math.sin(this.angle)
    const ex = this.a * Math.cos(next), ey = this.a * Math.sin(next)
    const soft = (.4 * this.reach) ** 2
    for (const r of this.rivers) for (let i = 0; i < r.count; i++) {
      let x = r.x[i], y = r.y[i], dx = x - sx, dy = y - sy
      let far = this.suns / (x * x + y * y) ** 1.5, near = this.mass / (dx * dx + dy * dy + soft) ** 1.5
      const u = r.u[i] - (x * far + dx * near) * dt * .5
      const v = r.v[i] - (y * far + dy * near) * dt * .5
      x += dt * u; y += dt * v
      dx = x - ex; dy = y - ey
      far = this.suns / (x * x + y * y) ** 1.5; near = this.mass / (dx * dx + dy * dy + soft) ** 1.5
      r.x[i] = x; r.y[i] = y
      r.u[i] = u - (x * far + dx * near) * dt * .5
      r.v[i] = v - (y * far + dy * near) * dt * .5
    }
  }
  /** How much farther from the hole than the star each river is, once it is `far` from the star: the one that leads, the one that trails. */
  ends(lines: Float32Array, far: number): [number, number] {
    // Find the crossing on a segment. Returning the first vertex beyond
    // the threshold makes the join with the distant ring jump by one parcel
    // at a time, or all the way back to zero as the camera moves away.
    const offset = (start: number) => {
      let x = lines[start], y = lines[start + 1], previous = Math.hypot(x, y)
      for (let i = 1; i < POINTS && previous < far; i++) {
        const q = start + i * 4, a = lines[q], b = lines[q + 1]
        const next = Math.hypot(a, b)
        if (next >= far) {
          const t = (far - previous) / (next - previous)
          x = mix(x, a, t); y = mix(y, b, t)
          break
        }
        x = a; y = b; previous = next
      }
      return Math.hypot(x + this.a, y) - this.a
    }
    return [offset(0), offset(4 * POINTS)]
  }
  /** The middle lines of both rivers as seen from the star, x away from the hole and y the way it flies: place, width, light. */
  lines(out: Float32Array) {
    const c = Math.cos(this.frame), s = Math.sin(this.frame), now = this.mouth
    // Bend the inner few radii into the stretched photosphere. Once detached
    // the stream follows its ballistic orbit in the co-rotating frame.
    const { axes, shear } = this.shape
    const tip = axes[0] * 1.35
    const carry = this.doomed ? ease(0, .14, this.mass) : 1
    const shift = Math.max(0, tip - this.reach)
    this.rivers.forEach((r, k) => {
      const at = k * POINTS * 4, first = r.count ? now : 0, tx = this.a * (Math.cos(this.turned) - 1), ty = this.a * Math.sin(this.turned); out.set(this.gone ? [r.x[0] * c + r.y[0] * s - this.a, -r.x[0] * s + r.y[0] * c, r.wide[0] * 0.5, 0] : [tx, ty, Math.max(first * 0.6, 1e-3), 0], at)
      for (let i = 0; i < PARCELS; i++) {
        const j = Math.min(i, Math.max(0, r.count - 1)), x = r.x[j], y = r.y[j], age = (this.time - r.born[j]) * this.turning
        // Gas that is held by nothing but the tide keeps a height of about this much, and slowly spreads along the way.
        // What pours out right now shows at once near the star.
        const wide = mix(this.gone ? r.wide[j] : now, r.wide[j], ease(0, 1.1, age)) * (1 + 0.25 * (1 - Math.exp(-age * 0.8)) + 0.02 * age), end = i < r.count ? 1 - ease(0.72, 1, i / PARCELS) : 0
        const dx = x * c + y * s - this.a, dy = -x * s + y * c
        const foot = r.side * (1 - ease(.35, 9, Math.abs(dy))) * carry
        const radius = wide * (.55 + .45 * end) * (.86 + .14 * r.full[j])
        out.set(r.count ? [dx + shift * foot, dy - shear * foot * (1 + .20 * ease(0, .8, age)), radius, r.full[j] * end] : [r.side * 1e-3 * (i + 1), 0, 1e-3, 0], at + (i + 1) * 4)
      }
      // A parcel stands for a whole gulp of gas: the river does not follow its sharpest turns.
      for (let turn = 0; turn < 5; turn++) { let px = out[at], py = out[at + 1]; for (let i = 1; i < PARCELS; i++) { const q = at + i * 4, x = out[q], y = out[q + 1]; out[q] = (px + 2 * x + out[q + 4]) / 4; out[q + 1] = (py + 2 * y + out[q + 5]) / 4; px = x; py = y } }
      for (let turn = 0; turn < 12; turn++) { let p = out[at + 2]; for (let i = 1; i < PARCELS; i++) { const q = at + i * 4 + 2, w = out[q]; out[q] = (p + 2 * w + out[q + 4]) / 4; p = w } }
    })
  }
}
export function ease(a: number, b: number, v: number) { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
