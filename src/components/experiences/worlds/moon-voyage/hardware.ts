/** Saturn V hardware, in metres. Merge the small parts into their parent stage. */
import * as T from 'three'
import { Kit, looks, put, type Look } from './kit'
import { RAD, vec } from './math'

const nickel: Look = [0.27, 0.286, 0.29, 0.78, 0.45, -3]
const titanium: Look = [0.164, 0.138, 0.124, 0.72, 0.47, -1]
const fairing: Look = [0.68, 0.685, 0.65, 0.08, 0.63, -2]
const liner: Look = [0.048, 0.036, 0.027, 0.44, 0.76, 0]
const shadow: Look = [0.039, 0.045, 0.056, 0.25, 0.56, 0]
const edge: Look = [0.47, 0.48, 0.47, 0.47, 0.39, 0]
const frost: Look = [0.83, 0.86, 0.87, 0.05, 0.68, 0.06]
const around = (a: number, r: number, y: number) => vec(r * Math.sin(a), y, r * Math.cos(a))
const tau = Math.PI * 2

/** A step in the outer wall with bevels that catch the sun at grazing angles. */
export function flange(k: Kit, color: Look, r: number, y: number, w: number, h: number, sides = 48, at?: T.Matrix4) {
  k.turned(color, [[r, y - h], [r + w, y - h * 0.65], [r + w, y + h * 0.65], [r, y + h]], sides, at)
}

/** Random-looking detail reads poorly when all five nozzles are visible. Each has the
 * same manifold, turbine exhaust duct, reinforcing hoops and film-cooled extension. */
export function f1(k: Kit, x: number, z: number, fine: boolean) {
  const heading = Math.atan2(x, z), at = put(x, 0, z, 0, heading)
  const local = (px: number, py: number, pz: number) => vec(px, py, pz).applyMatrix4(at)
  const sides = fine ? 40 : 24
  const wall = [[1.845, 0], [1.832, 0.14], [1.79, 0.55], [1.676, 1.21], [1.582, 1.59], [1.485, 1.88], [1.29, 2.42], [1.04, 2.96], [0.73, 3.49], [0.52, 3.88], [0.51, 4.04]] as const
  k.turned(titanium, wall, sides, at)
  k.turned(liner, wall.map(([r, y]) => [r - 0.052, y] as const).reverse(), sides, at)
  k.turned(nickel, [[1.77, 0.06], [1.78, -0.01], [1.87, -0.01], [1.87, 0.08], [1.83, 0.1]], sides, at)
  k.turned(looks.blanket, [[1.54, 1.65], [1.73, 1.75], [1.75, 1.94], [1.60, 2.14], [1.28, 2.55], [0.79, 3.55], [0.66, 3.87], [0.72, 4.27], [0.74, 4.66], [0.53, 5.36]], sides, at)
  flange(k, nickel, 1.69, 1.78, 0.09, 0.065, sides, at)
  flange(k, looks.dark, 1.69, 1.96, 0.086, 0.057, sides, at)
  for (const [y, r] of [[0.26, 1.82], [0.56, 1.79], [0.87, 1.74], [1.19, 1.68], [1.53, 1.605], [2.29, 1.505], [2.76, 1.19], [3.18, 0.98]]) {
    flange(k, y < 1.7 ? nickel : edge, r - 0.03, y, 0.065, 0.034, sides, at)
  }
  for (let i = 0; i < (fine ? 24 : 8); i++) {
    const a = tau * i / (fine ? 24 : 8)
    const place = (r: number, y: number) => around(a, r, y).applyMatrix4(at)
    k.rod(i % 3 ? nickel : looks.dark, place(1.854, 0.05), place(1.769, 0.78), 0.017, 4)
    k.rod(i % 3 ? nickel : looks.dark, place(1.769, 0.78), place(1.58, 1.7), 0.018, 4)
    if (i % 2 === 0) k.rod(titanium, place(1.59, 2.15), place(0.81, 3.55), 0.026, 4)
  }
  // The turbine exhaust manifold turns into the film-cooled extension.
  // Split its band into flanged sections so the join catches grazing light.
  if (fine) {
    for (let i = 0; i < 16; i++) {
      const a = tau * (i + .5) / 16
      const anchor = (r: number, y: number) => around(a, r, y).applyMatrix4(at)
      k.rod(looks.steel, anchor(1.824, 1.69), anchor(1.806, 2.02), .032, 6)
      for (const y of [1.72, 1.98]) k.rod(titanium, anchor(1.735, y), anchor(1.855, y), .047, 6)
    }
    flange(k, edge, 1.848, .052, .039, .019, sides, at)
  }
  const feed = [local(1.26, 5.26, -0.18), local(1.3, 4.1, -0.21), local(1.1, 3.51, 0.32), local(0.73, 3.01, 1.03), local(0.33, 2.63, 1.27), local(0, 2.05, 1.45)]
  k.add(looks.blanket, new T.TubeGeometry(new T.CatmullRomCurve3(feed), 14, 0.31, 9, false))
  for (const s of [-1, 1]) {
    k.rod(looks.steel, local(s * 0.87, 3.75, 0), local(s * 1.36, 5.36, 0.65), 0.14, 8)
    k.rod(looks.dark, local(s * 1.2, 3.02, -0.27), local(s * 1.17, 5.36, -0.28), 0.105, 8)
    k.rod(nickel, local(s * 1.5, 5.3, 0.83), local(s * 0.55, 4.65, 0.38), 0.18, 8)
  }
}

