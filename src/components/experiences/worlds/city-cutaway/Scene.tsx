import { useCallback, useEffect, useRef, useState } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Pin } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { Fine } from '~/lib/fine-screen'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { actionReached, Director, experiment, watchpoint, type Guide } from './director'
import { district } from './district'
import { gestures } from './gestures'
import { catchment, type Drainage } from './model'
import { markers, pointsFor } from './points'
import type { CitySound } from './sound'
import { floorAt, type StepId } from './story'
import type { View } from './view'

type SceneProps={
  guide:Guide; audio:CitySound
  sample:(water:Drainage)=>void
  advanceStorm:(visit:number,seconds:number)=>void
  pick:(id:StepId)=>void
  hold:(view:View)=>void
}

export function Scene(props:SceneProps) {
  const tx=useExperienceI18n()
  const ref=useRef<HTMLCanvasElement>(null)
  const pins=useRef<HTMLDivElement>(null)
  const [fault,setFault]=useState(false)
  const [attempt,retry]=useState(0)
  // Keep the simulation independent of the WebGL context. A driver reset
  // should only rebuild the renderer, not empty a well or restart the guide.
  const simulation=useRef<Director|null>(null)
  const read=useRef<()=>string|null>(()=>null)
  useShareCapture(useCallback(()=>read.current(),[]))
  const {guide,pick}=props
  const reduced=useWorldReducedMotion()
  const [upright,setUpright]=useState(()=>typeof innerWidth==='number'&&innerWidth<innerHeight*.96)
  const targets=pointsFor(guide,upright)
  const latest=useRef({...props,targets,reduced})
  latest.current={...props,targets,reduced}

  useEffect(()=>{
    const canvas=ref.current, root=pins.current
    if(!canvas||!root)return
    let running=true,handle=0,detach:undefined|(()=>void)
    const fail=(error:unknown)=>{
      latest.current.audio.muteUntilNextFrame()
      console.error('City cutaway',error)
      if(running)setFault(true)
      cancelWorldFrame(handle)
      running=false
    }
    const mount=()=>{
      if(!running)return
      const d=simulation.current??=new Director(latest.current.guide,latest.current.reduced)
      const mobile=matchMedia('(pointer:coarse)').matches || Math.max(canvas.clientHeight,canvas.clientWidth)<890
      const city=district(canvas,mobile)
      // Fine still chooses the drawing density. The district already
      // resolves MSAA and narrow highlights in its last pass. A second
      // screen-wide average here would soften every label and car.
      const fine=new Fine(.43)
      const labels=markers(root)
      let w=0,h=0,dpr=0,at=0,ready=false,stale=false
      let throttled=1,count=0,late=0,fast=0,still=0
      let sampleAt=-1,wait=0,elapsed=0
      let previous=latest.current.guide
      let parked: { guide: Guide; view: View; reduced: boolean } | undefined
      const resize=()=>{
        parked=undefined
        w=Math.max(1,canvas.clientWidth)
        h=Math.max(1,canvas.clientHeight)
        const max=Math.sqrt((mobile?1.68e6:3.54e6)/(w*h))
        dpr=fine.ratio(w,h,Math.min(devicePixelRatio||1,mobile?1.84:1.64,max)*throttled)
        d.resize(w,h)
        setUpright(w<h*.96)
        city.resize(w,h,dpr)
        labels.update()
      }
      // Setting the size of a canvas wipes it, so that waits for the start of the next frame.
      const later=()=>{stale=true}
      const observer=new ResizeObserver(later)
      observer.observe(canvas)
      resize()
      const release=gestures(canvas,d,(x,y)=>{
        const hit=city.pick(x,y)
        if(hit)latest.current.pick(hit)
      },v=>latest.current.hold(v))
      const rest=()=>{parked=undefined;at=elapsed=0;fine.rest();count=late=0}
      const unsubscribe=subscribeWorldPlayback({onResume:rest,onPause:rest})
      const visible=()=>{
        cancelWorldFrame(handle)
        rest()
        if(!document.hidden&&running)handle=requestWorldFrame(render)
      }
      const restored=()=>{setFault(false);retry(n=>n+1)}
      const lost=(e:Event)=>{
        e.preventDefault()
        canvas.dataset.ready='false'
        fail(new Error('WebGL context lost'))
        // Release this renderer before the driver supplies a fresh context.
        // Its old buffer and vertex array handles cannot be deleted there.
        detach?.()
        detach=()=>canvas.removeEventListener('webglcontextrestored',restored)
        canvas.addEventListener('webglcontextrestored',restored,{once:true})
      }
      canvas.addEventListener('webglcontextlost',lost)
      document.addEventListener('visibilitychange',visible)
      window.addEventListener('resize',later)
      const density=(s:number)=>{
        if(fine.tick(s))later()
        if(fine.on || s<=0||s>.22)return
        if(s>.034)late++
        if(++count>=48){
          if(late>15 && throttled>.65){
            throttled=Math.max(.65,throttled*.836)
            later()
          }
          fast=late<2?fast+1:0
          if(fast>=8 && throttled<1){throttled=Math.min(1,throttled+.09);fast=0;later()}
          count=late=0
        }
      }
      function render(now:number) {
        if(!running||document.hidden)return
        try {
          if(stale){stale=false;resize()}
          const live=latest.current
          const settings=live.guide
          const seconds=at?Math.max(0,(now-at)/1000):0
          at=now
          // An idle, paused experiment already has a complete frame. Keep
          // checking the orbit and the label layout, but let the GPU rest.
          // A drag changes d.view before the final gesture updates the guide.
          if(parked && parked.guide===settings && parked.view===d.view && parked.reduced===live.reduced){
            labels.draw(city.camera,live.targets,w,h,false)
            handle=requestWorldFrame(render)
            return
          }
          parked=undefined
          const restarted=previous.visit!==settings.visit || previous.running!==settings.running ||
            (previous.replay?.second??0)>(settings.replay?.second??0)
          if(settings!==previous){
            const refocus=previous.visit!==settings.visit || previous.detail!==settings.detail || watchpoint(settings)!==watchpoint(previous)
            if(refocus)wait=.285
            // A scrub moves the depth line at pointer speed. Only the
            // layer change replaces the pin. ResizeObserver catches wrapping.
            const newLabel=settings.step==='slice'
              ? floorAt(settings.depth).layer!==floorAt(previous.depth).layer
              : !settings.replay || actionReached(settings)!==actionReached(previous)
            if(refocus || newLabel || previous.trial!==settings.trial)labels.update()
            previous=settings
          }
          const delta=Math.min(seconds,.068)
          const {f,moving,manual}=d.tick(settings,delta,live.reduced)
          const paused=!!settings.replay && !settings.running
          if(!paused||moving)still=0
          const {trainX,r}=city.paint(d.view,f)
          if(!ready){
            canvas!.dataset.ready='true'
            ready=true
            rest()
          }
          wait-=delta
          labels.draw(city.camera,live.targets,w,h,wait>0 || (moving && !manual))
          // The camera caps large deltas for smooth movement. The recorded
          // storm uses visible wall time and integer lookups, even at low fps.
          // Batch UI updates without losing the fractional remainder.
          if(settings.replay){
            if(!settings.running || restarted)elapsed=0
            else {
              elapsed+=seconds*catchment.secondsPerSecond
              if(elapsed>=3 || settings.replay.second+elapsed>=STORM_SECONDS){
                const whole=Math.floor(elapsed)
                elapsed-=whole
                live.advanceStorm(settings.visit,whole)
              }
            }
          } else if((experiment(f.stage)||f.stage==='outfall') && (sampleAt<0 || now-sampleAt>143)){
            sampleAt=now
            live.sample(d.water)
          }
          live.audio.update({
            scene:settings.gate?'entrance':watchpoint(settings),barrier:f.rise,depth:f.pond,
            distance:f.distance,rain:f.rain,pump:f.pump,slow:f.slow,
            waterFlow:watchpoint(settings)==='tide'?d.water.outletRate/(catchment.gravity+catchment.pump):f.flow,
            paused:experiment(f.stage)&&!settings.running,
            train:trainX-d.view[0],proximity:Math.min(1,16/Math.max(1,r)),
            action:f.action,
          })
          if(paused && !moving && wait<=0 && ++still>40)parked={guide:settings,view:d.view,reduced:live.reduced}
          density(seconds)
          handle=requestWorldFrame(render)
        } catch(e){fail(e)}
      }
      read.current=()=>{
        if(!running||!ready)return null
        const {f}=d.tick(latest.current.guide,0,latest.current.reduced)
        city.paint(d.view,f)
        return canvas.toDataURL('image/jpeg',.92)
      }
      detach=()=>{
        observer.disconnect()
        unsubscribe()
        release()
        document.removeEventListener('visibilitychange',visible)
        window.removeEventListener('resize',later)
        canvas.removeEventListener('webglcontextlost',lost)
        labels.dispose()
        city.dispose()
      }
      if(!document.hidden)render(performance.now())
    }
    handle=requestWorldFrame(()=>{try{mount()}catch(e){fail(e)}})
    return ()=>{
      running=false
      cancelWorldFrame(handle)
      detach?.()
      read.current=()=>null
    }
  },[attempt])

  // From a wide angle the west end of the section leaves a clear
  // margin beside the piles. A close look or an orbit fills it again.
  const free = !guide.hold && !guide.detail
  const margin = free && guide.step === 'pile' && !upright
  const overview = free && (guide.step === 'street' || guide.step === 'return')
  return <>
    <canvas key={attempt} ref={ref} className="city-scene" aria-label={tx('城市剖面')} data-scene={guide.step}
      data-close={!overview && !margin || undefined} data-margin={margin || undefined} />
    <div className="city-points city-map" ref={pins} data-experience-overlay="true">
      {targets.map(([id,name])=><span key={id+name}><Pin label={tx(name)} always onClick={()=>pick(id)}/></span>)}
    </div>
    {fault&&<div className="city-fault" role="alert">
      <p>{tx('三维画面暂时无法显示。')}</p>
      <Action outline onClick={()=>{setFault(false);retry(n=>n+1)}}>{tx('再次加载场景')}</Action>
    </div>}
  </>
}
