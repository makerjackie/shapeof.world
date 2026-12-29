import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BARREL, FLOOR, OFFSET } from './model'
import { finish } from './hardware'

/** A folded piece of felt supports the smaller diameter of the threaded end. */
export function cloth() {
  const g = new T.PlaneGeometry(1, 1, 86, 84),
    a = g.getAttribute('position')
  const height = OFFSET - BARREL
  for (let i = 0; i < a.count; i++) {
    const u = a.getX(i) + 0.5,
      v = a.getY(i) + 0.5
    const t = v * Math.PI,
      z = v * 116 - 74
    const d = 0.38 * Math.sin(z * 0.29) + 0.085 * Math.sin(z * 1.32)
    const x = 13.1 + 0.35 * z + 0.003 * z * z + d + Math.pow(u, 2.1) * 113
    const s = x - (13.1 + 0.35 * z + 0.003 * z * z + d)
    const crease = Math.sin(0.16 * z + u * 17) + 0.35 * Math.sin(z * 0.34 - u * 6)
    const lift = Math.min(1, Math.abs(z / 14) ** 2)
    const y =
      height +
      lift * (1.2 * crease + 0.17 * Math.sin(x * 0.55) + 0.75 * Math.sin(2 * t)) -
      2.78 * Math.exp(-s * 3.25) -
      0.29 * Math.exp(-((s - 2.1) ** 2) * 4) -
      0.22 * Math.exp(-((s - 1.25) ** 2) * 7)
    a.setXYZ(i, x, y, z)
  }
  // X and Y on the original plane span X and Z here.
  const index = g.getIndex()!
  for (let i = 0; i < index.count; i += 3) {
    const k = index.getX(i)
    index.setX(i, index.getX(i + 2))
    index.setX(i + 2, k)
  }
  g.computeVertexNormals()
  return finish(g, 14)
}

/** The foot, knurled collar and rising stem of the bench lamp are just
 * visible beyond the pool of focus. No background photograph is used. */
export function lamp() {
  const shapes: T.BufferGeometry[] = []
  function ring(mat: number, pts: number[][]) {
    const g = finish(
      new T.LatheGeometry(
        pts.map(([r, y]) => new T.Vector2(r, y)),
        112,
      ),
      mat === 4 ? 15 : 16,
      0.43,
    )
    shapes.push(g.translate(-3.4, FLOOR, -169))
  }
  ring(4, [
    [0, 0],
    [31, 0],
    [31.6, 0.5],
    [31.6, 1.5],
    [31.3, 2],
    [30, 2.34],
    [29.9, 3],
    [29, 3.9],
    [22, 5.8],
    [17, 6.3],
    [11, 6.3],
    [10, 7],
    [10, 8.5],
    [9, 9],
    [6, 9],
  ])
  ring(0, [
    [31.3, 1.5],
    [31.76, 1.55],
    [31.8, 2.1],
    [31.5, 2.34],
    [30, 2.38],
  ])
  ring(1, [
    [28, 4],
    [28, 4.34],
    [27.4, 4.6],
    [27.2, 4.65],
  ])
  ring(0, [
    [8, 9],
    [8, 10],
    [7.6, 10.4],
    [6.7, 10.4],
    [6, 11.2],
    [6, 14],
    [6.6, 14.4],
    [6.4, 15.6],
    [4, 16],
    [3.8, 48],
    [4.5, 49.5],
    [4.5, 51],
    [3.8, 52],
    [3.8, 90],
  ])
  return mergeGeometries(shapes)
}

export function swarf() {
  const bits: T.BufferGeometry[] = []
  let seed = 43
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  for (let i = 0; i < 218; i++) {
    const x = (i < 57 ? -17 : -5) + 26 * (random() + random() - 1),
      z = (i < 57 ? -14 : 13) + 10 * (random() + random() - 1)
    if ((x > -2 && z < 10) || x > 12) continue
    const r = 0.065 + random() ** 3 * 0.215
    let g: T.BufferGeometry
    if (i % 9 === 0) {
      const path = new T.CatmullRomCurve3(
        Array.from({ length: 19 }, (_, j) => new T.Vector3(j * r * 0.77, r * 2 * Math.cos(0.58 * j), r * 2 * Math.sin(0.58 * j))),
      )
      g = new T.TubeGeometry(path, 24, 0.065, 5, false).scale(1, 0.72, 1).translate(0, r * 1.46, 0)
    } else g = new T.DodecahedronGeometry(r).scale(1.2 + random() * 1.9, 0.45, 0.83).translate(0, r * 0.37, 0)
    g.rotateY(random() * 7).translate(x, FLOOR, z)
    bits.push(finish(g.index ? g.toNonIndexed() : g, 12, 0.74))
  }
  return mergeGeometries(bits)
}