export function j2(k: Kit, x: number, z: number) {
  const at = put(x, 0, z, 0, Math.atan2(x, z))
  const wall = [[1.005, 0], [0.986, 0.29], [0.925, 0.78], [0.821, 1.22], [0.684, 1.57], [0.422, 2], [0.205, 2.29], [0.22, 2.47], [0.36, 2.69], [0.36, 3.18]] as const
  k.turned(nickel, wall, 28, at)
  k.turned(liner, wall.map(([r, y]) => [r - 0.032, y] as const).reverse(), 28, at)
  for (const [r, y] of [[0.98, 0.04], [0.976, 0.34], [0.94, 0.61], [0.90, 0.85], [0.856, 1.05], [0.797, 1.24], [0.68, 1.55], [0.54, 1.78], [0.36, 2.67]]) {
    flange(k, y < 0.1 ? looks.steel : titanium, r - 0.01, y, 0.045, 0.029, 28, at)
  }
  for (const s of [-1, 1]) {
    const p = (r: number, y: number, dz: number) => vec(r * s, y, dz).applyMatrix4(at)
    k.rod(looks.steel, p(0.43, 2.04, 0), p(0.86, 3.32, 0.35), 0.069)
    k.rod(looks.blanket, p(0.26, 3.15, 0.51), p(0.78, 2.61, 0.19), 0.19, 9)
    k.rod(looks.dark, p(0.46, 2.12, -0.22), p(0.78, 3.32, -0.31), 0.097)
    k.rod(looks.steel, p(0.74, 1.56, 0), p(0.72, 2.62, 0.08), 0.063)
  }
}

/** Plumbing and access covers on the exposed aft heat shield, including the inner lip. */
export function thrustFrame(k: Kit, r: number, y: number, count: number) {
  const step = tau / count
  k.turned(shadow, [[r - 0.2, y + 0.13], [r - 0.16, y - 0.06], [r, y - 0.06], [r, y + 0.12]], 64)
  k.turned(looks.dark, [[0.01, y + 0.04], [r - 0.16, y + 0.04]], 64)
  for (let i = 0; i < count; i++) {
    const a = i * step, p = around(a, r - 0.55, y - 0.09)
    k.box(i % 4 ? edge : titanium, 0.37, 0.17, 0.6, p.x, p.y, p.z, 0, a)
    k.rod(looks.steel, around(a, r - 0.18, y), around(a + step * 0.7, r * 0.4, y - 0.34), 0.054)
    if (i % 3 === 0) k.rod(titanium, around(a, r - 0.43, y - 0.11), around(a + 0.27, r * 0.54, y - 0.56), 0.116)
  }
}

/** Corrugations, cable trays with retaining straps and access doors, absent on the cut face. */
export function serviceRuns(k: Kit, r: number, y: number, h: number, count: number, open: boolean) {
  for (let i = 0; i < count; i++) {
    const a = i * tau / count + 0.11
    if (open && (a > tau * 0.60 || a < 0.3)) continue
    const box = (color: Look, w: number, height: number, depth: number, radius: number, mid: number, angle = a) => {
      const p = around(angle, radius, mid)
      k.box(color, w, height, depth, p.x, p.y, p.z, 0, angle)
    }
    box(edge, 0.41, h, 0.14, r + 0.045, y + h / 2)
    box(frost, 0.29, h - 0.09, 0.18, r + 0.085, y + h / 2)
    for (let offset = 0.36; offset < h; offset += 1.68) box(looks.grey, 0.375, 0.05, 0.19, r + 0.11, y + offset)
    for (const edgeY of [y + 0.5, y + h - 0.69]) {
      box(looks.grey, 0.76, 0.91, 0.075, r + 0.015, edgeY, a + 0.22)
      box(looks.white, 0.67, 0.78, 0.09, r + 0.025, edgeY, a + 0.22)
      box(shadow, 0.21, 0.11, 0.08, r + 0.047, edgeY - 0.08, a + 0.22)
    }
  }
}

