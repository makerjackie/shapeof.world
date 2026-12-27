import * as T from 'three'
import type { Assembly } from './plan'
import type { Journey } from './journey'
import { socket } from './electric/socket'
import { gauge } from './electric/gauge'
import { board } from './electric/board'
import { meter } from './electric/meter'
import { transformer } from './electric/transformer'

/** Only construct the selected instrument. Cached children are disposed by the scene. */
export function createElectric(j:Journey):Assembly {
  const root=new T.Group()
  const build:Record<string,(j:Journey)=>Assembly>={socket,gauge,main:board,meterPower:meter,transformer}
  const parts=new Map<string,Assembly>()
  let current:Assembly|undefined
  return {
    root,
    update(v) {
      const k=v.focus
      if(current)current.root.visible=false
      if(!Object.hasOwn(build,k))return
      current=parts.get(k)
      if(!current){
        current=build[k](j)
        root.add(current.root)
        parts.set(k,current)
      }
      const view=current.root
      view.visible=true
      view.position.fromArray(j.layout.p[k==='gauge'?'socket':k])
      view.scale.setScalar(.001)
      view.rotation.y=k==='socket'?Math.PI/2:k==='meterPower'?Math.PI:0
      current.update(v)
    },
  }
}
