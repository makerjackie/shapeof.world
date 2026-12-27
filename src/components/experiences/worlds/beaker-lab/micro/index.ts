import type { LabFrame } from '../frame'
import { ease, tau } from './field'
import { aperture, environment, glow } from './light'
import { materials, particles } from './materials'
import { project, type View } from './view'

export { tracksFor, microPhase, type Phase } from './field'
export { hitMicro } from './view'

function trail(ctx: CanvasRenderingContext2D, view: View) {
  const { c, scene, target } = view
  if (!target || !scene.path.length) return
  const { x, y } = target.anchor
  const points = scene.path.map(([u, v, z]) => ({
    x: c.x + u * c.radius / (1 - z * .17), y: c.y + v * c.radius / (1 - z * .17),
  }))
  if (Math.hypot(points[0].x - x, points[0].y - y) < target.anchor.r * 1.25) return
  const stroke = ctx.createLinearGradient(points[0].x, points[0].y, x, y)
  stroke.addColorStop(0, '#ffecc500')
  stroke.addColorStop(.7, '#ffdb90bc')
  stroke.addColorStop(1, '#ffe9b7')
  const opacity = ctx.globalAlpha
  ctx.globalAlpha *= 1 - ease(.90, 1, scene.p)
  ctx.strokeStyle = stroke
  ctx.lineWidth = Math.max(1.2, c.radius * .008)
  ctx.beginPath()
  for (const point of points) ctx.lineTo(point.x, point.y)
  ctx.stroke()
  ctx.globalAlpha = opacity
}

function leaders(ctx: CanvasRenderingContext2D, view: View) {
  for (const label of view.labels) {
    const { anchor, x, y, width, size } = label
    const dx = x - anchor.x, dy = y - anchor.y
    const length = Math.hypot(dx, dy)
    if (length < .01) continue
    const inset = Math.min((width / 2 + 5) / Math.abs(dx), (size * .58 + 3) / Math.abs(dy))
    const start = (anchor.r + 2) / length
    if (inset + start >= 1) continue
    const selected = label === view.target
    ctx.strokeStyle = selected ? '#ffda89bc' : '#d1f1f680'
    ctx.lineWidth = selected ? 1.3 : .85
    ctx.beginPath()
    ctx.moveTo(anchor.x + start * dx, anchor.y + start * dy)
    ctx.lineTo(x - inset * dx, y - inset * dy)
    ctx.stroke()
  }
}

function annotations(ctx: CanvasRenderingContext2D, view: View) {
  const { target, labels, scene } = view
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  if (target) {
    const { x, y, r } = target.anchor
    const radius = r + Math.max(4, r * .25)
    const angle = .53 + scene.t * .48
    ctx.strokeStyle = '#ffdf97'
    ctx.lineWidth = 1.65
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.arc(x, y, radius, angle + i * tau / 3, angle + i * tau / 3 + 1.58)
      ctx.stroke()
    }
    if (target.marker.track === 'C') {
      ctx.fillStyle = '#fff7da'
      ctx.font = '650 ' + Math.max(10, r * 1.05) + 'px system-ui, sans-serif'
      ctx.fillText('C', x, y + .04 * r)
    }
  }
  for (const label of labels) {
    const selected = label === target
    const { x, y, marker, size } = label
    ctx.font = (selected ? 650 : 550) + ' ' + size + 'px system-ui, sans-serif'
    ctx.strokeStyle = marker.track === 'Ca' ? '#052138' : '#03111bd4'
    ctx.lineWidth = Math.max(2.5, size * .2)
    ctx.strokeText(marker.formula, x, y)
    ctx.fillStyle = selected ? '#ffdf97' : '#e2f5fa'
    ctx.fillText(marker.formula, x, y)
  }
}

export function createMicro() {
  const cache = materials()
  return {
    draw(ctx: CanvasRenderingContext2D, frame: LabFrame) {
      const zoom = frame.lens.zoom
      if (zoom <= .08 || frame.lens.radius <= 0) return
      const view = project(frame)
      ctx.save()
      try {
        aperture(ctx, frame, view)
        environment(ctx, frame, view)
        const alpha = ctx.globalAlpha
        ctx.globalAlpha = alpha * ease(.28, .71, zoom)
        const target = view.target?.anchor
        if (target) {
          glow(ctx, target.x, target.y, target.r * 3.35, '250,195,105', .26)
        }
        if (zoom >= .85) {
          trail(ctx, view)
          leaders(ctx, view)
        }
        if (zoom >= .28) {
          if (frame.quality === 'high') ctx.imageSmoothingQuality = 'medium'
          particles(ctx, view, cache, frame.quality === 'low')
        }
        ctx.globalAlpha = alpha * ease(.85, .99, zoom)
        if (zoom >= .85) annotations(ctx, view)
      } finally {
        ctx.restore()
      }
    },
    dispose() { cache.dispose() },
  }
}
