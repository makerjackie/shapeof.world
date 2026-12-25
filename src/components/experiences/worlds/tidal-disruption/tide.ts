/**
 * The forces. The star's radius and mass are 1 and so is the constant of gravity, which makes one unit of time
 * √(R³/GM): 26.5 minutes for the Sun. The frame falls with the star, so the star stays at the origin and only
 * the difference of the hole's pull across it is felt: the tide.
 *
 * Every speck of gas feels four things: the hole (Paczyński–Wiita), what is left of the star inside its own
 * distance, the pressure that carried it before, and the turning of the frame. This is the "restricted" way of
 * following a torn star, much simpler than full gas dynamics; see SOURCE.md.
 */
export type V3 = [number, number, number]
export type Env = {
  hole: V3
  /** Mass and radius of the hole. */
  pull: number; rs: number
  /** Share of the star's mass that still holds together, and how much of its radius is left. */
  mass: number; body: number
  /** Axis and speed of the frame's turning. */
  axis: V3; spin: number
  /** How strongly the star's mass is gathered at its centre. */
  core: number
  /** True for a star that flies past by itself: then the frame keeps falling along the star's old way, star or no star. */
  free?: boolean
}

/** Share of the star's mass inside x radii, for a density that falls exponentially. With core 10.7 half of it lies inside a quarter of the radius, as in the Sun. */
export const inside = (x: number, core: number) => { const k = core * x; return 1 - (1 + k + (k * k) / 2) * Math.exp(-k) }
export const len = (a: ArrayLike<number>) => Math.hypot(a[0], a[1], a[2])

const SOFT = 0.45, mix = (a: number, b: number, t: number) => a + (b - a) * t
/** The frame falls with the star only as long as there is a star. */
const falls = (mass: number) => { const t = Math.min(1, Math.max(0, (mass - 0.05) / 0.85)); return t * t * (3 - 2 * t) }
const near0 = (d: number, rs: number) => Math.max(d - rs, SOFT * rs)
/** The pull at p, for something that rested at r0 inside the star; written into `out`. */
export function pullAt(out: V3, p: ArrayLike<number>, v: ArrayLike<number>, r0: number, e: Env) {
  const r = Math.max(1e-3, len(p)), own = ((e.mass * inside(r, e.core)) / (r * r + 1e-3)) * (1 - Math.min(r0 / r, 2.4)), [hx, hy, hz] = e.hole, d = Math.max(0.9, len(e.hole))
  const qx = p[0] - hx, qy = p[1] - hy, qz = p[2] - hz, s = Math.max(1e-3, Math.hypot(qx, qy, qz)), near = Math.max(s - e.rs, SOFT * e.rs), g = e.pull / (near * near * s), fall = (e.pull / (near0(d, e.rs) ** 2 * d)) * (e.free ? 1 : falls(e.mass))
  const [nx, ny, nz] = e.axis, w = e.spin * Math.exp(-r * r * 0.12), along = (p[0] * nx + p[1] * ny + p[2] * nz)
  out[0] = (-p[0] / r) * own - qx * g - hx * fall + w * w * (p[0] - nx * along) - 2 * w * (ny * v[2] - nz * v[1])
  out[1] = (-p[1] / r) * own - qy * g - hy * fall + w * w * (p[1] - ny * along) - 2 * w * (nz * v[0] - nx * v[2])
  out[2] = (-p[2] / r) * own - qz * g - hz * fall + w * w * (p[2] - nz * along) - 2 * w * (nx * v[1] - ny * v[0])
}

export const tideGlsl = /* glsl */`
uniform vec3 uHole, uAxis; uniform float uPull, uRs, uMass, uBody, uSpin, uCore, uFree;
float inside(float x) { float k = uCore * x; return 1. - (1. + k + k * k * .5) * exp(-k); }
vec3 pullAt(vec3 p, vec3 v, float r0) {
  float r = max(length(p), 1e-3), own = uMass * inside(r) / (r * r + 1e-3) * (1. - min(r0 / r, 2.4)), d = max(.9, length(uHole));
  vec3 q = p - uHole; float s = max(length(q), 1e-3), near = max(s - uRs, ${SOFT} * uRs), w = uSpin * exp(-r * r * .12);
  return -p / r * own - q * (uPull / (near * near * s)) - uHole * (uPull / (pow(max(d - uRs, ${SOFT} * uRs), 2.) * d) * max(uFree, smoothstep(.05, .9, uMass))) + w * w * (p - uAxis * dot(p, uAxis)) - 2. * w * cross(uAxis, v);
}
`

