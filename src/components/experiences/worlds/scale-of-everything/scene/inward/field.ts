/**
 * The chromatin under HOME: chains of nucleosomes joined by linker DNA (schematic, 示意).
 *
 * Interphase chromatin is not a regular 30 nm fibre: in situ EM (ChromEMT, Ou et al., Science
 * 357, eaag0025 (2017)) shows a disordered 5–24 nm chain packed at varying density, and
 * super-resolution imaging shows nucleosomes in "clutches" (Ricci et al., Cell 160, 1145
 * (2015)) with interchromatin space between them. The field below is grown that way: chains
 * of nucleosomes with 20–64 bp linkers (Szerlong & Hansen 2011: linkers 20–90 bp), random
 * linker directions, a minimum centre distance of 10.5 nm, accepted where a smooth clutch
 * density is high, at ~1.5 × 10⁵ nucleosomes per µm³ (≈ 3 × 10⁷ nucleosomes in a ~200 µm³
 * nucleus). Units: nm, in the chromatin frame (HOME, the followed carbon, at the origin; z up
 * toward the skin surface).
 *
 * The followed nucleosome stands with its HOME carbon at the top; nothing is ever placed in
 * the cone above HOME, so the line of sight holds at every scale. The chromatin top falls away
 * gently around HOME (a 45 nm mound over 250 nm), so HOME is a local high point.
 */
import { rng } from '../../engine/probes'
import type { NucleosomeMeta } from './assets'

export type Quat = [number, number, number, number]
export type V3 = [number, number, number]

export const FIELD = {
  radiusNm: 2400,
  thicknessNm: 60,
  /** Nucleosomes per nm³ (1.5 × 10⁵ per µm³). */
  density: 1.5e-4,
  minDistNm: 10.5,
  moundNm: 45,
  moundRadiusNm: 250,
  /** The cone above HOME that stays empty: ρ < slope·z + clear (nm). */
  coneSlope: 0.6,
  coneClearNm: 1.0,
} as const

export const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export function qrot(q: Quat, v: Readonly<V3>): V3 {
  const [x, y, z, w] = q
  const tx = 2 * (y * v[2] - z * v[1])
  const ty = 2 * (z * v[0] - x * v[2])
  const tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
export function qaxis(axis: V3, ang: number): Quat {
  const n = Math.hypot(...axis) || 1
  const s = Math.sin(ang / 2) / n
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(ang / 2)]
}
/** Shortest rotation taking unit a to unit b. */
export function qfromTo(a: V3, b: V3): Quat {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  if (d < -0.999999) {
    const ax: V3 = Math.abs(a[0]) < 0.9 ? [0, -a[2], a[1]] : [-a[1], a[0], 0]
    return qaxis(ax, Math.PI)
  }
  const c: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const q: Quat = [c[0], c[1], c[2], 1 + d]
  const n = Math.hypot(...q)
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]
}
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const col = (R: number[][], c: number): V3 => [R[0][c], R[1][c], R[2][c]]

/** Height (nm) of the top of the chromatin (nucleosome centres) at distance ρ from HOME's axis. */
export function topAt(rho: number): number {
  const t = Math.min(1, rho / FIELD.moundRadiusNm)
  return -5.2 - FIELD.moundNm * t * t * (3 - 2 * t)
}

/** True when a sphere (centre c, radius r) reaches into the empty cone above HOME. */
export function inCone(c: Readonly<V3>, r: number): boolean {
  const rho = Math.hypot(c[0], c[1])
  // Distance from the cone surface ρ = slope·z + clear (approximate, conservative).
  const k = FIELD.coneSlope
  return rho - r * Math.sqrt(1 + k * k) < k * (c[2] + r) + FIELD.coneClearNm
}

export interface Linker {
  /** Exit end (seq +73) of nucleosome a → entry end (seq −73) of nucleosome b. */
  a: number
  b: number
  bp: number
}

