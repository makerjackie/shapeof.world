import type { LabFrame } from '../frame'
import { type Pen, type View, type Layer, clamp, down, glow, noise, oval, rect, stroke } from './draw'

/** A dark lab illuminated by a large cool softbox and a slender amber rim light. */
export function bench(p: Pen, frame: LabFrame, cache: Layer) {
  const { width, height, cups } = frame
  const low = frame.quality === 'low'
  const w = cups[0].width
  const x = (cups[0].cx + cups[cups.length - 1].cx) / 2
  const horizon = cups[0].bottom - .38 * w
  const k = Math.min(frame.dpr, (low ? 1040 : 1872) / Math.max(width, height))
  const image = cache.paint(
    [width, height, x, w, horizon, Number(low)].map(Math.round).join('/'),
    Math.ceil(width * k), Math.ceil(height * k), g => {
      g.scale(k, k)
      const span = width + 2
      rect(g, 0, 0, span, height + 2, down(g, 0, height, [
        [0, '#030914'], [.5, '#071925'], [.75, '#0b1924'], [1, '#03070e'],
      ]))
      glow(g, x - .29 * w, horizon - .85 * w, w * 1.92, w * 2.18, '#1064815f')
      glow(g, x - .65 * w, horizon - .24 * w, w, w * 1.95, '#43bfd146', .48, .10)
      glow(g, x + .80 * w, horizon - .43 * w, w * 1.23, w * 1.78, '#38719842')
      glow(g, x + 1.14 * w, horizon - .28 * w, w * .71, w * 1.23, '#ffa45a2b')
      // Soft, out-of-focus vertical reflections from the back of the bench.
      for (const [offset, breadth, tone] of [
        [-1.28, .52, '#06121d98'], [-.81, .18, '#426e862d'], [-.66, .065, '#89d6d531'],
        [-.18, .57, '#03101f90'], [.47, .38, '#336d852d'], [.74, .26, '#030a1492'],
        [1.02, .18, '#ffb06b32'], [1.35, .26, '#73d8ff29'],
      ] as const) {
        glow(g, x + offset * w, horizon - .37 * w, breadth * w, 1.54 * w, tone, .67)
      }
      glow(g, x, horizon, 2.16 * w, .41 * w, '#51889a4f')
      const falloff = Math.max(.66 * w, height - horizon)
      rect(g, 0, horizon - w * .085, span, height - horizon + w, down(g, horizon - w * .085, horizon + falloff, [
        [0, '#08142300'], [.038, '#0613209f'], [.063, '#0c2634f3'], [.093, '#142f3a'],
        [.32, '#0c1c27'], [.67, '#08121e'], [1, '#030810'],
      ]))
      glow(g, x - .33 * w, horizon + .12 * w, 1.61 * w, .39 * w, '#5ab3ba55')
      glow(g, x + .68 * w, horizon + .14 * w, .90 * w, .36 * w, '#e399572b')
      glow(g, x - .54 * w, horizon + .35 * w, .68 * w, .88 * w, '#22748c50', .53, .48)
      // A very shallow texture. Horizontal strokes get longer towards the camera.
      g.lineCap = 'round'
      const strokes = low ? 960 : 3520
      for (let batch = 0; batch < 6; batch++) {
        g.beginPath()
        for (let i = batch; i < strokes; i += 6) {
          const u = noise(i * 7 + 11)
          const x0 = noise(i * 7 + 12) * span
          const y0 = horizon + u * falloff
          const length = (1 + 37 * noise(i * 7 + 13) ** 3) * (.3 + u)
          g.moveTo(x0, y0)
          g.lineTo(x0 + length, y0)
        }
        stroke(g, batch % 3 ? '#b0f2ff0b' : '#0209112d', batch < 3 ? .5 : 1.05)
      }
      // The corners are deliberately kept quiet for the stage typography.
      const vignette = g.createRadialGradient(
        x, height * .53, w * .3, x, height * .53, Math.max(width * .72, height * .76, w * .7),
      )
      vignette.addColorStop(0, '#03081000')
      vignette.addColorStop(.46, '#02081314')
      vignette.addColorStop(1, '#02060dae')
      rect(g, 0, 0, span, height + 2, vignette)
    },
  )
  p.drawImage(image, 0, 0, width, height)
}

/** The contact is sharpest immediately ahead of the base. Colour follows the same liquid. */
export function contact(p: Pen, { cup, t, low }: View, tint: string | null) {
  const flicker = Math.sin(t * 1.5) * (2 + 8 * cup.stir)
  glow(p, -30, -25, 772, 186, '#01050bc4')
  glow(p, 252, 14, 747, 123, '#010408aa', .6, .098)
  glow(p, 0, -30, 537, 89, '#000309f0', .83)
  oval(p, 0, -53, 461, 65, '#01050d83')
  p.save()
  p.globalCompositeOperation = 'lighter'
  const transmission = 1 - .38 * clamp(cup.solid / .23)
  p.globalAlpha = transmission
  glow(p, -316, 43, 390, 85, tint ? tint + '48' : '#5cdae139', .52, -.064)
  glow(p, -441, 81, 501, 49, tint ? tint + '29' : '#51d4f822', .42, -.19)
  glow(p, 275, 34, 256, 62, tint ? tint + '4e' : '#db945135', .55, .12)
  glow(p, -407, -19, 150, 15, '#7cd3df59')
  glow(p, 421, -22, 170, 12, '#efb97545')
  if (!low) {
    glow(p, -362, 40 + flicker, 181, 12, '#bcffff52', .49, -.123)
    glow(p, -296, 72 + flicker, 246, 8, '#70d4f11d', .49, .015)
    glow(p, 351, 21 + flicker, 147, 6, '#fff7c929', .5, .137)
    glow(p, 320, 56, 19, 128, '#f7a46622', .6, -.33)
    glow(p, -352, 56, 26, 147, '#8ef8ff28', .6, .17)
  }
  p.restore()
}
