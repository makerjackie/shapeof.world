import { describe, expect, it } from 'vitest'
import type { PinId } from './content'
import { labelAt, ringAt, type Box, type Stage } from './placement'

function clear(a: Box, b: Box) {
  return a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y
}

describe('heart landmarks', () => {
  it('keeps English chamber labels off the controls during a narrow landscape flight', () => {
    const names: PinId[] = ['ra', 'rv', 'la', 'lv']
    for (let i = 0; i <= 60; i++) {
      const stage: Stage = { width: 568, height: 320, reserved: [
        { x: 0, y: 0, w: 568, h: 60 }, { x: 260, y: 267, w: 256, h: 47 },
        { x: 528, y: 174, w: 34, h: 90 }, { x: 25, y: 66, w: 220, h: 96 },
      ] }
      const t = i / 60
      const rings = [[326, 129], [375 + 15 * t, 190 + 10 * t], [398, 94], [403 + 35 * t, 172 - 10 * t]]
        .map(([x, y]) => ringAt(stage, x, y))
      for (const [index, ring] of rings.entries()) {
        expect(ring).not.toBeNull()
        const { x, y } = ring!
        expect(labelAt(stage, names[index], x, y, index % 2 ? 92 : 81, 23)).not.toBeNull()
      }
      const boxes = stage.reserved
      expect(boxes.every((a, j) => boxes.slice(j + 1).every(b => clear(a, b)))).toBe(true)
    }
  })

  it('links coincident landmarks to separate tap targets when the heart rotates', () => {
    const stage: Stage = { width: 390, height: 844, reserved: [] }
    const a = ringAt(stage, 140, 310)!, b = ringAt(stage, 140, 310)!
    expect(a.x).toBe(140)
    expect(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))).toBeGreaterThanOrEqual(40)
    expect([b.x - b.dx, b.y - b.dy]).toEqual([a.x, a.y])
    expect(ringAt(stage, -20, 10)).toBeNull()
  })

  it('moves a projected atrium below the newly opened card without losing its name', () => {
    const stage: Stage = { width: 320, height: 568, reserved: [{ x: 16, y: 80, w: 288, h: 135 }] }
    const a = ringAt(stage, 156, 212)!
    expect(a.y).toBeGreaterThanOrEqual(234)
    expect(labelAt(stage, 'la', a.x, a.y, 72, 22)).not.toBeNull()
  })
})
