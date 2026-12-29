import type { LabFrame } from '../frame'
import type { View } from './view'
import { ease, mix, tau } from './field'
import { surfaceY } from './molecules'
import { solvent } from './solvent'

/** Deterministic defocus points. They are optical detail, never counted as ions. */
const specks = Array.from({ length: 128 }, (_, i) => {
  const phase = i * 2.39996323
  const d = .65 + Math.abs(Math.sin(i * 7.418)) * 1.25
  return { x: d * Math.cos(phase) * 1.24, y: d * Math.sin(phase), z: .5 + .5 * Math.cos(i * 19.146), phase }
})

export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, opacity: number) {
  if (opacity <= 0) return
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r)
  gradient.addColorStop(0, 'rgba(' + rgb + ',' + opacity + ')')
  gradient.addColorStop(.55, 'rgba(' + rgb + ',' + opacity * .27 + ')')
  gradient.addColorStop(1, 'rgba(' + rgb + ',0)')
  ctx.fillStyle = gradient
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}

function surface(ctx: CanvasRenderingContext2D, view: View, width: number) {
  const { x, y, radius: r } = view.c
  const level = y + r * surfaceY
  const { t } = view.scene
  const span = 1.63 * r
  const grad = ctx.createLinearGradient(0, level - r * 1.45, 0, level + .02 * r)
  grad.addColorStop(0, '#5d8a72')
  grad.addColorStop(.78, '#86a98f')
  grad.addColorStop(.99, '#c3d6bd')
  grad.addColorStop(1, '#eef4df')
  ctx.beginPath()
  ctx.moveTo(0, level)
  for (let i = 0; i <= 90; i++) {
    const u = -1 + i / 45
    const offset = .012 * r * (1 - u * u) * (Math.sin(11 * u - t) + .46 * Math.sin(24 * u + t * .6))
    ctx.lineTo(x + u * span, level + offset)
  }
  ctx.lineTo(width, level)
  ctx.lineWidth = Math.max(1.2, r * .008)
  ctx.strokeStyle = '#f8fcea'
  ctx.stroke()
  ctx.lineTo(width, 0)
  ctx.lineTo(0, 0)
  ctx.closePath()
  ctx.fillStyle = grad
  ctx.fill()
  ctx.save()
  const wash = ctx.createLinearGradient(0, level - r * .036, 0, level + r * .31)
  wash.addColorStop(0, '#f2ffe600')
  wash.addColorStop(.12, '#cfeec24d')
  wash.addColorStop(.39, '#b9e2ae24')
  wash.addColorStop(1, '#a8dca000')
  ctx.fillStyle = wash
  ctx.fillRect(0, level - r * .04, width, r * .36)
  // Refracted copies of the liquid edge displace and stretch under the crest.
  for (let n = 0; n < 3; n++) {
    const path = ctx.createLinearGradient(x - span, level, x + span, level)
    path.addColorStop(0, '#e4f7d400')
    path.addColorStop(.31 + .07 * Math.cos(.58 * t + n), '#f1fde04e')
    path.addColorStop(.56, '#fbfff026')
    path.addColorStop(.74, '#e6f5d263')
    path.addColorStop(1, '#e4f7d400')
    ctx.strokeStyle = path
    ctx.lineWidth = Math.max(.5, r * .004)
    ctx.beginPath()
    for (let i = 0; i <= 88; i++) {
      const u = i / 44 - 1
      const wave = Math.sin(10.8 * u - t + .24 * n) + .47 * Math.sin(23 * u + t * .6 + .18 * n)
      const offset = r * (.012 + n * .008 + .012 * wave + .018 * Math.sin(u * 4.1 + n + .77 * t))
      ctx.lineTo(x + span * u, level + offset)
    }
    ctx.stroke()
  }
  ctx.translate(x, level)
  ctx.scale(1, .09)
  glow(ctx, 0, 0, r * 1.16, '246,255,226', .4)
  ctx.restore()
}

/** Backlight, distant scatter and depth of field, all generated in camera space. */
export function environment(ctx: CanvasRenderingContext2D, frame: LabFrame, view: View) {
  const { width, height, quality } = frame
  const { x, y, radius: r } = view.c
  const { seed, t, cup } = view.scene
  const gas = cup.experiment === 'gas'
  const low = quality === 'low'
  const depth = ctx.createRadialGradient(x, y - .36 * r, 0, x, y, 2.7 * r)
  depth.addColorStop(0, '#6f9f82')
  depth.addColorStop(.37, '#4d7c62')
  depth.addColorStop(.75, '#305745')
  depth.addColorStop(1, '#213f32')
  ctx.fillStyle = depth
  ctx.fillRect(0, 0, width, height)
  glow(ctx, x - .77 * r, y - .91 * r, 1.41 * r, '222,244,200', .36)
  glow(ctx, x + 1.18 * r, y + .27 * r, 1.48 * r, '255,214,150', .15)
  if (!low) {
    ctx.save()
    ctx.translate(x - .64 * r, y - 1.53 * r)
    ctx.rotate(-.31 + .034 * Math.sin(.34 * t))
    ctx.scale(.124, 1)
    for (let n = 0; n < 4; n++) {
      glow(ctx, r * (n - 2.6) * 2.8, 0, (2.64 + .41 * Math.sin(n)) * r, '240,250,214', .085)
    }
    ctx.restore()
  }
  if (gas) surface(ctx, view, width)
  solvent(ctx, view, frame.lens.zoom, low)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < (low ? 38 : specks.length); i++) {
    const s = specks[i]
    const u = s.x + .079 * Math.cos(seed + s.phase + .266 * t)
    const v = s.y + .088 * Math.sin(seed + s.phase + .331 * t)
    if (gas && v < surfaceY + .07) continue
    const sx = x + r * u, sy = y + r * v
    if (sx < -.22 * r || sx > width + .22 * r || sy < -.22 * r || sy > height + .22 * r) continue
    const color = u > .5 && i % 3 ? '255,222,164' : '230,246,214'
    if (i % 4 === 0) {
      const size = mix(.026, .139, s.z) * r
      glow(ctx, sx, sy, size, color, .04 + .077 * s.z)
    } else {
      ctx.fillStyle = 'rgba(' + color + ',' + (.035 + .22 * s.z) + ')'
      ctx.beginPath()
      ctx.arc(sx, sy, Math.max(.36, r * (.002 + .004 * s.z)), 0, tau)
      ctx.fill()
    }
  }
  ctx.restore()
}

export function aperture(ctx: CanvasRenderingContext2D, frame: LabFrame, view: View) {
  const { width, height, lens } = frame
  const { x, y } = view.c
  const zoom = lens.zoom
  if (zoom >= .92) return
  // The outer glass camera is still moving towards exactly this centre.
  const end = Math.hypot(Math.max(x, width - x), Math.max(y, height - y))
  const radius = lens.radius * .32 * ease(.08, .46, zoom) + (end + 2) * ease(.28, .92, zoom) ** 2
  const strength = ease(.08, .32, zoom)
  ctx.fillStyle = 'rgba(24,46,36,' + .8 * ease(.21, .92, zoom) + ')'
  ctx.fillRect(0, 0, width, height)
  glow(ctx, x, y, Math.max(1, radius * 1.16), '246,255,228', .42 * strength)
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0, radius), 0, tau)
  ctx.strokeStyle = 'rgba(250,255,238,' + .64 * strength + ')'
  ctx.lineWidth = mix(1, 3.5, strength)
  ctx.stroke()
  ctx.clip()
  ctx.globalAlpha *= strength
}
