import type { Director } from './director'
import type { View } from './view'

/** Single drag to turn, two fingers to move and pinch, wheel to zoom.
 * Capture only contacts starting on the canvas, never a slider or a pin. */
export function gestures(canvas:HTMLCanvasElement, camera:Director, picked:(x:number,y:number)=>void, share:(v:View)=>void, draw:()=>void) {
  const pointers=new Map<number,{x:number;y:number}>()
  let ox=0,oy=0,moved=false
  let timer=0
  const down=(e:PointerEvent)=>{
    if(e.button!==0 && e.button!==2)return
    canvas.setPointerCapture(e.pointerId)
    ox=e.clientX;oy=e.clientY
    pointers.set(e.pointerId,{x:ox,y:oy})
    moved=pointers.size>1
    canvas.dataset.drag='true'
  }
  const move=(e:PointerEvent)=>{
    const was=pointers.get(e.pointerId)
    if(!was)return
    if(!moved && Math.hypot(e.clientX-ox,e.clientY-oy)<4)return
    moved=true
    const h=Math.max(180,canvas.clientHeight)
    const dx=(e.clientX-was.x)/h,dy=(e.clientY-was.y)/h
    if(pointers.size===2){
      const other=[...pointers.values()].find(p=>p!==was)!
      const before=Math.max(10,Math.hypot(was.x-other.x,was.y-other.y))
      const after=Math.max(10,Math.hypot(e.clientX-other.x,e.clientY-other.y))
      camera.orbitBy(dx*.5,dy*.5,before/after,true)
    } else if(pointers.size===1)camera.orbitBy(dx,dy,1,e.shiftKey||e.buttons===2)
    was.x=e.clientX;was.y=e.clientY
    draw()
  }
  const up=(e:PointerEvent)=>{
    if(!pointers.delete(e.pointerId))return
    if(pointers.size===0){
      delete canvas.dataset.drag
      if(!moved && e.type==='pointerup' && e.button===0)picked(e.clientX,e.clientY)
      if(moved)share(camera.view)
    }
  }
  const wheel=(e:WheelEvent)=>{
    e.preventDefault()
    const d=e.deltaY*(e.deltaMode===1?15:e.deltaMode===2?240:1)
    camera.orbitBy(0,0,Math.exp(Math.max(-.35,Math.min(.35,d*.00156))))
    draw()
    window.clearTimeout(timer)
    const v=camera.view
    // A quick press on Next can start a different shot before the wheel
    // settles. Only publish the view the visitor actually positioned.
    timer=window.setTimeout(()=>{if(camera.view===v)share(v)},120)
  }
  const menu=(e:Event)=>e.preventDefault()
  const listeners={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up,lostpointercapture:up}
  for (const [event,handler] of Object.entries(listeners))canvas.addEventListener(event,handler as EventListener)
  canvas.addEventListener('wheel',wheel,{passive:false})
  canvas.addEventListener('contextmenu',menu)
  return ()=>{
    for (const [event,handler] of Object.entries(listeners))canvas.removeEventListener(event,handler as EventListener)
    canvas.removeEventListener('wheel',wheel)
    canvas.removeEventListener('contextmenu',menu)
    window.clearTimeout(timer)
    pointers.clear()
  }
}
