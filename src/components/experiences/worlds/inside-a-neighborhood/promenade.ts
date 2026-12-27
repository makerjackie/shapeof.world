import * as T from 'three'
import { B1, type Assembly } from './plan'
import { smooth } from './model'
import { residentStep } from './walk'
import { settle, supper } from './household'
import { resident } from './tower/passenger'

export function createPromenade():Assembly {
  const root=new T.Group()
  const draw=resident(root)
  let cook:ReturnType<typeof resident>|undefined
  return {root,update(v){
    const t=v.person
    root.visible=t>=.215
    if(!root.visible)return
    const ground=t<.415?B1:t<.663?v.liftY:v.y
    const mat=smooth(t,.716,.720)*(1-smooth(t,.725,.73))
    const offset=t<.40?.024:.012+.011*mat-.009*smooth(t,.73,.736)+.024*smooth(t,.785,.789)
    // Picking either resident opens the system they are using in this shot.
    const owner=t<.265?'ev':t<.415?'garage':t<.663?'passenger':t<.704?'hall':
      t<.747?'door':t<.78?'living':t<.823?'ac':t<.933?'living':'tv'
    draw(ground+offset,t*90,t<.747?residentStep(t):settle(t),true,ground,owner)
    if(t>=.704) cook??=resident(root,true)
    cook?.(v.y+.002,t*90,supper(t),t>=.704,v.y,t<.868?'sink':'hob')
  }}
}
