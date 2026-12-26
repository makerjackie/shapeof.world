import { Group } from 'three'
import type { Journey } from './journey'
import type { Assembly } from './plan'
import { casing } from './climate/case'
import { loop } from './climate/loop'
import { outsideAir } from './climate/air'
import { climateOpen } from './climate/lens'

export function createClimate(j:Journey):Assembly {
  const root=new Group()
  root.userData.pick='outdoor'
  root.scale.setScalar(.001)
  const show=casing(root),circulate=loop(root),air=outsideAir(root)
  root.traverse(o=>{o.userData.stay=true})
  return {root,update(v){
    root.visible=v.focus==='outdoor'
    if(!root.visible)return
    const [x,y,z]=j.layout.p.outdoor
    root.position.set(x,y-.126,z+.002)
    const working=v.powered.ac
    show(climateOpen(j,v),j.track==='cooling'?1:v.progress,v.time,working)
    circulate(v.time,working);air(v.time,working)
  }}
}
