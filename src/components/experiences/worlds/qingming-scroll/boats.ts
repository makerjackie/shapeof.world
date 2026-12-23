import { Kind, type Builder, type XYZ } from './builder'
import { ropeCoil } from './goods'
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
/** A sheer-leg mast: two poles tied at the head, bound at every step, hinged at the foot so it can be laid down under a bridge. Foot at the origin. */
export function sheerLegs(b: Builder, H: number, fine = true): void {
  const at = (s: number, k: number): XYZ => [s * (0.85 - 0.73 * k), H * k, 0]
  b.ink('#7a5a3a', Kind.Wood); for (const s of [-1, 1]) b.tube([at(s, 0), at(s, 0.5), at(s, 1)], 0.135, 0.08, fine ? 8 : 6)
  for (let k = 1; k < 8; k++) { const q = k / 8, [x, y] = at(1, q); b.ink('#7a5a3a', Kind.Wood); b.beam([-x - 0.12, y, 0], [x + 0.12, y, 0], 0.075) }
  b.ink('#b39a63', Kind.Bark); for (let k = 0; k < (fine ? 15 : 7); k++) { const q = (k + 0.5) / (fine ? 15 : 7); for (const s of [-1, 1]) { const [x, y] = at(s, q), g = 0.17 - 0.055 * q; b.loft([[y - 0.07, g, g, x, 0], [y + 0.07, g, g, x, 0]], fine ? 8 : 5) } }
  b.ink('#5b4632', Kind.Wood); b.box(0, H + 0.02, 0, 0.42, 0.3, 0.3); b.ink('#b39a63', Kind.Bark); b.loft([[H - 0.36, 0.26, 0.2], [H - 0.16, 0.27, 0.2]], 10)
}
function mastFrame(b: Builder, z: number, y: number, h: number, down: number): void {
  b.place(0, y, z, 0, () => sheerLegs(b, h, false), 1, -down)
  if (down < 0.3) { b.ink('#8d7446'); for (const i of [-1, 1]) for (const e of [5.5, 7.5, -5.5, -8]) b.tube([[0, y + h, z], [i * 1.9, y + 0.2, z + e]], 0.018, 0.018, 3) }
}
/** A long sweep on a stand: a dozen men lean on the near end, the blade trails in the water. */
function sweep(b: Builder, z: number, y: number, dir: number, len: number, hold = 2.4, chain = false): void {
  b.ink(HUE.pale, Kind.Wood); b.tube([[0, y + 0.24, z - dir * hold], [0, y + 0.42, z - dir * hold * 0.4], [0, y + 0.42, z], [0, -0.3, z + dir * len]], 0.06, 0.12, 7); b.beam([0, (y + 0.72) * 2.2 / len - 0.3, z + dir * (len - 2.2)], [0, -0.3, z + dir * len], 0.06, 0.42)
  b.ink('#b39a63', Kind.Bark); for (const k of [0, 0.25, 0.5]) b.loft([[y + 0.32 - k * 0.55, 0.13, 0.13, 0, z + dir * k], [y + 0.46 - k * 0.55, 0.13, 0.13, 0, z + dir * k]], 7); b.ink(HUE.old, Kind.Wood); for (const s of [-1, 1]) b.beam([s * 0.24, y - 0.5, z], [s * 0.12, y + 0.42, z], 0.1)
  if (chain) { b.ink(HUE.iron); for (let i = 0; i < 4; i++) { const k = 1.4 + i * 0.5, q = y + 0.42 - (y + 0.72) * k / len; b.tube([[0, q, z + dir * k], [0.12, q - 0.45, z + dir * (k + 0.05)], [0.08, q - 0.95, z + dir * (k + 0.1)]], 0.03, 0.03, 4) } }
}
/** Where feet go on the boat before the bridge: bow and stern decks by place along her, and the walkway on her roof. */
export const GRAND = { z0: -6.9, z1: 4.2, half: 2.65, roof: 3.42, foot: 1.8, deck: (z: number): number => { const t = Math.abs(z * 2 / 23) ** 2.6; return 1.9 * (0.62 + 1.05 * t) - 0.16 } }
/** The great boat about to go under the bridge: a long cabin with barred windows and small hoods, a walkway along the mat roof, ropes everywhere. */
function grand(b: Builder, L: number, deck: (t: number) => number, half: (t: number) => number, r: () => number, fine: boolean): void {
  const { z0, z1, half: w, roof } = GRAND, y = 1.02, top = 2.78, n = 7, st = (z1 - z0) / n, side = (s: number, x: number, q: number, e: number, m: number, k: number) => s > 0 ? b.quad([x, q, k], [x, q, m], [x, e, m], [x, e, k]) : b.quad([-x, q, m], [-x, q, k], [-x, e, k], [-x, e, m])
  for (const s of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const a = z0 + i * st, c = a + st, open = i === 4
      b.ink('#a97f50', Kind.Slats); side(s, w, y, y + 0.62, a, c); b.ink('#8a6440', Kind.Wood); b.beam([s * w, y + 0.66, a], [s * w, y + 0.66, c], 0.1, 0.13); b.beam([s * w, top - 0.06, a], [s * w, top - 0.06, c], 0.1, 0.15); b.beam([s * w, y, a], [s * w, top, a], 0.14)
      b.ink(HUE.inside, Kind.Glow); side(s, w - (open ? 0.62 : 0.09), y + 0.66, top, a, c)
      if (!open) { b.ink('#b98f5c', Kind.Wood); const bars = fine ? 9 : 5; for (let k = 1; k < bars; k++) b.beam([s * w, y + 0.7, a + st * k / bars], [s * w, top - 0.12, a + st * k / bars], 0.045); b.beam([s * (w + 0.01), y + 1.2, a], [s * (w + 0.01), y + 1.2, c], 0.035, 0.06) }
      if (i === 1 || i === 4 || i === 5) { const u = w + 0.02, v = w + 0.78, h1 = top - 0.12, h2 = top - 0.55; b.ink('#a97f50', Kind.Slats); for (const q of [0, 0.03]) if ((s > 0) === (q === 0)) b.quad([s * v, h2 - q, c - 0.02], [s * v, h2 - q, a + 0.02], [s * u, h1 - q, a + 0.08], [s * u, h1 - q, c - 0.08]); else b.quad([s * v, h2 - q, a + 0.02], [s * v, h2 - q, c - 0.02], [s * u, h1 - q, c - 0.08], [s * u, h1 - q, a + 0.08]); b.ink(HUE.old); b.beam([s * v, h2, a], [s * v, h2, c], 0.06); for (const k of [a + 0.08, c - 0.08]) { b.beam([s * u, h1, k], [s * v, h2, k], 0.05); b.beam([s * (w + 0.03), y + 0.72, k], [s * (v - 0.06), h2, k], 0.035) } }
    }
    b.ink('#8a6440', Kind.Wood); b.beam([s * w, y, z1], [s * w, top, z1], 0.14)
    // The eaves: a long board each side with rope over it, looping from pin to pin.
    b.ink('#b98f5c', Kind.Wood); b.beam([s * (w + 0.26), top + 0.03, z0 - 0.3], [s * (w + 0.26), top + 0.03, z1 + 0.5], 0.22, 0.09)
    b.ink('#a98d58', Kind.Bark); for (let i = 0; i < 6; i++) { const a = z0 + 0.4 + i * 1.8; b.tube(Array.from({ length: 9 }, (_, k): XYZ => { const u = k / 8; return [s * (w + 0.4), top + 0.02 - (0.3 + (i % 3) * 0.22) * 4 * u * (1 - u), a + u * 1.7] }), 0.022, undefined, 4) }
    // Heavy rubbing strakes, nailed with cramps.
    b.ink('#c39c66', Kind.Wood); b.tube(Array.from({ length: 17 }, (_, i): XYZ => { const t = 0.04 + i / 16 * 0.92; return [s * (half(t) - 0.03), deck(t) - 0.8, (t - 0.5) * L] }), 0.2, undefined, 7)
    if (fine) { b.ink(HUE.iron); for (let i = 0; i < 13; i++) { const t = 0.12 + i / 12 * 0.76; b.box(s * (half(t) + 0.17), deck(t) - 0.8, (t - 0.5) * L, 0.03, 0.06, 0.26); b.box(s * (half(t) + 0.15), deck(t) - 0.02, (t - 0.5) * L + 0.4, 0.03, 0.2, 0.07) } }
  }
  for (const [z, s] of [[z1, 1], [z0, -1]] as const) { b.ink(HUE.inside, Kind.Glow); if (s > 0) b.quad([-w, y, z - 0.05], [w, y, z - 0.05], [w, top, z - 0.05], [-w, top, z - 0.05]); else b.quad([w, y, z + 0.05], [-w, y, z + 0.05], [-w, top, z + 0.05], [w, top, z + 0.05]) }
  // Mats over bent poles, battens, and the walkway of boards.
  const arch = (u: number, h = 0): [number, number] => [Math.cos(Math.PI * u) * (w + 0.34), top + 0.06 + Math.sin(Math.PI * u) ** 0.8 * (roof - top - 0.16) + h]
  b.ink(HUE.mat, Kind.Mat); b.skin(10, 6, (u, v) => { const [x, q] = arch(u); return [x, q, z1 + 0.5 + (z0 - z1 - 0.8) * v] }, (u, v) => [u * w * 2.6, v * (z1 - z0)]); b.ink(HUE.inside, Kind.Mat, 0.55); b.skin(10, 2, (u, v) => { const [x, q] = arch(u, -0.05); return [x, q, z0 - 0.3 + (z1 - z0 + 0.8) * v] })
  b.ink('#a88a4e', Kind.Bark); for (let i = 0; i <= 8; i++) b.tube(Array.from({ length: 11 }, (_, k): XYZ => { const [x, q] = arch(k / 10, 0.03); return [x, q, z0 - 0.28 + (z1 - z0 + 0.76) * i / 8] }), 0.035, undefined, 4); for (const u of [0.14, 0.27, 0.73, 0.86]) { const [x, q] = arch(u, 0.04); b.beam([x, q, z0 - 0.3], [x, q, z1 + 0.5], 0.05) }
  b.ink('#c9a673', Kind.Wood); for (let i = 0; i < 4; i++) b.box(-0.66 + i * 0.44, roof - 0.07, (z0 + z1) / 2 + 0.1, 0.42, 0.06, z1 - z0 + 0.6)
  b.ink(HUE.old, Kind.Wood); b.beam([-1.15, roof + 0.02, GRAND.foot], [1.15, roof + 0.02, GRAND.foot], 0.24, 0.24); for (const s of [-1, 1]) b.beam([s * 1.05, roof - 0.5, GRAND.foot], [s * 1.05, roof + 0.36, GRAND.foot], 0.16, 0.2)
  // Rope: coils on the roof and the bow, a windlass wound full.
  for (const [x, z, k] of [[0.95, -1.6, 0.42], [-1.0, -3.4, 0.36], [0.85, -4.6, 0.3]] as const) ropeCoil(b, x, roof - 0.02, z, k, 5, fine); ropeCoil(b, 1.0, GRAND.deck(8.3) + 0.02, 8.3, 0.5, 6, fine); ropeCoil(b, -1.25, GRAND.deck(7.6) + 0.02, 7.6, 0.42, 5, fine, '#a5834c')
  { const z = 6.3, q = GRAND.deck(z); b.ink(HUE.old, Kind.Wood); for (const s of [-1, 1]) { b.beam([s * 0.95, q, z], [s * 0.95, q + 0.95, z], 0.16, 0.2); b.beam([s * 0.95, q, z + 0.5], [s * 0.95, q + 0.7, z], 0.1); for (const a of [0.5, 2.07]) b.beam([s * 1.16 , q + 0.72 - Math.cos(a) * 0.46, z - Math.sin(a) * 0.46], [s * 1.16, q + 0.72 + Math.cos(a) * 0.46, z + Math.sin(a) * 0.46], 0.06) } b.beam([-1.2, q + 0.72, z], [1.2, q + 0.72, z], 0.18); b.ink('#b39a63', Kind.Bark); for (let i = 0; i < 9; i++) b.beam([-0.6 + i * 0.15, q + 0.72, z], [-0.47 + i * 0.15, q + 0.72, z], 0.3) }
  matHood(b, -9.7, -7.4, 4.6, GRAND.deck(-8.4) + 0.55, 1.35)
  for (const s of [1, -1]) { rail(b, [s * (half(0.75) - 0.1), deck(0.75), L * 0.25], [s * (half(0.86) - 0.1), deck(0.86), L * 0.36], 0.55); b.ink('#8e9a9b', Kind.Cloth); if (s > 0) b.box(2.9, 1.5, -5.6, 0.05, 0.8, 0.9) }
  // A pot of rice on the boil, bowls, and washing on a line.
  b.ink('#4a4038'); b.loft([[GRAND.deck(-10.2), 0.24, 0.24, -1.3, -10.2], [GRAND.deck(-10.2) + 0.34, 0.2, 0.2, -1.3, -10.2], [GRAND.deck(-10.2) + 0.4, 0.27, 0.27, -1.3, -10.2]], 10, true); void r
}

