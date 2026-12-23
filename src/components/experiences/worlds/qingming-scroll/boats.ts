import { Kind, type Builder, type XYZ } from './builder'
import { HUE, rail, sack } from './pieces'

/** Half the width and the height of the gunwale, from stern (0) to bow (1). */
const lines = (B: number, D: number) => ({ half: (t: number) => B / 2 * Math.pow(Math.max(0.001, 1 - Math.abs(t * 2 - 1) ** 2.6), 0.62) + B * 0.13, deck: (t: number) => D * (0.62 + 1.05 * Math.abs(t * 2 - 1) ** 2.6) })
/** A river boat along +z, bow forward, water at y = 0. The Bian boats are round-bellied, with a long overhang at both ends. */
export function hull(b: Builder, L: number, B: number, D: number, tone: string = HUE.pale): { deck: (t: number) => number; half: (t: number) => number } {
  const { half, deck } = lines(B, D)
  const keel = (t: number) => -0.75 + (deck(t) + 0.75) * Math.abs(t * 2 - 1) ** 3.4 * 0.86
  b.ink(tone, Kind.Wood)
  for (const s of [1, -1]) {
    b.skin(20, 6, (u, w) => { const t = s > 0 ? 1 - u : u, h = half(t), y0 = keel(t), y1 = deck(t), belly = Math.sin(Math.min(1, w * 1.1) * Math.PI / 2) ** 0.7; return [s * h * belly, y0 + (y1 - y0) * w, (t - 0.5) * L] }, (u, w) => [u * L, w * 7 * 0.27], (_u, w) => 0.62 + 0.4 * w)
    b.ink(HUE.old, Kind.Wood); b.tube(Array.from({ length: 15 }, (_, i): XYZ => { const t = i / 14; return [s * (half(t) + 0.02), deck(t), (t - 0.5) * L] }), 0.13, undefined, 5); b.tube(Array.from({ length: 13 }, (_, i): XYZ => { const t = 0.05 + i / 12 * 0.9; return [s * (half(t) + 0.02), deck(t) - 0.42, (t - 0.5) * L] }), 0.09, undefined, 4); b.ink(tone, Kind.Wood)
  }
  b.ink(HUE.wood, Kind.Wood); b.skin(4, 16, (u, w) => { const h = half(w) - 0.05; return [(u - 0.5) * 2 * h, deck(w) - 0.16, (0.5 - w) * -L] }, (u, w) => [w * L, u * B], () => 0.9)
  for (const e of [0, 1]) { b.ink(HUE.old, Kind.Wood); const h = half(e), y = deck(e), z = (e - 0.5) * L; b.beam([-h - 0.1, y, z], [h + 0.1, y, z], 0.24, 0.3) }
  return { deck, half }
}
export function matHood(b: Builder, z0: number, z1: number, w: number, y: number, h: number, tone: string = HUE.mat): void {
  const n = 7; b.ink(tone, Kind.Mat); b.skin(9, n, (u, v) => { const t = Math.PI * u; return [Math.cos(t) * w / 2, y + Math.sin(t) ** 0.8 * h, z1 + (z0 - z1) * v] }, (u, v) => [u * w * 1.5, v * Math.abs(z1 - z0)])
  b.ink(HUE.inside, Kind.Mat, 0.55); b.skin(9, 2, (u, v) => { const t = Math.PI * u; return [Math.cos(t) * (w / 2 - 0.05), y + Math.sin(t) ** 0.8 * (h - 0.05), z0 + (z1 - z0) * v] })
  b.ink(HUE.old); const m = Math.max(2, Math.round(Math.abs(z1 - z0) / 1.5)); for (let i = 0; i <= m; i++) b.tube(Array.from({ length: 9 }, (_, k): XYZ => { const t = Math.PI * k / 8; return [Math.cos(t) * (w / 2 + 0.03), y + Math.sin(t) ** 0.8 * (h + 0.03), z0 + (z1 - z0) * i / m] }), 0.05, 0.05, 4)
}
function mastFrame(b: Builder, z: number, y: number, h: number, down: number): void {
  // A sheer-leg mast: two poles tied at the head, hinged on the deck so it can be laid down under a bridge.
  const c = Math.cos(down), s = Math.sin(down), tip = (k: number, x: number): XYZ => [x, y + k * c, z - k * s]
  b.ink(HUE.old); for (const i of [-1, 1]) b.tube([tip(0, i * 0.85), tip(h, i * 0.12)], 0.13, 0.08, 6); for (let k = 1; k < 6; k++) { const q = k / 6; b.beam(tip(h * q, -0.85 + 0.73 * q), tip(h * q, 0.85 - 0.73 * q), 0.07) }
  if (down < 0.3) { b.ink(HUE.iron); for (const i of [-1, 1]) for (const e of [5.5, 7.5, -5.5, -8]) b.tube([tip(h, 0), [i * 1.9, y + 0.2, z + e]], 0.018, 0.018, 3) }
}
function sweep(b: Builder, z: number, y: number, dir: number, len: number): void { b.ink(HUE.pale, Kind.Wood); b.tube([[0, y + 0.55 + (y + 0.7) * 0.36, z - dir * 2.4], [0, y + 0.55, z], [0, -0.3, z + dir * len]], 0.07, 0.12, 6); b.ink(HUE.pale, Kind.Wood); b.beam([0, (y + 0.85) * 2.2 / len - 0.3, z + dir * (len - 2.2)], [0, -0.3, z + dir * len], 0.06, 0.42) }

