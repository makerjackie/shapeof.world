import type { LabFrame } from '../frame'
import { bench, contact, sunlight } from './bench'
import { bottle, stream } from './bottle'
import { bubbles, foam } from './bubbles'
import { type Pen, Layer, mix, view } from './draw'
import { dye, liquid } from './liquid'
import { gasTube, substrate } from './materials'
import { snow } from './snow'
import { Vessel } from './vessel'
import { Volume } from './volume'

export { createSound } from './sound'
export { cloudFocus } from './snow'
export { hitBottle, pose } from './bottle'

/** Single owner for all offscreen resources. No autonomous timers or incremental simulation. */
export function createGlass() {
  const volume = new Volume()
  const room = new Layer()
  const sun = new Layer()
  const sprite = new Layer()
  const vessel = new Vessel()
  function draw(ctx: Pen, frame: LabFrame) {
    if (!frame.cups.length || frame.width < 1 || frame.height < 1) return
    const { zoom, center } = frame.lens
    const { focus } = frame.active
    ctx.save()
    if (zoom > 0) {
      ctx.fillStyle = '#20392c'
      ctx.fillRect(0, 0, frame.width, frame.height)
      const scale = 1 + 3 * zoom ** 1.5
      ctx.translate(mix(focus.x, center.x, zoom), mix(focus.y, center.y, zoom))
      ctx.scale(scale, scale)
      ctx.translate(-focus.x, -focus.y)
    }
    bench(ctx, frame, room)
    if (zoom < .5) sunlight(ctx, frame, sun)
    const row = frame.bottles ?? []
    for (const b of row) if (!b.front && !b.reach) bottle(ctx, b, frame.locale)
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
      foam(ctx, v, sprite)
      if (cup.reaction?.id === 'lime') gasTube(ctx, v, false)
      else stream(ctx, v, frame)
      vessel.draw(ctx, v, true, frame.dpr)
      ctx.restore()
    }
    // Standing in front, on their way, or held over the rim. The one in the hand comes last.
    for (const b of row) if (b.front && !b.reach) bottle(ctx, b, frame.locale)
    for (const b of [...row].sort((a, c) => a.reach - c.reach)) if (b.reach) bottle(ctx, b, frame.locale)
    ctx.restore()
  }
  function dispose() {
    room.dispose()
    sun.dispose()
    sprite.dispose()
    vessel.dispose()
    volume.dispose()
  }
  return { draw, dispose }
}
