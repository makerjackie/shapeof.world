import * as T from 'three'
import { Batch, type Point } from '../imaging/mesh'
import { TAU, mix } from '../model'

/** Rounded sections run from the lower edge up. The seam is welded, including the normals. */
export type Section = readonly [height: number, halfWidth: number, halfDepth: number, z: number]
export function section(rows: readonly Section[], y: number) {
  let k = 1
  while (k < rows.length - 1 && rows[k][0] < y) k++
  const a = rows[k - 1], b = rows[k], amount = T.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1)
  return [mix(a[1], b[1], amount), mix(a[2], b[2], amount), mix(a[3], b[3], amount)] as const
}

export function surface(
  rows: number, sides: number, sample: (i: number, angle: number) => Point, loop = true,
) {
  const xyz = new Float32Array(rows * sides * 3)
  const indices: number[] = []
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < sides; j++) {
      const k = i * sides + j
      xyz.set(sample(i, loop ? TAU * j / sides : j / (sides - 1)), 3 * k)
      if (i === rows - 1 || (!loop && j === sides - 1)) continue
      const n = i * sides + (j + 1) % sides
      indices.push(k, n, k + sides, n, n + sides, k + sides)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(xyz, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export const white = 0xffffff
export const soft = (s: number, exponent: number) => Math.sign(s) * Math.pow(Math.abs(s), exponent)

export function loft(
  b: Batch, rows: readonly Section[], n: number, color = white, exponent = 1,
  transform?: (p: Point, angle: number) => Point,
) {
  b.add(surface(rows.length, n, (i, a) => {
    const [y, w, d, z] = rows[i]
    const p: Point = [soft(Math.sin(a), exponent) * w, y, z + soft(Math.cos(a), exponent) * d]
    return transform ? transform(p, a) : p
  }), color)
}

export function piping(b: Batch, line: Point[], r: number, tint: number, segments = 7) {
  b.tube(line, r, tint, segments, 5)
}
