/**
 * The shape of the car: one smooth surface (a cubic B-spline over a net of points), drawn up for this world and not taken
 * from any make. Metres; x runs from tail to nose, y is up, z is to the right.
 */
import * as T from 'three'

type P = [number, number, number]
/** One slice: where it is, how far its sides are swept back, height of the top, roof edge half width and drop, belt line and its half width, widest half width, sill half width, underside. */
type Slice = { x: number; sweep: number; top: number; edge: number; drop: number; belt: number; glass: number; wide: number; sill: number; floor: number }
const s = (x: number, sweep: number, top: number, edge: number, drop: number, belt: number, glass: number, wide: number, sill: number, floor: number): Slice => ({ x, sweep, top, edge, drop, belt, glass, wide, sill, floor })
const SLICES: Slice[] = [
  s(2.4, 0.03, 0.661, 0.234, 0.008, 0.631, 0.31, 0.34, 0.326, 0.217),
  s(2.392, 0.087, 0.686, 0.48, 0.012, 0.648, 0.609, 0.68, 0.678, 0.211),
  s(2.33, 0.27, 0.735, 0.55, 0.016, 0.7, 0.78, 0.89, 0.8, 0.19),
  s(2.12, 0.27, 0.79, 0.6, 0.016, 0.765, 0.83, 0.955, 0.86, 0.175),
  s(1.86, 0.12, 0.84, 0.62, 0.014, 0.815, 0.84, 0.965, 0.87, 0.17),
  s(1.56, 0.03, 0.885, 0.64, 0.012, 0.86, 0.845, 0.965, 0.87, 0.17),
  s(1.28, 0, 0.92, 0.66, 0.01, 0.885, 0.85, 0.955, 0.87, 0.17),
  s(1.04, 0, 0.99, 0.68, 0.016, 0.905, 0.852, 0.948, 0.87, 0.17),
  s(0.74, 0, 1.165, 0.67, 0.034, 0.915, 0.852, 0.944, 0.87, 0.17),
  s(0.42, 0, 1.345, 0.64, 0.052, 0.92, 0.85, 0.942, 0.87, 0.17),
  s(0.08, 0, 1.462, 0.605, 0.064, 0.924, 0.848, 0.942, 0.87, 0.17),
  s(-0.32, 0, 1.502, 0.59, 0.066, 0.93, 0.845, 0.944, 0.87, 0.17),
  s(-0.72, 0, 1.482, 0.58, 0.064, 0.94, 0.84, 0.95, 0.87, 0.17),
  s(-1.1, 0, 1.405, 0.565, 0.056, 0.958, 0.83, 0.96, 0.87, 0.17),
  s(-1.45, 0, 1.285, 0.55, 0.044, 0.98, 0.81, 0.965, 0.87, 0.175),
  s(-1.78, -0.03, 1.15, 0.55, 0.03, 0.995, 0.78, 0.952, 0.86, 0.19),
  s(-2.06, -0.1, 1.05, 0.58, 0.018, 0.985, 0.76, 0.925, 0.84, 0.23),
  s(-2.26, -0.17, 1.012, 0.6, 0.012, 0.945, 0.74, 0.885, 0.8, 0.29),
  s(-2.33, -0.19, 0.86, 0.55, 0.012, 0.82, 0.69, 0.82, 0.74, 0.34),
  s(-2.35, -0.1, 0.72, 0.3, 0.01, 0.7, 0.4, 0.45, 0.4, 0.46),
]
/** Numbers across a slice where the parts of the body begin: roof edge, bottom of the side glass, sill. */
export const EDGE = 3, BELT = 6, SILL = 10
const ACROSS = 13