export type BoatKind = 'grain' | 'passenger' | 'skiff'
export const BOATS: Record<BoatKind, { L: number; B: number; D: number }> = { grain: { L: 23, B: 5.6, D: 1.9 }, passenger: { L: 24, B: 4.8, D: 1.6 }, skiff: { L: 10, B: 2.3, D: 0.8 } }
/** The open deck before the cabin, where a passenger can take a few steps: height of the boards, and whether (x, z) is on it. */
export function foredeck(kind: BoatKind, load = false): { from: number; to: number; y: (z: number) => number; on: (x: number, z: number) => boolean } {
  const { L, B, D } = BOATS[kind], { half, deck } = lines(B, D), from = kind === 'grain' ? L * 0.2 + (load ? 3 : 0.5) : L * 0.24 + 0.5, to = L * 0.45
  return { from, to, y: z => deck(z / L + 0.5) - 0.16, on: (x, z) => z > from && z < to && Math.abs(x) < half(z / L + 0.5) - 0.5 }
}
export function boat(b: Builder, kind: BoatKind, r: () => number, o: { mastDown?: boolean; load?: boolean; mast?: boolean; grand?: boolean; crowded?: boolean; fine?: boolean } = {}): void {
  const { L, B, D } = BOATS[kind], { deck, half } = hull(b, L, B, D, kind === 'grain' ? HUE.pale : '#9b7348'), y = D * 0.62 - 0.1
  if (o.grand) grand(b, L, deck, half, r, o.fine !== false)
  else if (kind === 'grain') {
    matHood(b, -L * 0.3, L * 0.2, B * 0.94, y + 0.35, 1.75); matHood(b, -L * 0.43, -L * 0.31, B * 0.86, y + 0.9, 1.6)
    b.ink(HUE.wood, Kind.Wood); for (const s of [1, -1]) b.box(s * B * 0.46, y + 0.25, -L * 0.05, 0.12, 0.7, L * 0.52)
    ropeCoil(b, 1.2, deck(0.86) - 0.14, L * 0.36, 0.42, 5, false); ropeCoil(b, -0.9, y + 2.06, -L * 0.1, 0.34, 4, false)
    if (o.load) for (let i = 0; i < 9; i++) sack(b, ((i % 3) - 1) * 1, y + 0.05 + (i > 5 ? 0.36 : 0), L * 0.27 + ((i / 3 | 0) % 2) * 0.62, r())
  } else if (kind === 'passenger') {
    const w = B * 0.9, z0 = -L * 0.31, z1 = L * 0.24, h = 2.05
    b.ink(HUE.wood, Kind.Wood); b.box(0, y + h + 0.05, (z0 + z1) / 2, w + 0.9, 0.12, z1 - z0 + 0.6, true); b.ink(HUE.mat, Kind.Mat); b.skin(8, 3, (u, v) => { const t = u * Math.PI; return [Math.cos(t) * (w / 2 + 0.42), y + h + 0.1 + Math.sin(t) * 0.5, z1 + 0.25 + (z0 - z1 - 0.5) * v] }, (u, v) => [u * w * 1.3, v * (z1 - z0)])
    const n = 7, st = (z1 - z0) / n
    for (const s of [1, -1]) for (let i = 0; i < n; i++) { const a = z0 + i * st, c = a + st, x = s * w / 2, face = (q: number, e: number, m: number, k: number) => s > 0 ? b.quad([x, q, k], [x, q, m], [x, e, m], [x, e, k]) : b.quad([x, q, m], [x, q, k], [x, e, k], [x, e, m]); b.ink(HUE.pale, Kind.Wood); face(y, y + 0.72, a, c); b.ink(HUE.lattice, Kind.Lattice); face(y + 0.72, y + h, a + 0.08, c - 0.08); b.ink(HUE.old); b.beam([x, y, a], [x, y + h, a], 0.13) }
    for (const [z, s] of [[z1, 1], [z0, -1]] as const) { b.ink(HUE.inside, Kind.Glow); const q = w / 2; if (s > 0) b.quad([-q, y, z - 0.05], [q, y, z - 0.05], [q, y + h, z - 0.05], [-q, y + h, z - 0.05]); else b.quad([q, y, z + 0.05], [-q, y, z + 0.05], [-q, y + h, z + 0.05], [q, y + h, z + 0.05]) }
    matHood(b, -L * 0.45, -L * 0.33, B * 0.8, y + 0.7, 1.5); rail(b, [-half(0.8), deck(0.8), L * 0.3], [-half(0.93), deck(0.93), L * 0.43], 0.6); rail(b, [half(0.8), deck(0.8), L * 0.3], [half(0.93), deck(0.93), L * 0.43], 0.6)
  } else matHood(b, -L * 0.18, L * 0.16, B * 0.9, y + 0.2, 1.15)
  if (kind !== 'skiff') { if (o.mast !== false) mastFrame(b, L * 0.02, y + (kind === 'grain' ? 0.2 : 2.1), 12.5, o.mastDown ? 1.36 : 0.02); sweep(b, L * 0.49, deck(0.99), 1, 6.8, o.crowded ? 3.9 : 2.4, o.crowded); sweep(b, -L * 0.49, deck(0.01), -1, 6.8) }
  else sweep(b, -L * 0.48, deck(0.02), -1, 3.4)
}
