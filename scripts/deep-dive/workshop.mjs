/** Millimetre-scale fittings. Coordinates are metres in the boat's frame, +x aft, +y up. */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const sections = new Map()
let current
export function section(name) {
  if (!sections.has(name)) sections.set(name, { p: [], n: [], material: [], i: [] })
  current = sections.get(name)
}
export const { cos, sin, PI } = Math
export const TAU = 2 * PI
export const V = a => new T.Vector3(...a)
export const add = (a, b, t = 1) => a.map((x, i) => x + t * b[i])
export const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], F = [-1, 0, 0]
export const norm = a => V(a).normalize().toArray()
export const pair = fn => { for (const s of [-1, 1]) fn(s) }
export const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i, TAU * i / n))

export function frame(axis) {
  const z = V(axis).normalize()
  const x = new T.Vector3().crossVectors(Math.abs(z.y) < .98 ? V(Y) : V(X), z).normalize()
  const y = new T.Vector3().crossVectors(z, x)
  return [x.toArray(), y.toArray(), z.toArray()]
}
export const around = ([u, v], t, radius) => add(u.map(x => x * radius * cos(t)), v, radius * sin(t))

// All the parts in a section are welded into a single indexed mesh when packed.
function append(geo, material) {
  const { p, n, i, material: m } = current
  if (!geo.attributes.normal) geo.computeVertexNormals()
  const base = p.length / 3
  const positions = geo.attributes.position, normals = geo.attributes.normal
  for (let j = 0; j < positions.count; j++) {
    p.push(positions.getX(j), positions.getY(j), positions.getZ(j))
    n.push(normals.getX(j), normals.getY(j), normals.getZ(j))
    m.push(material)
  }
  if (geo.index) for (const index of geo.index.array) i.push(index + base)
  else for (let j = 0; j < positions.count; j++) i.push(j + base)
  geo.dispose()
}
export function surface(rows, material, reverse = false, loop = true) {
  const p = [], i = [], w = rows[0].length
  for (let j = 0; j < rows.length; j++) {
    for (let k = 0; k < w; k++) {
      p.push(...rows[j][k])
      if (j === 0 || (!loop && k === w - 1)) continue
      const a = (j - 1) * w + k, b = (j - 1) * w + (k + 1) % w
      if (reverse) i.push(a, a + w, b, b, a + w, b + w)
      else i.push(a, b, a + w, b, b + w, a + w)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setIndex(i)
  append(geo, material)
}

export function box(p, size, mat, r = .008, rotation) {
  const g = new RoundedBoxGeometry(...size, 1, Math.min(r, .47 * Math.min(...size)))
  if (rotation) g.applyQuaternion(rotation)
  append(g.translate(...p), mat)
}
export function beam(a, b, w, h, mat, bevel, roll = 0) {
  const d = V(b).sub(V(a)), q = new T.Quaternion().setFromUnitVectors(V(Z), d.clone().normalize())
  if (roll) q.multiply(new T.Quaternion().setFromAxisAngle(V(Z), roll))
  box(V(a).lerp(V(b), .5).toArray(), [w, h, d.length()], mat, bevel, q)
}
export function ellipsoid(p, radii, mat, segments = 16) {
  append(new T.SphereGeometry(1, segments, Math.max(6, segments / 2)).scale(...radii).translate(...p), mat)
}

/** Sweep a cross section [axial distance, radius] around a shaft. */
export function turn(p, axis, profile, mat, count = 20) {
  const basis = frame(axis)
  surface(profile.map(([d, r]) => {
    const c = add(p, basis[2], d)
    return range(count, (_, theta) => add(c, around(basis, theta, r)))
  }), mat)
}
export function drum(p, axis, r, length, mat, count = 18, chamfer = .003) {
  const d = length / 2, b = Math.min(d * .7, r * .2, chamfer)
  turn(p, axis, [[-d, 0], [-d, r - b], [-d + b, r], [d - b, r], [d, r - b], [d, 0]], mat, count)
}
export function shaft(a, b, r, mat, count = 10) {
  const d = V(b).sub(V(a))
  drum(V(a).lerp(V(b), .5).toArray(), d.toArray(), r, d.length(), mat, count)
}
export function rim(p, axis, radius, tube, mat, n = 36, steps = 7) {
  turn(p, axis, Array.from({ length: steps + 1 }, (_, i) => {
    const t = TAU * i / steps
    return [tube * sin(t), radius + tube * cos(t)]
  }), mat, n)
}
export function bolts(p, axis, radius, count, size, mat, tilt = 0) {
  const f = frame(axis)
  range(count, (_, theta) => drum(add(p, around(f, theta + tilt, radius)), axis, size, size * .85, mat, 6, .001))
}
export function hose(path, radius, mat, count = 7, samples = path.length * 3) {
  append(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(V)), samples, radius, count), mat)
}
