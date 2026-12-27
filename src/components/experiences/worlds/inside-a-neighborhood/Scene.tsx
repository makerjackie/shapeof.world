import { useCallback, useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { isWorldPaused } from '~/lib/world-playback'
import { useExperienceI18n } from '~/i18n/experience'
import type { Journey } from './journey'
import { hitPart } from './batches'
import { clearKit } from './kit'
import { createFlat } from './flat'
import { applianceShot, emergencyUnit, garageVisible, type Assembly, type Frame, type P } from './plan'
import { Rig,measureRoom } from './rig'
import { isMember } from './supports'
import { probeHeight } from './model'
import { mainLens } from './views'
import { studio,compositor } from './studio'
import { XRay,teardown,releaseLightingLut } from './resources'
import { select } from './selection'
import {createFlows} from './flows'
import { createIndicators } from './indicators'
import { useI18n } from '~/i18n'
import { closeUp, type Detail } from './details'

function clipAt(v:Frame,j:Journey,plane:T.Plane) {
  const flat=v.place==='flat'||v.place==='core'
  const local=v.place==='flat'
  const box=(local?[-6,6,v.y-.22,v.y+3,-4.5,5.92]:flat?[-6,18,-5.3,79,-10.9,5.92]:
    v.place==='tower'||v.place==='footing'?[-6,18,-30,79,-10.9,5.92]:
    [-64,76,-5.5,v.place==='garage'?.1:79,-78,54])
  const axis=j.cutAxis==='x'?0:j.cutAxis==='y'?1:2
  const view=mainLens(j,v)
  // Bind the section slider to the featured object instead of moving it
  // across an entire flat when the user is studying a small part.
  const detail=v.place==='sample'||!!view.unit||!!view.limit||isMember(v.focus)||['rebar','corner','floor','sump','lane'].includes(v.focus)
  const sign=view.from[axis]<0?-1:1
  const centre=detail?view.at[axis]:(box[2*axis]+box[2*axis+1])/2
  const radius=detail?(axis===1?view.height:view.width)*.474:(box[2*axis+1]-box[2*axis])/2
  plane.normal.set(0,0,0).setComponent(axis,-sign)
  plane.constant=sign*centre+radius*(1-2*Math.min(.997,v.cut))
}
type Unit=Detail|'flat'|'campus'|'carPark'|'tower'|'sample'|'weather'|'walk'
function mount(canvas:HTMLCanvasElement,j:Journey,en:boolean,fail:(e:unknown)=>void,rebuild:()=>void,firstFrame:()=>void){
  const root=canvas.closest<HTMLElement>('.wk')!
  const coarse=matchMedia('(pointer: coarse)').matches
  const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:true,alpha:false,preserveDrawingBuffer:false})
  renderer.info.autoReset=false
  const scene=new T.Scene(),rig=new Rig(root,canvas,j)
  const fine=new Fine(.45)
  const low=coarse||!!(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<5)
  const light=studio(renderer,scene,low)
  const compositorPass=compositor(renderer,low)
  let effects=!!compositorPass
  // Storm deep links open at street or B1 level. Do not build the living
  // room or compile its materials until the visitor actually goes upstairs.
  const flat=j.step==='storm'?undefined:createFlat()
  const parts:Partial<Record<Unit,Assembly>>=flat?{flat}:{}
  const loading=new Set<Unit>()
  const glass={flat:new XRay(),campus:new XRay(),carPark:new XRay(),tower:new XRay()}
  const active=new Set<Unit>()
  const pending=()=>{for(const name of active)if(loading.has(name))return true;return false}
  let warmed=false,waitingAt=-1,showingWait=false
  const hinted=new Set<string>()
  const saveData=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData
  // Warm the next group's code, not the meshes, after the current step is usable.
  // Builders only run in load() once their model becomes part of the view.
  function hint(v:Frame){
    if(saveData||j.saved||hinted.has(v.step)||v.time<.45)return
    hinted.add(v.step)
    let next:Promise<unknown>|undefined
    switch(v.step){
      case 'peel':next=import('./boundary');break
      case 'measure':next=Promise.all([import('./booster'),import('./waterworks')]);break
      case 'pressure':next=import('./waterworks');break
      case 'trap':next=import('./electric');break
      case 'power':next=import('./communications');break
      case 'wifi':next=import('./publicData');break
      case 'weight':case 'plug':next=import('./sample');break
      case 'foundation':case 'square':next=import('./promenade');break
      case 'evening':case 'outage':next=import('./weather');break
    }
    // Try once per step. The foreground loader handles errors on demand.
    void next?.catch(()=>{})
  }
  const ray=new T.Raycaster(),ndc=new T.Vector2()
  // Screen-space hit slop for the thin service lines. The nearest projected
  // centreline wins over a different service which happens to be closer in depth.
  ray.params.Line2={threshold:coarse?18:9}
  const plane=new T.Plane(),planes=[plane],none:T.Plane[]=[]
  let disposed=false,released=false,raf=0,then=0,lastUI=0,slow=0,dprLimit=low?1.46:1.75
  let pointer:P|undefined,previous='',frame:Frame|undefined
  let age=0,frames=0,report=0,needsShadow=true,projectionDirty=true
  let currentDpr=1,idle=0,lastInput=-1,recovery=0
  let bufferDirty=true,presented=false
  const wake=()=>{idle=0}
  rig.orbit.addEventListener('change',wake)
  const paths=createFlows(j,renderer)
  const indicators=createIndicators(root,j,rig,en)
  if(flat)scene.add(flat.root)
  scene.add(paths.root)
  // Direct-to-screen GPUs compile different programs from the HDR path.
  // Submit link jobs in advance, leaving the driver several frames before
  // the first draw needs their uniforms. Do not wait on a timer that can
  // outlive a lost context. Only warm the shared shell, never device LODs.
  const parallel=low&&renderer.extensions.has('KHR_parallel_shader_compile')
  let primers=0,nextPrime=0
  // A discarded development mount can be released before the first frame.
  // Never start an asynchronous link on that short-lived renderer.
  if(parallel&&flat)queueMicrotask(()=>{if(!disposed&&!released)light.prime(flat.root,rig.camera,true)})
  function primeCampus(stamp:number,v:Frame){
    const shell=parts.campus
    if(!parallel||primers>=2||!shell||stamp<nextPrime||v.cut||v.ghost||active.has('campus'))return
    light.prime(shell.root,rig.camera,primers===0)
    primers++;nextPrime=stamp+460
  }
  function resize(){
    if(released)return
    const {clientWidth:w,clientHeight:h}=root
    if(!w||!h)return
    rig.size(w,h)
    const native=Math.min(devicePixelRatio||1,dprLimit,Math.sqrt((low?1.35e6:3.65e6)/(w*h)))
    currentDpr=Math.min(dprLimit,fine.ratio(w,h,Math.max(.68,native)))
    // Changing the backing store clears its contents. A resize observer
    // or resolution change may arrive after this frame has been drawn.
    // Keep displaying it until there is a complete replacement to draw.
    bufferDirty=true;projectionDirty=true
  }
  function load(unit:Unit) {
    if(parts[unit]||loading.has(unit))return
    loading.add(unit)
    const work=unit==='flat'?Promise.resolve().then(createFlat):
      unit==='carPark'?import('./campus').then(m=>m.createCarPark()):
      unit==='weather'?import('./weather').then(m=>m.createWeather()):
      unit==='walk'?import('./promenade').then(m=>m.createPromenade()):
      unit==='safety'?import('./safety').then(m=>m.createSafety(j)):
      unit==='terminals'?import('./terminals').then(m=>m.createTerminals(j)):
      unit==='publicData'?import('./publicData').then(m=>m.createPublicData(j)):
      unit==='boundary'?import('./boundary').then(m=>m.createBoundary(j)):
      unit==='booster'?import('./booster').then(m=>m.createBooster(j)):
      unit==='climate'?import('./climate').then(m=>m.createClimate(j)):
      unit==='envelope'?import('./envelope').then(m=>m.createEnvelope(j)):
      unit==='electric'?import('./electric').then(m=>m.createElectric(j)):
      unit==='sample'?import('./sample').then(m=>m.createSections(j)):
      unit==='waterworks'?import('./waterworks').then(m=>m.createWaterworks(j)):
      unit==='communications'?import('./communications').then(m=>m.createCommunications(j)):
      unit==='tower'?import('./tower').then(m=>m.createTower()):import('./campus').then(m=>m.createCampus())
    work.then(assembly=>{
      if(disposed||released){teardown(assembly);return}
      loading.delete(unit)
      parts[unit]=assembly
      assembly.root.visible=false
      scene.add(assembly.root)
      needsShadow=true
    }).catch(error=>{
      loading.delete(unit)
      if(!disposed&&!released&&active.has(unit))fail(error)
    })
  }
  function render(v:Frame,camera=rig.camera) {
    if(bufferDirty) {
      const {width:w,height:h}=rig
      if(canvas.width!==Math.floor(w*currentDpr)||canvas.height!==Math.floor(h*currentDpr)||renderer.getPixelRatio()!==currentDpr)
        renderer.setDrawingBufferSize(w,h,currentDpr)
      bufferDirty=false
    }
    renderer.info.reset()
    if(effects&&compositorPass)compositorPass.render(scene,camera,v)
    else renderer.render(scene,camera)
    fine.show(renderer)
  }
  function draw(stamp:number) {
    if(disposed||released)return
    raf=requestAnimationFrame(draw)
    if(document.hidden||isWorldPaused()){then=0;return}
    const dt=then?Math.max(0,(stamp-then)*.001):1/60
    then=stamp
    // Do not hold a superseded request in front of a different chapter.
    // Keep the last image in place and freeze the simulation while its own
    // next piece is missing. New input may choose an already-loaded piece.
    if(pending()&&lastInput===j.inputRevision){
      if(!showingWait&&stamp-waitingAt>360){
        canvas.setAttribute('aria-busy','true')
        showingWait=true
      }
      return
    }
    if(!j.paused||lastInput!==j.inputRevision||projectionDirty||needsShadow)idle=0
    if(j.paused&&idle>.35&&rig.elapsed>1)return
    lastInput=j.inputRevision
    idle+=dt
    if(projectionDirty||rig.rev!==j.revision||stamp-report>220){
      rig.room=measureRoom(root)
      projectionDirty=false;report=stamp
    }
    const before=rig.info()
    const elapsed=j.advance(dt)
    const v=frame=rig.update(j.frame(elapsed,before.eye,before.target,rig.camera.position.distanceTo(rig.orbit.target),coarse),dt)
    active.clear()
    const detail=v.place==='sample'?'sample':closeUp(j,v)?.unit
    const equipment=(emergencyUnit(v.focus)||applianceShot(v.focus))&&j.xrayOverride!==true
    if(detail||equipment||v.focus==='gate'||v.focus==='lamp'||j.ridingNow&&j.riding?.leg.node==='shower')v.ghost=false
    if(detail)active.add(detail)
    else{
      if(v.place==='flat'||(v.person>0&&(v.focus==='hall'||v.focus==='door')))active.add('flat')
      if(v.person>0)active.add('walk')
      if(v.place!=='flat'&&v.place!=='sample')active.add('tower')
      if(v.place==='garage'||v.place==='site'||v.place==='drive'){
        active.add('campus')
        if(garageVisible(v))active.add('carPark')
      }
      if(v.rain>0&&(active.has('campus')||v.place==='tower'))active.add('weather')
    }
    for(const unit of active)load(unit)
    // Keep the last complete frame while a new assembly is being constructed.
    if(pending()){
      waitingAt=stamp
      if(j.sound)j.listen({...v,paused:true})
      return
    }
    if(showingWait){canvas.removeAttribute('aria-busy');showingWait=false}
    waitingAt=-1
    if(!warmed&&((v.step==='measure'&&v.time>.24)||v.step==='water'||(v.step==='peel'&&v.time>1.25))){
      warmed=true
      // Load only the shared architecture here. Individual devices are
      // still built on demand, after the visitor selects a close-up.
      load('campus');load('carPark');load('tower')
    }
    const key=[v.place,v.focus,v.y,j.revision,j.panel].join('|')
    if(key!==previous){previous=key;needsShadow=true;projectionDirty=true;fine.rest()}
    renderer.clippingPlanes=v.cut>0?planes:none
    if(v.cut>0)clipAt(v,j,plane)
    for(const unit of Object.keys(parts) as Unit[]){
      const part=parts[unit]!
      part.root.visible=active.has(unit)
      if(!part.root.visible)continue
      if(unit==='tower')part.root.position.y=15*v.rise
      part.update(v)
      if(unit in glass)glass[unit as keyof typeof glass].show(part.root,v.ghost)
    }
    if(detail||equipment&&!j.traceId||v.focus==='gate')paths.root.visible=false
    else paths.update(v)
    light.update(v,rig.shift.x,needsShadow);needsShadow=false
    render(v)
    if(!presented){presented=true;canvas.dataset.presented='true';firstFrame()}
    indicators.update(v)
    hint(v)
    primeCampus(stamp,v)
    if(j.sound)j.listen(v)
    age+=dt;frames++
    if(age>1.8){
      const fps=frames/age
      if(fps<28)slow++;else slow=Math.max(0,slow-1)
      if(slow>=2) {
        slow=0
        if(effects)effects=false
        else dprLimit=Math.max(.8,dprLimit*.84)
        resize()
      }
      age=frames=0
    }
    if(fine.tick(dt))resize()
    if(!j.paused&&stamp-lastUI>115){lastUI=stamp;j.touch()}
    film({view:v,journey:j,scene,renderer,camera:rig.camera,controls:rig.orbit,dpr:currentDpr,effects,loading:loading.size})
  }
  function click(event:PointerEvent){
    if(!pointer||event.pointerId!==pointer[2]||Math.hypot(event.clientX-pointer[0],event.clientY-pointer[1])>6)return
    pointer=undefined
    if(!presented||pending())return
    const r=canvas.getBoundingClientRect()
    ndc.set((event.clientX-r.left)/r.width*2-1,1-(event.clientY-r.top)/r.height*2)
    ray.setFromCamera(ndc,rig.camera)
    if(j.placingPhone&&frame){
      const probe=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-frame.y-probeHeight),new T.Vector3())
      if(probe)j.setProbe(probe.x,probe.z)
      return
    }
    const hittable:T.Object3D[]=[]
    scene.traverseVisible(o=>{if(o instanceof T.Mesh&&!o.userData.pass&&!o.material?.userData?.ambient)hittable.push(o)})
    const hits=ray.intersectObjects(hittable,false).filter(h=>!frame?.cut||plane.distanceToPoint(h.point)>=-.001)
    const dist=(h:T.Intersection)=>{
      const a=(h as T.Intersection&{pointOnLine?:T.Vector3}).pointOnLine
      if(!a)return h.distance*1e-6
      const q=a.clone().project(rig.camera)
      return Math.hypot((q.x-ndc.x)*r.width,(q.y-ndc.y)*r.height)
    }
    const service=hits.filter(h=>h.object.userData.service).sort((a,b)=>dist(a)-dist(b))[0]
    const top=service??hits.find(h=>hitPart(h))??hits[0]
    select(j,top?hitPart(top)??'':'',top?.point.toArray())
  }
  const down=(e:PointerEvent)=>{pointer=e.isPrimary&&e.button===0?[e.clientX,e.clientY,e.pointerId]:undefined}
  const cancel=()=>{pointer=undefined}
  function releaseGPU(){
    if(released)return
    released=true
    releaseLightingLut(renderer,scene)
    for(const x of Object.values(glass))x.dispose()
    for(const assembly of Object.values(parts))teardown(assembly)
    teardown(paths);light.dispose();compositorPass?.dispose();renderer.dispose();clearKit()
  }
  const lost=(e:Event)=>{
    e.preventDefault();cancelAnimationFrame(raf)
    // Release handles in the old namespace, before the GL context is replaced.
    releaseGPU()
    recovery=window.setTimeout(()=>{if(!disposed)fail(new Error('WebGL context unavailable'))},4200)
  }
  // A restored context has a new GL object namespace. A complete remount also
  // replaces the cached filter, PMREM atlas and targets while keeping the experiment.
  const restore=()=>{
    window.clearTimeout(recovery)
    if(disposed)return
    if(j.detached)j.restorePose=j.pose
    rebuild()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(root)
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointerup',click)
  canvas.addEventListener('pointercancel',cancel)
  canvas.addEventListener('webglcontextlost',lost)
  canvas.addEventListener('webglcontextrestored',restore)
  const leave=()=>{then=0;wake()}
  document.addEventListener('visibilitychange',leave)
  resize()
  raf=requestAnimationFrame(draw)
  return {
    capture:()=>{
      if(!frame||disposed||released||!presented||pending())return null
      // The kit crops the middle of a frame to 1080 × 918. Keep the same eye
      // and target but remove the title gutter and fit the subject above the fade.
      const camera=rig.camera.clone()
      const {width:w,height:h,room}=rig, aspect=1080/918
      const cw=Math.min(w,h*aspect),ch=Math.min(h,w/aspect)
      const seated=!!mainLens(j,frame).inside&&!j.detached
      if(!seated)camera.zoom/=Math.max(1,w*room.width/(cw*.893),h*room.height/(ch*.777))
      camera.setViewOffset(w,h,0,seated?0:ch*.057,w,h)
      try{
        render(frame,camera)
        return canvas.toDataURL('image/png')
      }finally{
        // Restore the screen composition immediately, even on a paused replay.
        render(frame)
      }
    },
    close:()=>{
      disposed=true
      window.clearTimeout(recovery)
      rig.orbit.removeEventListener('change',wake)
      cancelAnimationFrame(raf)
      observer.disconnect()
      document.removeEventListener('visibilitychange',leave)
      canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',click)
      canvas.removeEventListener('pointercancel',cancel)
      canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restore)
      indicators.dispose();rig.dispose();releaseGPU()
    },
  }
}

