import type { LabFrame } from '../frame'
import { bench, contact } from './bench'
import { bubbles } from './bubbles'
import { type Pen, Layer, mix, view } from './draw'
import { dye, liquid } from './liquid'
import { pipette } from './pipette'
import { gasTube, substrate } from './materials'
import { snow } from './snow'
import { Vessel } from './vessel'
import { Volume } from './volume'

export { createSound } from './sound'
export { cloudFocus } from './snow'

/** Single owner for all offscreen resources. No autonomous timers or incremental simulation. */
export function createGlass() {
  const volume = new Volume()
  const room = new Layer()
  const sprite = new Layer()
  const vessel = new Vessel()
  function draw(ctx: Pen, frame: LabFrame) {
    if (!frame.cups.length || frame.width < 1 || frame.height < 1) return
    const { zoom, center } = frame.lens
    const { focus } = frame.active
    ctx.save()
    if (zoom > 0) {
      ctx.fillStyle = '#030811'
      ctx.fillRect(0, 0, frame.width, frame.height)
      const scale = 1 + 3 * zoom ** 1.5
      ctx.translate(mix(focus.x, center.x, zoom), mix(focus.y, center.y, zoom))
      ctx.scale(scale, scale)
      ctx.translate(-focus.x, -focus.y)
    }
    bench(ctx, frame, room)
    for (const cup of frame.cups) {
      if (!(cup.width > 0)) continue
      const v = view(cup, frame)
      ctx.save()
      ctx.translate(cup.cx, cup.bottom)
      ctx.scale(cup.width / 1000, cup.width / 1000)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      const color = dye(cup)
      contact(ctx, v, color.tone)
      vessel.draw(ctx, v, false, frame.dpr)
      liquid(ctx, v, color, () => {
        if (cup.reaction) substrate(ctx, v)
        if (cup.reaction?.id !== 'plate') snow(ctx, v, volume)
        bubbles(ctx, v, sprite)
      })
      if (cup.reaction?.id === 'lime') gasTube(ctx, v, false)
      else pipette(ctx, v, frame.width)
      vessel.draw(ctx, v, true, frame.dpr)
      ctx.restore()
    }
    ctx.restore()
  }
  function dispose() {
    room.dispose()
    sprite.dispose()
    vessel.dispose()
    volume.dispose()
  }
  return { draw, dispose }
}
