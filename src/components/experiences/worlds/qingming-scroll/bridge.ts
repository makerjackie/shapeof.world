import * as T from 'three'
import { Builder, Kind, type XYZ } from './builder'
import { deckHeight, FEET, REACH, TURN } from './land'
import { BEAM, FOUR, onArch, RADIUS, RIB, RIBS, RISE, SEATS, SPAN, THREE as ROW3, WIDTH, type P } from './model'
import { HUE } from './pieces'
import { ball } from './props'

const archTop = (s: number) => Math.abs(s) < SPAN / 2 ? FEET + RISE - RADIUS + Math.sqrt(RADIUS * RADIUS - s * s) : FEET
/** Red lead gone brown with weather, and the pale board that is the brightest line of the painted bridge. */
const RED = '#9f4a31', RUST = '#8d4d33', SLAT = '#8f5039', FACE = '#dccb9f', RIBTONE = '#a3603c'
const RAIL = WIDTH / 2 - 0.05, LIP = WIDTH / 2 + 0.52, RUN = REACH - 0.5
type YX = readonly [number, number]
/** A bird on long legs, wings folded, beak to the wind. */
function crane(b: Builder, y: number): void {
  b.ink('#efe6cf'); b.skin(8, 7, (u, w) => { const t = u * 6.2832, k = Math.sin(Math.PI * (0.06 + 0.9 * w)) ** 0.8; return [Math.cos(t) * 0.105 * k, y + 0.42 + (w - 0.5) * 0.12 + Math.sin(t) * 0.12 * k, (w - 0.5) * 0.52] }, undefined, undefined, true)
  b.ink('#efe6cf'); b.tube([[0, y + 0.45, 0.17], [0, y + 0.60, 0.27], [0, y + 0.76, 0.24], [0, y + 0.88, 0.27], [0, y + 0.90, 0.33]], 0.05, 0.034, 7); b.ink('#4b423a'); b.tube([[0, y + 0.895, 0.33], [0, y + 0.86, 0.56]], 0.02, 0.004, 5); b.ink(HUE.red); b.box(0, y + 0.94, 0.31, 0.04, 0.02, 0.07)
  b.ink('#4b423a', Kind.Cloth); for (const s of [1, -1]) b.quad([s * 0.10, y + 0.40, 0.05], [s * 0.04, y + 0.33, -0.44], [s * 0.02, y + 0.42, -0.46], [s * 0.09, y + 0.5, 0.05]); for (const s of [1, -1]) { b.ink('#4b423a'); b.tube([[s * 0.045, y + 0.36, 0.02], [s * 0.05, y + 0.19, -0.03], [s * 0.045, y, 0.03]], 0.014, 0.012, 4); b.box(s * 0.045, y + 0.012, 0.06, 0.05, 0.02, 0.13) }
}
/** One of the four tall poles: held at the foot between two stones, hooped, crossed near the top. */
function pole(b: Builder, h: number): void {
  b.ink(HUE.stone); for (const s of [1, -1]) { b.box(s * 0.22, 0.45, 0, 0.16, 0.95, 0.42); b.box(s * 0.22, 0.97, 0, 0.12, 0.1, 0.3) } b.ink(HUE.iron); for (const y of [0.35, 0.72]) b.beam([-0.36, y, 0], [0.36, y, 0], 0.045)
  b.ink('#8a4a33', Kind.Bark); b.tube([[0, 0, 0], [0.02, h * 0.3, 0], [0, h * 0.62, 0.01], [0, h, 0]], 0.125, 0.07, 9); b.ink(HUE.dark); for (const q of [0.16, 0.3, 0.44, 0.58, 0.7, 0.8]) { const r = 0.128 - 0.055 * q; b.loft([[h * q - 0.045, r, r], [h * q - 0.03, r + 0.014, r + 0.014], [h * q + 0.03, r + 0.014, r + 0.014], [h * q + 0.045, r, r]], 9) }
  const c = h * 0.885; b.ink(RED, Kind.Timber); b.beam([-0.95, c - 0.34, 0.1], [0.95, c + 0.34, 0.1], 0.07, 0.12); b.ink(RED, Kind.Timber); b.beam([-0.95, c + 0.34, -0.1], [0.95, c - 0.34, -0.1], 0.07, 0.12)
  b.ink('#c8b27a', Kind.Bark); for (const [x, y] of [[0.1, 0.1], [-0.1, 0.1], [0.1, -0.1], [-0.1, -0.1]] as const) b.tube([[x, c + y, 0.15], [0, c, 0.17], [-x, c - y, 0.15]], 0.016, 0.016, 4); b.ink('#c8b27a', Kind.Bark); b.loft([[c - 0.09, 0.1, 0.1], [c, 0.115, 0.115], [c + 0.09, 0.1, 0.1]], 8)
  b.ink(HUE.dark); b.loft([[h - 0.02, 0.08, 0.08], [h, 0.17, 0.17], [h + 0.05, 0.17, 0.17], [h + 0.07, 0.05, 0.05]], 10, true); crane(b, h + 0.07)
}
/** The thick post that ends a railing: hoops, a ring of petals and a small lion sitting on it. */
function newel(b: Builder, face: number): void {
  b.ink(RED, Kind.Timber); b.box(0, 0.62, 0, 0.3, 1.34, 0.3); b.ink(HUE.dark); for (const y of [0.3, 1.08]) b.box(0, y, 0, 0.32, 0.05, 0.32, true)
  b.ink('#b7a27a'); for (const [y, r] of [[1.31, 0.21], [1.39, 0.17], [1.47, 0.21]] as const) b.loft([[y - 0.035, r * 0.9, r * 0.9], [y, r, r], [y + 0.035, r * 0.9, r * 0.9]], 10, true)
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832; b.ink('#c9b68c'); b.place(Math.cos(a) * 0.145, 1.5, Math.sin(a) * 0.145, Math.PI / 2 - a, () => b.skin(4, 3, (u, w) => [(u - 0.5) * 0.115 * Math.sin(Math.PI * (0.25 + 0.72 * w)), w * 0.12, 0.05 * w - (u - 0.5) ** 2 * 0.09]), 1, 0.12) }
  b.place(0, 1.58, 0, face, () => {
    const T1 = '#b9a47b'; b.ink(T1); b.loft([[0, 0.085, 0.12, 0, -0.02], [0.08, 0.095, 0.115, 0, -0.025], [0.18, 0.075, 0.08, 0, 0.01], [0.25, 0.06, 0.06, 0, 0.03]], 9, true); for (const s of [1, -1]) { b.ink(T1); b.tube([[s * 0.05, 0.17, 0.06], [s * 0.055, 0.08, 0.1], [s * 0.055, 0.012, 0.12]], 0.027, 0.024, 6); b.box(s * 0.055, 0.015, 0.14, 0.05, 0.03, 0.06) }
    b.ink('#a8926a'); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.2832; ball(b, Math.cos(a) * 0.075, 0.30 + Math.sin(a) * 0.078, 0.03, 0.03, 6) } b.ink(T1); ball(b, 0, 0.30, 0.055, 0.072, 9); b.ink(T1); ball(b, 0, 0.275, 0.115, 0.036, 7); b.ink(HUE.dark); b.box(0, 0.252, 0.132, 0.05, 0.01, 0.03); for (const s of [1, -1]) b.box(s * 0.028, 0.318, 0.118, 0.017, 0.013, 0.02); b.ink(T1); for (const s of [1, -1]) b.cone(s * 0.055, 0.355, 0.035, 0.02, 0.035, 5); b.tube([[0, 0.05, -0.12], [0.02, 0.16, -0.17], [0, 0.24, -0.13]], 0.025, 0.012, 6)
  })
}
/** The board nailed over the end of a crossbeam, with a beast's face cut in it. Drawn facing +z. */
function beast(b: Builder, coarse: boolean): void {
  const W = 0.98, H = 0.56, hi = '#d6bd86', lo = '#a37a47'
  b.ink('#b98f56', Kind.Timber); b.box(0, 0, 0.03, W, H, 0.06, true); b.ink(RUST); for (const s of [1, -1]) { b.box(0, s * (H / 2 - 0.022), 0.07, W, 0.044, 0.03, true); b.box(s * (W / 2 - 0.022), 0, 0.07, 0.044, H - 0.09, 0.03, true) }
  b.ink(HUE.iron); for (const x of [-1, 1]) for (const y of [-1, 1]) b.box(x * (W / 2 - 0.022), y * (H / 2 - 0.022), 0.088, 0.024, 0.024, 0.012)
  if (coarse) { b.ink(HUE.dark); for (const s of [1, -1]) { b.box(s * 0.12, 0.06, 0.07, 0.1, 0.06, 0.02); b.box(s * 0.13, 0.13, 0.07, 0.17, 0.025, 0.03) } b.box(0, -0.13, 0.07, 0.36, 0.05, 0.02); b.ink(hi); b.box(0, -0.02, 0.08, 0.13, 0.09, 0.04); return }
  // Swept brows, round eyes, a broad nose, tusks, and curls of mane filling the corners.
  for (const s of [1, -1]) {
    b.ink(hi); b.tube([[s * 0.03, 0.085, 0.09], [s * 0.10, 0.135, 0.105], [s * 0.20, 0.145, 0.095], [s * 0.27, 0.20, 0.075]], 0.024, 0.012, 5); b.ink('#efe3c2'); ball(b, s * 0.115, 0.055, 0.075, 0.046, 8); b.ink(HUE.dark); ball(b, s * 0.108, 0.05, 0.112, 0.019, 6)
    b.ink(hi); ball(b, s * 0.17, -0.05, 0.06, 0.062, 7, 0.8); b.ink(lo); b.tube([[s * 0.20, 0.09, 0.075], [s * 0.31, 0.07, 0.085], [s * 0.36, 0.0, 0.08], [s * 0.31, -0.04, 0.08], [s * 0.28, 0.0, 0.085]], 0.022, 0.012, 5); b.ink(lo); b.tube([[s * 0.21, -0.09, 0.075], [s * 0.31, -0.10, 0.085], [s * 0.37, -0.16, 0.08], [s * 0.32, -0.20, 0.08], [s * 0.28, -0.165, 0.085]], 0.022, 0.012, 5); b.ink(lo); b.tube([[s * 0.29, 0.13, 0.07], [s * 0.38, 0.12, 0.08], [s * 0.41, 0.17, 0.08], [s * 0.37, 0.205, 0.075]], 0.02, 0.01, 5)
    b.ink('#efe3c2'); b.cone(s * 0.10, -0.15, 0.085, 0.017, 0.055, 5)
  }
  b.ink(hi); ball(b, 0, 0.0, 0.085, 0.056, 8, 0.8); for (const s of [1, -1]) { b.ink(hi); ball(b, s * 0.045, -0.015, 0.09, 0.03, 6); b.ink(HUE.dark); b.box(s * 0.04, -0.03, 0.118, 0.017, 0.012, 0.01) }
  b.ink('#5a2a1c'); b.box(0, -0.125, 0.066, 0.30, 0.055, 0.03); b.ink(hi); b.tube([[-0.19, -0.07, 0.075], [-0.12, -0.09, 0.1], [0, -0.075, 0.11], [0.12, -0.09, 0.1], [0.19, -0.07, 0.075]], 0.018, 0.018, 5); b.ink(hi); b.tube([[-0.18, -0.12, 0.075], [-0.1, -0.172, 0.09], [0, -0.185, 0.095], [0.1, -0.172, 0.09], [0.18, -0.12, 0.075]], 0.018, 0.018, 5); b.ink('#efe3c2'); for (let i = -2; i <= 2; i++) b.box(i * 0.034, -0.105, 0.084, 0.026, 0.026, 0.012); b.ink(lo); ball(b, 0, 0.19, 0.06, 0.04, 7)
}
/** Everything on top of the timbers: roadway, the ledge outside the railing, the pale board, posts, struts and slats. Bridge space: x across, -z to the north. */
export function deckPiece(b: Builder, rich = true): void {
  const half = WIDTH / 2, n = rich ? 44 : 30
  // A strip between two lines that follow the roadway; it faces the side its second line lies to the left of. s = -1 is the mirror image.
  const strip = (s: number, a: YX, c: YX, across = false, run = REACH, shade = 1, cuts = n) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]), q = (u: number) => ((s > 0 ? u : 1 - u) * 2 - 1) * run; b.skin(cuts, 1, (u, w) => [s * (a[0] + (c[0] - a[0]) * w), deckHeight(q(u)) + a[1] + (c[1] - a[1]) * w, -q(u)], (u, w) => across ? [w * L + 3, q(u) + 40] : [q(u) + 40, w * L], () => shade) }
  const bar = (s: number, x0: number, x1: number, y0: number, y1: number, run = REACH) => { strip(s, [x1, y0], [x1, y1], false, run); strip(s, [x1, y1], [x0, y1], false, run, 1.08); strip(s, [x0, y1], [x0, y0], false, run); strip(s, [x0, y0], [x1, y0], false, run, 0.6) }
  // Roadway: planks laid across, paler where feet have worn them.
  b.ink('#a98d66', Kind.Wood); b.skin(8, n, (u, w) => { const q = (w * 2 - 1) * (REACH + 0.6); return [(u * 2 - 1) * (half + 0.02), deckHeight(q) + 0.012 * Math.cos((u - 0.5) * 9), -q] }, (u, w) => [u * WIDTH, w * 2 * (REACH + 0.6) + 20], u => 0.9 + 0.26 * Math.exp(-(((u - 0.5) / 0.24) ** 2)))
  b.ink(HUE.old, Kind.Wood, 0.62); strip(1, [-half, -0.12], [half, -0.12], true)
  for (const s of [1, -1]) {
    b.ink('#a58a62', Kind.Wood); strip(s, [LIP, -0.05], [half - 0.1, -0.05], true)
    b.ink(FACE, Kind.Timber); bar(s, LIP, LIP + 0.1, -0.44, 0.07); b.ink(HUE.dark); strip(s, [LIP + 0.103, -0.475], [LIP + 0.103, -0.44]); b.ink(RUST, Kind.Timber); bar(s, LIP - 0.12, LIP + 0.03, -0.86, -0.475)
    // Butt joints of the pale board, each with a pair of iron cramps.
    for (let q = -REACH + 1.4; q < REACH - 1; q += 2.7) { const y = deckHeight(q), t = Math.atan(deckHeight(q + 0.5) - deckHeight(q - 0.5)); b.place(s * (LIP + 0.104), y, -q, 0, () => { b.ink(HUE.dark); b.box(0, -0.185, 0, 0.012, 0.5, 0.014); for (const h of [-0.06, -0.31]) { b.box(s * 0.006, h, 0, 0.02, 0.03, 0.26); for (const k of [-1, 1]) b.box(s * 0.01, h, k * 0.13, 0.024, 0.055, 0.04) } }, 1, t) }
    if (rich) { b.ink(HUE.iron); for (let q = -REACH + 0.5; q < REACH; q += 0.62) b.box(s * (LIP + 0.104), deckHeight(q) - 0.36, -q, 0.018, 0.028, 0.028) }
    // The railing: slats between posts, a rounded handrail, and a strut from the ledge to every post.
    b.ink(SLAT, Kind.Slats); strip(s, [RAIL + 0.03, 0.13], [RAIL + 0.03, 0.96], false, RUN); b.ink(SLAT, Kind.Slats); strip(s, [RAIL - 0.03, 0.96], [RAIL - 0.03, 0.13], false, RUN)
    b.ink(RED, Kind.Timber); bar(s, RAIL - 0.045, RAIL + 0.045, 0.03, 0.13, RUN); b.ink(RED, Kind.Timber); for (const [a, c] of [[[0.085, 0.96], [0.085, 1.02]], [[0.085, 1.02], [0.045, 1.065]], [[0.045, 1.065], [-0.045, 1.065]], [[-0.045, 1.065], [-0.085, 1.02]], [[-0.085, 1.02], [-0.085, 0.96]], [[-0.085, 0.96], [0.085, 0.96]]] as const) strip(s, [RAIL + a[0], a[1]], [RAIL + c[0], c[1]], false, RUN, a[1] > 1.04 ? 1.16 : 1)
    const posts = Math.round(RUN * 2 / 1.31); for (let i = 1; i < posts; i++) {
      const q = (i / posts * 2 - 1) * RUN, y = deckHeight(q); b.ink(RED, Kind.Timber); b.beam([s * RAIL, y - 0.1, -q], [s * RAIL, y + 0.98, -q], 0.125); b.ink(RUST, Kind.Timber); b.beam([s * (LIP - 0.07), y - 0.02, -q], [s * (RAIL + 0.05), y + 0.84, -q], 0.075, 0.095); b.ink(RUST, Kind.Timber); b.box(s * (LIP - 0.09), y - 0.005, -q, 0.13, 0.1, 0.4)
      if (rich) { b.ink(HUE.iron); b.box(s * (RAIL + 0.066), y + 0.82, -q, 0.012, 0.05, 0.05); b.box(s * (RAIL - 0.066), y + 0.6, -q, 0.012, 0.035, 0.035) }
    }
    for (const e of [1, -1]) b.place(s * RAIL, deckHeight(e * RUN), -e * (RUN + 0.1), 0, () => newel(b, e > 0 ? Math.PI : 0))
    // Short posts carry the roadway where it leaves the arch.
    for (let k = -9; k <= 9; k++) { const q = k * 1.02; if (Math.abs(q) > SPAN / 2) continue; const lo = archTop(q) + 0.12, hi = deckHeight(q) - 0.36; if (hi - lo > 0.16) { b.ink(RUST, Kind.Timber, 0.9); b.beam([s * (half - 0.22), lo, -q], [s * (half - 0.22), hi, -q], 0.17); if (rich) { b.ink(RUST, Kind.Timber, 0.7); b.beam([s * (half - 2.4), lo, -q], [s * (half - 2.4), hi, -q], 0.15) } } }
  }
  for (let k = -12; k <= 12; k++) { b.ink('#7d4a30', Kind.Timber, 0.9); const q = k * 1.13, y = deckHeight(q) - 0.24; b.beam([-LIP + 0.05, y, -q], [LIP - 0.05, y, -q], 0.17, 0.22) }
}
/** Stone feet on both banks, the towing path under the north end, quays, and the four tall poles. */
export function banksPiece(b: Builder): void {
  const half = WIDTH / 2 + 0.42, foot = SPAN / 2
  for (const s of [1, -1]) {
    // Side walls follow the roadway down; the front wall stands behind the feet of the arch.
    for (const x of [1, -1]) { b.ink('#a99d84', Kind.Brick); b.skin(10, 1, (u, w) => { const k = x * s > 0 ? u : 1 - u, q = s * (foot + 0.25 + k * (REACH - foot - 0.1)); return [x * half, w ? deckHeight(q) - 0.55 : -1.5, -q] }, (u, w) => [u * 5.6, w * 5]) }
    b.ink('#a99d84', Kind.Brick); { const z = -s * (foot + 0.25), t = deckHeight(foot + 0.25) - 0.55, p: XYZ[] = [[-half, -1.5, z], [half, -1.5, z], [half, t, z], [-half, t, z]]; if (s > 0) b.quad(p[0]!, p[1]!, p[2]!, p[3]!, [0, 0, half * 2, t + 1.5]); else b.quad(p[1]!, p[0]!, p[3]!, p[2]!, [0, 0, half * 2, t + 1.5]) }
    b.ink(HUE.stone, Kind.Brick); b.box(0, (FEET - 0.2 - 2) / 2, -s * (foot + 0.02), WIDTH + 1.5, FEET + 1.8, 1.0); b.ink('#7d4a30', Kind.Timber); b.beam([-WIDTH / 2 - 0.5, FEET - 0.02, -s * (foot + 0.02)], [WIDTH / 2 + 0.5, FEET - 0.02, -s * (foot + 0.02)], 0.52, 0.34)
    for (const x of [1, -1]) { b.ink(HUE.stone, Kind.Brick); b.box(x * (half + 5.4), 0.3, -s * 10.7, 10.8, 4.7, 0.9); b.box(x * (half + 10.35), 0.29, -s * 12.9, 0.9, 4.7, 3.6); b.ink('#bbae93'); for (let i = 0; i < 9; i++) b.box(x * (half + 0.62 + i * 1.2), 2.7, -s * 10.68, 1.18, 0.2, 1.1); for (let i = 0; i < 3; i++) b.box(x * (half + 10.35), 2.69, -s * (11.8 + i * 1.18), 1.1, 0.2, 1.16) }
    for (const x of [-1, 1]) b.place(x * (WIDTH / 2 + 1.3), 2.5, -s * 17.4, 0, () => pole(b, 10.5))
  }
  // The towing path: piles, a wall of boards held together by iron cramps, a railing towards the water.
  const Q = 7.35, top = 0.78, X = 15; b.ink(HUE.stone, Kind.Brick); b.box(0, (top - 2.2) / 2, -9.6, X * 2, top + 2.18, 2); b.ink('#9b7c55', Kind.Wood); b.box(0, top - 0.05, -(Q + 0.72), X * 2, 0.1, 1.5); b.ink('#80583c', Kind.Wood); b.quad([X, -1.2, -Q], [-X, -1.2, -Q], [-X, top, -Q], [X, top, -Q])
  b.ink(HUE.iron); for (let i = 0; i < 44; i++) { const x = -X + 0.5 + i * 0.68, y = top - 0.24 - (i % 3) * 0.27; b.box(x, y, -Q + 0.02, 0.035, 0.19, 0.03); for (const k of [-1, 1]) b.box(x, y + k * 0.09, -Q + 0.025, 0.075, 0.035, 0.04) }
  for (let i = 0; i <= 20; i++) { const x = -X + i * 1.5; b.ink('#6d4a33', Kind.Bark); b.tube([[x, -2.4, -Q + 0.13], [x, top + 0.12, -Q + 0.13]], 0.12, 0.105, 8); b.ink('#8a5a3c', Kind.Timber); b.beam([x, top, -Q - 0.06], [x, top + 0.98, -Q - 0.06], 0.09) }
  b.ink('#94603f', Kind.Timber); b.beam([-X, top + 0.96, -Q - 0.06], [X, top + 0.96, -Q - 0.06], 0.1, 0.08); b.ink('#94603f', Kind.Timber); b.beam([-X, top - 0.1, -Q + 0.04], [X, top - 0.1, -Q + 0.04], 0.12, 0.16); b.ink('#855238', Kind.Slats); b.quad([X, top + 0.2, -Q - 0.03], [-X, top + 0.2, -Q - 0.03], [-X, top + 0.79, -Q - 0.03], [X, top + 0.79, -Q - 0.03]); b.ink('#855238', Kind.Slats); b.quad([-X, top + 0.2, -Q - 0.09], [X, top + 0.2, -Q - 0.09], [X, top + 0.79, -Q - 0.09], [-X, top + 0.79, -Q - 0.09])
  for (const s of [1, -1]) { b.ink(HUE.stone, Kind.Brick); for (let i = 0; i < 9; i++) b.box(s * (X + 0.18 + i * 0.36), (top + 0.21 * (i + 1) - 2) / 2, -8.7, 0.37, top + 0.21 * (i + 1) + 2, 2.6) }
}

