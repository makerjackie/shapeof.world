import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowsInLineVertical, DropHalf, HourglassMedium, Info, MapPin, Scissors, Sparkle, StackSimple, Stethoscope, Tooth } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, Pin, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { isWorldPaused } from '~/lib/world-playback'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { Scene } from './Scene'
import { landmarks } from './exhibit'
import { useFoley, type FoleyCue } from './foley'
import { canClose, demos, explain, repeatable, track } from './guide'
import { CHAPTERS, NEUTRAL, SHOTS, arrive, clamp, decayStage, publish, restore, type Chapter, type Part, type Shot, type Visit } from './model'
import { anatomy, chapters, scenes } from './story'
import './styles/teeth.css'

const glyph={look:Tooth,inside:StackSimple,decay:HourglassMedium,repair:Stethoscope,bite:ArrowsInLineVertical}
const kickers={look:'微距观察',inside:'牙体结构',decay:'龋坏示意',repair:'修复示例',bite:'牙列示意'}
const voices:Partial<Record<Part,FoleyCue>>={dentin:'dentin',pulp:'pulp',canal:'pulp',nerve:'pulp',cementum:'root',ligament:'root',bone:'root',lesion:'decay',resin:'fill',porcelain:'crown',fixture:'implant',abutment:'implant'}
const articles=[
  ['解剖与结构','https://www.mouthhealthy.org/all-topics-a-z/tooth'],
  ['髓室位置测量','https://pubmed.ncbi.nlm.nih.gov/25146010/'],
  ['龋坏与再矿化','https://www.nidcr.nih.gov/health-info/tooth-decay/more-info/tooth-decay-process'],
  ['补牙','https://www.nidcr.nih.gov/health-info/dental-fillings'],
  ['根管治疗','https://www.aae.org/patients/root-canal-treatment/what-is-a-root-canal/'],
  ['牙冠修复','https://www.mouthhealthy.org/all-topics-a-z/crowns'],
  ['牙尖与咬合','https://www.ncbi.nlm.nih.gov/books/NBK570625/'],
  ['种植修复','https://www.fda.gov/medical-devices/dental-devices/dental-implants-what-you-should-know'],
]
type Run={shot:Shot; from:number; to:number; elapsed:number; seconds:number; again:boolean}

