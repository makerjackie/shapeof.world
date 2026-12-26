import { describe, expect, it } from 'vitest'
import { around, nearest, upright, type Rect } from './layout'

describe('movement labels', () => {
  it('recognizes a short landscape phone even when it is under 720 pixels wide', () => {
    expect(upright({ width: 568, height: 320 })).toBe(false)
    expect(upright({ width: 390, height: 844 })).toBe(true)
  })
  it('packs the train clear of the header, moving title, controls and other labels', () => {
    const screen = { width: 568, height: 320 }
    const blockers: Rect[] = [
      { left: 0, right: 568, top: 0, bottom: 64 },
      { left: 16, right: 250, top: 64, bottom: 223 },
      { left: 250, right: 560, top: 218, bottom: 268 },
      { left: 0, right: 568, top: 268, bottom: 320 },
    ]
    const place = (x: number, y: number, w: number, h: number) => {
      const spot = nearest(screen, blockers, { x, y }, w, h)
      expect(spot).not.toBeNull()
      const box = around(spot!, w, h)
      expect(blockers.every(b => b.right <= box.left || box.right <= b.left || b.bottom <= box.top || box.bottom <= b.top)).toBe(true)
      blockers.push(box)
    }
    for (const [x, y] of [[226, 21], [370, 123], [361, 139], [360, 260], [410, 268]]) place(x, y, 15, 15)
    for (const [x, y] of [[256, 40], [376, 120], [300, 119], [344, 230], [428, 235]]) place(x, y, 46, 14)
  })
  it('returns no position if a panel covers the whole picture', () => {
    expect(nearest({ width: 120, height: 60 }, [{ left: 0, right: 120, top: 0, bottom: 60 }], { x: 80, y: 40 }, 15, 15)).toBeNull()
  })
})
