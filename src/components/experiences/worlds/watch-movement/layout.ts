/** Screen coordinates in CSS pixels. Both the camera and the labels use the same orientation. */
export type Size = { width: number; height: number }
export type Position = { x: number; y: number }
export type Rect = { left: number; right: number; top: number; bottom: number }

export const upright = ({ width, height }: Size) =>
  width / height < .9 || (width <= 720 && (height > 510 || height >= width))

export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export const around = ({ x, y }: Position, w: number, h: number): Rect =>
  ({ left: x - w, right: x + w, top: y - h, bottom: y + h })

/**
 * Nearest gap for a dot or a caption. Growing every obstacle by the half size
 * of the label reduces this to placing one point. A closest point lies either
 * on the requested column or on an obstacle's edge. In each such column only
 * the two ends of the blocked interval containing y need to be considered.
 */
export function nearest(room: Size, taken: Rect[], point: Position, w: number, h: number): Position | null {
  const right = room.width - w, bottom = room.height - h
  if (right < w || bottom < h) return null
  const x0 = clamp(point.x, w, right), y0 = clamp(point.y, h, bottom)
  const out = { x: x0, y: y0 }
  let best = Infinity

  function column(x: number) {
    const dx = (x - x0) ** 2
    if (dx >= best || x < w || x > right) return
    let top = y0, end = y0
    // Expand the interval to include overlapping neighbours in any order.
    let changed
    do {
      changed = false
      for (const box of taken) {
        if (x <= box.left - w || x >= box.right + w || end <= box.top - h || top >= box.bottom + h) continue
        if (top > box.top - h) { top = box.top - h; changed = true }
        if (end < box.bottom + h) { end = box.bottom + h; changed = true }
      }
    } while (changed && (top >= h || end <= bottom))
    const y = end > bottom || (top >= h && y0 - top < end - y0) ? top : end
    if (y < h || y > bottom) return
    const d = dx + (y - y0) ** 2
    if (d < best) { best = d; out.x = x; out.y = y }
  }

  column(x0)
  for (const box of taken) {
    if (best === 0) break
    column(box.left - w)
    column(box.right + w)
  }
  return best === Infinity ? null : out
}

/** Aim outwards, leaving the tooth, jewel or hand itself clear for inspection. */
export function caption(dot: Position, center: Position, size: Size, compact: boolean): Position {
  const dx = dot.x - center.x, dy = dot.y - center.y
  const r = Math.max(Math.hypot(dx, dy), 1)
  const gap = compact ? 16 : 36
  return {
    x: dot.x + (gap + size.width / 2) * dx / r,
    y: dot.y + (gap + size.height / 2) * (r < 12 ? -1 : dy / r),
  }
}
