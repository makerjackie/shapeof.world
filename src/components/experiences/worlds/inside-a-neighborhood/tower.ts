import * as T from 'three'
import { group } from './kit'
import { CH, type Assembly, type Frame } from './plan'
import { envelope, typicalFloors } from './tower/facade'
import { contextWeight } from './tower/joint'
import { lowerDeck, structure } from './tower/frame'
import { cutShaft, makeHall, porch } from './tower/hall'
import { makeLift } from './tower/lift'
import { roof } from './tower/roof'
import { foundation, forces, reinforcement } from './tower/foundation'
import { flightStack } from './tower/stairs'

/** A single physical tower. Lazily open the assembly at the scale the visitor needs. */
export function createTower():Assembly{
  const root=new T.Group()
  function level(label:string, setup:(parts:T.Group)=>(v:Frame)=>void){
    const parts=group(root)
    parts.name=label
    let draw:undefined|((v:Frame)=>void)
    return (v:Frame,shown:boolean,compensate=false)=>{
      parts.visible=shown
      if(!shown)return
      draw??=setup(parts)
      parts.position.y=compensate?-root.position.y:0
      draw(v)
    }
  }
  const foot=level('pile raft',foundation)
  const loads=level('additional weight',forces)
  const bars=level('reinforcement',reinforcement)
  const skin=level('tower exterior',g=>{
    const shell=envelope(g), gate=porch(g), terrace=roof(g)
    return v=>{shell(v);gate(v);terrace(v)}
  })
  const dressed=level('apartments',g=>{typicalFloors(g);return ()=>{}})
  const concrete=level('tower frame',structure)
  const ceiling=level('B1 ceiling',g=>{lowerDeck(g);return ()=>{}})
  const stairs=level('stair flights',g=>{flightStack(g);return ()=>{}})
  const basement=level('B1 hall',g=>makeHall(g,true))
  const door=level('landing',g=>makeHall(g,false))
  const elevator=level('traction lift',g=>{
    const hall=cutShaft(g), lift=makeLift(g)
    return v=>{hall(v);lift(v)}
  })
  return {root,update(v){
    const k=v.focus
    const inCore=v.place==='core'
    const hall=inCore&&(k==='hall'||k==='stairs'||k==='fireLift'||k==='core'||k==='landing'||k==='door')
    const shaft=inCore&&!hall
    const garage=v.place==='garage'||v.place==='drive'
    const site=v.place==='site'
    const below=(v.mask&CH.below)!==0
    const under=garage||(site&&(v.rise>0||below||v.camera[1]<-1.3))
    const above=v.place==='tower'||(site&&(!below||v.rise>.001))
    const bare=(v.mask&CH.structure)!==0||v.place==='footing'
    const seeFrame=v.place==='footing'||above&&(bare||v.cut>.001)
    const cutaway=above&&v.cut>.001&&!bare
    const presence=contextWeight(v),zoom=presence<1
    bars(v,zoom)
    foot(v,!site&&!zoom&&(bare||cutaway)&&(seeFrame||v.place==='footing'))
    loads(v,!zoom&&bare&&(k==='weight'||k==='foundation'||k==='footing'))
    skin(v,above&&!bare)
    dressed(v,cutaway)
    concrete(v,seeFrame&&presence>0)
    ceiling(v,(site&&!bare&&(!below||v.rise>.001))||garage&&v.camera[1]<-1.30&&v.rise<.001)
    stairs(v,shaft||seeFrame&&!zoom)
    basement(v,under,true)
    door(v,hall)
    elevator(v,shaft)
  }}
}
