import { dialPainter } from './dial'
import { exposureAt, focusLayout, imageCentre, sequence } from './focus'
import { clamp, ease } from './model'
import { COUNT } from './story'

export type Ctx = CanvasRenderingContext2D

export function glow(c: Ctx, x: number, y: number, r: number, rgb: string, strength: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, 'rgba(' + rgb + ',' + strength + ')')
  g.addColorStop(0.23, 'rgba(' + rgb + ',' + strength * 0.412 + ')')
  g.addColorStop(0.57, 'rgba(' + rgb + ',' + strength * 0.133 + ')')
  g.addColorStop(1, 'rgba(' + rgb + ',0)')
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}

/** The initial PSFs are cut from the NIRCam mosaic. Only the last star
 * uses the diffraction model, to separate stacking from phasing. */
export function starlight() {
  const dial = dialPainter()
  return (
    c: Ctx,
    w: number,
    h: number,
    turns: number,
    atlas: HTMLImageElement | undefined,
    psf: HTMLImageElement | undefined,
    flash: number,
  ) => {
    const field = focusLayout(w, h)
    const { x, y, diameter } = field
    const { pile, lock, guide } = exposureAt(turns)
    const size = clamp(field.field * 0.05, 18, 52)
    const opacity = c.globalAlpha
    c.fillStyle = '#040406'
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'lighter'
    glow(c, x, y, diameter * 0.66, '113,123,160', 0.042)
    for (let i = 0; i < COUNT; i++) {
      const k = sequence[i],
        a = turns - i
      if (a >= 1) continue
      const p = imageCentre(i, turns, field)
      const active = +!!(a >= 0)
      const span = size * (1.16 + 0.275 * active)
      const tint = active ? '255,166,59' : '186,208,255'
      glow(c, p.x, p.y, span * 1.41, tint, active ? 0.35 : 0.093)
      glow(c, p.x, p.y, span * 0.49, tint, active ? 0.65 : 0.33)
      if (atlas) {
        c.drawImage(atlas, (k % 6) * 80, Math.floor(k / 6) * 80, 80, 80, p.x - span / 2, p.y - span / 2, span, span)
      } else glow(c, p.x, p.y, span * 0.24, '255,255,255', 0.98)
    }
    if (guide > 0) {
      // Leave room at the centre of the target for the incoming light.
      c.globalAlpha = opacity * guide
      c.lineWidth = 1.1
      c.strokeStyle = '#eec985b5'
      c.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * 0.5 * i
        const r = size * 0.57 + 6
        c.moveTo(x + r * Math.cos(a + 0.41), y + r * Math.sin(a + 0.41))
        c.arc(x, y, r, a + 0.41, a + 1.16)
      }
      c.stroke()
    }
    if (pile > 0) {
      const fraction = turns / COUNT
      c.globalAlpha = opacity * pile
      glow(c, x, y, size * (1.8 + fraction * 1.3), '155,179,246', 0.22 + 0.23 * fraction)
      glow(c, x, y, size * (0.86 + fraction * 0.58), '254,232,191', 0.55 + fraction * 0.31)
      glow(c, x, y, size * (0.234 + fraction * 0.138), '255,254,240', 0.98)
      if (atlas) {
        const span = size * 1.13
        c.drawImage(atlas, 240, 0, 80, 80, x - span / 2, y - span / 2, span, span)
      }
    }
    if (lock > 0) {
      c.globalAlpha = opacity * lock
      const d = diameter * (0.9 + lock * 0.1 + flash * 0.19)
      glow(c, x, y, d * 0.55, '136,168,232', 0.24 + 0.6 * flash)
      glow(c, x, y, d * 0.267, '251,183,111', 0.31 + flash * 0.58)
      glow(c, x, y, d * 0.144, '255,250,232', 0.636 + flash * 0.31)
      if (psf) c.drawImage(psf, x - d / 2, y - d / 2, d, d)
      if (flash > 0) {
        c.globalAlpha *= ease(0, 1, flash)
        glow(c, x, y, d * 0.272, '255,247,226', 1)
      }
    }
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = opacity
    dial(c, field.dial, turns)
  }
}
