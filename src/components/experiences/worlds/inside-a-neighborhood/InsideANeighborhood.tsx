import {useEffect, useReducer, useState} from 'react'
import { ArrowCounterClockwise, ArrowUUpLeft, Compass, Crosshair, Buildings, CarProfile, Circuitry, HouseLine, Pause, Play, SlidersHorizontal, Sparkle, SpeakerHigh, SpeakerSlash, Stack } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useIncomingShareState, useStormJourney } from '~/lib/storm-to-garage/journey'
import { readOption } from '~/lib/share-state'
import { useI18n } from '~/i18n'
import { GardenReplay, trialSummary } from './ui/GardenReplay'
import { PanelView } from './ui/Panel'
import { words, Metrics } from './ui/common'
import { readings, headline, position } from './ui/readings'
import { useExperienceI18n } from '~/i18n/experience'
import { tour,order,manual,duration,seconds,type Chapter,type StepId } from './tour'
import { useAcoustics } from './acoustics'
import { Scene } from './Scene'
import { restore,save } from './share'
import './styles/inside-a-neighborhood.css'

const act:Partial<Record<StepId,string>>={
  water:'打开花洒',pressure:'只靠市政水压',socket:'剖开插座',power:'同时打开',packet:'播放视频',wifi:'移到书房',bell:'按门铃',
  charge:'让更多车充电',plug:'拔掉塞子',outage:'模拟停电',storm:'下暴雨',
}
const chapters=[
  {id:'home',label:'家里',icon:HouseLine},
  {id:'lines',label:'追踪',icon:Circuitry},
  {id:'building',label:'楼里',icon:Buildings},
  {id:'below',label:'地下',icon:CarProfile},
  {id:'events',label:'联动',icon:Sparkle},
] as const
const id='inside-a-neighborhood'
export function InsideANeighborhood({controls}:{controls:ExperienceControls}){
  const tx=useExperienceI18n()
  const l=words(useI18n().locale==='en'),{t}=l
  const incoming=useIncomingShareState()
  const [j]=useState(()=>restore(incoming,readOption(incoming,'step',order,'home')))
  const [,refresh]=useReducer(n=>n+1,0)
  j.touch=()=>{j.inputRevision++;refresh()}
  const toggleSound=useAcoustics(j)
  const item=tour[j.step]
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented)return
      if(j.placingPhone){j.detail='';j.touch()}
      else if(j.panel||j.choosing){j.panel='';j.selected='';j.choosing=false;j.touch()}
      else if(j.saved)j.back()
      else if(j.detached)j.changeView()
      else return
      e.preventDefault();e.stopPropagation()
    }
    window.addEventListener('keydown',key,true)
    return ()=>window.removeEventListener('keydown',key,true)
  },[j])
  const steps:Step<Chapter>[]=order.map(k=>({
    id:k,chapter:tour[k].chapter,title:tx(tour[k].title),
    enter:()=>j.enter(k),show:manual.includes(k)?()=>j.perform():undefined,
    seconds:seconds[k]??(duration[k]??5)+2,
  }))
  const opening=j.step==='home'&&!j.saved&&!j.choosing
  const ui={j,l}
  const kicker=opening?tx('从十二楼的客厅出发'):tx(chapters.find(c=>c.id===item.chapter)!.label)
  const copy=headline(ui,{title:tx(item.title),text:tx(item.text)},kicker)
  const metrics=readings(ui)
  const metric=metrics[0], title=j.selected?l.name(j.selected):copy.title
  const reading=metric&&typeof metric[1]==='string'?metric[0]+' '+metric[1]:''
  const linkState=metrics[2]?.[1]
  const summary=!j.selected&&j.activeFocus==='wifi'&&typeof linkState==='string'?
    'Wi-Fi '+metric[1]+' · '+linkState:reading?title+' · '+reading:title
  const snapshot=save(j)
  const trail=useStormJourney('garage',j.trial?snapshot:null, incoming)
  useShareableState({state:trail.state??snapshot,summary:j.trial?trialSummary(ui):summary})
  const label=tx('拆开一座小区')
  const timed=j.timed && (j.shown||!!j.saved) && !j.choosing && !(j.step==='measure'&&!j.saved&&j.measure!=='height'&&j.measure!=='wall')
  const manualNow=j.isManual&&!j.shown&&!j.saved
  const walking=j.activeFocus==='stroll'
  const steel=j.activeFocus==='rebar'
  const lab=()=>j.togglePanel(j.activePlace==='sample'?'section':j.step==='free'&&!j.saved?'systems':'lab')
  return <WorldStage id={id} label={label} controls={controls} shade="side">
    <Scene journey={j}/>
    {j.trial&&<GardenReplay {...ui} links={trail.links} toggleSound={toggleSound}/>}
    {!j.trial&&!j.panel&&<WorldTitle key={j.step} opening={opening} title={copy.title} text={copy.text} kicker={copy.kicker}
      more={!opening&&!j.choosing&&<Metrics rows={metrics}/>}>
      {manualNow && <Action outline icon={Play} onClick={()=>j.perform()}>{tx(act[j.step]!)}</Action>}
      {j.step==='storm'&&!j.saved&&<Action onClick={()=>j.setTrial()}>{t('同一场雨，换种地面','Compare garden soils')}</Action>}
      {walking&&<Action outline icon={Stack} onClick={()=>j.stroll()}>
        {j.activePlace==='site'?t('看脚下的车库','Look below'):t('回到小路','Back to path')}
      </Action>}
      {steel&&<Action outline icon={j.detail==='tie'?Buildings:Crosshair} onClick={()=>{
        j.detail=j.detail==='tie'?'barTower':'tie';j.changeView()
      }}>{j.detail==='tie'?t('拉远看整栋楼','Zoom out to tower'):t('放大钢筋交点','Zoom to the bars')}</Action>}
      {steel&&<Action icon={SlidersHorizontal} onClick={lab}>{tx('动手试试')}</Action>}
      {!opening&&!manualNow&&!walking&&!steel&&<Action outline icon={SlidersHorizontal} onClick={lab}>{
        j.placingPhone?t('放好并比较','Compare here'):j.choosing?t('选择位置','Pick a region'):j.activePlace==='sample'?t('换个地方','Other sections'):
        j.ridingNow?t('沿线探索','Route controls'):j.step==='free'&&!j.saved?tx('自由透视'):tx('动手试试')}</Action>}
      {j.step==='drive'&&!j.saved&&<Action icon={j.activeFocus==='lane'?CarProfile:Compass} onClick={()=>j.seeLane(j.activeFocus!=='lane')}>
        {j.activeFocus==='lane'?t('回到驾驶座','Driver view'):t('俯看路线','Route view')}
      </Action>}
      {j.step==='evening'&&!j.saved&&<Action icon={j.wholeEvening?HouseLine:Buildings} onClick={()=>j.showEvening(!j.wholeEvening)}>{j.wholeEvening?t('跟着家人','With the family'):t('透视整栋楼','See the tower')}</Action>}
      {j.saved&&<Action icon={ArrowUUpLeft} onClick={()=>j.back()}>{t('回到原处','Go back')}</Action>}
      {j.detached&&!j.saved&&!opening&&<Action icon={Crosshair} onClick={()=>j.changeView()}>{t('跟随镜头','Follow')}</Action>}
    </WorldTitle>}
    <PanelView {...ui}/>
    {timed&&<Transport value={j.progress} label={tx('进度')} playing={j.playing&&!j.paused} onPlay={()=>j.play()}
      playLabel={tx(j.playing&&!j.paused?'暂停':'播放')} onChange={v=>j.seek(v)} readout={position(ui)} />}
    <Hint>{tx('拖动旋转 · 双指或滚轮缩放')}</Hint>
    {!j.trial&&<Tools>
      <Tool icon={Compass} label={t('自由探索','Explore')} pressed={j.panel==='explore'} onClick={()=>j.togglePanel('explore')}/>
      <Tool icon={Stack} pressed={j.panel==='systems'} label={tx('自由透视')} onClick={()=>j.togglePanel('systems')}/>
      <Tool icon={j.sound?SpeakerHigh:SpeakerSlash} pressed={j.sound} label={tx('环境声')} onClick={toggleSound}/>
      <Tool icon={j.paused?Play:Pause} label={tx(j.paused?'继续':'暂停')} pressed={j.paused} onClick={()=>{j.paused=!j.paused;j.touch()}}/>
      <Tool icon={ArrowCounterClockwise} label={tx('一键复原')} onClick={()=>j.enter('home')}/>
    </Tools>}
    <StepBar world={id} label={tx('选择看哪里')} chapters={chapters.map(c=>({...c,label:tx(c.label)}))} steps={steps} now={j.step} shown={j.shown}/>
  </WorldStage>
}
