import * as T from 'three'
import { trap } from './waterworks/trap'
import { heater } from './waterworks/heater'
import { meter } from './waterworks/meter'
import { mixer } from './waterworks/mixer'
import type { Journey } from './journey'
import type { Assembly } from './plan'

/** Detail views use the same apartment datum and hydraulic state as the trace. */
export function createWaterworks(j:Journey):Assembly {
  const root=new T.Group()
  const parts:Partial<Record<'trap'|'heater'|'mixer'|'meter',Assembly>>={}
  const build={trap,heater,mixer,meter}
  let current:Assembly|undefined
  return {root,update(v){
    root.position.y=v.y
    const key=v.focus==='drain'?'trap':v.focus==='valve'?'meter':v.focus
    if(key!=='trap' && key!=='heater' && key!=='mixer'&&key!=='meter'){
      if(current)current.root.visible=false
      current=undefined
      return
    }
    const part=parts[key]??(parts[key]=build[key](root,j))
    if(part!==current) {
      if(current)current.root.visible=false
      current=part
      current.root.visible=true
    }
    current.update(v)
  }}
}
