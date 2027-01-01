import { it, expect } from 'vitest'
import { arc, route } from './clearance'

// Rectangles occupied by the title, readings, actions and chart after
// growing a crystal. On the smaller phone the second action wraps.
const views = [
  {
    w: 390,
    h: 844,
    boxes: [
      [26, 95, 241, 128],
      [26, 133, 354, 153],
      [26, 156, 97, 176],
      [26, 187, 84, 230],
      [26, 234, 222, 278],
      [242, 234, 349, 278],
      [49, 506, 365, 679],
    ],
  },
  {
    w: 360,
    h: 640,
    boxes: [
      [24, 95, 326, 128],
      [24, 134, 334, 153],
      [24, 157, 298, 176],
      [24, 187, 77, 230],
      [24, 234, 226, 278],
      [24, 282, 192, 326],
      [54, 344, 336, 475],
    ],
  },
]
it.each(views)('takes a clear path to the corner on a $w by $h phone', ({ w, h, boxes }) => {
  const obstacles = boxes.map(([x, y, r, b]) => new DOMRect(x, y, r - x, b - y))
  const { x, y, startX, startY, cornerX, cornerY, length, side } = route('snowflake', w, h, obstacles)
  expect(length).toBeGreaterThan(94)
  for (let k = 0; k <= 100; k++) {
    const t = k / 100
    for (const { cx, cy, scale } of [
      { cx: startX + (x - startX) * t, cy: startY + (y - startY) * t, scale: 0.39 + 0.61 * t },
      arc(x, y, cornerX, cornerY, h, t, side),
    ]) {
      const rx = length * scale * 0.518,
        ry = length * scale * 0.247
      expect(cx - rx).toBeGreaterThan(0)
      expect(cx + rx).toBeLessThan(w)
      expect(obstacles.some((r) => cx - rx < r.right && cx + rx > r.x && cy - ry < r.bottom && cy + ry > r.top)).toBe(
        false,
      )
    }
  }
})
