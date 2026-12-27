import { Group } from 'three'
import type { Journey } from './journey'
import type { Assembly } from './plan'
import { cable } from './boundary/cable'
import { supply } from './boundary/supply'
import { drain } from './boundary/drain'
import { isEdge, type Edge } from './boundary/lens'
import { finishes } from './boundary/street'

/** Cutaways share three small procedural road textures. Allocate geometry
 * once per visited branch and update only the active diagram. */
export function createBoundary(j:Journey):Assembly {
  const root=new Group()
  const units:Partial<Record<Edge,Assembly>>={}
  let finish:ReturnType<typeof finishes>|undefined
  let current:Assembly|undefined
  return {root,update(v){
    if(current)current.root.visible=false
    const k=v.focus
    if(!isEdge(k))return
    if(!units[k]){
      finish??=finishes()
      const item=k==='inlet'?supply(j,finish)
        :k==='grid'||k==='isp'?cable(j,k,finish)
        :drain(j,k==='outfall',finish)
      item.root.userData.pick=k
      item.root.traverse(o=>{o.userData.stay=true})
      units[k]=item
      root.add(item.root)
    }
    current=units[k]!
    current.root.position.fromArray(j.layout.p[k])
    current.root.visible=true
    current.update(v)
  }}
}
