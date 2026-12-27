import { useState } from 'react'
import {
  ArrowCounterClockwise, ArrowsIn, ArrowsOut, Barricade, Building, CloudRain, Drop, Flame, FlowArrow,
  Info, Lightning, PaperPlaneTilt, Power, Snowflake, Stack, Train, WaveSine,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, StepBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { experiment, observe, start, watchpoint, waterAtStart, type Watchpoint } from './director'
import { coolingDemand, pumpPower, responses } from './model'
import { Scene } from './Scene'
import { describe, restore } from './share'
import { useCitySound } from './sound'
import { steps, story, type StepId } from './story'
import './styles/city-cutaway.css'

const actionIcon = {
  outfall:WaveSine, tap:Drop, lamp:Power, generator:Stack, cooling:Snowflake,
  gas:Flame, fiber:PaperPlaneTilt, metro:Barricade, waste:ArrowsIn, storm:FlowArrow,
  tide:WaveSine, return:ArrowsOut,
}

export function CityCutaway({ controls }: { controls: ExperienceControls }) {
  const tx=useExperienceI18n()
  const incoming=useIncomingShareState()
  const [p,set]=useState(()=>restore(incoming))
  const [water,sample]=useState(()=>p.initial??waterAtStart(p.step))
  const {audio}=useCitySound()
  const {step,acted,detail}=p
  const site=story[step]
  const title=!acted?site.title:step==='return'?'一条街，连着整座城':
    step==='storm'?'清走落叶之后':step==='tide'?'潮水退了，积水呢？':site.title
  const storm=experiment(step)
  const here=responses(water)
  const chapters=[
    {id:'street',label:tx('街角'),icon:Building},
    {id:'water',label:tx('追水'),icon:Drop},
    {id:'power',label:tx('能源'),icon:Lightning},
    {id:'routes',label:tx('往来'),icon:Train},
    {id:'storm',label:tx('暴雨'),icon:CloudRain},
  ] as const
  useShareableState({
    state:describe(p,water),
    summary:tx(acted && site.after?site.after:site.description),
  })

  function enter(id:StepId){
    sample(waterAtStart(id))
    set(current=>start(id,current.visit+1))
  }
  function reset(){audio.cue('reset');enter(step)}
  function act() {
    const repeat=step==='fiber'||step==='waste'
    audio.cue(step==='storm'?'clear':step==='fiber'?'signal':step==='tap'||step==='gas'?'valve':
      step==='metro'||step==='tide'||step==='outfall'?'gate':'switch')
    set(current=>({...current,trial:current.trial+1,acted:repeat||!current.acted,
      detail:false,running:true,hold:step==='metro'||step==='return'||current.detail?undefined:current.hold}))
  }
  const destination=watchpoint(p)
  // Only the close-up follows the watchpoint. The experiment and action
  // button stay with the same rain event while the visitor looks around.
  const part=p.gate?'站口挡板':storm&&destination==='storm'?'雨水口':
    storm&&destination==='tide'?(p.away||!acted?'泵站排水管':'河岸排口'):site.kicker
  const watch=[
    {id:'storm',label:tx('路面')},
    {id:'tide',label:tx('泵站')},
    {id:'metro',label:tx('站口')},
  ] as const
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
      pick={id=>{if(id===step||storm)inspect();else enter(id)}}
      hold={(view,spread)=>set(current=>({...current,hold:view,spread:current.step==='street'?spread:current.spread}))}/>
    <WorldTitle key={step} opening={step==='street'} kicker={tx(site.kicker)}
      title={tx(title)} text={tx(acted&&site.after?site.after:site.description)}>
      {site.action&&<Action outline icon={step==='return'&&acted?ArrowsIn:actionIcon[step as keyof typeof actionIcon]} onClick={act}>
        {tx(acted&&site.undo?site.undo:site.action)}
      </Action>}
    </WorldTitle>

    {detail&&<Card kicker={tx('示意')} title={tx(part)} onClose={inspect} closeLabel={tx('关闭说明')}>
      <p>{tx(p.gate?'这里用街道低点的水深做演示。水深上升，站口提前设防。水退后挡板落下。真实车站还要看入口标高和现场情况。':story[destination].note)}</p>
    </Card>}
    {step==='slice'&&<Transport label={tx('剖开程度')} value={p.spread} step={.005}
      onChange={spread=>set(current=>({...current,spread,hold:undefined}))}
      start={tx('合拢')} end={tx('展开')} readout={Math.round(p.spread*100)+'%'}/>}
    {step==='cooling'&&!detail&&<Readout className="city-cooling" rows={[
      [tx('制冷量'),coolingDemand(acted).heat.toFixed(0)+' kW'],
      [tx('用电功率'),(acted?coolingDemand(false).electric.toFixed(1)+' → ':'')+coolingDemand(acted).electric.toFixed(1)+' kW'],
    ]} note={tx('模拟值')}/>}
    {storm&&<>
      {!detail&&<Readout className="city-meter" rows={readings} note={here.spill?tx('路面外溢'):undefined}>
        <Tabs<Watchpoint> label={tx('观察同一场雨')} tabs={watch} value={destination as Watchpoint}
          onChange={where=>set(current=>observe(current,where))}/>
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
      {step!=='slice'&&<Tool icon={Stack} label={tx(step==='street'?'剖开街道':'回到剖面')} onClick={()=>enter('slice')}/>}
      <Tool icon={ArrowCounterClockwise} label={tx(step==='street'?'重播开场':'复位')} onClick={reset}/>
    </Tools>}
    {!storm&&step!=='cooling'&&<Hint>
      <span className="city-mouse">{tx('拖动旋转 · 滚轮缩放')}</span>
      <span className="city-touch">{tx('拖动旋转 · 双指缩放')}</span>
    </Hint>}
  </WorldStage>
}
