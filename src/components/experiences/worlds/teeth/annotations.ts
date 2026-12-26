import { Vector3, type PerspectiveCamera } from 'three'
import type { Layout } from './camera'
import { MOLAR, ROOF, sectionZ, type Part, type Visit } from './model'

type Bounds = { left:number; top:number; right:number; bottom:number }
type Marker = { element:HTMLElement; id:Part; width:number; lead:number }
const hits = (a:Bounds,b:Bounds) => a.right+5>b.left && b.right+5>a.left && a.bottom+4>b.top && b.bottom+4>a.top
const preferLeft:Part[]=['fissure','dentin','cementum','nerve','canal','ligament','spot','lesion','porcelain','fixture','incisor']

/** The dots follow the actual section. Reserve the real, translated width of
 * each World Kit label, and never route one through the tools or a neighbour. */
export function annotations(stage:HTMLElement, camera:PerspectiveCamera, anchor:(id:Part)=>Vector3|undefined) {
  let markers:Marker[]=[], reserved:Bounds[]=[], gauge:HTMLElement|null=null
  const update=()=>{
    const rect=stage.getBoundingClientRect()
    const controls=stage.querySelectorAll<HTMLElement>('.wk-tools,.wk-title,.wk-transport,.wk-steps,.wk-hint')
    reserved=Array.from(controls,a=>{
      const r=a.getBoundingClientRect()
      return {left:r.left-rect.left,top:r.top-rect.top,right:r.right-rect.left,bottom:r.bottom-rect.top}
    }).filter(b=>b.right>b.left)
    gauge=stage.querySelector<HTMLElement>('.teeth-gauge')
    const pins=stage.querySelectorAll<HTMLElement>('[data-tooth-pin]')
    for(const el of pins)el.hidden=false
    markers=Array.from(pins,element=>{
      const span=element.querySelector('span')!
      return {element,id:element.dataset.toothPin as Part,width:span.offsetWidth,lead:Math.abs(span.offsetLeft-20+(element.dataset.left==='true'?span.offsetWidth:0))}
    })
  }
  function draw(l:Layout, visit:Visit, settled:boolean, cut:number){
    if(!markers.length&&!gauge)return
    const {width,height}=l
    const screen=(p:Vector3)=>{
      p.project(camera)
      return {x:Math.round((.5+p.x*.5)*width),y:Math.round((.5-p.y*.5)*height),visible:p.z<1&&p.z>0}
    }
    const used=[...reserved]
    const clear=(rect:Bounds)=>rect.left>=5&&rect.right<width-5&&rect.top>16&&rect.bottom<height-5&&!used.some(b=>hits(rect,b))
    const turned=camera.position.z<1
    if(gauge){
      const tip=(y:number)=>screen(new Vector3(-.46,y,sectionZ(-.46,y,cut)))
      const a=tip(MOLAR.fossa),b=tip(ROOF)
      const line=Math.hypot(b.x-a.x,b.y-a.y), x=(b.x+a.x)/2,y=(b.y+a.y)/2
      const bounds={left:x-39,right:x+39,top:y-13,bottom:y+13}
      gauge.hidden=!settled||turned||cut<.978||line<48||b.y<=a.y||!clear(bounds)||!a.visible||!b.visible||a.y<22||b.y>height-24
      if(!gauge.hidden){
        used.push(bounds)
        const rad=Math.atan2(a.x-b.x,b.y-a.y)
        gauge.style.height=line+'px'
        gauge.style.transform='translate3d('+a.x+'px,'+a.y+'px,0) rotate('+rad+'rad)'
        gauge.style.setProperty('--level',(-rad)+'rad')
      }
    }
    for(const {element,id,width:w,lead} of markers){
      const point=anchor(id)
      if(!point||!settled){element.hidden=true;continue}
      const behind=turned && ((cut>.55&&visit.shot!=='canals')||visit.shot==='contact'||visit.shot==='arches')
      const {x,y,visible}=screen(point)
      const dot={left:x-12,right:x+12,top:y-15,bottom:y+15}
      if(behind||!visible||!clear(dot)||y<Math.max(27,l.py-l.safeHeight*.55)||y>l.py+l.safeHeight*.55){
        element.hidden=true
        continue
      }
      const side=Math.abs(x-l.px)<width*.057?preferLeft.includes(id):x<l.px
      const candidates=[side,!side].map(left=>({
        left,bounds:{...dot,left:left?x-w-lead:dot.left,right:left?dot.right:x+w+lead}
      }))
      const choice=candidates.find(c=>clear(c.bounds))
      element.hidden=!choice
      if(!choice)continue
      used.push(choice.bounds)
      const left=String(choice.left)
      if(element.dataset.left!==left)element.dataset.left=left
      element.style.transform='translate3d('+x+'px,'+y+'px,0)'
    }
  }
  return {update,draw}
}
