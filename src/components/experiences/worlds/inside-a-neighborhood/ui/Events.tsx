import { useRef } from 'react'
import { CH } from '../plan'
import { bayDepth, GENERATOR_DELAY, rainRate, runoff, streetDepth, STORM_SECONDS, SUMP_L, water } from '../model'
import { evening, stepsEvening } from '../journey'
import { Choice, Floor, Group, litres, Points, rate, Routes, Rows, Scale, See, Switch, kw, seconds, type UI } from './common'
import { RIDES } from './schedule'
import { powerLabel } from './readings'

export function Storm(ui:UI) {
  const {j,l:{t}}=ui,{o,d,e}=j,r=d.rain
  const rain=rainRate(o,r),q=runoff(o,rain),active=r.pumpOn&&e.feed.drainPower&&o.pumps>0
  const first=r.first==='street'?t('路面低点','Road'):r.first==='bay'?t('坡底车道','Ramp foot'):t('尚无','None yet')
  const trial=o.rain===105&&o.drain===1.2&&o.porous===.9
  const compare=j.step==='storm'&&!j.saved
  const depths=useRef<HTMLDivElement>(null)
  const finish=()=>{
    j.skipToRainEnd()
    // On short screens the new figures can fall below the visible controls.
    requestAnimationFrame(()=>depths.current?.scrollIntoView({block:'nearest'}))
  }
  return <>
    <Rows rows={[[t('降雨历时','Rain duration'),r.duration>=STORM_SECONDS?t('雨停了','Rain ended'):seconds(r.duration)+' / 15 min'],
      [t('最先积水处','First above 2 mm'),first],[t('路面低点','Street low spot'),streetDepth(r).toFixed(1)+' mm'],
      [t('坡底低点','Ramp foot'),bayDepth(r).toFixed(1)+' mm'],
      [t('集水坑','Sump'),(r.sump/1000).toFixed(2)+' / 3.60 m³'],
      [t('排水泵','Sump pumps'),!e.feed.drainPower?t('停电','No power'):active?(r.sump>SUMP_L*.75&&o.pumps>1?'20 L/s':'10 L/s'):t('停止','Stopped')]]}/>
    <Group>
      <Choice onClick={()=>j.stormView('site')}>{t('地面','Surface')}</Choice>
      <Choice onClick={()=>j.stormView('ramp')}>{t('坡顶','Crest')}</Choice>
      <Choice onClick={()=>j.stormView('sumpWide')}>{t('坡底','Ramp foot')}</Choice>
      <Choice onClick={()=>j.stormView('sump')}>{t('双泵','Pumps')}</Choice>
    </Group>
    <Scale label={t('雨强','Rain intensity')} min={0} max={200} step={5} value={o.rain} display={o.rain+' mm/h'} change={v=>j.change('rain',v)}/>
    <Scale label={t('排水能力','Drain capacity')} min={0} max={1.5} step={.05} value={o.drain} change={v=>j.change('drain',v)}/>
    <Scale label={t('绿地滞蓄能力','Garden retention')} value={o.porous} step={.05} change={v=>j.change('porous',v)}/>
    <Group label={t('可用排水泵','Available pumps')}>{[0,1,2].map(x=>
      <Choice key={x} pressed={o.pumps===x} onClick={()=>j.change('pumps',x)}>{x}</Choice>)}</Group>
    <Group>
      <Choice onClick={()=>j.restartRain()}>{t('相同条件重来','Restart storm')}</Choice>
      {compare&&rain>0&&<Choice onClick={finish}>{t('快进到雨停','Skip to rain end')}</Choice>}
      {compare&&j.paused&&<Choice onClick={()=>{j.paused=false;j.touch()}}>{t('继续模拟','Resume simulation')}</Choice>}
    </Group>
    {compare&&<>
      <Group label={t('同一场雨，水泵有多大用？','Same storm. Do pumps help?')}>
        <Choice pressed={trial&&o.pumps===2} onClick={()=>j.restartRain(2)}>{t('两台可用','Both available')}</Choice>
        <Choice pressed={trial&&o.pumps===0} onClick={()=>j.restartRain(0)}>{t('两台停用','Both disabled')}</Choice>
      </Group>
      {j.paused&&r.duration>=STORM_SECONDS&&<div role="status" ref={depths}><Rows rows={[
        [t('雨停时的路面','Street after rain'),streetDepth(r).toFixed(1)+' mm'],
        [t('雨停时的坡底','Ramp after rain'),bayDepth(r).toFixed(1)+' mm'],
      ]}/></div>}
      <p>{t('两次都从空坑开始，雨强 105 mm/h，排水能力 120%，绿地滞蓄 90%。快进到雨停，比较坡底水深。',
        'Both runs start with an empty sump, 105 mm/h of rain, 120% drain capacity and 90% garden retention. Skip to the end and compare depths at the foot of the ramp.')}</p>
    </>}
    <Rows rows={[[t('落雨总量','All rainfall'),(r.fall/1000).toFixed(1)+' m³'],[t('进入管网','Piped away'),((r.pipe+r.lifted)/1000).toFixed(1)+' m³'],
      [t('截留与渗蓄','Held or infiltrated'),(r.soil/1000).toFixed(1)+' m³'],
      [t('地表溢出小区','Surface overflow'),(r.outer/1000).toFixed(1)+' m³'],[t('坡道来水','Ramp runoff'),q.ramp.toFixed(2)+' L/s']]}/>
    <p>{t('时间加速 ','Model time runs at ')}{j.timeFactor}{t(' 倍，降雨持续 15 分钟。低点水深超过 2 毫米记为积水。道路漫过门槛才流进坡道，积水会向周围摊开。','× for 15 minutes of rain. A low point counts as flooded above 2 mm. Water spreads outward and must overtop the crest to reach the ramp.')}</p>
    <Routes {...ui} list={['roof','road','garden','ramp','dewatering']}/>
  </>
}
export function Outage(ui:UI) {
  const {j,l:{t,on}}=ui,{o,d,e,w}=j,{feed}=e
  const compare=(floor:number)=>water({...o,floor},d,e).flows.shower
  return <>
    <See label={o.grid?t('模拟停电','Cut mains power'):t('恢复供电','Restore power')} click={()=>j.toggleGrid()}/>
    <Rows rows={[[t('当前电源','Supply'),powerLabel(ui)],
      [t('电池可用时长','Battery time left'),seconds(d.battery)],
      ...(!o.grid&&o.emergencySet&&!feed.backup?[[t('备用机接手倒计时','Standby in'),(GENERATOR_DELAY-d.startup).toFixed(1)+' s'] as [string,string]]:[]),
      [o.grid?t('恢复过程','Restart'):t('停电时长','Time off'),o.grid?(d.restart>9?t('已完成','Complete'):d.restart.toFixed(1)+' s'):seconds(d.blackout)],
      [t('住户用电','Home'),kw(e.watts)],[t('花园路灯','Path lights'),on(j.parkLights)],[t('应急照明','Emergency lights'),on(feed.emergency)],
      [t('备用发电机','Generator'),on(feed.backup)],[t('排水泵电源','Sump power'),on(feed.drainPower)],
      [t('生活水泵','Booster'),on(feed.pump)],[t('普通电梯','Passenger lift'),on(feed.elevator)],
      [t('光纤网络','Internet'),on(j.net.connected)],[t('车辆充电','EV chargers'),e.evKW+' kW']]}/>
    <Switch label={t('备用机可用','Standby available')} on={o.emergencySet} toggle={()=>j.change('emergencySet',!o.emergencySet)}/>
    {!o.grid&&!o.emergencySet&&d.battery>92&&<See label={t('快进到电池还剩 90 秒','Skip to 90 s of battery left')} click={()=>j.skipToBatteryEnd()}/>}
    <Routes {...ui} list={['standby','dewatering','pathLight']}/>
    <Points {...ui} list={['genset','cells','transfer','safeLight','sumpPower']}/>
    <p>{t('电池按当前应急负荷估算，充满后可维持 30 分钟。它只带照明和部分控制设备。排水泵需要市电或备用机，还要等水位升高才会启动。','At this load the battery can power lights and selected controls for 30 minutes. The sump pump needs grid or generator power and a high enough water level.')}</p>
    <Floor {...ui}/>
    <Scale label={t('初始带压储水','Initial drawdown')} min={0} max={160} step={5} value={o.reserve} display={o.reserve+' L'} change={v=>j.change('reserve',v)}/>
    <Rows rows={[[t('剩余带压水量','Stored pressure supply'),litres(d.reserve)],[t('4 层花洒','Level 4'),rate(compare(4))],
      [t('所选层花洒','Selected floor'),rate(w.flows.shower)],[t('24 层花洒','Level 24'),rate(compare(24))]]}/>
    {!j.ridingNow&&j.step==='outage'&&<Group>
      <Choice onClick={()=>{j.location='site';j.focus='';j.changeView()}}>{t('小区','Site')}</Choice>
      <Choice onClick={()=>{j.location='flat';j.focus='flat';j.changeView()}}>{t('家里','Home')}</Choice>
      <Choice onClick={()=>{j.location='garage';j.focus='plant';j.changeView()}}>{t('机房','Plant')}</Choice>
      <Choice onClick={()=>{j.visit('garage','pump');j.detail='vessel';j.panel='lab';j.touch()}}>{t('看带压水罐','See pressure vessel')}</Choice>
    </Group>}
    <p>{t('假定市政供水正常。备用机 8 秒后带部分公用负荷，普通住宅和生活水泵不在其中。随后加速 30 倍，复电按真实秒数分批演示。比较栏只改变楼层，按同一份余量估算。','The mains water supply stays up. Standby starts after 8 s for selected services, excluding flats and boosters. Time then runs at 30×. Restart plays in seconds. Floor comparisons use the same remaining reserve.')}</p>
  </>
}
export function Evening(ui:UI) {
  const {j,l:{t,on}}=ui,{o,e,w}=j
  return <>
    <Group label={t('观察范围','Viewpoint')}>
      <Choice pressed={!j.wholeEvening} onClick={()=>j.showEvening(false)}>{t('跟着家人','With the family')}</Choice>
      <Choice pressed={j.wholeEvening} onClick={()=>j.showEvening(true)}>{t('透视整栋楼','See the whole tower')}</Choice>
    </Group>
    <Group label={t('停在这一刻','Pause at an event')}>
      {RIDES.map((pair,i)=><Choice key={i} pressed={evening(j.progress).state===i} onClick={()=>{j.seek(stepsEvening[i]+.018);j.changeView()}}>{t(...pair)}</Choice>)}
    </Group>
    <Switch label={t('建筑透视','See through')} on={j.xray} toggle={()=>{
      j.glass=!j.xray;j.xrayOverride=j.glass
      j.mask=j.glass?CH.water|CH.power|CH.data:0;j.touch()
    }}/>
    <Group>
      <Choice onClick={()=>{j.play();j.panel='';j.touch()}}>{j.playing?t('暂停','Pause'):t('继续观看','Continue')}</Choice>
      <Choice onClick={()=>j.togglePanel('systems')}>{t('选择系统','Choose layers')}</Choice>
    </Group>
    <Rows rows={[[t('充电','EV'),e.evKW+' kW'],[t('户内功率','Home load'),kw(e.watts)],[t('照明','Lighting'),on(e.powered.lights)],
      [t('空调','Cooling'),on(e.powered.ac)],[t('淋浴','Shower'),rate(w.flows.shower)],[t('电磁炉','Hob'),on(e.powered.hob)],
      [t('视频','Video'),on(j.net.wired&&e.powered.tv)]]}/>
    <p>{t('这是剪短的生活片段。拖动时间可以反复比较回家前后哪些支路开始工作。','This is a condensed sequence. Scrub the timeline to compare which services are active before and after arriving.')}</p>
  </>
}
