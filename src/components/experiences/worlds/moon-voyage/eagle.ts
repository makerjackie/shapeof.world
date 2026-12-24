/** Details lost from the decimated Eagle mesh. Coordinates are measured on the packed
 * hull; the front porch points toward +Z. See Apollo 11 Press Kit, LM exterior. */
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Kit, looks, put, type Look } from './kit'
import { vec } from './math'

const mylar: Look = [0.026, 0.023, 0.019, 0.17, 0.46, 0.12]
const alloy: Look = [0.36, 0.35, 0.32, 0.61, 0.38, 0.04]
const pane: Look = [0.009, 0.022, 0.029, 0.55, 0.115, 0]
const edge: Look = [0.66, 0.62, 0.56, 0.64, 0.42, 0]
const tape: Look = [0.67, 0.345, 0.078, 0.93, 0.42, 0.33]

function triangularWindow(k: Kit, sign: number) {
  const pt = (x: number, y: number, z: number) => vec(0.045 + x * sign, y, z)
  const corners = [pt(0.48, 5.21, 1.88), pt(1.41, 5.01, 1.814), pt(0.63, 5.78, 2.09)]
  const centre = corners[0].clone().add(corners[1]).add(corners[2]).multiplyScalar(1 / 3)
  function face(inset: number, offset: number, tint: Look) {
    const points = corners.map(p => p.clone().lerp(centre, inset).add(vec(0, 0, offset)))
    const tri = new T.BufferGeometry().setFromPoints(points)
    tri.computeVertexNormals()
    k.add(tint, tri)
    return points
  }
  face(-0.13, 0, mylar)
  const rim = face(0.025, 0.014, alloy)
  face(0.17, 0.029, pane)
  for (let i = 0; i < 3; i++) {
    const p = rim[i], q = rim[(i + 1) % 3]
    k.rod(edge, p, q, 0.011, 5)
    for (let j = 1; j < 5; j++) k.add(looks.steel, new T.SphereGeometry(0.013, 5, 4), put(...p.clone().lerp(q, j / 5).toArray()))
  }
  const lower = pt(1.36, 4.96, 1.806)
  k.rod(looks.steel, lower, pt(0.64, 4.96, 1.806), 0.016)
  k.rod(looks.dark, lower, pt(1.17, 4.37, 1.807), 0.012)
  k.rod(looks.steel, pt(0.785, 4.33, 1.80), pt(1.17, 4.37, 1.807), 0.014)
  // Thermal blankets on each side of the hatch and around the ladder.
  k.box(mylar, 0.58, 0.19, 0.035, 0.05 + sign * 0.965, 4.78, 1.794)
  k.box(alloy, 0.26, 0.102, 0.025, 0.05 + sign * 1.03, 4.78, 1.82)
  k.box(mylar, 0.91, 0.27, 0.06, 0.03 + sign * 0.63, 3.02, 2.225)
  for (const x of [0.34, 1.04]) k.rod(tape, pt(x, 1.3, 2.23), pt(x, 3.14, 2.23), 0.035, 5)
  for (const y of [1.45, 2.37, 2.86]) k.rod(tape, pt(0.34, y, 2.228), pt(1.14, y, 2.228), 0.019, 5)
  k.rod(looks.steel, pt(0.62, 4.06, 2.14), pt(0.68, 4.53, 2.29), 0.022)
  k.rod(looks.steel, pt(0.68, 4.53, 2.29), pt(0.62, 4.64, 1.79), 0.022)
}

export function cabin(hull: T.BufferGeometry) {
  const k = new Kit()
  for (const sign of [-1, 1]) triangularWindow(k, sign)
  const hatch = put(0.05, 4.28, 1.93, 0.144)
  const panel = (tint: Look, x: number, y: number, z: number, w: number, h: number, d: number) =>
    k.add(tint, new T.BoxGeometry(w, h, d), hatch.clone().multiply(put(x, y, z)))
  panel(mylar, 0, 0, 0, 0.82, 0.84, 0.042)
  panel(edge, 0, 0, 0.022, 0.782, 0.79, 0.04)
  panel(alloy, 0, 0, 0.048, 0.701, 0.72, 0.028)
  panel(looks.white, 0, 0.185, 0.073, 0.32, 0.088, 0.013)
  panel(looks.red, 0, 0.185, 0.081, 0.27, 0.032, 0.008)
  panel(looks.steel, 0.25, -0.08, 0.096, 0.062, 0.22, 0.06)
  panel(looks.dark, 0.18, 0, 0.121, 0.19, 0.048, 0.04)
  for (const y of [-0.31, 0, 0.31]) panel(looks.steel, -0.39, y, 0.065, 0.094, 0.095, 0.063)
  // Docking tunnel and the capture rim make contact at y = 7.05.
  k.turned(alloy, [[0.51, 6.43], [0.46, 6.67], [0.418, 6.79], [0.417, 6.97], [0.46, 7.01], [0.46, 7.05], [0.32, 7.05]], 36)
  k.turned(mylar, [[0, 6.86], [0.325, 6.9], [0.32, 7.05]], 32)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    k.box(looks.steel, 0.069, 0.145, 0.079, Math.sin(a) * 0.423, 6.89, Math.cos(a) * 0.423, 0, a)
  }
  // Keep a single indexed draw, also used for the cutaway, shadow mask and folded legs.
  const extra = k.geometry()
  extra.setIndex(new T.BufferAttribute(Uint16Array.from({ length: extra.attributes.position.count }, (_, i) => i), 1))
  const mesh = mergeGeometries([hull, extra])!
  hull.dispose(); extra.dispose()
  return mesh
}
