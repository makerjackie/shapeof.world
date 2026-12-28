import type { Step } from '~/components/experiences/world-kit'
import type { Chapter } from '../model'
import type { Session } from '../session'
import { locateOutline, outline, visitOutline, orderFor, selectStep } from './order'
import { names } from './words'

/** The visitor has opted into this smaller network. Keep the usual controls
 * and navigation semantics, including the previous arrow and cinema mode.
 * The default guided path stays short when this drill-down is closed. */
export function detailSteps(ui:Session,primary:Step<Chapter>[]) {
  const {lab:{s,signal},copy:{line},set}=ui
  if(!s.depth)return {steps:primary,now:s.at}
  const layer=orderFor(s.layer)
  const here=primary.findIndex(i=>i.id==='machine')+1
  const ids=['','path40','pathLayer','pathHead','pathOp'+(signal?.index??0)]
  const step=(key:number,title:string):Step<Chapter>=>({
    id:ids[key],title,chapter:'store',seconds:5,
    enter:()=>set({depth:key as 1|2|3,shown:true,focus:false}),
  })
  if(s.tour===3 && s.depth>=3){
    const key=locateOutline(s.layer,s.signal)
    const path:Step<Chapter>[]=outline.map(({layer,name},i)=>({
      id:'waypoint'+i,title:'L'+layer+' · '+line(...names[name]),chapter:'store',seconds:5,
      enter:()=>set({...visitOutline(i),focus:false}),
    }))
    return {now:s.depth===3?ids[3]:'waypoint'+key,steps:[...primary.slice(0,here),
      step(1,line('40 层实算','Run 40 layers')),...path,
      step(3,line('读出六个分数','Read six scores')),...primary.slice(here)]}
  }
  // Keep only this layer's operations in the site menu. In full-playback
  // mode one neighbour at each end takes Next / Previous across the seam.
  const around=(id:number):Step<Chapter>[]=>{
    if(!s.tour||!signal||id<0||id>=40)return []
    const path=orderFor(id)
    const n=id<s.layer?path.length-1:0
    return [{id:'adjacent'+id,chapter:'store',title:'L'+id+' · '+line(...names[path[n]]),seconds:4,
      enter:()=>set({...selectStep(n),layer:id,depth:4,focus:false})}]
  }
  const extra=[
    step(1,line('40 层实算','Run 40 layers')),
    step(2,line('打开 ','Open ')+'L'+s.layer),
    ...around(s.layer-1),
    ...layer.map((name,i):Step<Chapter>=>({
      id:'pathOp'+i,chapter:'store',title:'L'+s.layer+' · '+line(...names[name]),seconds:4,
      enter:()=>set({...selectStep(i),depth:4,focus:false}),
    })),
    ...around(s.layer+1),
    step(3,line('读出六个分数','Read six scores')),
  ]
  return {now:ids[s.depth],steps:[...primary.slice(0,here),...extra,...primary.slice(here)]}
}
