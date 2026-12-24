/** What the two galaxies are made of, and where their stars start. Lengths in kpc, speeds in km/s, masses in suns. */
import { edgeOf, G, halos, type V3 } from './orbit'

export type Galaxy = {
  /** Dark matter. */
  halo: { mass: number; scale: number; c: number }
  disc: { mass: number; a: number; b: number }
  bulge: { mass: number; s: number }
  /** The way the disc spins, as a unit vector. */
  spin: V3
  /** Scale length of the starlight and the radius where the gas ends. */
  length: number; edge: number; thick: number
  /** Share of the light that sits in the bulge. */
  heart: number
}
const halo = (h: { mass: number; concentration: number }, stars: number) => ({ mass: h.mass - stars, scale: edgeOf(h) / h.concentration, c: h.concentration })
const unit = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] }

/** Stellar masses and sizes: Bland-Hawthorn & Gerhard (2016) for us, Tamm et al. (2012) for Andromeda. Spin of Andromeda: van der Marel et al. (2012), from its tilt on the sky. */
export const galaxies: [Galaxy, Galaxy] = [
  { halo: halo(halos.milkyway, 6.7e10), disc: { mass: 5.5e10, a: 2.8, b: 0.3 }, bulge: { mass: 1.2e10, s: 0.55 }, spin: [0, 0, -1], length: 2.6, edge: 15.5, thick: 0.3, heart: 0.2 },
  { halo: halo(halos.andromeda, 11.2e10), disc: { mass: 8e10, a: 5.2, b: 0.5 }, bulge: { mass: 3.2e10, s: 1.0 }, spin: unit([-0.412, -0.767, -0.492]), length: 5.3, edge: 25, thick: 0.45, heart: 0.3 },
]

const mu = (x: number) => Math.log(1 + x) - x / (1 + x)
/** Pull of one galaxy at `d` from its centre, in km²/s² per kpc. `melt` turns the disc into a round heap. */
export function pull(g: Galaxy, d: V3, melt: number, out: V3) {
  const [x, y, z] = d, r2 = x * x + y * y + z * z + 0.0025, r = Math.sqrt(r2), n = g.spin, h = x * n[0] + y * n[1] + z * n[2]
  const round = -G * (g.halo.mass / mu(g.halo.c) * mu(r / g.halo.scale) / (r2 * r) + g.bulge.mass / (r * (r + g.bulge.s) ** 2) + melt * g.disc.mass / (r * (r + g.disc.a * 0.6) ** 2))
  const q = Math.sqrt(h * h + g.disc.b ** 2), B = g.disc.a + q, D = -G * g.disc.mass * (1 - melt) / (r2 - h * h + B * B) ** 1.5, up = D * (h * B / q - h)
  out[0] += x * (round + D) + n[0] * up; out[1] += y * (round + D) + n[1] * up; out[2] += z * (round + D) + n[2] * up
}
/** Speed of a circular orbit in the disc. */
export function circular(g: Galaxy, R: number) { const n = g.spin, a = unit(Math.abs(n[2]) > 0.9 ? [0, n[2], -n[1]] : [n[1], -n[0], 0]), o: V3 = [0, 0, 0]; pull(g, [a[0] * R, a[1] * R, a[2] * R], 0, o); return Math.sqrt(Math.max(0, -R * (o[0] * a[0] + o[1] * a[1] + o[2] * a[2]))) }

/** Axes of the disc: two in its plane, the third along the spin. */
export function axes(g: Galaxy): [V3, V3, V3] {
  const n = g.spin, a = unit(Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [n[1], -n[0], 0])
  return [a, [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], n]
}