export type BoatKind = 'grain' | 'passenger' | 'skiff'
export const BOATS: Record<BoatKind, { L: number; B: number; D: number }> = { grain: { L: 23, B: 5.6, D: 1.9 }, passenger: { L: 24, B: 4.8, D: 1.6 }, skiff: { L: 10, B: 2.3, D: 0.8 } }
/** The open deck before the cabin, where a passenger can take a few steps: height of the boards, and whether (x, z) is on it. */
export function foredeck(kind: BoatKind, load = false): { from: number; to: number; y: (z: number) => number; on: (x: number, z: number) => boolean } {
  const { L, B, D } = BOATS[kind], { half, deck } = lines(B, D), from = kind === 'grain' ? L * 0.2 + (load ? 3 : 0.5) : L * 0.24 + 0.5, to = L * 0.45
  return { from, to, y: z => deck(z / L + 0.5) - 0.16, on: (x, z) => z > from && z < to && Math.abs(x) < half(z / L + 0.5) - 0.5 }
}
export function boat(b: Builder, kind: BoatKind, r: () => number, o: { mastDown?: boolean; load?: boolean; mast?: boolean } = {}): void {
  const { L, B, D } = BOATS[kind], { deck, half } = hull(b, L, B, D, kind === 'grain' ? HUE.pale : '#9b7348'), y = D * 0.62 - 0.1
  if (kind === 'grain') {
    matHood(b, -L * 0.3, L * 0.2, B * 0.94, y + 0.35, 1.75); matHood(b, -L * 0.43, -L * 0.31, B * 0.86, y + 0.9, 1.6)
    b.ink(HUE.wood, Kind.Wood); for (const s of [1, -1]) b.box(s * B * 0.46, y + 0.25, -L * 0.05, 0.12, 0.7, L * 0.52)
    if (o.load) for (let i = 0; i < 9; i++) sack(b, ((i % 3) - 1) * 1, y + 0.05 + (i > 5 ? 0.36 : 0), L * 0.27 + ((i / 3 | 0) % 2) * 0.62, r())
  } else if (kind === 'passenger') {
    const w = B * 0.9, z0 = -L * 0.31, z1 = L * 0.24, h = 2.05
    b.ink(HUE.wood, Kind.Wood); b.box(0, y + h + 0.05, (z0 + z1) / 2, w + 0.9, 0.12, z1 - z0 + 0.6, true); b.ink(HUE.mat, Kind.Mat); b.skin(8, 3, (u, v) => { const t = u * Math.PI; return [Math.cos(t) * (w / 2 + 0.42), y + h + 0.1 + Math.sin(t) * 0.5, z1 + 0.25 + (z0 - z1 - 0.5) * v] }, (u, v) => [u * w * 1.3, v * (z1 - z0)])
    const n = 7, st = (z1 - z0) / n
    for (const s of [1, -1]) for (let i = 0; i < n; i++) { const a = z0 + i * st, c = a + st, x = s * w / 2, face = (q: number, e: number, m: number, k: number) => s > 0 ? b.quad([x, q, k], [x, q, m], [x, e, m], [x, e, k]) : b.quad([x, q, m], [x, q, k], [x, e, k], [x, e, m]); b.ink(HUE.pale, Kind.Wood); face(y, y + 0.72, a, c); b.ink(HUE.lattice, Kind.Lattice); face(y + 0.72, y + h, a + 0.08, c - 0.08); b.ink(HUE.old); b.beam([x, y, a], [x, y + h, a], 0.13) }
    for (const [z, s] of [[z1, 1], [z0, -1]] as const) { b.ink(HUE.inside, Kind.Glow); const q = w / 2; if (s > 0) b.quad([-q, y, z - 0.05], [q, y, z - 0.05], [q, y + h, z - 0.05], [-q, y + h, z - 0.05]); else b.quad([q, y, z + 0.05], [-q, y, z + 0.05], [-q, y + h, z + 0.05], [q, y + h, z + 0.05]) }
    matHood(b, -L * 0.45, -L * 0.33, B * 0.8, y + 0.7, 1.5); rail(b, [-half(0.8), deck(0.8), L * 0.3], [-half(0.93), deck(0.93), L * 0.43], 0.6); rail(b, [half(0.8), deck(0.8), L * 0.3], [half(0.93), deck(0.93), L * 0.43], 0.6)
  } else matHood(b, -L * 0.18, L * 0.16, B * 0.9, y + 0.2, 1.15)
  if (kind !== 'skiff') { if (o.mast !== false) mastFrame(b, L * 0.02, y + (kind === 'grain' ? 0.2 : 2.1), 12.5, o.mastDown ? 1.36 : 0.02); sweep(b, L * 0.49, deck(0.99), 1, 6.8); sweep(b, -L * 0.49, deck(0.01), -1, 6.8) }
  else sweep(b, -L * 0.48, deck(0.02), -1, 3.4)
}
