import { describe, expect, it } from 'vitest'
import { HAND_LAYOUT } from '../../engine/human-layout'
import { createSpikeGraph } from '../../engine/spike-graph'
import { plateau, surfaceFrame } from '../surface'
import { BLEND_OUT_M, buildHandGeometry, handTop, patchBlend, PATCH_CLEAR_M, type HandField } from './hand'

/** A fake 1 mm table: a bumpy hand (height far from the plateau) covering the whole rectangle. */
function fakeField(): HandField {
  const [nx, ny] = HAND_LAYOUT.table
  const h = new Int16Array(nx * ny)
  const d = new Int16Array(nx * ny)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      h[j * nx + i] = Math.round((0.012 + 0.004 * Math.sin(i * 0.3) * Math.cos(j * 0.2)) / 1e-5)
      d[j * nx + i] = -500 // inside, 5 mm from the outline
    }
  }
  return { h, d, nx, ny, x0: HAND_LAYOUT.rect[0], y0: HAND_LAYOUT.rect[2], step: HAND_LAYOUT.step }
}

describe('hand node surface', () => {
  const graph = createSpikeGraph()
  const s = surfaceFrame(graph)
  const f = fakeField()

  it('is exactly the shared plateau within PATCH_CLEAR_M of the skin patch (no seam with the skin node)', () => {
    let n = 0
    for (let a = 0; a < 64; a++) {
      const ang = (a / 64) * 2 * Math.PI
      for (const r of [0, 0.002, 0.004, PATCH_CLEAR_M - 1e-6]) {
        // points on the patch edge pushed out by r (round distance from the square)
        const ex = Math.cos(ang) >= 0 ? s.skin[0] + s.skinHalf : s.skin[0] - s.skinHalf
        const ey = Math.sin(ang) >= 0 ? s.skin[1] + s.skinHalf : s.skin[1] - s.skinHalf
        const x = ex + r * Math.cos(ang)
        const y = ey + r * Math.sin(ang)
        expect(patchBlend(s, x, y)).toBe(0)
        expect(handTop(s, f, x, y)).toBe(plateau(s, x, y))
        n++
      }
    }
    expect(n).toBe(256)
  })

  it('is the real hand from BLEND_OUT_M on, and blends continuously in between', () => {
    const y = s.skin[1]
    let prev = handTop(s, f, s.skin[0] + s.skinHalf, y)
    for (let k = 1; k <= 400; k++) {
      const x = s.skin[0] + s.skinHalf + (k / 400) * (BLEND_OUT_M + 0.01)
      const z = handTop(s, f, x, y)
      expect(Math.abs(z - prev)).toBeLessThan(0.0005) // no step between 0.1 mm samples
      prev = z
    }
    expect(patchBlend(s, s.skin[0] + s.skinHalf + BLEND_OUT_M + 1e-4, y)).toBe(1)
  })

  it('leaves the 1 cm skin hole open and puts grid lines on its edges', () => {
    const g = buildHandGeometry(s, f, 0.1)
    const pos = g.getAttribute('position')
    const idx = g.getIndex()!
    const inHole = (x: number, y: number) => Math.abs(x - s.skin[0]) < s.skinHalf - 1e-7 && Math.abs(y - s.skin[1]) < s.skinHalf - 1e-7
    for (let t = 0; t < idx.count; t += 3) {
      let cx = 0
      let cy = 0
      for (let k = 0; k < 3; k++) {
        cx += (pos.getX(idx.getX(t + k)) * 0.1) / 3
        cy += (pos.getY(idx.getX(t + k)) * 0.1) / 3
      }
      expect(inHole(cx, cy)).toBe(false)
    }
    const near = (want: number) => {
      for (let v = 0; v < pos.count; v++) if (Math.abs(pos.getX(v) * 0.1 - want) < 1e-8) return true
      return false
    }
    expect(near(s.skin[0] - s.skinHalf)).toBe(true)
    expect(near(s.skin[0] + s.skinHalf)).toBe(true)
  })
})
