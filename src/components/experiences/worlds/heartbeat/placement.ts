import type { PinId } from './content'

export type Box = { x: number; y: number; w: number; h: number; ring?: boolean }
export type Stage = { width: number; height: number; reserved: Box[] }

function free(stage: Stage, box: Box, margin = 3) {
  const { x, y, w, h } = box
  return x >= margin && y >= margin && x + w + margin <= stage.width && y + h + margin <= stage.height
    && stage.reserved.every(b => {
      const gap = b.ring ? (box.ring ? 18 : 3) : margin
      return x >= b.x + b.w + gap || b.x >= x + w + gap || y >= b.y + b.h + gap || b.y >= y + h + gap
    })
}

// A visitor can rotate two landmarks into the same line of sight, or zoom
// one under the controls. Nudge its ring, keeping a line back to the point.
const offsets = [[0, 0]]
for (const d of [9, 18, 28, 40, 55]) {
  for (let j = 0; j < 8; ++j) offsets.push([Math.round(d * Math.cos(j * Math.PI / 4)), Math.round(d * Math.sin(j * Math.PI / 4))])
}
export function ringAt(stage: Stage, px: number, py: number) {
  if (px < 0 || px > stage.width || py < 0 || py > stage.height) return null
  for (const [dx, dy] of offsets) {
    const x = px + dx, y = py + dy
    const box = { x: x - 11, y: y - 11, w: 22, h: 22, ring: true }
    if (!free(stage, box, 8)) continue
    stage.reserved.push(box)
    return { x, y, dx, dy }
  }
  return null
}

const directions = ['above', 'right', 'left', 'below', 'belowLeft', 'belowRight', 'aboveLeft', 'aboveRight'] as const
type Side = typeof directions[number]

function preferred(id: PinId, { width, height }: Stage): Side {
  if (width > 620 && height > 750) return id === 'coronary' ? 'right' : 'above'
  if (width <= 430 || height <= 385) {
    if (id === 'lv') return 'belowRight'
    if (id === 'ra' || id === 'rv') return 'belowLeft'
  }
  if (id === 'ra' || id === 'tricuspid' || id === 'coronary' || id === 'purkinje') return 'left'
  if (id === 'rv' || id === 'sinus') return 'below'
  return 'right'
}

/** Lay out the rings first, then their labels. Keep an alternate position
 * until the preferred spot is clear by several pixels to avoid jitter. */
export function labelAt(stage: Stage, id: PinId, x: number, y: number, w: number, h: number, last?: Side) {
  const first = preferred(id, stage)
  for (const side of [first, last, ...directions]) {
    if (!side) continue
    const right = side === 'right', left = side === 'left'
    const u = side.endsWith('Left') ? .78 : side.endsWith('Right') ? .22 : .5
    const dx = Math.round(right ? 15 : left ? -15 - w : -w * u)
    const dy = Math.round(right || left ? -h / 2 : side.startsWith('above') ? -h - 15 : 15)
    const box = { x: x + dx, y: y + dy, w, h }
    if (!free(stage, box, last && first !== last && side === first ? 8 : 3)) continue
    stage.reserved.push(box)
    return { dx, dy, side }
  }
  return null
}
