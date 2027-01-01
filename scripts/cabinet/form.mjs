// Small hand tools and specimens. All dimensions here are millimetres.
import * as T from 'three'
import { tau, samples, turned, pipe, roundPlate } from './stock.mjs'

export function random(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function grid(nx, ny, at, loop = false, reverse = false) {
  const xyz = [],
    faces = []
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i < (loop ? nx : nx + 1); i++) {
      xyz.push(...at(i / nx, j / ny, i, j))
      if (j === ny || i === nx) continue
      const stride = loop ? nx : nx + 1
      const a = j * stride + i,
        b = a + 1 - (loop && i === nx - 1 ? nx : 0)
      faces.push(a, b, b + stride, a, b + stride, a + stride)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setIndex(reverse ? faces.reverse() : faces)
  g.computeVertexNormals()
  return g
}
export const upright = (section, n = 56) => turned(section, n).rotateX(-Math.PI / 2)
export const cap = (r, h, b = 0.15, n = 48) => roundPlate(r, h, b, n).rotateX(-Math.PI / 2)
export const egg = (rx, ry, rz, n = 24, m = 14) => new T.SphereGeometry(1, n, m).scale(rx, ry, rz)
export const latheLoop = (r, h, y, n = 56) => new T.TorusGeometry(r, h, 7, n).rotateX(-Math.PI / 2).translate(0, y, 0)
export const arcTube = (fn, r, n = 36, s = 6) => pipe(samples(n, fn), r, n, s)
export function helix(r, base, turns, pitch, d, n = 32) {
  // A single continuous crest, terminated at both ends.
  const count = Math.ceil(n * turns)
  const at = (t) => [r * Math.sin(t * turns * tau), base + t * turns * pitch, r * Math.cos(t * turns * tau)]
  return arcTube(at, d, count, 7)
}
export function ovalBand(rx, ry, width, h, bevel, n = 72) {
  const w = width / 2,
    b = bevel,
    z = h / 2
  const corners = [
    [w - b, z],
    [w - b * 0.28, z - b * 0.28],
    [w, z - b],
    [w, b - z],
    [w - b * 0.28, b * 0.28 - z],
    [w - b, -z],
    [b - w, -z],
    [b * 0.28 - w, b * 0.28 - z],
    [-w, b - z],
    [-w, z - b],
    [b * 0.28 - w, z - b * 0.28],
    [b - w, z],
    [w - b, z],
  ]
  return grid(
    n,
    corners.length - 1,
    (t, v, i, j) => {
      const [r, z] = corners[j],
        a = t * tau
      return [(rx + r) * Math.cos(a), (ry + r) * Math.sin(a), z]
    },
    true,
    true,
  )
}
export function smoothSection(rows, n) {
  const c = new T.CatmullRomCurve3(rows.map((v) => new T.Vector3(...v)))
  return samples(n, (t) => c.getPoint(t).toArray())
}