/** Length the grain of a timber is drawn for; it is stretched to fit. */
const STICK = 7
/** The woven timbers. They can be laid out, dropped or put back one by one. */
export class Truss {
  readonly group = new T.Group(); readonly beams: T.Mesh[] = []; private rows: { three: T.InstancedMesh; four: T.InstancedMesh }; private m = new T.Matrix4(); private q = new T.Quaternion(); private e = new T.Euler()
  /** 0..1, how much of each row is in place; the rest hangs above, waiting. */
  constructor(material: T.Material, beamMaterial: T.Material, rich = true) {
    const stick = (tone: string) => { const b = new Builder(); b.ink(tone, Kind.Timber); b.beam([0, 0, -STICK / 2], [0, 0, STICK / 2], RIB.wide - 0.03, RIB.high); b.ink(HUE.dark); for (const e of [1, -1]) for (const y of [1, -1]) b.box(0, y * (RIB.high / 2 + 0.004), e * (STICK / 2 - 0.55), RIB.wide, 0.012, 0.09, true); return b.geometry() }, odd = (RIBS + 1) / 2, even = (RIBS - 1) / 2
    this.rows = { three: new T.InstancedMesh(stick(RIBTONE), material, odd * 3), four: new T.InstancedMesh(stick('#b98d58'), material, even * 4) }
    for (const r of [this.rows.three, this.rows.four]) { r.castShadow = r.receiveShadow = true; r.frustumCulled = false; this.group.add(r) }
    for (let i = 0; i < SEATS.length; i++) {
      const b = new Builder(false, !rich); b.ink('#74442b', Kind.Timber); b.beam([-WIDTH / 2 - 0.5, 0, 0], [WIDTH / 2 + 0.5, 0, 0], 0.34, BEAM)
      // Carved blocks under the beam between the timbers that pass below, and rope round each of those.
      const first = SEATS[i]!.bar[0] === 'three' ? 0 : 1
      for (let r = 0; r < RIBS; r++) {
        const x = -WIDTH / 2 + (r + 0.5) * WIDTH / RIBS, y = -BEAM / 2
        if (r % 2 !== first) { b.ink('#94603f', Kind.Timber); const P: YX[] = [[-0.36, 0], [-0.33, -0.075], [-0.22, -0.12], [0, -0.14], [0.22, -0.12], [0.33, -0.075], [0.36, 0]]; b.skin(6, 1, (u, w) => { const p = P[Math.round(u * 6)]!; return [x + (w - 0.5) * 0.24, y + p[1], p[0]] }, (u, w) => [u * 0.7, w * 0.2]); for (const e of [1, -1]) for (let k = 0; k < 5; k++) { const a = [P[0]!, P[k + 1]!, P[k + 2]!].map(p => b.vertex([x + e * 0.12, y + p[1], p[0]], [e, 0, 0], p[0], p[1])); b.idx.push(...(e > 0 ? [a[0]!, a[2]!, a[1]!] : a)) } }
        else if (rich) { b.ink('#c3a86c', Kind.Bark); const h = RIB.wide / 2 + 0.008; for (const z of [-0.235, -0.205, 0.205, 0.235]) b.tube([[x - h, y + 0.02, z * 0.86], [x - h, y - RIB.high - 0.012, z], [x + h, y - RIB.high - 0.012, z], [x + h, y + 0.02, z * 0.86]], 0.017, 0.017, 4) }
      }
      for (const s of [1, -1]) b.place(s * (LIP + 0.045), 0.02, 0, s * Math.PI / 2, () => beast(b, !rich))
      const mesh = new T.Mesh(b.geometry(), beamMaterial); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.beam = i; this.beams.push(mesh); this.group.add(mesh)
    }
    this.group.position.y = FEET; this.group.rotation.y = -TURN; this.pose(ROW3, FOUR)
  }
  /** Lays every timber along its row's joints. `up3`, `up4` lift a row clear; `count` leaves some out. */
  pose(three: readonly P[], four: readonly P[], up3 = 0, up4 = 0, count3 = 99, count4 = 99, beamUp: readonly number[] = [0, 0, 0, 0, 0], thin = 0): void {
    const lay = (mesh: T.InstancedMesh, list: readonly P[], slots: number, first: number, up: number, count: number) => {
      const bars = list.length - 1; let n = 0
      for (let r = 0; r < slots; r++) {
        // `thin` keeps only the outermost pair of rows, so the pattern can be read.
        if (thin && r > 0) break
        for (let i = 0; i < bars; i++) {
          if (n >= count) break
          const a = list[i]!, c = list[i + 1]!, len = Math.hypot(c.x - a.x, c.y - a.y), x = -WIDTH / 2 + (first + r * 2 + 0.5) * WIDTH / RIBS
          this.q.setFromEuler(this.e.set(Math.atan2(c.y - a.y, c.x - a.x), 0, 0)); mesh.setMatrixAt(n++, this.m.compose(new T.Vector3(x, (a.y + c.y) / 2 + up, -(a.x + c.x) / 2), this.q, new T.Vector3(1, 1, (len + 0.12) / STICK)))
        }
      }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true
    }
    lay(this.rows.three, three, (RIBS + 1) / 2, 0, up3, count3); lay(this.rows.four, four, (RIBS - 1) / 2, 1, up4, count4)
    SEATS.forEach((seat, i) => {
      const list = seat.joint[0] === 'three' ? three : four, j = list[seat.joint[1]]!, bar = seat.bar[0] === 'three' ? three : four, a = bar[seat.bar[1]]!, c = bar[seat.bar[1] + 1]!, slope = Math.atan2(c.y - a.y, c.x - a.x), low = RIB.high / 2 + BEAM / 2
      const mesh = this.beams[i]!; mesh.position.set(0, j.y - Math.cos(slope) * low + beamUp[i]!, -(j.x + Math.sin(slope) * low)); mesh.rotation.x = slope
    })
  }
  dispose(): void { this.rows.three.geometry.dispose(); this.rows.four.geometry.dispose(); this.beams.forEach(b => b.geometry.dispose()) }
}
export { onArch }
