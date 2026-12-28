/**
 * Exact light bending seen by someone hovering outside a black hole that does not spin. The first half is the same
 * as in the world black-hole-flyby.
 * The black hole's radius is 1. A ray leaves the eye at angle `a` from the direction of the hole and
 * reaches the sky at angle theta(a): PI is straight behind you, 0 is the Einstein ring, and below
 * that the light has gone round the far side.
 */
const REACH = 1.5 * Math.sqrt(3)

/** Carlson's symmetric elliptic integral of the first kind. */
function rf(x: number, y: number, z: number) {
  let mu = 1, dx = 0, dy = 0, dz = 0
  for (let i = 0; i < 30; i++) {
    const sx = Math.sqrt(x), sy = Math.sqrt(y), sz = Math.sqrt(z), l = sx * (sy + sz) + sy * sz
    x = (x + l) / 4; y = (y + l) / 4; z = (z + l) / 4
    mu = (x + y + z) / 3; dx = 1 - x / mu; dy = 1 - y / mu; dz = 1 - z / mu
    if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) < 2e-3) break
  }
  const e2 = dx * dy - dz * dz, e3 = dx * dy * dz
  return (1 + (e2 / 24 - .1 - 3 * e3 / 44) * e2 + e3 / 14) / Math.sqrt(mu)
}
const GX = [.1834346424956498, .525532409916329, .7966664774136267, .9602898564975363]
const GW = [.362683783378362, .3137066458778873, .2223810344533745, .1012285362903763]

export const edgeOfShadow = (r: number) => Math.asin(REACH / r * Math.sqrt(1 - 1 / r))

export function theta(a: number, r: number) {
  const u0 = 1 / r, b = r * Math.sin(a) / Math.sqrt(1 - u0)
  if (b < 1e-9) return a > 1.5 ? Math.PI : NaN
  const q = 1 / (b * b)
  if (b <= REACH) { // only light heading away gets out
    if (a < Math.PI / 2) return NaN
    let s = 0
    for (let k = 0; k < 4; k++) for (const g of [-1, 1]) { const u = u0 * .5 * (1 + g * GX[k]); s += GW[k] / Math.sqrt(q - u * u + u * u * u) }
    return Math.PI - s * u0 * .5
  }
  const w = Math.acos(Math.max(-1, Math.min(1, 1 - 13.5 * q))) / 3
  const u3 = 1 / 3 + 2 / 3 * Math.cos(w), u2 = 1 / 3 + 2 / 3 * Math.cos(w - 2 * Math.PI / 3), u1 = 1 / 3 + 2 / 3 * Math.cos(w + 2 * Math.PI / 3)
  const k2 = (u2 - u1) / (u3 - u1), g = 2 / Math.sqrt(u3 - u1)
  const F = (u: number) => { const s2 = Math.min(1, (u - u1) / (u2 - u1)); return Math.sqrt(s2) * rf(1 - s2, 1 - k2 * s2, 1) }
  const Fi = F(0), F0 = F(Math.min(u0, u2))
  return a >= Math.PI / 2 ? Math.PI - g * (F0 - Fi) : Math.PI - g * (2 * rf(0, 1 - k2, 1) - F0 - Fi)
}

export const SAMPLES = 2048
export const CLOSEST = Math.log(2e-6)

/** The bending as two tables: from the eye to the sky, and from the sky back to the eye. */
export class Lens {
  readonly forward = new Float32Array(SAMPLES * 4)
  readonly back = new Float32Array(SAMPLES * 4)
  private readonly T = new Float64Array(SAMPLES)
  private r = 0
  shadow = 0
  span = 0
  ring = 0

  update(r: number) {
    if (Math.abs(r / this.r - 1) < 3e-6) return false
    this.r = r
    const edge = this.shadow = edgeOfShadow(r), span = this.span = Math.log(Math.PI - edge), h = (span - CLOSEST) / (SAMPLES - 1), T = this.T, f = this.forward, v = this.back
    for (let i = 0; i < SAMPLES; i++) T[i] = theta(edge + Math.exp(CLOSEST + h * i), r)
    T[SAMPLES - 1] = Math.PI
    for (let i = 0; i < SAMPLES; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(SAMPLES - 1, i + 1)
      f[4 * i] = T[i]
      f[4 * i + 1] = (T[i1] - T[i0]) / ((i1 - i0) * h) / Math.exp(CLOSEST + h * i)
    }
    let j = 0
    for (let i = 0; i < SAMPLES; i++) {
      const th = -Math.PI + 2 * Math.PI * i / (SAMPLES - 1)
      while (j < SAMPLES - 2 && T[j + 1] < th) j++
      const t = Math.min(1, Math.max(0, (th - T[j]) / (T[j + 1] - T[j])))
      v[4 * i] = edge + Math.exp(CLOSEST + h * (j + t))
      v[4 * i + 1] = 1 / (f[4 * j + 1] + (f[4 * j + 5] - f[4 * j + 1]) * t)
    }
    this.ring = v[4 * (SAMPLES >> 1)]
    return true
  }
}

/**
 * Where a point on the plane of the orbit appears to be, for an eye that hovers outside the hole. The ray is followed
 * from the eye until it has swept the angle between the two, and the way it leaves the eye is adjusted until it meets
 * the point. The answer is the point on the plane that a straight ray would show in the same direction. Only the first
 * image is found; the second one hugs the shadow. x, y and the eye in any unit, `hole` the radius of the hole in it.
 */
