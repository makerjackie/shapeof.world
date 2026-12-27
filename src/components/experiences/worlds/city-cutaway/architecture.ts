import * as T from 'three'
import { Skin, Street } from './architecture-batch'
import { curtainWall, pavement, plateGlass, windowSpill } from './architecture-light'
import { commuters } from './architecture-life'
import { streetPrint } from './architecture-signs'
import { streetLevel } from './architecture-street'
import { towers, skyline } from './architecture-towers'
import { greenery } from './architecture-trees'

/** Surface and skyline have different parents: the pavement follows the cut, the horizon stays put. */
export function buildArchitecture(surface: T.Group, distant: T.Group, mobile: boolean) {
  const block = new T.Group()
  block.name = 'Tidewater Avenue · promenade and towers'
  surface.add(block)
  const site = new Street()
  const walk = new Skin(), roofs = new Skin()
  streetLevel(site, walk, mobile)
  towers(site, roofs, mobile)
  const foliage = greenery(site, mobile)
  const animateCrowd = commuters(block, site, mobile)
  const outlying = skyline(distant, curtainWall(), mobile)
  site.finish(block, mobile)
  walk.finish(block, 'Staggered granite paving', pavement(site))
  site.spill.finish(block, 'Night light through rain', windowSpill())
  roofs.finish(block, 'Terraces and lids', new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  site.glazing.finish(block, 'Curtain wall with recessed rooms', curtainWall())
  site.displays.finish(block, 'Shop fronts and bus stop', streetPrint())
  site.shopGlass.finish(block, 'Shop windows', plateGlass())
  site.leaves.finish(block, 'Palm fronds and planters', foliage.material)
  return {
    update(t: number, cut: number) {
      foliage.wind.value = t
      animateCrowd(t)
      outlying(cut)
    },
  }
}
