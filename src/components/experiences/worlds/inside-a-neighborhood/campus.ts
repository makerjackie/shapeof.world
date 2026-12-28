import * as T from 'three'
import { group } from './kit'
import { CH,garageVisible,type Assembly } from './plan'
import { parking } from './campus/parking'
import { rampsAndPit } from './campus/ramp'
import { equipment } from './campus/rooms'
import { services } from './campus/services'
import { familyCar } from './campus/vehicle'
import { neighbourhood } from './campus/blocks'
import { vegetation } from './campus/canopy'
import { laneMark } from './campus/lane'
import { paths } from './campus/paths'
import { garden } from './campus/garden'
import { gardenVisitor } from './campus/stroll'

export { drivePose } from './campus/drive'

// Split heavy procedural construction across browser turns. This also lets
// automatic module prefetch build the district while the flat is still usable.
const rest=()=>new Promise<void>(resolve=>{
  if(typeof requestIdleCallback==='function')requestIdleCallback(()=>resolve(),{timeout:52})
  else setTimeout(resolve,1)
})
// The street and the open ramp do not need 186 stalls, their cars or the
// power plant. Build these only on heading below or during the normal tour's
// existing warm-up. The ramp, trench, pumps and water belong to both views.
export async function createCarPark():Promise<Assembly> {
  const root=new T.Group()
  const car=familyCar(root)
  const lane=laneMark(root)
  await rest()
  const deck=parking(root)
  await rest()
  const plant=equipment(root)
  return {root,update(v){car(v);lane(v);deck(v);plant(v)}}
}

export async function createCampus():Promise<Assembly> {
  const root=new T.Group()
  const land=group(root), underground=group(root), roof=group(land)
  const above=group(land), approach=group(root)
  const ramps=rampsAndPit(approach,land)
  await rest()
  const racks=services(underground,roof)
  await rest()
  const roads=paths(above)
  await rest()
  const trees=vegetation(above,roads.reserve)
  await rest()
  const yard=garden(above)
  const visit=gardenVisitor(above,underground)
  await rest()
  const blocks=neighbourhood(above)
  return { root,update(v){
    const map=v.focus==='lane'
    const inside=v.camera[1]<-1.5 || v.place==='drive'&&!map
    const below=v.place==='garage'||!!(v.mask&CH.below)||map&&v.drive>.087
    land.visible=inside||!below||v.rise>.001
    land.position.y=v.rise*15
    above.visible=v.camera[1]>-1.45||v.place==='drive'&&v.drive<.369||v.rise>.001
    underground.visible=garageVisible(v)
    ramps(v)
    visit(v)
    if(land.visible&&above.visible){
      roads.update(v)
      trees(v)
      blocks(v)
      yard(v)
    }
    if(underground.visible)racks(v)
  }}
}
