import * as T from 'three'
import type { Journey } from './journey'
import { group } from './kit'
import { dynamics, options, water, zoneTop } from './model'
import type { Assembly } from './plan'
import { paints } from './booster/cast'
import { headers } from './booster/headers'
import { machines } from './booster/machine'
import { vessel } from './booster/vessel'

export function createBooster(j:Journey):Assembly{
  const root=new T.Group()
  root.name='Booster station'
  root.position.fromArray(j.layout.p.pump)
  const station=group(root,[0,-1,0],'pump')
  const p=paints(),rack=machines(station,p)
  const updateVessel=vessel(station,p),updatePipes=headers(station,p,rack.pair)
  const fullScale=water({...options(),floor:zoneTop[2]},dynamics()).pressureSource
  root.traverse(o=>{o.userData.stay=true})
  let phase=0,last=0
  return {root,update(v){
    const supply=j.e.feed.pump
    const delivery=j.w.boosted&&j.w.total>0
    const refill=supply&&j.d.reserve<j.o.reserve
    const draw=delivery&&j.w.fromVessel
    const running=supply&&(delivery||refill)
    // The elapsed presentation time is independent of the accelerated balance.
    // The wheel stops at its last angle when power or demand disappears.
    if(v.time<last)phase=0
    if(running)phase+=Math.max(0,Math.min(v.dt,v.time-last))
    last=v.time
    rack.pair.visible=j.detail!=='impeller'
    rack.update(phase*2.73,running,supply)
    updatePipes(v.time,delivery,refill,draw)
    updateVessel(j.d.reserve,j.w.boosted?j.w.pressureSource/fullScale:undefined)
  }}
}