export interface Field {
  count: number
  centre: Float32Array
  quat: Float32Array
  linkers: Linker[]
  /** Linkers leaving each nucleosome's exit (index into linkers, or −1). */
  exitLinker: Int32Array
  done: boolean
}

/** Grows the field in slices (call `step` until done); deterministic. */
export function fieldBuilder(meta: NucleosomeMeta, maxCount = Infinity) {
  const r = rng(20261015)
  const target = Math.min(maxCount, Math.round(Math.PI * FIELD.radiusNm ** 2 * FIELD.thicknessNm * FIELD.density))
  const centre = new Float32Array(target * 3)
  const quat = new Float32Array(target * 4)
  const exitLinker = new Int32Array(target).fill(-1)
  const linkers: Linker[] = []
  const field: Field = { count: 0, centre, quat, linkers, exitLinker, done: false }
  const CELL = 12
  const grid = new Map<number, number[]>()
  const key = (x: number, y: number, z: number) => ((Math.floor(x / CELL) + 512) * 1024 + (Math.floor(y / CELL) + 512)) * 64 + (Math.floor(z / CELL) + 32)
  const ends = meta.ends.map((e) => ({ o: e.origin as V3, out: mul(col(e.R, 2), e.outward) }))
  const home = meta.home
  // Clutches: smooth density in (0.25, 1].
  const clutches: { c: V3; s: number }[] = []
  for (let i = 0; i < 900; i++) {
    const a = r() * Math.PI * 2
    const rr = FIELD.radiusNm * Math.sqrt(r())
    clutches.push({ c: [rr * Math.cos(a), rr * Math.sin(a), 0], s: 40 + r() * 90 })
  }
  const clutchGrid = new Map<number, typeof clutches>()
  for (const c of clutches) {
    const k = Math.floor(c.c[0] / 300) * 4096 + Math.floor(c.c[1] / 300)
    if (!clutchGrid.has(k)) clutchGrid.set(k, [])
    clutchGrid.get(k)!.push(c)
  }
  const density = (p: V3) => {
    let d = 0
    const gx = Math.floor(p[0] / 300)
    const gy = Math.floor(p[1] / 300)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) for (const c of clutchGrid.get((gx + i) * 4096 + gy + j) ?? []) d += Math.exp(-((p[0] - c.c[0]) ** 2 + (p[1] - c.c[1]) ** 2) / (2 * c.s * c.s))
    return 0.25 + 0.75 * Math.min(1, d)
  }
  const fits = (c: V3, ignore = -1) => {
    const rho = Math.hypot(c[0], c[1])
    if (rho > FIELD.radiusNm) return false
    const top = topAt(rho)
    if (c[2] > top + 0.5 || c[2] < top - FIELD.thicknessNm) return false
    if (inCone(c, 6.5)) return false
    const m = FIELD.minDistNm
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const n of grid.get(key(c[0] + i * CELL, c[1] + j * CELL, c[2] + k * CELL)) ?? []) {
            if (n === ignore) continue
            if ((centre[n * 3] - c[0]) ** 2 + (centre[n * 3 + 1] - c[1]) ** 2 + (centre[n * 3 + 2] - c[2]) ** 2 < m * m) return false
          }
    return true
  }
  const place = (c: V3, q: Quat) => {
    const i = field.count++
    centre.set(c, i * 3)
    quat.set(q, i * 4)
    const k = key(c[0], c[1], c[2])
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k)!.push(i)
    return i
  }
  const qOf = (i: number): Quat => [quat[i * 4], quat[i * 4 + 1], quat[i * 4 + 2], quat[i * 4 + 3]]
  const cOf = (i: number): V3 => [centre[i * 3], centre[i * 3 + 1], centre[i * 3 + 2]]
  const randUnit = (): V3 => {
    const z = r() * 2 - 1
    const a = r() * Math.PI * 2
    const s = Math.sqrt(1 - z * z)
    return [s * Math.cos(a), s * Math.sin(a), z]
  }
  const bend = (d: V3, maxAng: number): V3 => {
    for (;;) {
      const u = randUnit()
      if (u[0] * d[0] + u[1] * d[1] + u[2] * d[2] > Math.cos(maxAng)) return u
    }
  }
  /** Grow one step from nucleosome i: forward from its exit (fwd) or backward from its entry. */
  const grow = (i: number, fwd: boolean): number => {
    const q = qOf(i)
    const c = cOf(i)
    const from = fwd ? ends[1] : ends[0]
    const to = fwd ? ends[0] : ends[1]
    const p0 = add(c, qrot(q, from.o))
    const t0 = qrot(q, from.out)
    for (let attempt = 0; attempt < 8; attempt++) {
      const bp = 20 + Math.floor(r() * 45)
      const L = bp * meta.rise
      const dir = bend(t0, 1.1)
      const p3 = add(p0, mul(dir, L * 0.8))
      // The new particle's free end points back along the linker toward p0.
      const want = bend(mul(dir, -1), 0.8)
      const qn = qmul(qaxis(want, r() * Math.PI * 2), qfromTo(to.out, want))
      const cn = add(p3, mul(qrot(qn, to.o), -1))
      const mid = add(p0, mul(dir, L * 0.4))
      if (inCone(mid, 1.2) || inCone(p3, 1.2)) continue
      if (!fits(cn)) continue
      if (r() > density(cn)) continue
      const j = place(cn, qn)
      const link = fwd ? { a: i, b: j, bp } : { a: j, b: i, bp }
      exitLinker[link.a] = linkers.length
      linkers.push(link)
      return j
    }
    return -1
  }

  // The followed nucleosome: HOME's "up" (radially out from the superhelix axis) along +z,
  // the HOME carbon at the origin.
  const qHome = qmul(qaxis([0, 0, 1], 0.7), qfromTo(home.up as V3, [0, 0, 1]))
  place(mul(qrot(qHome, home.p as V3), -1), qHome)
  const chains: { head: number; tail: number; open: [boolean, boolean] }[] = [{ head: 0, tail: 0, open: [true, true] }]
  let failures = 0

  function step(budgetMs = 8): boolean {
    if (field.done) return true
    const t0 = performance.now()
    while (performance.now() - t0 < budgetMs) {
      if (field.count >= target || failures > 20000) {
        field.done = true
        return true
      }
      const ch = chains[chains.length - 1]
      if (ch.open[0] || ch.open[1]) {
        if (ch.open[1]) {
          const j = grow(ch.tail, true)
          if (j < 0 || r() < 0.004) ch.open[1] = false
          else ch.tail = j
        } else {
          const j = grow(ch.head, false)
          if (j < 0 || r() < 0.004) ch.open[0] = false
          else ch.head = j
        }
        continue
      }
      // New chain: a seed where the clutch density is high.
      const a = r() * Math.PI * 2
      const rr = FIELD.radiusNm * Math.sqrt(r())
      const c: V3 = [rr * Math.cos(a), rr * Math.sin(a), 0]
      c[2] = topAt(rr) - r() * FIELD.thicknessNm
      if (r() > density(c) || !fits(c)) {
        failures++
        continue
      }
      const s = place(c, qmul(qaxis(randUnit(), r() * Math.PI * 2), [0, 0, 0, 1]))
      chains.push({ head: s, tail: s, open: [true, true] })
    }
    return false
  }
  return { field, step, target }
}

