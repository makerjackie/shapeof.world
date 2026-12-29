import * as T from 'three'
import { Skin, Street } from './architecture-batch'
import { curtainWall, pavement, plateGlass } from './architecture-light'
import { commuters } from './architecture-life'
import { streetPrint } from './architecture-signs'
import { streetLevel } from './architecture-street'
import { towers } from './architecture-towers'
import { greenery } from './architecture-trees'

export function buildArchitecture(surface: T.Group, mobile: boolean) {
  const block = new T.Group()
  block.name = 'Tidewater Avenue · promenade and towers'
  surface.add(block)
  const site = new Street()
  const walk = new Skin(), roofs = new Skin()
  streetLevel(site, walk, mobile)
  towers(site, roofs, mobile)
  const foliage = greenery(site, mobile)
  const animateCrowd = commuters(block, site, mobile)
  site.finish(block, mobile)
  walk.finish(block, 'Staggered granite paving', pavement(site))
  roofs.finish(block, 'Terraces and lids', new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  site.glazing.finish(block, 'Curtain wall with recessed rooms', curtainWall())
  site.displays.finish(block, 'Shop fronts and bus stop', streetPrint())
  site.shopGlass.finish(block, 'Shop windows', plateGlass())
  site.leaves.finish(block, 'Palm fronds and planters', foliage.material)
  return (t: number, raining: boolean) => {
    foliage.wind.value = t
    animateCrowd(t, raining)
  }
}