const SHELLS = 24, EACH = 72
/** A few specks followed on the processor, to know how much of the star still holds together. */
export class Tracers {
  private p = new Float64Array(SHELLS * EACH * 3)
  private v = new Float64Array(SHELLS * EACH * 3)
  private r0 = new Float64Array(SHELLS * EACH)
  private lost = new Uint8Array(SHELLS * EACH)
  private held = new Float64Array(SHELLS).fill(1)
  constructor() { this.reset() }
  reset() {
    this.v.fill(0); this.lost.fill(0); this.held.fill(1)
    for (let k = 0; k < SHELLS * EACH; k++) {
      // Evenly spread directions on each shell.
      const shell = Math.floor(k / EACH), i = k % EACH, r = (shell + 0.5) / SHELLS, z = 1 - (2 * (i + 0.5)) / EACH, a = i * 2.39996323 + shell * 1.7, w = Math.sqrt(1 - z * z)
      this.r0[k] = r; this.p.set([r * w * Math.cos(a), r * w * Math.sin(a), r * z], k * 3)
    }
  }
  step(e: Env, dt: number) {
    const a: V3 = [0, 0, 0], { p, v, r0, lost } = this
    for (let k = 0; k < r0.length; k++) {
      if (lost[k]) continue
      const at = k * 3, P = p.subarray(at, at + 3), V = v.subarray(at, at + 3); pullAt(a, P, V, r0[k], e); const r = len(P), calm = r < 1.25 * e.body ? Math.exp(-2.4 * dt) : 1
      for (let i = 0; i < 3; i++) { V[i] = (V[i] + a[i] * dt) * calm; P[i] += V[i] * dt }
      if (r > 1.75 || Math.hypot(P[0] - e.hole[0], P[1] - e.hole[1], P[2] - e.hole[2]) < 1.3 * e.rs) lost[k] = 1
    }
  }
  /** What is left: the share of the mass, and the radius up to which the layers are still there. */
  left(core: number): { mass: number; body: number } {
    let mass = 0, body = 0; const all = inside(1, core)
    for (let s = 0; s < SHELLS; s++) { let n = 0; for (let i = 0; i < EACH; i++) if (!this.lost[s * EACH + i]) n++; const share = n / EACH; this.held[s] = share; body += share / SHELLS; mass += (share * (inside((s + 1) / SHELLS, core) - inside(s / SHELLS, core))) / all }
    return { mass, body }
  }
}

export const ANGLES = 96
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }
/**
 * The outline of the star that is left. Entry i is its radius at angle π·i/(ANGLES−1) from the direction of the hole.
 * The surface rises where the hole's pull lowers the ground under it: the first-order tide of a star whose mass sits
 * at its centre. When the near side can no longer be held, the round shape runs out into a drop, and a star that has
 * lost much of itself is drawn out into a strip. The drop is the curve x = cos θ, y = sin θ · sinᵐ(θ/2): a circle for
 * m = 0, always round but for its tip. `round` takes the tip away again, 0 to 1. Returns how much spills, 0 to 1.
 */
export function outline(out: Float32Array, e: Env, round = 0): number {
  const R = Math.max(0.02, e.body), m = Math.max(0.05, e.mass), far = len(e.hole), D = Math.max(2.08, far / R), M = e.pull / m, w = (e.spin * e.spin * R ** 3) / m
  const over = (side: number) => M * (1 / (D - side) ** 2 - 1 / D ** 2) * side + w - 1, spill = clamp((over(1) + 0.35) * 0.9), alike = clamp((D - 5) / 14)
  const tide = (c: number) => { const x = M * (1 / Math.sqrt(1 + D * D - 2 * D * c) - 1 / D - c / (D * D)) + (w / 2) * (0.5 * c * c - 1 / 6); return x > 0 ? x / (1 + 1.1 * x) : Math.max(x, -0.6) / (1 - 0.9 * x) }
  const drawnOut = smooth((1 - e.mass) / 0.75), long = 1 + 1.5 * drawnOut, thin = 1 / Math.sqrt(1 + 0.9 * drawnOut), room = Math.max(0.2 * R, far - 2.9 * e.rs)
  const top = R * (1 + tide(1) + 0.5 * spill * spill) * long, tip = room - Math.log1p(Math.exp((room - top) * 9)) / 9, back = R * (1 + mix(tide(-1), tide(1) + 0.3 * spill, alike)) * (1 + 0.9 * drawnOut), wide = R * (1 + tide(0) * 0.8) * thin, drop = 1.15 * smooth((spill - 0.05) / 0.9) * (1 - alike) * (1 - round)
  // The curve, laid out finely, then read off at even angles as seen from the centre.
  const half = (Math.max(tip, 0.15 * R) + back) / 2, mid = Math.max(tip, 0.15 * R) - half, fat = -drop / (2 + drop), most = Math.sqrt(1 - fat * fat) * ((1 - fat) / 2) ** (drop / 2), both = 0.55 * alike * spill
  let j = 0, a0 = 0, r0 = mid + half; const N = 240, point = (k: number) => { const q = (Math.PI * k) / N, x = mid + half * Math.cos(q), y = (wide * Math.sin(q) * Math.sin(q / 2) ** drop * Math.sin(q) ** both) / most; return [Math.atan2(y, x), Math.hypot(x, y)] }
  let [a1, r1] = point(++j)
  for (let i = 0; i < ANGLES; i++) { const a = (Math.PI * i) / (ANGLES - 1); while (a1 < a && j < N) { a0 = a1; r0 = r1; [a1, r1] = point(++j) } out[i] = mix(r0, r1, clamp((a - a0) / Math.max(1e-6, a1 - a0))) }
  return spill
}

export const outlineGlsl = /* glsl */`
uniform sampler2D uOutline; uniform vec3 uLean;
/** The star's outline towards d, and how it changes with the angle. */
vec2 rim(vec3 d) { float x = acos(clamp(dot(d, uLean), -1., 1.)) * ${((ANGLES - 1) / Math.PI).toFixed(6)}, i = min(floor(x), ${ANGLES - 2}.), a = texelFetch(uOutline, ivec2(i, 0), 0).r, b = texelFetch(uOutline, ivec2(i + 1., 0), 0).r; return vec2(mix(a, b, x - i), (b - a) * ${((ANGLES - 1) / Math.PI).toFixed(6)}); }
`
