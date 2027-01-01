import * as T from 'three'
import type { Bay, Chest } from '~/lib/cabinet'
import { isPiece, bays } from '~/lib/cabinet'
import { tray, margin, trayDepth, footWidth, seat, napBelow } from './placement'
import rooms from './setting'
import type { Room } from './model'
import craft from './art/craft.webp?url&no-inline'
import nature from './art/nature.webp?url&no-inline'

// Both atlases are contact prints of the models. See scripts/cabinet/outlines.mjs.
export async function traces(chest: Chest) {
  const atlas = await new T.TextureLoader().loadAsync(chest === 'craft' ? craft : nature)
  atlas.flipY = false
  return atlas
}

export function imprint(id: Bay, dim: number[]) {
  const [x, b, t, span] = dim
  const mark = tray(id) ? t - napBelow : 0
  return new T.Vector4(x, tray(id) ? -trayDepth : (b + t) * 0.5, span * margin * 0.5, mark)
}

export function stands(format: Room) {
  const setting = rooms[format]
  return bays[setting.chest].map((id) => {
    const dim = setting.places[id]
    if (!isPiece(id) || tray(id)) return new T.Vector4(0, 0, 0, 0)
    const [x, low, , size] = dim
    const { z } = seat(id, dim)
    const width = footWidth(id, size)
    return new T.Vector4(x, low, z, width ? width * 0.5 : id === 'typhoon-eye' ? 0 : Math.min(size * 0.412, 61))
  })
}
