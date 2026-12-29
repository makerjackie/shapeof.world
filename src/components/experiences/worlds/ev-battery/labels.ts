/** Puts names beside the things they name, clear of every control on the page as it is right now. */
/** `side` 1 puts the name below the point rather than above it, if there is room. */
export type Spot = [x: number, y: number, visible: boolean, side?: number]
type Rect = { left: number; top: number; right: number; bottom: number }
const overlap = (a: Rect, b: Rect, space = 5) => a.left < b.right + space && a.right > b.left - space && a.top < b.bottom + space && a.bottom > b.top - space
const AROUND = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]] as const

/** A name and its line are placed together, or not at all. */
export function placeLabels(box: HTMLElement, spots: Spot[]) {
  if (box.childElementCount !== spots.length) return
  const bounds = box.getBoundingClientRect(), { width, height } = bounds, compact = height < 510 || width < 721, margin = compact ? 7 : 13, taken: Rect[] = []
  const block = (node: Element) => { const b = node.getBoundingClientRect(); if (b.width > 1 && b.height > 1) taken.push({ left: b.left - bounds.left, top: b.top - bounds.top, right: b.right - bounds.left, bottom: b.bottom - bounds.top }) }
  box.parentElement!.querySelectorAll('.wk-title > *, .wk-card, .wk-transport > *, .wk-hint, .wk-tools, .wk-steps').forEach(block)
  box.closest('.experience-page')?.querySelectorAll('.experience-header, .follow-stay--chip').forEach(block)
  const items = Array.from(box.children) as HTMLElement[], sizes = items.map(e => ({ w: e.offsetWidth / 2, h: e.offsetHeight / 2 }))
  items.forEach((item, index) => {
    const [px, py, visible, side = 0] = spots[index], { w, h } = sizes[index]; let shown = false
    if (visible && Number.isFinite(px + py) && px >= margin && py > 49 && px < width - margin && py < height - margin) search: for (const gap of compact ? [14, 28, 46] : [22, 40, 64]) for (const [dx, dy] of side ? [AROUND[side], ...AROUND] : AROUND) {
      const x = Math.max(w + margin, Math.min(width - w - margin, px + dx * (w + gap * .85))), y = py + dy * (h + gap); if (y - h < 55 || y + h > height - margin || w * 2 + 2 * margin > width) continue
      const text = { left: x - w, right: x + w, top: y - h, bottom: y + h }; if (taken.some(b => overlap(text, b))) continue
      const vx = px - x, vy = py - y, length = Math.hypot(vx, vy), edge = Math.min(w / (Math.abs(vx) || 1e-6), h / (Math.abs(vy) || 1e-6)); if (edge >= .99 || length > (compact ? 105 : 145)) continue
      const x0 = x + vx * edge, y0 = y + vy * edge, line = { left: Math.min(x0, px) - 2, top: Math.min(y0, py) - 2, right: Math.max(x0, px) + 2, bottom: Math.max(y0, py) + 2 }; if (taken.some(b => overlap(line, b))) continue
      taken.push(text, line); item.style.left = x + 'px'; item.style.top = y + 'px'; item.style.setProperty('--lead', length * (1 - edge) + 'px'); item.style.setProperty('--angle', Math.atan2(vy, vx) + 'rad'); item.style.setProperty('--x0', vx * edge + 'px'); item.style.setProperty('--y0', vy * edge + 'px'); shown = true; break search
    }
    if (item.dataset.off !== String(!shown)) item.dataset.off = String(!shown)
  })
}
