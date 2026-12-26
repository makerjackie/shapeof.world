import { describe, expect, it } from 'vitest'
import { coverRect } from './posters'

describe('world share image', () => {
  it.each([[390, 844], [844, 390], [1080, 918], [1170, 2532], [3200, 2000]])(
    'crops %i × %i to the image area above the caption and QR code', (w, h) => {
      const r = coverRect(w, h, 1080, 918)
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.width / 2).toBeCloseTo(w / 2)
      expect(r.y + r.height / 2).toBeCloseTo(h / 2)
      expect(r.width / r.height).toBeCloseTo(1080 / 918)
      expect(Math.min(r.x, r.y)).toBeCloseTo(0)
    },
  )
})
