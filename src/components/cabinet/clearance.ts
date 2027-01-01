import type { Piece } from '~/lib/cabinet'

/** Measure the words and controls that are actually on the page. The
 * worlds lay out their figures differently and wrap at different points
 * in English. A world need not know that a keepsake will pass over it. */
export function obstacles() {
  const root = document.querySelector('.experience-stage')
  const boxes: DOMRect[] = []
  if (!root) return boxes
  const add = (r: DOMRect) => {
    if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.left < innerWidth && r.top < innerHeight)
      boxes.push(r)
  }
  const visible = (el: Element) => el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? true
  for (const el of document.querySelectorAll('.experience-header button,.experience-header a')) {
    if (visible(el)) add(el.getBoundingClientRect())
  }
  const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node = words.nextNode(); node; node = words.nextNode()) {
    const el = node.parentElement
    if (!node.textContent?.trim() || !el || el.closest('button,style,script') || !visible(el)) continue
    range.selectNodeContents(node)
    for (const rect of range.getClientRects()) add(rect)
  }
  for (const el of root.querySelectorAll('button,a,[role="slider"],.wk-transport,.wk-steps,.wk-slider')) {
    if (!visible(el)) continue
    const rect = el.getBoundingClientRect()
    if (rect.width < innerWidth * 0.95 || rect.height < innerHeight * 0.35) add(rect)
  }
  return boxes
}

function overlap(boxes: DOMRect[], x: number, y: number, width: number, height: number) {
  let area = 0
  for (const r of boxes) {
    const dx = Math.min(x + width, r.right) - Math.max(x - width, r.left)
    if (dx <= 0) continue
    const dy = Math.min(y + height, r.bottom) - Math.max(y - height, r.top)
    if (dy > 0) area += dx * dy
  }
  return area
}

export function placeNote(link: HTMLAnchorElement) {
  const { x, y, width, height } = link.getBoundingClientRect()
  const avoid = obstacles()
  for (let step = 0; step < 95; step += 5) {
    const dx = step * 1.1
    for (const [left, top] of [
      [0, step],
      [dx, 0],
      [dx, step * 0.5],
    ]) {
      if (overlap(avoid, x + width / 2 - left, y + height / 2 + top, width / 2 + 1, height / 2 - 3) > 0) continue
      link.style.translate = -left + 'px ' + top + 'px'
      return
    }
  }
}

const resting = {
  'typhoon-eye': [0.412, 0.51, 0.262, 0.51],
  'watch-movement': [0.231, 0.598, 0.774, 0.357],
  'qingming-scroll': [0.359, 0.543, 0.784, 0.446],
  snowflake: [0.404, 0.36, 0.338, 0.441],
} as const

/** Choose a clear patch near the object, with room for it to rise and
 * shrink into the top corner. Read layout once, never in the RAF loop. */
export function route(id: Exclude<Piece, 'lock'>, w: number, h: number, avoid = obstacles()) {
  const slide = id === 'snowflake',
    sonde = id === 'typhoon-eye'
  const narrow = w / h < 0.94
  const preferred = id in resting ? resting[id as keyof typeof resting] : [0.638, 0.523, 0.716, 0.48]
  const idealX = w * preferred[narrow ? 2 : 0],
    idealY = h * preferred[narrow ? 3 : 1]
  const want = Math.min(
    slide ? 330 : sonde ? 254 : 196,
    w * (narrow ? (slide ? 0.581 : 0.351) : 0.254),
    h * (slide ? 0.44 : 0.284),
  )
  const cornerX = w - Math.max(0.061 * w, 42),
    cornerY = Math.max(66, h * 0.093)
  const halfWidth = sonde ? 0.222 : 0.518,
    halfHeight = slide ? 0.247 : 0.518
  let best = { x: idealX, y: idealY, length: want, side: false, cornerX },
    low = Infinity
  for (const f of [1, 0.866, 0.746, 0.635, 0.55, 0.469]) {
    const length = want * f,
      rx = length * halfWidth,
      ry = length * halfHeight
    for (let j = -7; j <= 7; j++)
      for (let i = -13; i <= 13; i++) {
        const x = idealX + i * w * 0.037,
          y = idealY + j * h * 0.04
        if (x - rx < 8 || x + rx > w - 8 || y - ry < 49 || y + ry > h - 41) continue
        const anchor = (Math.abs(i) + Math.abs(j)) * 1.5 + (1 - f) * 28
        if (anchor >= low) continue
        const score = anchor + overlap(avoid, x, y, rx + 5, ry + 6) * 0.4
        if (score >= low) continue
        // Wrapped titles often stretch almost all the way across a
        // phone. Try a course along their right margin as well as the
        // short arc. Choose using the projected object, not the square
        // WebGL canvas around it.
        for (const side of [false, true]) {
          const end = side ? w - Math.max(11, rx * 0.082) : cornerX
          let cost = score + (side ? 1.3 : 0)
          for (let k = 1; k < 21 && cost < low; k++) {
            const { cx, cy, scale } = arc(x, y, end, cornerY, h, k / 21, side)
            if (cx + rx * scale > w - 1) cost += 7
            cost += Math.min(6, overlap(avoid, cx, cy, rx * scale + 1, ry * scale + 2) * 0.074)
          }
          if (cost < low) {
            low = cost
            best = { x, y, length, side, cornerX: end }
          }
        }
      }
  }
  // Don't rise out of a control such as the weather chart. Shorten the
  // approach if the resting place is only just above the control.
  const { x, y, length } = best
  const startX = x + (w * 0.536 - x) * 0.34,
    startY = y + length * 0.32
  let rise = 1
  for (let k = 1; k <= 10; k++) {
    const t = k / 10,
      edge = length * (1 - 0.61 * t)
    if (overlap(avoid, x + t * (startX - x), y + t * (startY - y), halfWidth * edge, halfHeight * edge) > 0) {
      rise = (k - 1) / 10
      break
    }
  }
  return { ...best, cornerY, startX: x + (startX - x) * rise, startY: y + (startY - y) * rise }
}
export function arc(x: number, y: number, cornerX: number, cornerY: number, h: number, t: number, side = false) {
  if (side) {
    const f = 1 - t
    return {
      cx: cornerX - (cornerX - x) * f * f * f,
      cy: y + (cornerY - y) * t * t * t,
      scale: 0.05 + 0.95 * f * f,
    }
  }
  return {
    cx: x + (cornerX - x) * t,
    cy: y + (cornerY - y) * t - Math.min(0.065 * h, (y - cornerY) * 0.21) * Math.sin(t * Math.PI),
    scale: 1 - 0.95 * t,
  }
}
