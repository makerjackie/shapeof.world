import { useRef, useState } from 'react'
import {
  ArrowCounterClockwise, ArrowsIn, ArrowsOut, Barricade, Building, CloudRain, Drop, Flame, FlowArrow,
  Info, Lightning, PaperPlaneTilt, Power, SkipBack, SlidersHorizontal, Snowflake, Stack, Train, WaveSine,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { useIncomingShareState, useStormJourney } from '~/lib/storm-to-garage/journey'
import { STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { useWorldReducedMotion } from '~/lib/world-motion'
import {
  actionReached, canClear, compareAtCursor, experiment, grateBlocked, observe, seekStorm, start, timed, visitStep,
  watchpoint, waterAtStart, type Guide, type Watchpoint,
} from './director'
import { measurement, timeLabel } from './replay'
import { StormReadout } from './StormReadout'
import { coolingDemand, pumpPower, responses } from './model'
import { Scene } from './Scene'
import { describe, restore } from './share'
import { useCitySound } from './sound'
import { pausedFinding, steps, story, type StepId } from './story'
import './styles/city-cutaway.css'
import './styles/storm.css'

const actionIcon = {
  outfall:WaveSine, tap:Drop, lamp:Power, generator:Stack, cooling:Snowflake,
  gas:Flame, fiber:PaperPlaneTilt, metro:Barricade, waste:ArrowsIn, storm:FlowArrow,
  tide:WaveSine, return:ArrowsOut,
}

export function CityCutaway({ controls }: { controls: ExperienceControls }) {
  const tx=useExperienceI18n()
  const incoming=useIncomingShareState()
  const reduced=useWorldReducedMotion()
  const [p,set]=useState(()=>{
    const entry=restore(incoming)
    return entry.replay && reduced ? {...entry,running:false} : entry
  })
  const [live,sample]=useState(()=>p.initial??waterAtStart(p.step))
  const recording=useRef<Guide|null>(null)
  const {replay}=p
  const water=replay?measurement(replay,p.acted):live
  const {audio}=useCitySound()
  const {step,acted,detail}=p
  const site=story[step]
  const storm=experiment(step)
  const reached=actionReached(p)
  const title=step==='tide' && grateBlocked(p)?'雨水口还被落叶挡着':
    !reached?site.title:step==='return'?'一条街，连着整座城':
    step==='storm'?'清走落叶之后':step==='tide'?'潮水退了，积水呢？':site.title
  const ended=replay?.second===STORM_SECONDS
  const action=replay && ended && !replay.changed?(step==='storm'?'重放并清障':'重放并退潮'):
    replay?.changed && step==='storm'?(acted?'看堵塞组':'看清障组'):acted&&site.undo?site.undo:site.action
  const finding=replay && !p.running ? pausedFinding(replay,step==='tide',tx) : undefined
  const description=finding??tx(replay && acted && !reached?'回放到标记处，B 组才会改变。':
    storm && !replay?'调一调雨量，看水深和泵功率怎么变。':
    reached && site.after?site.after:site.description)
  const here=responses(water)
  const chapters=[
    {id:'street',label:tx('街角'),icon:Building},
    {id:'water',label:tx('追水'),icon:Drop},
    {id:'power',label:tx('能源'),icon:Lightning},
    {id:'routes',label:tx('往来'),icon:Train},
    {id:'storm',label:tx('暴雨'),icon:CloudRain},
  ] as const
  const state=describe(p,water)
  const trail=useStormJourney('city',replay?state:null, incoming)
  useShareableState({
    state:trail.state??state,
    summary:replay?timeLabel(replay.second)+' · '+description:description,
  })

  function enter(id:StepId){
    recording.current=null
    sample(waterAtStart(id))
    set(current=>{
      const next=visitStep(id,current)
      return next.replay && reduced && !current.replay ? {...next,running:false} : next
    })
  }
  function reset(){
    audio.cue('reset')
    if(!storm)return enter(step)
    sample(waterAtStart(step))
    const fresh=start(step,p.visit+1)
    set(replay?timed({...fresh,running:false},0,step==='tide'?replay.clearAt:undefined):fresh)
  }
  function switchRain(){
    if(replay){
      recording.current={...p,running:false,hold:undefined}
      sample(water)
      set({...p,visit:p.visit+1,initial:water,replay:undefined,hold:undefined,
        acted:reached,trial:reached?1:0,running:!reduced})
    }else{
      const saved=recording.current
      recording.current=null
      set(saved?.step===step?{...saved,visit:p.visit+1}:timed({...start(step,p.visit+1),running:!reduced}))
    }
  }
  function seek(second:number){set(current=>seekStorm(current,second))}
  function act() {
    const repeat=step==='fiber'||step==='waste'
    audio.cue(step==='storm'?'clear':step==='fiber'?'signal':step==='tap'||step==='gas'?'valve':
      step==='metro'||step==='tide'||step==='outfall'?'gate':'switch')
    if(replay)return set(compareAtCursor)
    set(current=>({...current,trial:current.trial+1,acted:repeat||!current.acted,
      detail:false,running:true,hold:step==='metro'||step==='return'||current.detail?undefined:current.hold}))
  }
  const destination=watchpoint(p)
  // Only the close-up follows the watchpoint. The experiment and action
  // button stay with the same rain event while the visitor looks around.
  const part=p.gate?'站口挡板':storm&&destination==='storm'?'雨水口':
    storm&&destination==='tide'?(p.away||!reached?'泵站排水管':'河岸排口'):site.kicker
  const watch=[
    {id:'storm',label:tx('路面')},
    {id:'tide',label:tx('泵站')},
    {id:'metro',label:tx('站口')},
  ] as const
  const views=<Tabs<Watchpoint> label={tx('观察同一场雨')} tabs={watch} value={destination as Watchpoint}
    onChange={where=>set(current=>observe(current,where))}/>
  const inspect=()=>set(current=>({...current,detail:!current.detail,hold:undefined}))
  const readings=[
    [tx('路面积水'),`${here.depthMm} mm`],
    [tx('集水池'),`${Math.round(here.fullness*100)}%`],
    [tx('泵功率'),`${pumpPower(water.pumpRate).toFixed(1)} kW`],
    [tx('车流'),tx(here.slowdown>.52?'缓行':here.slowdown>.014?'减速':'正常')],
    [tx('站口'),tx(here.barrier>=.997?'已设防':here.barrier>.003?'部分升起':'正常')],
  ] as const

  return <WorldStage id="city-cutaway" label={tx('拆开一座城市')} controls={controls}
    shade={step==='return'&&acted?'ends':'side'}>
    <Scene guide={p} audio={audio} sample={sample}
      advanceStorm={(visit,seconds)=>set(current=>current.visit===visit && current.replay && current.running
        ?seekStorm(current,current.replay.second+seconds,true):current)}
      pick={id=>{
        if(canClear(p) && (id==='storm'||id==='inlet'))act()
        else if(id===step||storm)inspect()
        else enter(id)
      }}
      hold={(view,spread)=>set(current=>({...current,hold:view,spread:current.step==='street'?spread:current.spread}))}/>
    <WorldTitle key={step} opening={step==='street'}
      kicker={tx(replay?'教学暴雨 · 4,320 m² · 时间 ×30':storm?'自由调雨 · 时间 ×30':site.kicker)}
      title={tx(title)} text={description}>
      {action&&<>
        <Action outline icon={step==='return'&&acted?ArrowsIn:actionIcon[step as keyof typeof actionIcon]} onClick={act}>
          {tx(action)}
        </Action>
        {step==='tide'&&trail.links}
      </>}
    </WorldTitle>

    {detail&&<Card kicker={tx('示意')} title={tx(part)} onClose={inspect} closeLabel={tx('关闭说明')}>
      <p>{tx(p.gate?'这里用街道低点的水深做演示。水深上升，站口提前设防。水退后挡板落下。真实车站还要看入口标高和现场情况。':story[destination].note)}</p>
      {replay&&<>
        <p>{tx('两组起点都是路面 44 毫米、池内 2.1 立方米。15 分钟共降雨 28.2 毫米。浅色段是后续推演，复位后可以改在别的时刻操作。')}</p>
        <p>{tx('累计外溢')} · {water.spillTotal.toFixed(1)} m³</p>
      </>}
    </Card>}
    {step==='slice'&&<Transport label={tx('剖开程度')} value={p.spread} step={.005}
      onChange={spread=>set(current=>({...current,spread,hold:undefined}))}
      start={tx('合拢')} end={tx('展开')} readout={Math.round(p.spread*100)+'%'}/>}
    {step==='cooling'&&!detail&&<Readout className="city-cooling" rows={[
      [tx('制冷量'),coolingDemand(acted).heat.toFixed(0)+' kW'],
      [tx('用电功率'),(acted?coolingDemand(false).electric.toFixed(1)+' → ':'')+coolingDemand(acted).electric.toFixed(1)+' kW'],
    ]} note={tx('模拟值')}/>}
    {replay&&<>
      {!detail&&<StormReadout replay={replay} tide={step==='tide'} acted={acted} rain={p.rain} seek={seek}>
        {views}
      </StormReadout>}
      <Transport label={tx('暴雨时间')} min={0} max={STORM_SECONDS} step={1} value={replay.second}
        onChange={seek} playing={p.running} playLabel={tx(ended?'重放':p.running?'暂停':'继续')}
        onPlay={()=>set(current=>ended?seekStorm(current,0,true):{...current,running:!current.running})}
        start={tx('同一场雨')} readout={timeLabel(replay.second)+' / '+timeLabel(STORM_SECONDS)}/>
    </>}
    {storm&&!replay&&<>
      {!detail&&<Readout className="city-meter" rows={readings} note={here.spill?tx('路面外溢'):undefined}>
        {views}
      </Readout>}
      <Transport label={tx('降雨强度')} min={0} max={160} step={2} value={p.rain}
        onChange={rain=>set(current=>({...current,rain}))}
        onPlay={()=>set(current=>({...current,running:!current.running}))} playing={p.running}
        playLabel={tx(p.running?'暂停':'继续')} start={tx('雨强')} readout={p.rain+' mm/h'}/>
    </>}

    <StepBar world="city-cutaway" label={tx('选择章节')} chapters={chapters} now={step} shown={p.trial>0}
      steps={steps.map(({id,chapter,title})=>({
        id,chapter,title:tx(title),enter:()=>enter(id),show:story[id].after?act:undefined,
        seconds:id==='street'?10:experiment(id)?9:7,
      }))}/>
    {!detail&&<Tools>
      <Tool icon={Info} label={tx('观察细节')} onClick={inspect}/>
      {replay&&<Tool icon={SkipBack} label={tx('从头重放')} onClick={()=>set(current=>seekStorm(current,0,true))}/>}
      {storm&&<Tool icon={replay?SlidersHorizontal:CloudRain} label={tx(replay?'自由调雨':'回到同一场雨')} onClick={switchRain}/>}
      {!storm&&step!=='slice'&&<Tool icon={Stack} label={tx(step==='street'?'剖开街道':'回到剖面')} onClick={()=>enter('slice')}/>}
      <Tool icon={ArrowCounterClockwise} label={tx(step==='street'?'重播开场':'复位')} onClick={reset}/>
    </Tools>}
    {!storm&&step!=='cooling'&&<Hint>
      <span className="city-mouse">{tx('拖动旋转 · 滚轮缩放')}</span>
      <span className="city-touch">{tx('拖动旋转 · 双指缩放')}</span>
    </Hint>}
  </WorldStage>
}