export function Teeth({controls}:{controls:ExperienceControls}) {
  const tx=useExperienceI18n(), incoming=useIncomingShareState(), reduced=useWorldReducedMotion()
  const [initial]=useState(()=>restore(incoming))
  const [v,setVisit]=useState(initial.visit), [hand,setHand]=useState(initial.view)
  const [labels,setLabels]=useState(initial.labels), [guide,setGuide]=useState(false)
  const [reset,setReset]=useState(0), [playing,setPlaying]=useState(false)
  const run=useRef<Run|null>(null), last=useRef(v.value)
  const { play }=useFoley()
  const { shot,part }=v, opening=shot==='whole', {chapter,title}=scenes[shot]
  const pins=landmarks(v), focus=part?anatomy[part]:null, progress=track(v)
  const cue=useCallback((id:Shot,t:number)=>{
    const prev=last.current
    const passed=(point:number)=>prev<point&&t>=point
    if(id==='slice'||id==='canals')play('slice',Math.min(.74,.19+Math.abs(t-prev)*4))
    if(id==='cavity'&&decayStage(t)!==decayStage(prev))play('decay',.68)
    if(id==='filling'&&passed(.95))play('fill')
    if(id==='endo'&&passed(.09))play('clean')
    if(id==='endo'&&passed(.63))play('seal',.77)
    if(id==='endo'&&passed(.97))play('fill')
    if(id==='cap'&&passed(.965))play('crown')
    if(id==='implant'){
      if(passed(.35)||passed(.65))play('implant')
      if(passed(.96))play('crown')
    }
    if((id==='arches'||id==='contact')&&passed(.985))play('bite')
    if(id==='mineral'&&passed(.67))play('enamel',.5)
    last.current=t
  },[play])

  const stop=useCallback(()=>{run.current=null;setPlaying(false)},[])
  const move=useCallback((id:Shot,t:number)=>{
    cue(id,t)
    setVisit(s=>s.shot!==id?s:{...s,value:t,done:true,part:null,section:id==='slice'||s.section})
  },[cue])
  const manual=(t:number)=>{stop();move(shot,t)}
  const demonstrate=(state:Visit,full=false)=>{
    const id=state.shot,seconds=repeatable[id]??3
    // The opposing arches must open before they can close for a replay.
    const again=(id==='arches'||id==='contact') && (full||state.value>.989)
    const from=again?state.value:full||state.value>.989?0:state.value
    last.current=from
    const next={...state,part:null,value:from,done:true,section:id==='slice'||state.section}
    if(reduced) {
      stop()
      cue(id,1)
      setVisit({...next,value:1})
      return
    }
    run.current={shot:id,from,to:again?0:1,elapsed:0,again,seconds:again?1.16:seconds*Math.max(.24,1-from)}
    setVisit(next)
    setPlaying(true)
  }
  useEffect(()=>{
    if(!playing||guide)return
    let id=0,prev=0
    const tick=(time:number)=>{
      const r=run.current
      if(!r)return
      if(prev&&!document.hidden&&!isWorldPaused()){
        r.elapsed+=Math.min(.065,(time-prev)/1000)
        const p=clamp(r.elapsed/r.seconds)
        const m=r.shot==='cavity'||r.shot==='endo'?p:p*p*(3-2*p)
        move(r.shot,r.from+(r.to-r.from)*m)
        if(p===1){
          if(!r.again){stop();return}
          run.current={...r,elapsed:0,again:false,from:0,to:1,seconds:repeatable[r.shot]??3}
        }
      }
      prev=time
      id=requestAnimationFrame(tick)
    }
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  },[playing,move,stop,guide])
  useEffect(()=>{ if(reduced)stop() },[reduced,stop])

  function enter(id:Shot) {
    stop()
    const next=arrive(id)
    if(id==='contact'&&shot==='arches')next.value=v.value
    last.current=next.value
    setVisit(next);setHand(NEUTRAL);setGuide(false);setReset(n=>n+1)
    play('zoom',.77)
  }
  function pick(id:Part|null) {
    if(id){stop();play(voices[id]??'enamel',.76)}
    setVisit(s=>({...s,part:id===s.part?null:id}))
  }
  function cycle(by:number){
    if(!part)return
    const i=pins.indexOf(part)
    pick(pins[(i+by+pins.length)%pins.length])
  }
  function section() {
    stop()
    if(shot==='slice')setVisit(s=>({...s,part:null,section:true,value:s.value<.3?1:0}))
    else setVisit(s=>({...s,part:null,section:!s.section}))
    play('slice',.83)
  }

  const steps:Step<Chapter>[] = SHOTS.map(id=>({
    id,chapter:scenes[id].chapter,title:tx(scenes[id].title),enter:()=>enter(id),
    show:demos[id]?()=>demonstrate(v,id==='contact'):undefined,
    seconds:Math.max(6,(demos[id]??0)+2.4),
  }))
  const summary=part?tx(anatomy[part].name):tx(title)
  useShareableState({state:publish(v,hand,labels),summary:[summary,progress?.readout?tx(progress.readout):''].filter(Boolean).join(' · ')})
  const closed=shot==='slice'?v.value<.3:!v.section
  const clickable=shot==='mineral'||canClose(shot)||shot==='socket'||shot==='contact'
  const kicker=shot==='implant'?'缺牙修复示例':kickers[chapter]
  return (
    <WorldStage id="teeth" label={tx('拆开一口牙')} controls={controls} shade="none">
      <Scene visit={v} initial={initial.view} reset={reset} reduced={reduced} paused={guide} labels={labels}
        play={play} onPick={pick} onHand={setHand} onSlide={manual} onHold={stop}/>
      <div className="teeth-field" data-scene={shot} data-stat={v.value.toFixed(3)} data-playing={playing} data-protect={v.protect} data-experience-overlay="true">
        {labels&&shot==='slice'&&!part&&<div className="teeth-gauge" hidden aria-hidden="true"><span>{tx('约 4.8 毫米')}</span></div>}
        {labels&&!opening&&!part&&pins.map(id=>
          <div key={id} className="teeth-anchor" data-tooth-pin={id} hidden>
            <Pin always label={tx(shot==='contact'?'下磨牙颊沟':anatomy[id].name)} onClick={()=>pick(id)}/>
          </div>)}
      </div>
      {!focus&&<WorldTitle key={shot} className="teeth-words" opening={opening}
        kicker={opening?tx('下颌第一恒磨牙'):tx(kicker)} title={tx(title)} text={tx(explain(v))}>
        {clickable&&(
          shot==='mineral'
          ? <Action outline icon={v.protect?DropHalf:Sparkle} onClick={()=>{play('enamel');demonstrate({...v,protect:!v.protect},true)}}>
              {tx(v.protect?'频繁吃甜食':'让釉质再矿化')}
            </Action>
          :shot==='contact'
          ? <Action outline icon={ArrowCounterClockwise} onClick={()=>enter('whole')}>{tx('回到开始')}</Action>
          : <Action outline icon={Scissors} onClick={section}>{tx(closed?'回到剖面':'查看外表')}</Action>
        )}
      </WorldTitle>}
      {part&&focus&&<Card title={tx(focus.name)} kicker={tx('科普示意')} closeLabel={tx('关闭')} onClose={()=>pick(null)}
        onPrevious={pins.length>1?()=>cycle(-1):undefined} onNext={pins.length>1?()=>cycle(1):undefined}
        previousLabel={tx('上一个部位')} nextLabel={tx('下一个部位')}>
        <p>{tx(focus.text)}</p>
      </Card>}
      {progress&&<Transport label={tx(progress.label)} value={v.value} onChange={manual}
        onPlay={()=>playing?stop():demonstrate(v)} playing={playing} playLabel={tx(playing?'暂停演示':'播放演示')}
        start={tx(progress.start)} end={progress.end?tx(progress.end):undefined}
        readout={progress.readout?tx(progress.readout):undefined} note={progress.note?tx(progress.note):undefined}/>}
      <StepBar world="teeth" label={tx('选择章节')} steps={steps} now={shot} shown={v.done}
        chapters={CHAPTERS.map(id=>({id,label:tx(chapters[id]),icon:glyph[id]}))}/>
      {!progress&&!part&&<Hint>{opening?tx('拖动旋转 · 双指或滚轮缩放'):tx('轻点模型看结构')}</Hint>}
      <Tools>
        {!opening&&<Tool icon={MapPin} label={tx(labels?'隐藏标记':'显示标记')} pressed={labels} onClick={()=>setLabels(s=>!s)}/>}
        <Tool icon={ArrowCounterClockwise} label={tx('复原这一步')} onClick={()=>enter(shot)}/>
        <Tool icon={Info} label={tx('模型说明与依据')} onClick={()=>setGuide(true)}/>
      </Tools>
      {guide&&<Explain title={tx('模型说明与依据')} closeLabel={tx('关闭')} onClose={()=>setGuide(false)}>
        <p>{tx('牙冠宽约 11 毫米，冠高约 7.5 毫米，根长约 14 毫米。剖面沿根管略弯，血管、神经和牙周膜为便于辨认而加粗。')}</p>
        <p>{tx('滑杆只控制演示。四种修复分别举例，可以组合使用。种植示例从缺牙开始，省略手术和愈合过程。')}</p>
        <p>{tx('结构和进程为教学示意。牙齿形态和病程因人而异，诊断与治疗选择需要牙医检查。')}</p>
        <p className="teeth-citations">{articles.map(([name,url])=><a key={url} href={url} target="_blank" rel="noreferrer">{tx(name)} ↗</a>)}</p>
      </Explain>}
    </WorldStage>
  )
}