export function Scene({journey}:{journey:Journey}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const engine=useRef<ReturnType<typeof mount>|null>(null)
  const [error,setError]=useState(false),[attempt,setAttempt]=useState(0)
  const [paint,setPaint]=useState(-1)
  const tx=useExperienceI18n(),en=useI18n().locale==='en'
  useEffect(()=>{
    const fail=(e:unknown)=>{console.error(e);setError(true)}
    const rebuild=()=>{setError(false);setAttempt(n=>n+1)}
    try{ engine.current=mount(canvas.current!,journey,en,fail,rebuild,()=>setPaint(attempt)) }catch(e){fail(e)}
    return ()=>{ engine.current?.close();engine.current=null }
  },[journey,en,attempt])
  useShareCapture(useCallback(()=>engine.current?.capture()??null,[]))
  return <>
    <canvas key={attempt} ref={canvas} className="nh-scene" aria-label={tx('三维小区，拖动旋转，滚轮或双指缩放')} />
    {paint!==attempt&&!error&&<picture className="nh-warmup" aria-hidden="true">
      <source media="(max-width: 720px)" srcSet="/assets/posters/mobile/inside-a-neighborhood.webp" type="image/webp"/>
      <img src="/assets/posters/inside-a-neighborhood.webp" alt="" decoding="async"/>
    </picture>}
    <span className="nh-wait" role="status">{en?'Loading this part…':'正在载入这一部分…'}</span>
    {error&&<div className="nh-error" role="alert"><p>{tx('三维画面未能加载。')}</p>
      <button type="button" onClick={()=>{setError(false);setAttempt(a=>a+1)}}>{tx('再试一次')}</button></div>}
  </>
}