export function seen(x: number, y: number, eye: readonly [number, number, number], hole: number): [number, number] {
  const far = Math.hypot(...eye), r = Math.hypot(x, y)
  if (r < hole * 1.01) return [x, y]
  const er = eye.map(v => v / far), cos = (x * er[0] + y * er[1]) / r, psi = Math.acos(Math.max(-1, Math.min(1, cos)))
  if (psi < .04) return [x, y]
  let tx = x - r * cos * er[0], ty = y - r * cos * er[1], tz = -r * cos * er[2]
  const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l
  const u0 = hole / far, goal = hole / r, start = u0 * Math.sqrt(1 - u0), n = Math.ceil(psi / .26), h = psi / n
  const miss = (a: number) => {
    let u = u0, v = start / Math.tan(a)
    const f = (w: number) => 1.5 * w * w - w
    for (let i = 0; i < n; i++) {
      const a1 = f(u), a2 = f(u + v * h / 2), b2 = v + a1 * h / 2, a3 = f(u + b2 * h / 2), b3 = v + a2 * h / 2, a4 = f(u + b3 * h), b4 = v + a3 * h
      u += (v + 2 * b2 + 2 * b3 + b4) * h / 6; v += (a1 + 2 * a2 + 2 * a3 + a4) * h / 6
    }
    return u - goal
  }
  // Begin with the straight line. Light that passes behind the hole leaves the eye a little farther out.
  let a = Math.atan2(r * Math.sin(psi), far - r * cos), b = a * 1.01, fa = miss(a), fb = miss(b)
  for (let i = 0; i < 4 && Math.abs(fb) > 1e-7 && fa !== fb; i++) {
    const c = Math.max(a * .5, Math.min(b * 2, b - fb * (b - a) / (fb - fa)))
    a = b; fa = fb; b = c; fb = miss(c)
  }
  const s = Math.sin(b), c = Math.cos(b), dz = s * tz - c * er[2]
  if (!Number.isFinite(b) || dz > -.02) return [x, y]
  const t = -eye[2] / dz
  return [eye[0] + t * (s * tx - c * er[0]), eye[1] + t * (s * ty - c * er[1])]
}

/** Angles swept (columns) and directions of launching (rows) in the table of whole paths. */
export const TURNS = 240, HALF = 88, SWEEP = 3 * Math.PI, NARROW = 1e-4

/**
 * Where a ray is once it has swept an angle round the hole: 1/r, for every direction in which it can leave the eye.
 * The lower half of the rows holds the rays that end in the hole, the upper half those that get away; both crowd
 * together at the edge of the shadow. 0 means that the ray is already gone, 1 that it has reached the hole.
 */
export class Paths {
  readonly table = new Float32Array(TURNS * HALF * 2)
  private r = 0
  update(r: number) {
    if (Math.abs(r / this.r - 1) < 2e-5) return false
    this.r = r; const edge = edgeOfShadow(r), u0 = 1 / r, start = u0 * Math.sqrt(1 - u0), step = SWEEP / (TURNS - 1), n = 3, h = step / n
    for (let row = 0; row < HALF * 2; row++) {
      const out = row >= HALF, i = out ? row - HALF : HALF - 1 - row, low = Math.log(NARROW), high = Math.log(out ? Math.PI - edge - 1e-4 : edge - 1e-4), e = Math.exp(low + ((high - low) * i) / (HALF - 1)), a = out ? edge + e : edge - e, at = row * TURNS
      let u = u0, v = start / Math.tan(a), done = -1; this.table[at] = u
      for (let k = 1; k < TURNS; k++) {
        if (done < 0) for (let j = 0; j < n; j++) {
          // u″ = 1.5u² − u, by the classic fourth-order steps.
          const f = (x: number) => 1.5 * x * x - x, a1 = f(u), b1 = v, a2 = f(u + b1 * h / 2), b2 = v + a1 * h / 2, a3 = f(u + b2 * h / 2), b3 = v + a2 * h / 2, a4 = f(u + b3 * h), b4 = v + a3 * h
          u += ((b1 + 2 * b2 + 2 * b3 + b4) * h) / 6; v += ((a1 + 2 * a2 + 2 * a3 + a4) * h) / 6
          if (u <= 0 || u >= 1) { done = u <= 0 ? 0 : 1; break }
        }
        this.table[at + k] = done < 0 ? u : done
      }
    }
    return true
  }
}

export const pathsGlsl = /* glsl */`
uniform sampler2D uPaths; uniform float uEdge;
const float SWEEP = ${SWEEP.toFixed(7)};
/** Row of the table for a ray that leaves the eye at angle a from the hole. */
float rowOf(float a) { float e = a - uEdge, low = ${Math.log(NARROW).toFixed(7)}, i = (log(max(abs(e), ${NARROW.toExponential()})) - low) / (log(e > 0. ? 3.14149 - uEdge : uEdge - 1e-4) - low) * ${HALF - 1}.; return ((e > 0. ? ${HALF}. + i : ${HALF - 1}. - i) + .5) / ${HALF * 2}.; }
/** 1/r after sweeping an angle, in units of the hole's own radius. */
float pathAt(float row, float swept) { return texture(uPaths, vec2((swept / SWEEP * ${TURNS - 1}. + .5) / ${TURNS}., row)).r; }
`