export function fairings(k: Kit, open: boolean) {
  for (let i = 0; i < 4; i++) {
    const a = (i * 90 + 45) * RAD
    if (open && (i === 2 || i === 3)) continue
    const mount = put(0, 0, 0, 0, a)
    const at = (v: T.Matrix4) => mount.clone().multiply(v)
    const center = at(put(0, 0, 4.41))
    const line = [[2.19, 2.24], [2.31, 2.61], [2.29, 3.72], [2.14, 4.82], [1.82, 6.4], [1.29, 8.87], [0.82, 10.82], [0.3, 12.44]]
    k.turned(fairing, line.map(([r, y]) => [r, y] as const), 30, center, -Math.PI / 2, Math.PI)
    k.turned(looks.dark, [[2.02, 2.38], [2.03, 2.2], [2.21, 2.2], [2.28, 2.48]], 30, center, -Math.PI / 2, Math.PI)
    for (const [r, y] of line.slice(1, -1)) {
      k.turned(edge, [[r - 0.01, y - 0.035], [r + 0.022, y - 0.024], [r + 0.022, y + 0.024], [r - 0.02, y + 0.04]], 22, center, -Math.PI / 2, Math.PI)
    }
    if (!open) {
      for (let j = -4; j <= 4; j++) {
        const a = j * Math.PI / 10, pt = (r: number, y: number) => around(a, r, y).applyMatrix4(center)
        for (let m = 1; m < line.length; m++) {
          const [r1, h1] = line[m - 1], [r2, h2] = line[m]
          k.rod(edge, pt(r1, h1), pt(r2, h2), 0.014, 4)
        }
        if (j % 2) continue
        const cap = center.clone().multiply(put(0, 0, 0, 0, a))
        k.add(looks.grey, new T.BoxGeometry(0.27, 0.31, 0.018), cap.clone().multiply(put(0, 3.09, 2.314)))
        k.add(fairing, new T.BoxGeometry(0.22, 0.26, 0.016), cap.clone().multiply(put(0, 3.09, 2.324)))
        k.add(shadow, new T.BoxGeometry(0.11, 0.038, 0.018), cap.clone().multiply(put(0, 3.11, 2.33)))
      }
    }
    // Swept stabilizer with a tapered root, exposed edge and a dark identification panel.
    const fin = new T.Shape()
    fin.moveTo(0, 0); fin.lineTo(3.65, -0.74); fin.lineTo(3.65, 1.1); fin.lineTo(-0.38, 5.15); fin.closePath()
    k.add(edge, new T.ExtrudeGeometry(fin, { depth: 0.12, bevelSize: 0.06, bevelThickness: 0.065, bevelSegments: 1 }), at(put(0.06, 3.1, 6.14, 0, -Math.PI / 2)))
    const p = (radius: number, height: number, x = 0) => vec(x, height, radius).applyMatrix4(mount)
    k.rod(looks.steel, p(5.79, 8.27), p(9.87, 4.17), 0.082, 6)
    k.rod(looks.dark, p(6.3, 3.02), p(9.85, 2.28), 0.047, 5)
    k.add(nickel, new T.BoxGeometry(0.29, 1.96, 0.15), at(put(0, 3.26, 9.8)))
    for (const s of [-1, 1]) {
      k.rod(looks.grey, p(6.76, 3.19, s * 0.16), p(6.23, 6.77, s * 0.16), 0.087, 5)
      k.add(looks.black, new T.BoxGeometry(0.024, 0.6, 0.58), at(put(s * 0.128, 3.59, 9.18)))
      k.add(looks.white, new T.BoxGeometry(0.026, 0.33, 0.32), at(put(s * 0.141, 3.59, 9.18)))
      if (!open) {
        for (const z of [7.02, 7.88, 8.72, 9.61]) {
          k.rod(looks.grey, p(z, 3.03 - (z - 6.14) * 0.19, s * 0.128), p(z, 8.21 - (z - 5.79), s * 0.128), 0.011, 4)
        }
        for (let j = 0; j < 21; j++) {
          const r = 6.91 + j * 0.135
          k.rod(looks.dark, p(r, 2.96 - (r - 6.4) * 0.19 + 0.22, s * 0.11), p(r, 2.96 - (r - 6.4) * 0.19 + 0.22, s * 0.139), 0.017, 4)
        }
      }
      // Recessed retro-rocket ports above the fin.
      k.add(shadow, new T.CylinderGeometry(0.22, 0.17, 0.24, 10), at(put(s * 0.4, 9.12, 5.52, 0.97)))
    }
  }
}
