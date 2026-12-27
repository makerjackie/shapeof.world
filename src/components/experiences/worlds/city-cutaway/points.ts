import { Vector3, type PerspectiveCamera } from 'three'
import { actionReached, canClear, watchpoint, type Guide } from './director'
import type { StepId } from './story'
import type { XYZ } from './workshop'

export type Point = [step: StepId, label:string, at:XYZ]
const pump: Point = ['outfall','排水泵',[55.91,2.362,6.478]]
const gate: Point = ['metro','站口挡板',[-12.89,10.69,8.22]]
const part: Partial<Record<StepId,Point>>={
  inlet:['inlet','雨水口',[2.61,9.6,6.1]],
  outfall:pump,
  tap:['tap','水龙头',[-7.954,10.87,8.041]],
  source:['source','滤池',[-82,7.71,-10]],
  sewer:['sewer','曝气池',[-70.8,-.25,-1.4]],
  lamp:['lamp','箱式变电站',[12.831,10.97,8.43]],
  generator:['generator','发电机',[89.4,5.95,8.18]],
  cooling:['cooling','冷站',[-36.5,2.86,7.98]],
  gas:['gas','燃气表',[24.348,3.724,7.184]],
  fiber:['fiber','光纤',[-3.29,6.71,8.23]],
  metro:['metro','地铁',[-9.5,-10.6,7.13]],
  waste:['waste','转运箱',[114.65,3.86,7.36]],
  furnace:['furnace','垃圾储坑',[86.6,4.872,-12.072]],
  storm:['storm','雨水口',[2.613,9.66,6.092]],
  tide:['tide','河岸排口',[62.15,-4.39,8.38]],
}
const section:Point[]=[
  ['inlet','雨水口',[2.617,6.84,8.419]],
  ['metro','地铁',[-9.5,-10.344,7.719]],
  ['lamp','路灯',[7.5,18.1,4.88]],
  ['gas','燃气调压',[25.33,3.352,7.154]],
  ['cooling','冷站',[-34,4.159,7.946]],
  ['tap','水龙头',[-7.65,10.614,8.022]],
]
const landmarks:Point[]=[
  ['source','水库',[-108,6.6,-14.5]],
  ['slice','街区',[1,10.6,5.64]],
  ['generator','电厂',[99,9,2]],
  ['outfall','泵站',[59.97,-1.08,7.02]],
]
export function pointsFor(p:Guide):Point[]{
  if(p.detail) return []
  if(p.step==='return' && p.acted)return landmarks
  if(p.step==='slice')return p.spread>.84?section:[]
  const step=watchpoint(p)
  if(step==='metro'&&(p.acted||p.gate))return [[p.step,gate[1],gate[2]]]
  if(step==='tide' && (p.away||!actionReached(p)))return [[p.step,'泵站排水管',[62.175,-1.23,5.77]]]
  const selected=part[step]
  if(selected && canClear(p))return [[p.step,'清理雨水口',selected[2]]]
  return selected?[[p.step,selected[1],selected[2]]]:[]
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

/** Project hotspots into CSS pixels. Ignore occluded controls and leave space
 * for a fingertip; take the real card and title space from a ResizeObserver. */
export function markers(container:HTMLElement) {
  const v=new Vector3()
  const previous:number[]=[]
  const reserved:Box[]=[]
  const captions:[number,number][]=[]
  let dirty=true
  const stage=container.closest('.wk')
  const update=()=>{dirty=true}
  const observer=new ResizeObserver(update)
  const observed=new Set<Element>()
  const refresh=()=>{
    if(!stage)return
    const b=stage.getBoundingClientRect()
    reserved.length=0
    // The world canvas extends under the display cutout. A projected
    // landmark must remain at its physical anchor, with its label in view.
    const insets=getComputedStyle(stage)
    const left=parseFloat(insets.getPropertyValue('--city-left'))
    const right=parseFloat(insets.getPropertyValue('--city-right'))
    if(left>0)reserved.push({x:0,y:0,r:left,b:b.height})
    if(right>0)reserved.push({x:b.width-right,y:0,r:b.width,b:b.height})
    const map=container.classList.contains('city-map')
    captions.length=0
    if(map)for(const caption of container.querySelectorAll('.wk-pin span')){
      const {width,height}=caption.getBoundingClientRect()
      captions.push([Math.ceil(width),Math.ceil(height)])
      if(!observed.has(caption)){observer.observe(caption);observed.add(caption)}
    }
    const title=map?'.wk-title > :not(.wk-actions),.wk-title .wk-action,.wk-hint':'.wk-title'
    for(const el of stage.querySelectorAll(title+',.wk-transport,.wk-card,.wk-readout,.wk-tools,.wk-steps')){
      const rect=el.getBoundingClientRect()
      if(rect.width>1)reserved.push({x:rect.left-b.left,y:rect.top-b.top,r:rect.right-b.left,b:rect.bottom-b.top})
      if(!observed.has(el)){observer.observe(el);observed.add(el)}
    }
    for(const el of observed)if(!el.isConnected){observer.unobserve(el);observed.delete(el)}
    dirty=false
  }
  return {
    update,
    draw(camera:PerspectiveCamera,points:Point[],w:number,h:number,hide:boolean){
      if(!points.length)return
      if(dirty)refresh()
      if(points===landmarks){
        const projected=points.map((a,i)=>{
          v.set(...a[2]).project(camera)
          const x=Math.round(w*(v.x+1)*.5),y=Math.round(h*(1-v.y)*.5)
          const [width,height]=captions[i]??[82,30]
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
        return
      }
      previous.length=0
      const label=points.length>1
      const xPad=label?46:26,yPad=label?50:25
      for(let i=0;i<points.length;i++){
        const el=container.children[i] as HTMLElement|undefined
        if(!el)continue
        v.set(...points[i][2]).project(camera)
        const x=Math.round(w*(v.x+1)*.5),y=Math.round(h*(1-v.y)*.5)
        let out=hide||v.z>1||v.z<-1||x<xPad||x>w-xPad||y<yPad+44||y>h-54
        for(const b of reserved)if(x+xPad>b.x && x-xPad<b.r && y+20>b.y && y-yPad<b.b)out=true
        for(let j=0;j<previous.length;j+=2)if(Math.abs(previous[j]-x)<92 && Math.abs(previous[j+1]-y)<71)out=true
        const show=out?'hidden':'visible'
        if(el.style.visibility!==show)el.style.visibility=show
        if(!out){
          const transform=`translate3d(${x-20}px,${y-20}px,0)`
          if(el.style.transform!==transform)el.style.transform=transform
          previous.push(x,y)
        }
      }
    },
    dispose(){observer.disconnect();observed.clear()},
  }
}
