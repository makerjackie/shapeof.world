import * as T from 'three'
import { CUTS, MOUTH, STOCK, bladeEnd, profile, type Point } from './model'
import { finish } from './hardware'

/** A replaceable strip of the same solid as the stamped bow. Each flank
 * gets its own normal across the edge, and a rolled lip on either side.
 * The top is the exact piecewise linear envelope used by contact(). */
export function teeth(cuts: readonly number[] = CUTS, alloy = 3) {
  const [left, right, bed] = MOUTH
  const outline: Point[] = [
    [left, STOCK],
    ...profile(cuts).filter(([x]) => x > left && x < right),
    [right, bladeEnd(right)],
  ]
  const v: number[] = [],
    n: number[] = [],
    wear: number[] = [],
    index: number[] = []
  for (let i = 1; i < outline.length; i++) {
    const a = outline[i - 1],
      b = outline[i]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const nx = (a[1] - b[1]) / len,
      ny = (b[0] - a[0]) / len
    for (const side of [-1, 1]) {
      const start = v.length / 3
      for (const [x, y] of [a, b]) {
        v.push(
          x,
          bed,
          1.025 * side,
          x,
          y - 0.076,
          1.025 * side,
          x,
          y - 0.076,
          1.025 * side,
          x,
          y - 0.019,
          0.999 * side,
          x,
          y,
          0.937 * side,
          x,
          y,
          0,
        )
        n.push(0, 0, side, 0, 0, side, 0, 0, side, nx * 0.707, ny * 0.707, 0.707 * side, nx, ny, 0, nx, ny, 0)
        wear.push(0, 0, 0.65, 1, 0.9, 0.22)
      }
      for (const k of [0, 2, 3, 4]) {
        const a = start + k,
          b = a + 6
        if (side === 1) index.push(a, b, b + 1, a, b + 1, a + 1)
        else index.push(a, b + 1, b, a, a + 1, b + 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  finish(g, alloy)
  g.setAttribute('polish', new T.Float32BufferAttribute(wear, 1))
  return g
}
