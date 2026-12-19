import { describe, expect, it } from 'vitest'
import { cachedMaskGeometry, maskGeometry, peekMaskGeometry } from './geometry'

/** Signed area of a triangle seen from above (layout x, layout y = -world z). */
function topArea(p: ArrayLike<number>, a: number, b: number, c: number) {
  const ax = p[a * 3], ay = -p[a * 3 + 2], bx = p[b * 3], by = -p[b * 3 + 2], cx = p[c * 3], cy = -p[c * 3 + 2]
  return ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2
}

describe('journey mask geometry', () => {
  // A rectangle, the same rectangle clockwise, and an L-shaped outline (nm).
  const polygons = [
    [0, 0, 2000, 0, 2000, 1000, 0, 1000],
    [5000, 0, 5000, 1000, 7000, 1000, 7000, 0],
    [0, 3000, 3000, 3000, 3000, 4000, 1000, 4000, 1000, 6000, 0, 6000],
  ]
  it('writes each outline once, top and walls on shared corners, every top face wound counter-clockwise', () => {
    const g = maskGeometry(polygons, [0, 0], 1, 0.5, false)
    const corners = 4 + 4 + 6
    expect(g.getAttribute('position').count).toBe(corners * 2)
    expect(g.getAttribute('uv')).toBeUndefined()
    expect(g.getAttribute('normal')).toBeUndefined()
    const index = g.getIndex()!.array
    // Tops: (n − 2) triangles; walls: two per edge.
    expect(index.length).toBe(3 * ((2 + 2 + 4) + 2 * corners))
    const p = g.getAttribute('position').array
    let top = 0
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]]
      if (p[a * 3 + 1] === 0.5 && p[b * 3 + 1] === 0.5 && p[c * 3 + 1] === 0.5) {
        top += topArea(p, a, b, c)
        expect(topArea(p, a, b, c)).toBeGreaterThan(0)
      }
    }
    // Faces cover the outlines exactly: 2 + 2 + 5 µm².
    expect(top).toBeCloseTo(9, 6)
    expect(g.boundingSphere!.radius).toBeGreaterThan(0)
  })
  it('keeps UVs in micrometres for the grain map, and caches per mask', () => {
    const g = maskGeometry(polygons.slice(0, 1), [0, 0], 1, 0.1)
    expect(Array.from(g.getAttribute('uv').array.slice(0, 4))).toEqual([0, 0, 0.5, 0])
    expect(peekMaskGeometry(polygons, [1, 2], 3, 0.1, true)).toBeNull()
    const first = cachedMaskGeometry(polygons, [1, 2], 3, 0.1, true)
    expect(cachedMaskGeometry(polygons, [1, 2], 3, 0.1, true)).toBe(first)
    expect(peekMaskGeometry(polygons, [1, 2], 3, 0.1, true)).toBe(first)
  })
})
