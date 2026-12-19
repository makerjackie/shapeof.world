/**
 * The back-of-the-hand surface, shared by three nested frames (hand → skin → dead-cell
 * patch). All three meshes sample the SAME height function at the same physical points,
 * so the parent's hole edge and the child's outer edge coincide: the handover between
 * frames is geometric (identical surface), never a fade.
 *
 * Metres, in the hand frame (x toward the fingertips, y across, z up from the hand's
 * mid-plane). Shape numbers are illustrative (示意): hand 19 × 8.5 cm (SOURCES.md 'hand').
 */
import type { ScaleGraph } from '../engine/scale-graph'
import { getNode } from '../engine/scale-graph'

export interface SurfaceFrame {
  /** Skin patch origin in hand metres. */
  skin: [number, number, number]
  /** Dead-cell patch origin in hand metres (the plateau centre: no sag there). */
  corneo: [number, number, number]
  /** Half side of the skin patch and of the dead-cell patch (metres). */
  skinHalf: number
  corneoHalf: number
}

export function surfaceFrame(graph: ScaleGraph): SurfaceFrame {
  const hand = getNode(graph, 'hand')
  const skin = getNode(graph, 'skin')
  const corneo = getNode(graph, 'corneocytes')
  const s: [number, number, number] = [skin.offset[0] * hand.unitM, skin.offset[1] * hand.unitM, skin.offset[2] * hand.unitM]
  const c: [number, number, number] = [s[0] + corneo.offset[0] * skin.unitM, s[1] + corneo.offset[1] * skin.unitM, s[2] + corneo.offset[2] * skin.unitM]
  return { skin: s, corneo: c, skinHalf: skin.sizeM / 2, corneoHalf: corneo.radiusM }
}

/** Plateau over the dorsum: radii of curvature 0.8 m along the hand and 0.4 m across. */
export function plateau(f: SurfaceFrame, x: number, y: number): number {
  const dx = x - f.corneo[0]
  const dy = y - f.corneo[1]
  return f.corneo[2] - (dx * dx) / (2 * 0.8) - (dy * dy) / (2 * 0.4)
}

function sdCapsule(px: number, py: number, ax: number, ay: number, bx: number, by: number, r: number): number {
  const pax = px - ax
  const pay = py - ay
  const bax = bx - ax
  const bay = by - ay
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)))
  return Math.hypot(pax - bax * h, pay - bay * h) - r
}

function sdRoundBox(px: number, py: number, cx: number, cy: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(px - cx) - hx + r
  const qy = Math.abs(py - cy) - hy + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k))
  return b * (1 - h) + a * h - k * h * (1 - h)
}

/** A left hand, palm down, fingers along +x; the thumb is on −y (toward the body). */
const FINGERS: [number, number, number, number, number][] = [
  // base x, base y, tip x, tip y, radius
  [0.02, -0.026, 0.082, -0.03, 0.0082], // index
  [0.022, -0.008, 0.086, -0.009, 0.0086], // middle
  [0.02, 0.011, 0.081, 0.013, 0.0083], // ring
  [0.014, 0.028, 0.063, 0.034, 0.0072], // little
  [-0.05, -0.027, 0.0, -0.035, 0.0086], // thumb
]

/** Signed distance (m) to the hand outline seen from above. */
export function handSdf(x: number, y: number): number {
  // A rounded palm (almost a stadium): no box corners to read as a rectangle from above.
  const palm = sdRoundBox(x, y, -0.035, 0, 0.06, 0.034, 0.022)
  let d = Infinity
  for (const [ax, ay, bx, by, r] of FINGERS) d = Math.min(d, smin(palm, sdCapsule(x, y, ax, ay, bx, by, r), 0.007))
  return d
}

/** Knuckles and tendons, kept 6 mm clear of the skin patch so the plateau there is exact. */
function relief(f: SurfaceFrame, x: number, y: number): number {
  const cheb = Math.max(Math.abs(x - f.skin[0]), Math.abs(y - f.skin[1])) - f.skinHalf
  const mask = cheb <= 0.006 ? 0 : cheb >= 0.014 ? 1 : ((cheb - 0.006) / 0.008) ** 2 * (3 - 2 * ((cheb - 0.006) / 0.008))
  if (mask === 0) return 0
  let h = 0
  for (const [ax, ay, , , r] of FINGERS.slice(0, 4)) {
    const kx = ax + 0.004
    h += 0.0018 * Math.exp(-((x - kx) ** 2 + (y - ay) ** 2) / (2 * (0.6 * r) ** 2))
  }
  return h * mask
}

/** Width (m) over which the back of the hand rounds down to its outline. */
const EDGE_ROUND_M = 0.016

/** Quarter-ellipse edge profile: 0 at the outline (vertical there), 1 from EDGE_ROUND_M inward, C¹ everywhere. */
function edgeProfile(d: number): number {
  if (d <= 0) return 0
  const t = Math.min(1, d / EDGE_ROUND_M)
  return Math.sqrt(1 - (1 - t) * (1 - t))
}

/** Fingers are thinner than the back of the hand: full height behind the knuckles, 55 % on the fingers. */
function fingerScale(x: number): number {
  const t = Math.min(1, Math.max(0, (x - 0.012) / 0.023))
  return 1 - 0.45 * t * t * (3 - 2 * t)
}

/**
 * Top (dorsal) surface height in hand metres: ONE smooth dome — the plateau scaled by a
 * rounded edge profile — so there is no crease, no flat-topped box and no inset. Within
 * EDGE_ROUND_M of nothing but palm (the whole skin patch) it is exactly the plateau.
 */
export function dorsalHeight(f: SurfaceFrame, x: number, y: number): number {
  const d = -handSdf(x, y)
  return plateau(f, x, y) * edgeProfile(d) * fingerScale(x) + relief(f, x, y)
}

/** Underside (palm) height, a shallower mirror. */
export function palmHeight(_f: SurfaceFrame, x: number, y: number): number {
  return -0.009 * edgeProfile(-handSdf(x, y)) * fingerScale(x)
}

/** Gradient of the outline SDF (for snapping edge vertices onto the outline). */
export function handSdfGrad(x: number, y: number): [number, number] {
  const e = 1e-5
  return [(handSdf(x + e, y) - handSdf(x - e, y)) / (2 * e), (handSdf(x, y + e) - handSdf(x, y - e)) / (2 * e)]
}

/** Grid coordinates along one axis: every `step` from `origin`, clipped to [lo, hi], with lo/hi themselves. */
export function gridLines(lo: number, hi: number, origin: number, step: number): number[] {
  const out = [lo, hi]
  const i0 = Math.ceil((lo - origin) / step)
  const i1 = Math.floor((hi - origin) / step)
  for (let i = i0; i <= i1; i++) {
    const v = origin + i * step
    if (v > lo + step * 1e-3 && v < hi - step * 1e-3) out.push(v)
  }
  return out.sort((a, b) => a - b)
}