/** The same random numbers every time, so everyone sees the same collision. */
export function dice(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

export type Kind = 'old' | 'dust' | 'young'
export type Swarm = {
  count: number
  /** Position and velocity from the centre of its galaxy, six numbers each. */
  state: Float32Array
  /** Two groups of four bytes: three random numbers and the starting radius; size, brightness, warmth, and what it is. */
  looks: Uint8Array
  parts: { galaxy: 0 | 1; kind: Kind; from: number; count: number }[]
}
/** Bytes hold sizes from 0.02 kpc up, six steps of ten to a doubling. */
export const packSize = (kpc: number) => Math.max(0, Math.min(255, Math.round(Math.log2(kpc / 0.02) * 28)))

/** Fills both galaxies. `budget` is the number of points for both together. */
export function fill(budget: number): Swarm {
  const share: Record<Kind, number> = { old: 0.42, dust: 0.28, young: 0.3 }, half = [0.42, 0.58], parts: Swarm['parts'] = []
  let count = 0
  for (const i of [0, 1] as const) for (const kind of ['old', 'dust', 'young'] as const) { const n = Math.round(budget * half[i] * share[kind]); parts.push({ galaxy: i, kind, from: count, count: n }); count += n }
  const state = new Float32Array(count * 6), looks = new Uint8Array(count * 8), rnd = dice(20261224)
  const bell = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2831853 * rnd())
  for (const p of parts) {
    const g = galaxies[p.galaxy], [e1, e2, e3] = axes(g), T = 400, top = g.edge * 1.6
    const vc = Float32Array.from({ length: T + 1 }, (_, i) => circular(g, Math.max(0.02, i / T * top))), look = (t: Float32Array, R: number) => { const x = Math.min(T - 0.001, R / top * T), i = x | 0; return t[i] + (t[i + 1] - t[i]) * (x - i) }
    /** Ratio of circling to in-and-out swinging, for the spread of speeds. */
    const swing = (R: number) => { const e = 0.02 * R + 0.05, a = look(vc, R + e), b = look(vc, Math.max(0.05, R - e)), slope = (Math.log(a) - Math.log(b)) / (Math.log(R + e) - Math.log(Math.max(0.05, R - e))); return Math.sqrt(Math.max(0.5, (1 + slope) / 2)) }
    const length = p.kind === 'old' ? g.length : g.length * (p.galaxy ? 1.75 : 1.9), edge = p.kind === 'old' ? g.edge * 1.25 : g.edge, full = 1 - (1 + edge / length) * Math.exp(-edge / length)
    // Speeds of the bulge from its weight inside each radius.
    const spread = Float32Array.from({ length: T + 1 }, (_, i) => { const r = Math.max(0.05, i / T * top); let sum = 0; for (let k = 0; k < 40; k++) { const a = r * 1.12 ** k, b = a * 1.12, m = (a + b) / 2, v = look(vc, Math.min(top * 0.99, m)); sum += v * v / m * (b - a) / (m * (m + g.bulge.s) ** 3) } return Math.sqrt(sum * r * (r + g.bulge.s) ** 3) })
    for (let i = p.from; i < p.from + p.count; i++) {
      let x: number, y: number, z: number, u: number, v: number, w: number, size: number, r0: number
      const heart = p.kind === 'old' && rnd() < g.heart + 0.06
      if (heart) {
        const m = rnd() * 0.93, r = g.bulge.s * Math.sqrt(m) / (1 - Math.sqrt(m)) * 0.9, c = rnd() * 2 - 1, f = rnd() * 6.2831853, s = Math.sqrt(1 - c * c), sig = look(spread, Math.min(r, top * 0.9))
        x = r * s * Math.cos(f); y = r * s * Math.sin(f); z = r * c * 0.72; u = bell() * sig; v = bell() * sig; w = bell() * sig * 0.8; r0 = r
        // Turning slowly along with the disc.
        const R = Math.hypot(x, y) + 0.01; u += -y / R * sig * 0.6; v += x / R * sig * 0.6
        size = 0.10 + 0.5 * r
      } else {
        let R = 0; { const q = rnd() * full; let a = 0, b = edge; for (let k = 0; k < 22; k++) { const m = (a + b) / 2; if (1 - (1 + m / length) * Math.exp(-m / length) < q) a = m; else b = m } R = Math.max(0.05, (a + b) / 2) }
        const f = rnd() * 6.2831853, thin = p.kind === 'old' ? g.thick * (rnd() < 0.15 ? 2.4 : 1) : p.kind === 'dust' ? 0.07 + 0.004 * R : 0.05, V = look(vc, R), k = swing(R), sig = p.kind === 'old' ? Math.min(0.4 * V, 62 * Math.exp(-(R - g.length) / (g.length * 3.2))) : 5
        const lag = p.kind === 'old' ? Math.sqrt(Math.max(0.1, V * V - sig * sig * (2 * R / g.length - 1 + k * k))) : V
        const q = rnd() * 1.996 - 0.998; z = thin * Math.atanh(q)
        const vr = bell() * sig, vt = lag + bell() * sig * k
        x = R * Math.cos(f); y = R * Math.sin(f); u = vr * Math.cos(f) - vt * Math.sin(f); v = vr * Math.sin(f) + vt * Math.cos(f); w = bell() * (p.kind === 'old' ? sig * 0.55 : 4); r0 = R
        const crowd = p.count * Math.exp(-R / length) / (6.2831853 * length * length * full)
        size = 0.62 / Math.sqrt(crowd) * (p.kind === 'old' ? 3 : p.kind === 'dust' ? 1.25 : 1.1)
      }
      const o = i * 6
      for (let k = 0; k < 3; k++) { state[o + k] = e1[k] * x + e2[k] * y + e3[k] * z; state[o + 3 + k] = e1[k] * u + e2[k] * v + e3[k] * w }
      const b = i * 8
      looks[b] = rnd() * 256; looks[b + 1] = rnd() * 256; looks[b + 2] = rnd() * 256; looks[b + 3] = Math.min(255, r0 * 6)
      looks[b + 4] = packSize(Math.max(0.05, Math.min(heart ? 7 : 2.4, size))); looks[b + 5] = rnd() * 256; looks[b + 6] = heart ? 255 : Math.max(0, 200 - r0 / g.edge * 220); looks[b + 7] = heart ? 255 : 0
    }
  }
  return { count, state, looks, parts }
}
