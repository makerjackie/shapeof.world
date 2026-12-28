import { LONG_NM, SHORT_NM, SIGHT_DEG, sightHeight, sighting } from './observation'
import type { Camera, Vec3 } from './rainbow-scene'

/** Project the fixed sightline and the two angular samples with the same
 * camera as the weather. The square and circle remain distinct in greyscale. */
export function drawSightGlass(
  ctx: CanvasRenderingContext2D, camera: Camera, eye: Vec3, sun: number, reveal: boolean,
  topLimit: number, bottomLimit: number,
) {
  const { width, height } = camera
  const x = width / 2, y = sightHeight(camera, eye, SIGHT_DEG)
  if (y === undefined) return
  const compact = height <= 510 || (width > height && width < 940)
  const half = compact ? 38 : Math.min(73, width * 0.14)
  const { band, crossing } = sighting(sun)
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
  }

  ctx.save()
  ctx.beginPath()
  const start = Math.min(topLimit, y - 17)
  ctx.rect(0, start, width, Math.max(y + 31, bottomLimit) - start)
  ctx.clip()
  ctx.font = '650 13px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.shadowColor = '#040810'
  ctx.shadowBlur = 4
  ctx.strokeStyle = crossing ? '#ffdb97' : '#f3f8ff'
  ctx.fillStyle = ctx.strokeStyle
  ctx.lineWidth = 1.6
  ctx.beginPath()
  for (const side of [-1, 1]) {
    const end = x + side * half
    line(end, y - 12, end, y + 12)
    line(end, y - 12, end - side * 6, y - 12)
    line(end, y + 12, end - side * 6, y + 12)
    line(x + side * 7, y, end, y)
  }
  ctx.stroke()
  ctx.fillText(SIGHT_DEG + '°', x, y + 21)
  ctx.beginPath()
  ctx.arc(x, y, 6, 0, 2 * Math.PI)
  if (crossing) ctx.fill()
  else ctx.stroke()

  // No claim about the appearance of light below the horizon. Negative
  // elevations remain available numerically in the observation card.
  const top = sightHeight(camera, eye, band.high)
  const bottom = sightHeight(camera, eye, band.low)
  if (top !== undefined && bottom !== undefined && band.low >= 0) {
    const mid = (top + bottom) / 2
    if (Math.abs(mid - y) > 26) {
      ctx.strokeStyle = 'rgba(248,250,255,.87)'
      ctx.setLineDash([2, 4])
      ctx.lineWidth = 1
      ctx.beginPath()
      line(x, mid, x, y > mid ? y - 6 : y + 32)
      ctx.stroke()
      ctx.setLineDash([])
      if (!reveal && mid < y - 26) {
        ctx.beginPath()
        line(x - 4, y - 20, x, y - 16)
        line(x, y - 16, x + 4, y - 20)
        ctx.stroke()
      }
    }
  }

  if (reveal) {
    for (const [nm, angle, side] of [[SHORT_NM, band.short, -1], [LONG_NM, band.long, 1]]) {
      const py = sightHeight(camera, eye, angle)
      if (angle < 0 || py === undefined || py < topLimit || py > bottomLimit) continue
      const px = x + side * 17
      const labelX = x + side * (half + 36)
      const labelY = Math.max(topLimit + 8, Math.min(bottomLimit - 8, py + (angle === band.high ? -15 : 15)))
      ctx.fillStyle = '#081323'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.45
      ctx.beginPath()
      if (nm === SHORT_NM) ctx.rect(px - 3.5, py - 3.5, 7, 7)
      else ctx.arc(px, py, 4, 0, 2 * Math.PI)
      ctx.fill()
      ctx.stroke()
      if (Math.abs(labelY - py) > 20 || labelY > bottomLimit - 8) continue
      ctx.lineWidth = 1
      ctx.beginPath()
      if (nm === SHORT_NM) ctx.setLineDash([4, 3])
      line(px + side * 4, py, labelX - side * 28, labelY)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = '#fff'
      ctx.fillText(nm + ' nm', labelX, labelY)
    }
  }
  ctx.restore()
}
