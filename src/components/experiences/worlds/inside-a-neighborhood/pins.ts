import { Vector3, type PerspectiveCamera } from 'three'
import type { Guide, Live } from './director'
import { binX, collectionPoint, floorY, RISE, type Frame, type P } from './plan'
import { motion, returnX, liftX } from './tower/mechanics'
import { reachOf, MAIN_MPA } from './waterline'
import { CUT } from './soil'

export type PinId = 'pump' | 'reach' | 'top' | 'car' | 'weight' | 'lawn' | 'bays' | 'soil' | 'crest' | 'paper' | 'food' | 'tube' | 'tissue'
const names: Record<PinId, string> = {
  pump: '加压泵', reach: '九楼', top: '二十四楼', car: '轿厢', weight: '对重', lawn: '草地', bays: '车位',
  soil: '泥土', crest: '车库入口', paper: '造纸厂', food: '堆肥', tube: '专门处理', tissue: '焚烧发电',
}
const bins: PinId[] = ['paper', 'food', 'tube', 'tissue']
/** What is named in the picture. Nothing on the first screen, and never more than four at a time. */
export function pinsFor(p: Guide): { id: PinId; label: string }[] {
  const list: PinId[] = p.detail ? [] :
    p.step === 'water' ? p.acted ? ['pump', 'reach'] : ['pump', 'top'] :
    p.step === 'lift' ? ['car', 'weight'] :
    p.step === 'garden' && p.acted ? ['lawn', 'bays'] :
    p.step === 'storm' && p.spot === 'site' ? ['soil', 'crest'] :
    p.step === 'waste' && p.acted ? bins : []
  return list.map(id => ({ id, label: names[id] }))
}
/** Where each name points, in this very frame. */
export function pinAt(id: PinId, live: Live, f: Frame): P {
  switch (id) {
    case 'pump': return [15.2, 3.7, 9.8]
    case 'reach': return [6.6, floorY(reachOf(MAIN_MPA)) + 1.4, 6.9]
    case 'top': return [6.6, floorY(24) + 1.4, 6.9]
    case 'car': return [liftX, f.liftY + 1.2, -7.9]
    case 'weight': return [returnX, motion(f.liftY, 0).counterweight + 1.2, -8.6]
    case 'lawn': return [50, .4 + f.rise * RISE, 29.5]
    case 'bays': return [41, -4.2, 36]
    case 'soil': return [CUT[0] + 1.6, CUT[1] + .8, CUT[2] + 3.85]
    case 'crest': return [-38.4, .5, 43.6]
    default: {
      const i = bins.indexOf(id)
      return [collectionPoint[0] + binX(i), 1.52 + (live.action > .2 + i * .18 ? 0 : -60), collectionPoint[2] + .5]
    }
  }
}
type Box = {x:number;y:number;r:number;b:number}
type Anchor = {x:number;y:number;width:number;height:number;out:boolean}
const meets=(a:Box,b:Box)=>a.x<b.r && a.r>b.x && a.y<b.b && a.b>b.y

/** Reserve the actual buttons first, then fit the names in the free space
 * around them. A narrow gap must never move a dot off what it points at. */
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
export function markers(container:HTMLElement) {
  const v=new Vector3()
  const reserved:Box[]=[]
  let sizes:[number,number][]=[]
  let dirty=true
  const stage=container.closest('.wk')
  const update=()=>{dirty=true}
  const observer=new ResizeObserver(update)
  const observed=new Set<Element>()
  const watch=(el:Element)=>{if(!observed.has(el)){observer.observe(el);observed.add(el)}}
  const refresh=()=>{
    if(!stage)return
    const b=stage.getBoundingClientRect()
    reserved.length=0
    // The canvas extends under the display cutout. Names stay clear of it.
    const insets=getComputedStyle(stage)
    const left=parseFloat(insets.getPropertyValue('--nh-left'))
    const right=parseFloat(insets.getPropertyValue('--nh-right'))
    if(left>0)reserved.push({x:0,y:0,r:left,b:b.height})
    if(right>0)reserved.push({x:b.width-right,y:0,r:b.width,b:b.height})
    sizes=[...container.querySelectorAll('.nh-name')].map(caption=>{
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
    draw(camera:PerspectiveCamera,points:{at:P}[],w:number,h:number,hide:boolean){
      if(!points.length)return
      if(dirty||sizes.length!==points.length)refresh()
      const projected=points.map((a,i)=>{
        v.set(...a.at).project(camera)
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
