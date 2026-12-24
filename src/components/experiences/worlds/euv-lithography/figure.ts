/** Someone in a cleanroom suit, for scale: a soft body grown from capsules, 1.74 m tall, feet at the origin, facing +z. */
import { BufferAttribute, BufferGeometry } from 'three'

type P = readonly [number, number, number]
const cap = (x: number, y: number, z: number, a: P, b: P, ra: number, rb: number, flat = 1) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)))
  return Math.hypot(px - bx * t, py - by * t, (pz - bz * t) * flat) - (ra + (rb - ra) * t)
}
const join = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4 }
/** Cloth hangs smooth and gathers at the knees, the elbows and the waist. */
const near = (y: number, at: number, wide: number) => Math.exp(-(((y - at) / wide) ** 2))
const folds = (x: number, y: number, z: number) => Math.sin(y * 74 + x * 34 + Math.sin(x * 21 + z * 17) * 1.4) * 0.0021 * (near(y, 0.5, 0.07) + near(y, 0.17, 0.05) + near(y, 1.0, 0.05) + near(y, 1.12, 0.05)) + Math.sin(x * 19 - y * 13 + z * 11) * 0.0026

export function bodyDistance(x: number, y: number, z: number) {
  let d = cap(x, y, z, [0, 0.98, 0], [0, 1.3, -0.01], 0.148, 0.168, 1.34)
  d = join(d, cap(x, y, z, [-0.13, 1.37, -0.01], [0.13, 1.37, -0.01], 0.075, 0.075), 0.1)
  for (const s of [-1, 1]) {
    d = join(d, cap(x, y, z, [0.082 * s, 0.93, 0], [0.1 * s, 0.5, 0.012 + 0.02 * s], 0.098, 0.07), 0.045)
    d = join(d, cap(x, y, z, [0.1 * s, 0.5, 0.012 + 0.02 * s], [0.115 * s, 0.1, 0], 0.07, 0.057), 0.03)
    d = join(d, cap(x, y, z, [0.118 * s, 0.045, -0.03], [0.135 * s, 0.035, 0.13], 0.05, 0.042), 0.04)
    d = join(d, cap(x, y, z, [0.185 * s, 1.35, -0.01], [0.245 * s, 1.09, 0.02], 0.062, 0.049), 0.05)
    d = join(d, cap(x, y, z, [0.245 * s, 1.09, 0.02], [0.13 * s, 1.03, 0.25], 0.048, 0.036), 0.03)
    d = join(d, cap(x, y, z, [0.13 * s, 1.03, 0.25], [0.1 * s, 1.035, 0.3], 0.037, 0.034), 0.02)
  }
  d += folds(x, y, z) * (y < 1.42 ? 1 : 0.3)
  d = join(d, cap(x, y, z, [0, 1.42, -0.005], [0, 1.5, 0], 0.1, 0.085), 0.07)
  return join(d, cap(x, y, z, [0, 1.6, 0.012], [0, 1.638, 0.0], 0.094, 0.1, 0.88), 0.035)
}

/** The skin where the distance is zero: surface nets on a grid, a few slices at a time. */
export function* createFigure(step: number): Generator<void, BufferGeometry> {
  const low: P = [-0.36, -0.03, -0.2], nx = Math.ceil(0.72 / step), ny = Math.ceil(1.82 / step), nz = Math.ceil(0.58 / step), sheet = nx * ny, field = new Float32Array(sheet * nz)
  // Four points a side at a time, and only near the skin one by one: far from it the answer is plain.
  for (let Z = 0; Z < nz; Z += 4) { yield; for (let Y = 0; Y < ny; Y += 4) for (let X = 0; X < nx; X += 4) {
    const mid = bodyDistance(low[0] + (X + 1.5) * step, low[1] + (Y + 1.5) * step, low[2] + (Z + 1.5) * step), far = Math.abs(mid) > step * 4.6
    for (let z = Z; z < Math.min(nz, Z + 4); z++) for (let y = Y; y < Math.min(ny, Y + 4); y++) for (let x = X; x < Math.min(nx, X + 4); x++) field[x + y * nx + z * sheet] = far ? -mid : -bodyDistance(low[0] + x * step, low[1] + y * step, low[2] + z * step)
  } }
  yield
  const box = new Int32Array(field.length).fill(-1), points: number[] = [], index: number[] = [], corner = Array.from({ length: 8 }, (_, a) => (a & 1) + (a >> 1 & 1) * nx + (a >> 2) * sheet)
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const at = x + y * nx + z * sheet; let inside = 0; for (let a = 0; a < 8; a++) if (field[at + corner[a]!]! > 0) inside |= 1 << a
    if (!inside || inside === 255) continue
    let sx = 0, sy = 0, sz = 0, cuts = 0
    for (let a = 0; a < 8; a++) for (let k = 0; k < 3; k++) { if (a >> k & 1) continue; const b = a | 1 << k; if ((inside >> a & 1) === (inside >> b & 1)) continue; const fa = field[at + corner[a]!]!, t = fa / (fa - field[at + corner[b]!]!); sx += (a & 1) + (k === 0 ? t : 0); sy += (a >> 1 & 1) + (k === 1 ? t : 0); sz += (a >> 2) + (k === 2 ? t : 0); cuts++ }
    box[at] = points.length / 3; points.push(low[0] + (x + sx / cuts) * step, low[1] + (y + sy / cuts) * step, low[2] + (z + sz / cuts) * step)
  }
  yield
  const ahead = [1, nx, sheet], u = [nx, sheet, 1], v = [sheet, 1, nx]
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const at = x + y * nx + z * sheet, a = field[at]! > 0
    for (let k = 0; k < 3; k++) { if (a === field[at + ahead[k]!]! > 0) continue; const q0 = box[at]!, q1 = box[at - u[k]!]!, q2 = box[at - u[k]! - v[k]!]!, q3 = box[at - v[k]!]!; if (a) index.push(q0, q1, q2, q0, q2, q3); else index.push(q0, q3, q2, q0, q2, q1) }
  }
  yield
  const made = new BufferGeometry(); made.setAttribute('position', new BufferAttribute(new Float32Array(points), 3)); made.setIndex(index); made.computeVertexNormals()
  // Goggles, mask, gloves and boots are painted on.
  const paint = new Float32Array(points.length)
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i]!, y = points[i + 1]!, z = points[i + 2]!, goggles = y > 1.6 && y < 1.668 && z > 0.055 && Math.abs(x) < 0.088, mask = y > 1.515 && y <= 1.6 && z > 0.065 && Math.abs(x) < 0.066, glove = z > 0.236 && y < 1.12 && y > 0.95, seam = Math.abs(x) < 0.007 && z > 0 && y > 0.82 && y < 1.46
    const c = goggles ? [0.03, 0.04, 0.07] : mask ? [0.2, 0.4, 0.68] : glove ? [0.16, 0.24, 0.62] : y < 0.02 ? [0.12, 0.14, 0.18] : seam ? [0.45, 0.48, 0.55] : [0.62, 0.68, 0.78]; paint.set(c, i)
  }
  made.setAttribute('color', new BufferAttribute(paint, 3)); return made
}