/** Bezier control points (nm) of a linker: from nucleosome a's exit along its DNA, into b's entry. */
export function linkerControls(meta: NucleosomeMeta, f: Field, l: Linker): { P: [V3, V3, V3, V3]; zA: V3; qa: Quat } {
  const ex = meta.ends[1]
  const en = meta.ends[0]
  const qa: Quat = [f.quat[l.a * 4], f.quat[l.a * 4 + 1], f.quat[l.a * 4 + 2], f.quat[l.a * 4 + 3]]
  const qb: Quat = [f.quat[l.b * 4], f.quat[l.b * 4 + 1], f.quat[l.b * 4 + 2], f.quat[l.b * 4 + 3]]
  const ca: V3 = [f.centre[l.a * 3], f.centre[l.a * 3 + 1], f.centre[l.a * 3 + 2]]
  const cb: V3 = [f.centre[l.b * 3], f.centre[l.b * 3 + 1], f.centre[l.b * 3 + 2]]
  const P0 = add(ca, qrot(qa, ex.origin as V3))
  const P3 = add(cb, qrot(qb, en.origin as V3))
  // Travel direction is the template z (strand a 5'→3') at both ends.
  const zA = qrot(qa, col(ex.R, 2))
  const zB = qrot(qb, col(en.R, 2))
  const L = Math.hypot(P3[0] - P0[0], P3[1] - P0[1], P3[2] - P0[2])
  return { P: [P0, add(P0, mul(zA, L / 3)), add(P3, mul(zB, -L / 3)), P3], zA, qa }
}

