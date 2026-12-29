import * as T from 'three'
import { group } from './kit'
import { garageVisible, RISE, type Assembly, type Frame } from './plan'
import { parking } from './campus/parking'
import { rampsAndPit } from './campus/ramp'
import { equipment } from './campus/rooms'
import { services } from './campus/services'
import { familyCar } from './campus/vehicle'
import { neighbourhood } from './campus/blocks'
import { vegetation } from './campus/canopy'
import { paths } from './campus/paths'
import { garden } from './campus/garden'
import { square } from './campus/plaza'

// Hand the page back to the browser between two large pieces of geometry.
const rest = () => new Promise<void>(resolve => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 52 })
  else setTimeout(resolve, 1)
})

/** The car park under the garden. Only built when somebody goes there or lifts the lawn. */
export async function createCarPark(): Promise<Assembly> {
  const root = new T.Group(), car = familyCar(root)
  await rest()
  const deck = parking(root)
  await rest()
  const plant = equipment(root)
  return { root, update(v) { car(v); deck(v); plant(v) } }
}

export type Campus = Assembly & { ground: T.Group }
export async function createCampus(): Promise<Campus> {
  const root = new T.Group()
  const land = group(root), underground = group(root), roof = group(land)
  const above = group(land), approach = group(root)
  const ramps = rampsAndPit(approach, land)
  await rest()
  const racks = services(underground, roof)
  await rest()
  const roads = paths(above)
  await rest()
  const trees = vegetation(above, roads.reserve)
  await rest()
  const yard = garden(above)
  square(above)
  await rest()
  const blocks = neighbourhood(above)
  return { root, ground: above, update(v: Frame) {
    const inside = v.camera[1] < -1.5 || v.place === 'drive'
    const below = v.place === 'garage'
    land.visible = inside || !below || v.rise > .001
    land.position.y = v.rise * RISE
    // Pipes and cable trays hang from the slab, so they leave with it.
    underground.position.y = v.rise * RISE
    above.visible = v.camera[1] > -1.45 || v.place === 'drive' && v.drive < .369 || v.rise > .001
    underground.visible = garageVisible(v)
    ramps(v)
    if (land.visible && above.visible) { roads.update(v); trees(v); blocks(v); yard(v) }
    if (underground.visible) racks(v)
  } }
}
