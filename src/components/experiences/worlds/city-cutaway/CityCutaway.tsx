import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowCounterClockwise, Broom, Cake, CloudRain, Drop, Info, PipeWrench, Power, Ruler, Stairs, Train, WaveSine,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { markWorldContact } from '~/lib/app-bridge'
import { useIncomingShareState, useStormJourney } from '~/lib/storm-to-garage/journey'
import { STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { isWorldPaused } from '~/lib/world-playback'
import {
  actionReached, canClear, compareAtCursor, experiment, grateBlocked, observe, seekStorm, start, timed, visitStep,
  watchpoint, waterAtStart, type Guide,
} from './director'
import { responses } from './model'
import { measurement, timeLabel } from './replay'
import { StormReadout } from './StormReadout'
import { Scene } from './Scene'
import { describe, restore } from './share'
import { useCitySound } from './sound'
import { floorAt, pausedFinding, steps, story, type StepId } from './story'
import './styles/city-cutaway.css'

const actionIcon = {
  lamp:Power, tap:Drop, pile:Ruler, metro:Train, storm:Broom, tide:WaveSine, outfall:Power,
}
/** Seconds the walk down takes when it plays by itself. */
const DESCENT = 24

export function CityCutaway({ controls }: { controls: ExperienceControls }) {
  const tx=useExperienceI18n()
  const incoming=useIncomingShareState()
  const reduced=useWorldReducedMotion()
  const [p,set]=useState(()=>{
    const entry=restore(incoming)
    return entry.replay && reduced ? {...entry,running:false} : entry
  })
  const [live,sample]=useState(()=>p.initial??waterAtStart(p.step))
  const {replay,step,acted,detail}=p
  const water=replay?measurement(replay,p.acted):live
  const {audio}=useCitySound()
  const site=story[step]
  const storm=experiment(step)
  const reached=actionReached(p)
  const floor=floorAt(p.depth)
  const walking=step==='slice'
  const ended=replay?.second===STORM_SECONDS
  const here=responses(water)

  const flooding=step==='outfall'&&acted&&here.barrier<=.5
  const title=walking?floor.name:step==='tide' && grateBlocked(p)?'雨水口还被落叶挡着':(flooding||reached)&&site.then?site.then:site.title
  const action=replay && ended && !replay.changed?'从头再下一遍':acted&&site.undo?site.undo:site.action
  const rising=here.fullness<.97?'泵停了。雨水还在往井里灌，水面一路往上涨。':'井和管子都满了，水从雨水口冒回路上，车慢了下来。'
  const finding=replay && !p.running ? pausedFinding(replay,step==='tide',tx) : undefined
  const description=finding??tx(walking?floor.line:flooding?rising:reached && site.after?site.after:site.description)
  const kicker=walking?tx('地下 {n} 米').replace('{n}',floor.metres<10?floor.metres.toFixed(1):floor.metres.toFixed(0)):tx(site.kicker)

  const state=describe(p,water)
  const trail=useStormJourney('city',replay?state:null, incoming)
  useShareableState({
    state:trail.state??state,
    summary:replay?timeLabel(replay.second)+' · '+description:description,
  })

  // The walk down plays by itself until somebody takes the slider.
  const descending=walking && p.running && !detail && !p.hold && p.depth<1
  const lastTick=useRef(0)
  useEffect(()=>{
    if(!descending||reduced)return
    lastTick.current=performance.now()
    const timer=window.setInterval(()=>{
      const now=performance.now(), dt=Math.min(.4,(now-lastTick.current)/1000)
      lastTick.current=now
      if(document.hidden||isWorldPaused())return
      set(current=>current.step==='slice'&&current.running?{...current,depth:Math.min(1,current.depth+dt/DESCENT)}:current)
    },100)
    return ()=>window.clearInterval(timer)
  },[descending,reduced])

  const enter=useCallback((id:StepId)=>{
    if(id==='lamp')markWorldContact()
    sample(waterAtStart(id))
    set(current=>{
      const next=visitStep(id,current)
      return next.replay && reduced && !current.replay ? {...next,running:false} : next
    })
  },[reduced])
  function reset(){
    audio.cue('reset')
    if(!storm)return enter(step)
    sample(waterAtStart(step))
    set(timed({...start(step,p.visit+1),running:!reduced},0,step==='tide'?replay?.clearAt:undefined))
  }
  const act=useCallback(()=>{
    audio.cue(step==='storm'?'clear':step==='tap'?'valve':step==='tide'||step==='outfall'?'gate':'switch')
    set(current=>current.replay?compareAtCursor(current):({...current,trial:current.trial+1,acted:!current.acted,
      detail:false,running:true,hold:current.detail?undefined:current.hold}))
  },[audio,step])

  // The depth slider and the rain replay can change every frame.
  // The chapter buttons only change on a new step, action or locale.
  const shown=p.trial>0
  const navigation=useMemo(()=>{
    const chapters=[
      {id:'cut',label:tx('切开'),icon:Cake},
      {id:'lines',label:tx('管线'),icon:PipeWrench},
      {id:'deep',label:tx('深处'),icon:Stairs},
      {id:'rain',label:tx('大雨'),icon:CloudRain},
    ] as const
    return <StepBar world="city-cutaway" label={tx('选择章节')} chapters={chapters} now={step} shown={shown}
      steps={steps.map(({id,chapter,title:name})=>({
        id,chapter,title:tx(name),enter:()=>enter(id),show:story[id].after?act:undefined,
        seconds:id==='street'?10:id==='slice'?DESCENT+2:experiment(id)||id==='outfall'?12:7,
      }))}/>
  },[step,shown,enter,act,tx])

  const inspect=()=>set(current=>({...current,detail:!current.detail,hold:undefined}))
  const go=(id:StepId)=>{
    if(canClear(p) && id==='storm')act()
    else if(id!==step)enter(id)
    else if(storm && watchpoint(p)!==step)set(current=>observe(current,step))
    else inspect()
  }

  const depth=[tx('路上积水'),`${here.depthMm} mm`]
  const readings:string[][]|undefined=
    step==='lamp'?[[tx('这条街'),tx(acted?'停电':'有电')],[tx('地铁'),tx('照常供电')]]:
    step==='metro'?[acted?[tx('最短间隔'),tx('1 分 55 秒')]:[tx('轨道深度'),tx('约 22 米')]]:
    step==='pile'?[[tx('桩长'),tx(acted?'3 米':'22 米')],[tx('桩尖'),tx(acted?'软土':'硬岩')]]:
    step==='storm'?[depth,[tx('流进雨水口'),`${Math.round(water.inletRate*1000)} L/s`]]:
    step==='tide'?[depth,[tx('排进河里'),`${Math.round(water.outletRate*1000)} L/s`]]:
    step==='outfall'?[[tx('集水井'),`${Math.round(here.fullness*100)}%`],depth,[tx('地铁口'),tx(here.barrier>.5?'挡板升起':'正常')]]:
    undefined

  return <WorldStage id="city-cutaway" label={tx('切开一座城')} controls={controls} shade="none">
    <Scene guide={p} audio={audio} sample={sample}
      advanceStorm={(visit,seconds)=>set(current=>current.visit===visit && current.replay && current.running
        ?seekStorm(current,current.replay.second+seconds,true):current)}
      pick={go} hold={view=>set(current=>({...current,hold:view}))}/>
    <WorldTitle key={step} opening={step==='street'}
      kicker={kicker} title={tx(title)} text={description}>
      {action&&<>
        <Action outline icon={actionIcon[step as keyof typeof actionIcon]} onClick={act}>{tx(action)}</Action>
        {step==='tide'&&trail.links}
      </>}
    </WorldTitle>

    {detail&&<Card kicker={tx('再说一点')} title={tx(site.title)} onClose={inspect} closeLabel={tx('关闭说明')}>
      <p>{tx(site.note)}</p>
      {replay&&<StormReadout replay={replay} tide={step==='tide'} acted={acted}
        seek={second=>set(current=>seekStorm(current,second))}/>}
    </Card>}
    {walking&&!detail&&<Transport label={tx('往下走')} value={p.depth} step={.005}
      onChange={value=>set(current=>({...current,depth:value,running:false,trial:1,hold:undefined}))}
      playing={descending} playLabel={tx(descending?'暂停':p.depth>=1?'从头再走':'继续往下')}
      onPlay={()=>set(current=>({...current,running:!descending,trial:1,hold:undefined,depth:current.depth>=1?0:current.depth}))}
      start={tx('路面')} end={tx('岩石')}/>}
    {readings&&!detail&&<Readout className="city-meter" rows={readings as [string,string][]}/>}
    {replay&&!detail&&<Transport label={tx('这场雨下到')} min={0} max={STORM_SECONDS} step={1} value={replay.second}
      onChange={second=>set(current=>seekStorm(current,second))} playing={p.running}
      playLabel={tx(ended?'重放':p.running?'暂停':'继续')}
      onPlay={()=>set(current=>ended?seekStorm(current,0,true):{...current,running:!current.running})}
      readout={timeLabel(replay.second)+' / '+timeLabel(STORM_SECONDS)}/>}

    {navigation}
    {step!=='street'&&!detail&&<Tools>
      <Tool icon={Info} label={tx('再说一点')} onClick={inspect}/>
      <Tool icon={ArrowCounterClockwise} label={tx('重来')} onClick={reset}/>
    </Tools>}
    {step==='street'&&<Hint>
      <span className="city-mouse">{tx('拖动旋转 · 滚轮缩放')}</span>
      <span className="city-touch">{tx('拖动旋转 · 双指缩放')}</span>
    </Hint>}
  </WorldStage>
}
