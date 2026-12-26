import { Group } from 'three'
import type { Journey } from './journey'
import type { Assembly } from './plan'
import { camera } from './publicData/camera'
import { pa } from './publicData/pa'
import { security } from './publicData/security'

const make={camera,pa,security}

/** Reuse the closeup if a route visits it twice. The main scene owns GPU teardown. */
export function createPublicData(j:Journey):Assembly {
  const root=new Group()
  const models:Partial<Record<keyof typeof make,Assembly>>={}
  let last:Assembly|undefined
  return {root,update(v) {
    const k=v.focus
    if(last)last.root.visible=false
    if(k!=='camera'&&k!=='pa'&&k!=='security')return
    if(!models[k]){
      const item=make[k](j)
      item.root.traverse(o=>{o.userData.stay=true})
      root.add(item.root)
      models[k]=item
    }
    last=models[k]!
    last.root.visible=true
    last.root.position.fromArray(j.layout.p[k])
    last.update(v)
  }}
}