function net(): P[][] {
  const rows = SLICES.map(({ x, sweep, top, edge, drop, belt, glass, wide, sill, floor }): P[] => {
    const at = (y: number, z: number): P => [x - sweep * Math.min(1, z / 0.94) ** 2, y, z], roof = top - drop, low = Math.max(floor + 0.02, 0.26), mid = (belt + low) / 2
    return [at(top, 0), at(top - drop * 0.1, edge * 0.45), at(top - drop * 0.42, edge * 0.86), at(roof - drop * 0.5, edge * 1.08), at(roof + (belt - roof) * 0.4, edge * 1.08 + (glass - edge * 1.08) * 0.42), at(roof + (belt - roof) * 0.8, edge * 1.08 + (glass - edge * 1.08) * 0.84),
      at(belt + 0.004, glass + (wide - glass) * 0.3), at(belt - 0.045, wide), at(mid + 0.06, wide - 0.004), at(mid - 0.1, wide - 0.022), at(low + 0.02, sill + 0.02), at(floor + 0.005, sill - 0.05), at(floor, sill * 0.55), at(floor, 0)]
  })
  // The two ends close in a point.
  return [Array.from({ length: ACROSS + 1 }, (): P => [2.401, 0.415, 0]), ...rows, Array.from({ length: ACROSS + 1 }, (): P => [-2.35, 0.6, 0])]
}
const NET = net(), ALONG = NET.length - 1
const cubic = (t: number) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6]
/** The point of the net at (i, j). Beyond the middle line it is mirrored; beyond the ends it repeats. */
function knot(i: number, j: number): P {
  const row = NET[Math.min(ALONG, Math.max(0, i))]
  if (j < 0) { const p = row[-j]; return [p[0], p[1], -p[2]] }
  if (j > ACROSS) { const p = row[2 * ACROSS - j]; return [p[0], p[1], -p[2]] }
  return row[j]
}
/** The surface at u (0 nose to ALONG tail) and v (0 top to ACROSS underside). */
export function skin(u: number, v: number): P {
  if (u <= 0) return [2.401, .415, 0]
  if (u >= ALONG) return [-2.35, .6, 0]
  const i = Math.min(ALONG - 1, Math.floor(u)), j = Math.min(ACROSS - 1, Math.floor(v)), a = cubic(u - i), b = cubic(v - j), out: P = [0, 0, 0]
  for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) { const p = knot(i + m - 1, j + n - 1), w = a[m] * b[n]; out[0] += p[0] * w; out[1] += p[1] * w; out[2] += p[2] * w }
  return out
}
/** Both halves as one mesh. `aAcross` tells the shader which part of the body it is on. */
export function bodyGeometry(along = 150, across = 84) {
  const pos: number[] = [], where: number[] = [], index: number[] = []
  for (const side of [1, -1]) {
    const base = pos.length / 3
    for (let a = 0; a <= along; a++) for (let c = 0; c <= across; c++) { const v = (c / across) * ACROSS, p = skin((a / along) * ALONG, v); pos.push(p[0], p[1], p[2] * side); where.push(v) }
    const w = across + 1
    for (let a = 0; a < along; a++) for (let c = 0; c < across; c++) { const k = base + a * w + c, q = [k, k + 1, k + w, k + w + 1]; if (side > 0) index.push(q[0], q[2], q[1], q[1], q[2], q[3]); else index.push(q[0], q[1], q[2], q[1], q[3], q[2]) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aAcross', new T.Float32BufferAttribute(where, 1)); g.setIndex(index); g.computeVertexNormals()
  // The seam along the middle belongs to both halves.
  const n = g.getAttribute('normal') as T.BufferAttribute, half = n.count / 2
  for (let k = 0; k < half; k++) if (Math.abs(pos[k * 3 + 2]) < 1e-5) { const x = n.getX(k) + n.getX(k + half), y = n.getY(k) + n.getY(k + half), l = Math.hypot(x, y) || 1; n.setXYZ(k, x / l, y / l, 0); n.setXYZ(k + half, x / l, y / l, 0) }
  return g
}
/** Tables for laying strips on the skin: how far out the side is at (x, y), and how far forward the ends are at (y, z). */
export function skinTables() {
  const side = new Map<number, Array<[number, number]>>(), N = 420, M = 260, col = (x: number) => Math.round(x * 100)
  const front: P[] = [], back: P[] = []
  for (let a = 0; a <= N; a++) for (let c = 0; c <= M; c++) {
    const p = skin((a / N) * ALONG, (c / M) * ACROSS), k = col(p[0]); let list = side.get(k); if (!list) side.set(k, list = []); if (p[1] < 1.5) list.push([p[1], p[2]])
    if (p[0] > 1.7) front.push(p); else if (p[0] < -1.7) back.push(p)
  }
  return {
    out(x: number, y: number) { let best = 0; for (const d of [0, 1, -1]) for (const [h, z] of side.get(col(x) + d) ?? []) if (Math.abs(h - y) < 0.012 && z > best) best = z; return best },
    end(tail: boolean, y: number, z: number) { let x = 0, near = 9; for (const p of tail ? back : front) { const d = Math.hypot(p[1] - y, p[2] - Math.abs(z)); if (d < near) { near = d; x = p[0] } } return x },
  }
}
export const AXLES = { front: 1.5, rear: -1.42, height: 0.35, radius: 0.35, arch: 0.4, out: 0.78 }
