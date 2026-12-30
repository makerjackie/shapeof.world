import { Vector3, type PerspectiveCamera } from 'three'
import { actionReached, canClear, watchpoint, type Guide } from './director'
import { LIFT } from './levels'
import { floorAt, type StepId } from './story'
import type { XYZ } from './workshop'

export type Point = [step: StepId, label:string, at:XYZ]
/** Where the name of each layer stands on the cut face. */
const across: Record<string, number> = { office:-50, pile:-43, metro:-6, storm:10, sewer:7, water:-4, gas:-9, power:4, fiber:-7, soil:-9, rock:-32, road:3 }
// On a phone, follow the pipe runs in the centre, then the station to
// the west and finally the easternmost of the office's four piles.
const near: Record<string, number> = { office:-48, pile:-43, metro:-27, storm:10, sewer:-3.4, water:1, gas:-.5, power:5, fiber:6, soil:-13, rock:-38, road:1 }
const parts: Partial<Record<StepId,Point[]>>={
  lamp:[['lamp','变电箱',[12.83,11.9,8.9]],['lamp','电缆',[-3,7.52,10.2]]],
  tap:[['tap','给水',[-10.6,5.98,10.4]],['tap','污水',[-3.4,2.2,10.3]]],
  pile:[['pile','岩石',[-55,-21.4,10]],['pile','软土',[-37,-1.4,10]]],
  metro:[['metro','盾构隧道',[19.6,-8,10]],['metro','站台',[-6,-11.4,9.6]]],
  storm:[['storm','雨水口',[2.613,9.66,6.092]],['storm','雨水管',[9,4,10.2]]],
  tide:[['tide','排水口',[61.2,3.5,8.8]],['tide','水泵',[54.6,3,9.9]]],
  outfall:[['outfall','水泵',[56.2,3,9.9]],['outfall','雨水口',[2.6,9.7,6.1]]],
}
const gate: Point = ['metro','站口挡板',[-12.89,10.69,8.22]]
const landmarks:Point[]=[
  ['pile','楼和桩',[-50,-6,10]],
  ['metro','地铁',[-10,-10.4,9.6]],
  ['tap','水管',[-18,5.98,10.2]],
  ['outfall','泵站',[56.2,11.4,9.8]],
]
/** The same places on the end an upright phone can see. */
const corner:Point[]=[
  ['metro','地铁',[43,-10.4,9.6]],
  ['tap','水管',[37,5.98,10.2]],
  ['outfall','泵站',[56.2,11.4,9.8]],
]
/** An upright screen shows less of each side, so some names stand somewhere else. */
const narrow:typeof parts={
  tap:[['tap','给水',[-9.2,5.98,10.4]],['tap','污水',[-5.8,2.1,10.3]]],
  storm:[['storm','雨水口',[2.613,9.66,6.092]],['storm','雨水管',[5.5,4.24,10.2]]],
  metro:[['metro','盾构隧道',[19.5,-8,10]],['metro','站台',[5,-11.4,9.6]]],
  pile:[['pile','岩石',[-39,-18.6,10]],['pile','软土',[-37,-1.4,10]]],
}
export function pointsFor(p:Guide,upright=false):Point[]{
  if(p.detail||p.step==='street')return []
  if(p.step==='return')return upright?corner:landmarks
  if(p.step==='slice'){
    const at=floorAt(p.depth)
    return [[at.step,at.name,[(upright?near:across)[at.layer]??0,LIFT-at.depth,10.2]]]
  }
  const step=watchpoint(p)
  if(step==='metro'&&p.step!=='metro')return [[p.step,gate[1],gate[2]]]
  const list=(upright&&narrow[step])||parts[step]||[]
  if(canClear(p))return [[p.step,'清走落叶',list[0][2]],[p.step,list[1][1],list[1][2]]]
  if(step==='tide'&&actionReached(p))return list.slice(0,1).map(([,name,at])=>[p.step,name,at])
  return list.map(([,name,at])=>[p.step,name,at])
}

type Box = {x:number;y:number;r:number;b:number}
type Anchor = {x:number;y:number;width:number;height:number;out:boolean}
const meets=(a:Box,b:Box)=>a.x<b.r && a.r>b.x && a.y<b.b && a.b>b.y

/** The end-on phone view compresses the far end of the city. Reserve the
 * actual buttons first, then fit the names in free space around them. A
 * narrow label gap must never move a dot off its physical destination. */
