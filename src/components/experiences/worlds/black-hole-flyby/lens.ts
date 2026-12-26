/**
 * Exact light bending seen by someone hovering outside a black hole that does not spin.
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

/** Half the angle the shadow covers; from inside 1.5 radii it is more than half of everything. */
export const edgeOfShadow = (r: number) => { const half = Math.asin(Math.min(1, REACH / r * Math.sqrt(1 - 1 / r))); return r < 1.5 ? Math.PI - half : half }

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
