import { Group } from 'three'
import type { Journey } from './journey'
import type { Assembly } from './plan'
import { alarm } from './safety/alarm'
import { sprinkler } from './safety/sprinkler'
import { alarmPanel } from './safety/panel'

const build={alarm,sprinkler,alarmPanel}

/** Build only the model being examined. Its geometry belongs to the scene. */
export function createSafety(j:Journey):Assembly {
  const root=new Group()
  const units:Partial<Record<keyof typeof build,Assembly>>={}
  let current:Assembly|undefined
  return {root,update(v){
    const k=v.focus
    if(current)current.root.visible=false
    if(k!=='alarm'&&k!=='sprinkler'&&k!=='alarmPanel')return
    if(!units[k]){
      const item=build[k](j)
      item.root.traverse(obj=>{obj.userData.stay=true})
      units[k]=item
      root.add(item.root)
    }
    current=units[k]!
    current.root.position.fromArray(j.layout.p[k])
    current.root.visible=true
    current.update(v)
  }}
}