export function locateNames(points:Anchor[],reserved:Box[],w:number,h:number) {
  const used=reserved.slice()
  const rect=(x:number,y:number,width:number,height:number):Box=>({x,y,r:x+width,b:y+height})
  const fits=(box:Box)=>box.x>=4&&box.r<=w-4&&box.y>=50&&box.b<=h-3&&!used.some(b=>meets(box,b))
  const placed:number[]=[]
  const shown=points.map(({x,y,out},i)=>{
    const dot=rect(x-20,y-20,40,40)
    if(out||!fits(dot))return false
    if(placed.some(j=>Math.hypot(points[j].x-x,points[j].y-y)<40))return false
    placed.push(i)
    return true
  })
  // Each button has a circular 40 px hit area. The captions have rectangular
  // bounds, so reserve the dots' full boxes when placing the text.
  for(const i of placed)used.push(rect(points[i].x-20,points[i].y-20,40,40))
  return points.map(({x,y,width,height},i)=>{
    if(!shown[i])return undefined
    const centre=Math.round(Math.max(7,Math.min(w-7-width,x-width/2)))
    const mid=Math.round(y-height/2)
    const left=x-21-width,right=x+21,top=y-21-height,bottom=y+21
    const locations=[[centre,top],[left,mid],[right,mid],[centre,bottom],
      [Math.max(7,x+10-width),top],[Math.min(x-10,w-7-width),bottom],
      [Math.min(x-10,w-7-width),top],[Math.max(7,x+10-width),bottom]]
    for(const [u,v] of locations){
      const box=rect(u,v,width,height)
      if(!fits(box))continue
      used.push(rect(u-3,v-3,width+6,height+6))
      return {x,y,caption:[u-x,v-y]}
    }
    return {x,y,caption:undefined}
  })
}

/** Project names into CSS pixels. Leave space for a fingertip and take the
 * real card and title space from a ResizeObserver. */
export function markers(container:HTMLElement, draw:()=>void) {
  const v=new Vector3()
  const reserved:Box[]=[]
  let sizes:[number,number][]=[]
  let dirty=true
  const stage=container.closest('.wk')
  const update=()=>{dirty=true}
  const observer=new ResizeObserver(()=>{update();draw()})
  const observed=new Set<Element>()
  const watch=(el:Element)=>{if(!observed.has(el)){observer.observe(el);observed.add(el)}}
  const refresh=()=>{
    if(!stage)return
    const b=stage.getBoundingClientRect()
    reserved.length=0
    // The canvas extends under the display cutout. Names stay clear of it.
    const insets=getComputedStyle(stage)
    const left=parseFloat(insets.getPropertyValue('--city-left'))
    const right=parseFloat(insets.getPropertyValue('--city-right'))
    if(left>0)reserved.push({x:0,y:0,r:left,b:b.height})
    if(right>0)reserved.push({x:b.width-right,y:0,r:b.width,b:b.height})
    sizes=[...container.querySelectorAll('.wk-pin span')].map(caption=>{
      watch(caption)
      const {width,height}=caption.getBoundingClientRect()
      return [Math.ceil(width),Math.ceil(height)]
    })
    for(const el of stage.querySelectorAll('.wk-title > :not(.wk-actions),.wk-title .wk-action,.wk-hint,.wk-transport,.wk-card,.wk-readout,.wk-tools,.wk-steps')){
      const rect=el.getBoundingClientRect()
      if(rect.width>1)reserved.push({x:rect.left-b.left,y:rect.top-b.top,r:rect.right-b.left,b:rect.bottom-b.top})
      watch(el)
    }
    for(const el of observed)if(!el.isConnected){observer.unobserve(el);observed.delete(el)}
    dirty=false
  }
  return {
    update,
    draw(camera:PerspectiveCamera,points:Point[],w:number,h:number,hide:boolean){
      if(!points.length)return
      if(dirty||sizes.length!==points.length)refresh()
      const projected=points.map((a,i)=>{
        v.set(...a[2]).project(camera)
        const x=Math.round(w*(v.x+1)*.5),y=Math.round(h*(1-v.y)*.5)
        const [width,height]=sizes[i]??[82,30]
        return {x,y,width,height,out:hide||v.z>1||v.z<-1}
      })
      locateNames(projected,reserved,w,h).forEach((pin,i)=>{
        const el=container.children[i] as HTMLElement|undefined
        if(!el)return
        const show=pin?'visible':'hidden'
        if(el.style.visibility!==show)el.style.visibility=show
        if(!pin)return
        const transform=`translate3d(${pin.x-20}px,${pin.y-20}px,0)`
        if(el.style.transform!==transform)el.style.transform=transform
        const offset=pin.caption?`translate(${pin.caption[0]}px,${pin.caption[1]}px)`:'none'
        if(el.style.getPropertyValue('--place')!==offset)el.style.setProperty('--place',offset)
        const opacity=pin.caption?'1':'0'
        if(el.style.getPropertyValue('--named')!==opacity)el.style.setProperty('--named',opacity)
      })
    },
    dispose(){observer.disconnect();observed.clear()},
  }
}