/** Bezier point at parameter t (the GPU linker shader evaluates the same formula). */
export function bezier(P: readonly V3[], t: number): V3 {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return [0, 1, 2].map((k) => a * P[0][k] + b * P[1][k] + c * P[2][k] + d * P[3][k]) as V3
}

/** Per base pair of a linker: centre (nm) at t = (i+1)/(bp+1) and rotation (template helix frame). */
export function linkerFrames(meta: NucleosomeMeta, f: Field, l: Linker): { pos: Float32Array; quat: Float32Array } {
  const { P, zA, qa } = linkerControls(meta, f, l)
  const n = l.bp
  const pos = new Float32Array(n * 3)
  const quat = new Float32Array(n * 4)
  // Frame at the exit end, then parallel transport along the curve plus the helical twist.
  let q: Quat = qmul(qa, matToQuat(meta.ends[1].R))
  let prevT = zA
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / (n + 1)
    const p = bezier(P, t)
    const p2 = bezier(P, Math.min(1, t + 1e-3))
    const p1 = bezier(P, Math.max(0, t - 1e-3))
    const d: V3 = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]]
    const dl = Math.hypot(...d) || 1
    const tan: V3 = [d[0] / dl, d[1] / dl, d[2] / dl]
    q = qmul(qaxis(tan, meta.twistRad), qmul(qfromTo(prevT, tan), q))
    prevT = tan
    pos.set(p, i * 3)
    const nq = Math.hypot(...q)
    quat.set([q[0] / nq, q[1] / nq, q[2] / nq, q[3] / nq], i * 4)
  }
  return { pos, quat }
}
/** Rotation matrix (rows) → quaternion [x, y, z, w]. */
export function matToQuat(R: number[][]): Quat {
  const tr = R[0][0] + R[1][1] + R[2][2]
  let q: Quat
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2
    q = [(R[2][1] - R[1][2]) / s, (R[0][2] - R[2][0]) / s, (R[1][0] - R[0][1]) / s, 0.25 * s]
  } else if (R[0][0] > R[1][1] && R[0][0] > R[2][2]) {
    const s = Math.sqrt(1 + R[0][0] - R[1][1] - R[2][2]) * 2
    q = [0.25 * s, (R[0][1] + R[1][0]) / s, (R[0][2] + R[2][0]) / s, (R[2][1] - R[1][2]) / s]
  } else if (R[1][1] > R[2][2]) {
    const s = Math.sqrt(1 + R[1][1] - R[0][0] - R[2][2]) * 2
    q = [(R[0][1] + R[1][0]) / s, 0.25 * s, (R[1][2] + R[2][1]) / s, (R[0][2] - R[2][0]) / s]
  } else {
    const s = Math.sqrt(1 + R[2][2] - R[0][0] - R[1][1]) * 2
    q = [(R[0][2] + R[2][0]) / s, (R[1][2] + R[2][1]) / s, 0.25 * s, (R[1][0] - R[0][1]) / s]
  }
  const n = Math.hypot(...q)
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]
}
