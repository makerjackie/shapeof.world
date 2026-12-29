import type { Vec3 } from '../fields'
import { buildCampfire } from '../engine/scene.js'
import { DEFAULT_FIRE, FIRE_CANDIDATES } from '../calibration'
import { LID, NEW_LOG } from './layout'

export type Log = { a: Vec3; b: Vec3; r: number; burn: number }
export type Stone = { c: Vec3; s: Vec3; rot: number; kind: number }
export type Hearth = { logs: Log[]; stones: Stone[] }

export function makeHearth() {
  const pile = buildCampfire(7) as Hearth
  for (const log of pile.logs) {
    if (log.b[1] > .2) log.b[1] = .03 + (log.b[1] - .03) * FIRE_CANDIDATES[DEFAULT_FIRE].logHeight
  }
  return pile
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(v, hi))
export function ramp(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Signed distance to a finite cylinder, including the flat sawn ends. */
export function wood(x: number, y: number, z: number, log: Log) {
  const { a, b, r } = log
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const length = Math.hypot(dx, dy, dz)
  x -= a[0]; y -= a[1]; z -= a[2]
  const t = (x * dx + y * dy + z * dz) / length
  const radial = Math.sqrt(Math.max(x * x + y * y + z * z - t * t, 0)) - r
  const end = Math.max(-t, t - length)
  return Math.min(0, Math.max(radial, end)) + Math.hypot(Math.max(radial, 0), Math.max(end, 0))
}

// Interleaved contiguous cells, x fastest, then y, z. Temperature above
// ambient (K), two mass fractions, soot (ppm), weighted gas age (s),
// smoke tracer, velocity (m/s), bed tag. The last channel is not advected.
export const T = 0, F = 1, D = 2, S = 3, AGE = 4, SMOKE = 5, U = 6, V = 7, W = 8, BED = 9, HEAT = 10
export const STRIDE = 11
export const ROOM = 293

export class Grid {
  readonly n: number
  readonly h: number
  readonly plane: number
  readonly length: number
  readonly dx: number
  readonly solid: Uint8Array
  readonly emitter: Float32Array
  readonly coal: Float32Array
  /** Around the log a visitor adds. It gives gas only once it is there. */
  readonly added: Float32Array
  /** The gap between the steel cover and the ground. */
  readonly rim: Float32Array
  readonly phase: Float32Array
  readonly edge: Float32Array
  readonly hearth: Hearth

  constructor(n: number, hearth = makeHearth()) {
    if (n < 12 || n % 2 !== 0 || n > 64) throw new Error('Expected an even grid width between 12 and 64')
    this.n = n
    this.h = n * 3 / 2
    this.plane = n * this.h
    this.length = this.plane * n
    this.dx = 1.2 / n
    this.hearth = hearth
    const { dx, h, length } = this
    const { hotR0, hotR1, hotY1 } = FIRE_CANDIDATES[DEFAULT_FIRE].source
    this.solid = new Uint8Array(length)
    this.emitter = new Float32Array(length)
    this.coal = new Float32Array(length)
    this.added = new Float32Array(length)
    this.rim = new Float32Array(length)
    this.phase = new Float32Array(length)
    this.edge = new Float32Array(length)
    let i = 0
    for (let k = 0; k < n; k++) for (let j = 0; j < h; j++) for (let a = 0; a < n; a++, i++) {
      const x = (a + .5) * dx - .6, y = (j + .5) * dx, z = (k + .5) * dx - .6
      this.edge[i] = ramp(.02, .15, .6 - Math.max(Math.abs(x), Math.abs(z))) * ramp(0, .4, 1.8 - y)
      if (y > .5) continue
      const radial = Math.hypot(x, z)
      if (radial > .53) continue
      const hot = (1 - ramp(hotR0, hotR1, radial)) * (1 - ramp(.08, hotY1, y))
      for (const log of hearth.logs) {
        const sd = wood(x, y, z, log)
        if (sd < 0) { this.solid[i] = 1; break }
        const shell = 1 - ramp(0, 1.4 * dx, sd)
        this.emitter[i] = Math.max(this.emitter[i], shell * hot * log.burn)
      }
      if (this.solid[i]) { this.emitter[i] = 0; continue }
      this.added[i] = (1 - ramp(0, 1.5 * dx, wood(x, y, z, NEW_LOG))) * (1 - ramp(.20, .50, Math.hypot(x, y - .18, z)))
      this.rim[i] = (1 - ramp(.02, .10, y)) * (1 - ramp(.01, .05, Math.abs(radial - LID.r + .02)))
      this.coal[i] = (1 - ramp(.005, .035 + .9 * dx, y)) * (1 - ramp(.12, .26, radial))
      this.phase[i] = Math.sin(x * 39 + y * 26 - z * 20) * 2.4 + 21 * z - 8 * x
    }
  }

  centre(i: number): Vec3 {
    return [(i % this.n + .5) * this.dx - .6, (Math.floor(i / this.n) % this.h + .5) * this.dx,
      (Math.floor(i / this.plane) + .5) * this.dx - .6]
  }

  cell(x: number, y: number, z: number) {
    return clamp(Math.floor((x + .6) / this.dx), 0, this.n - 1)
      + clamp(Math.floor(y / this.dx), 0, this.h - 1) * this.n
      + clamp(Math.floor((z + .6) / this.dx), 0, this.n - 1) * this.plane
  }
}

/** Trilinear interpolation in cell coordinates. Keep the same stencil for
 * advection, particle motion, and every field on a pinned probe. */
export function interpolate(grid: Grid, values: Float32Array, x: number, y: number, z: number,
  out: Float32Array, offset: number, channels = STRIDE, start = 0) {
  const { n, h, plane } = grid
  x = clamp(x, 0, n - 1.00001)
  y = clamp(y, 0, h - 1.00001)
  z = clamp(z, 0, n - 1.00001)
  const a = x | 0, b = y | 0, c = z | 0
  x -= a; y -= b; z -= c
  const base = (a + b * n + c * plane) * STRIDE + start
  const dy = n * STRIDE, dz = plane * STRIDE
  const l0 = (1 - x) * (1 - y), l1 = x * (1 - y), l2 = (1 - x) * y, l3 = x * y
  for (let j = 0; j < channels; j++) {
    const p = base + j, q = p + dz
    out[offset + j] = (values[p] * l0 + values[p + STRIDE] * l1 + values[p + dy] * l2 + values[p + dy + STRIDE] * l3) * (1 - z)
      + (values[q] * l0 + values[q + STRIDE] * l1 + values[q + dy] * l2 + values[q + dy + STRIDE] * l3) * z
  }
}
