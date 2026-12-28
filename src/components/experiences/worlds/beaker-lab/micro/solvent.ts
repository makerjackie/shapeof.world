import type { View } from './view'
import { mix, tau } from './field'
import { surfaceY } from './molecules'

/** Only the focus plane uses opaque ball-and-stick geometry. Each surrounding
 * water molecule is projected into soft circles of confusion with one O and
 * two H sites. No off-plane molecule is selectable or contributes to the ledger. */
function softSphere(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, oxygen: boolean, blur: number) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r)
  light.addColorStop(0, oxygen ? '#1d3f30' : '#7fa38c')
  light.addColorStop(.45 - .29 * blur, oxygen ? '#24483a' : '#9dbda5')
  light.addColorStop(.7 - .21 * blur, oxygen ? '#8d6a56' : '#c9dcc6')
  light.addColorStop(1, oxygen ? '#c27f6400' : '#dcecd400')
  ctx.fillStyle = light
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  const glint = ctx.createRadialGradient(x - .24 * r, y - .34 * r, 0, x - .24 * r, y - .34 * r, .55 * r)
  glint.addColorStop(0, '#fbfff0')
  glint.addColorStop(1, '#eafadb00')
  ctx.fillStyle = glint
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}

export function solvent(ctx: CanvasRenderingContext2D, view: View, zoom: number, low: boolean) {
  const { c, scene } = view
  const { x, y, radius: r } = c
  const { t, seed } = scene
  if (scene.cup.volume <= 0 || zoom < .34) return
  const alpha = ctx.globalAlpha
  const gas = scene.cup.experiment === 'gas'
  const scale = mix(.67, 1, zoom)
  // Fixed golden-angle distribution plus deterministic, depth-dependent parallax.
  for (let i = 0; i < (low ? 8 : 29); i++) {
    const phase = i * 2.39996323 + seed
    const z = .5 + .5 * Math.sin(9.96 * i + seed)
    const spread = (.92 + .98 * Math.abs(Math.cos(i * 7.675))) * (scale + (zoom - 1) * .42 * z)
    const u = Math.cos(phase) * spread + .09 * Math.sin(t * .34 + phase)
    const v = Math.sin(phase) * spread + .068 * Math.cos(t * .36 + phase)
    if (gas && v < surfaceY + .255) continue
    const depth = .047 + z ** 2 * .128
    const size = r * depth
    const cx = x + r * u, cy = y + r * v
    const tilt = Math.sin(seed + i * 6.161 + .126 * t) * .46
    const spin = (i / 7 + t * .017) * tau
    const focus = Math.min(1, Math.max(.35, (Math.hypot(u, v) - .67) * 1.58))
    const opacity = (.126 + .096 * z) * focus * alpha
    ctx.globalAlpha = opacity
    softSphere(ctx, cx, cy, size, true, z)
    for (const sign of [-1, 1]) {
      const a = spin + sign * .912
      const dx = 1.14 * size * Math.cos(a)
      const dy = 1.14 * size * Math.sin(a) * Math.cos(tilt)
      softSphere(ctx, cx + dx, cy + dy, size * .65, false, z)
    }
  }
  ctx.globalAlpha = alpha
}
