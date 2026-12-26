import { useState } from 'react'
import { encodeShareState, withShareState } from '~/lib/share-state'
import { attributedShareUrl } from '~/lib/share-url'
import { save } from '../share'
import { Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { CH, binKeys, type Appliance, type System, type Tap } from '../plan'
import { has, tour, order, type Panel, type StepId } from '../tour'
import { type Journey, timeScales } from '../journey'
import { appliances, taps, watts } from '../model'
import { feeds, loadFor, neighbours, stopIndex, stopTime, type Track } from '../routes'
import { ink } from '../links'
import { beside, focusItem, rooms, select } from '../selection'
import { isMember, membersAt } from '../supports'
import { layers, layerStart } from '../sections'
import { entry, wordKey } from './objects'
import { Choice, Group, Points, Routes, Rows, Scale, See, Switch, rate, tracks, type UI, type Words } from './common'
import { DriveLab } from './Drive'
import { NetworkLab } from './Communications'
import { Charge, Gauge, Power, Socket } from './Power'
import { Water, Load } from './Water'
import { Safety } from './Safety'
import { AirLab, ClimateLab, Core, EnvelopeLab, Flat, Garage, MeasureLab, Peel, Section } from './Building'
import { Evening, Outage, Storm } from './Events'

const routeGroups:Track[][]=[
  ['water','hot','sink','washbasin','laundry','flush','bath','waste'],[...feeds,'pumpFeed','homeCable','pathLight','charger','standby','dewatering'],['packet','wired','call','answer','gate','broadcast'],
  ['roof','garden','road','ramp'],['exhaust','cooling','vent','fire','report'],
]
function options(l:Words):Record<System,[string,string]>{
  const {t}=l
  return {water:[t('给排水','Plumbing'),ink.fresh],power:[t('强电','Power'),ink.power],data:[t('弱电','Data'),ink.data],
    structure:[t('结构','Structure'),'#ffa28a'],below:[t('地下','Below'),'#a8c4d4'],rain:[t('雨水','Rain'),ink.rain],air:[t('通风与消防','Air and fire'),ink.air]}
}
const scales=['flat','core','tower','site','garage','footing'] as const
export function Systems(ui:UI){
  const {j,l}=ui,{t,name}=l
  const systems=options(l)
  const keys=Object.keys(systems) as System[]
  const layer=(k:System,combine=false)=>{
    const mask=combine?j.mask^CH[k]:CH[k]
    if(j.step==='evening'&&!j.saved&&!(mask&(CH.below|CH.structure))){
      if(!j.wholeEvening)j.showEvening(true)
      j.mask=mask;j.glass=!!mask;j.xrayOverride=undefined;j.touch()
      return
    }
    const stay=j.activePlace==='flat'&&has(j.activeFocus,'home','flat','peel','living','bath','kitchen','power','wifi','free')
    const set=(where:'flat'|'tower'|'garage'|'site')=>{j.visit(where);j.panel='systems'}
    if(!combine&&k==='below')set('garage')
    else if(!combine&&k==='structure')set('tower')
    else if(!combine&&has(k,'air','rain'))set('site')
    else if(!stay&&(!has(j.activeFocus,'site','tower','garage','outage','free','storm')||j.activePlace==='garage'&&!(mask&CH.below)))set('site')
    if(has(j.activePlace,'site','tower')&&combine&&k==='below'&&mask&CH.below)set('site')
    j.xrayOverride=undefined;j.mask=mask;j.glass=!!(mask&(CH.power|CH.data|CH.water|CH.rain|CH.air))
    j.read();j.touch()
  }
  return <>
    {j.wholeEvening&&<See label={t('继续跟着家人','Return to the family')} click={()=>{j.showEvening(false);j.panel='';j.touch()}}/>}
    <Group label={t('只看一个系统','Isolate a system')}>{keys.map(k=>
      <Choice key={k} color={systems[k][1]} pressed={j.mask===CH[k]} onClick={()=>layer(k)}>{systems[k][0]}</Choice>)}</Group>
    <Group label={t('叠加或移除','Add or remove')}>{keys.map(k=>
      <Choice key={k} color={systems[k][1]} pressed={!!(j.mask&CH[k])} onClick={()=>layer(k,true)}>{systems[k][0]}</Choice>)}</Group>
    <Switch label={t('半透明建筑','Transparent shell')} on={j.xray} toggle={()=>{j.glass=!j.xray;j.xrayOverride=j.glass;j.touch()}}/>
    <Group label={t('观察范围','Scale')}>{scales.map(k=>
      <Choice key={k} pressed={j.activePlace===k} onClick={()=>{const mask=j.mask,glass=j.xray;j.visit(k);j.mask=k==='footing'?CH.structure:mask;j.glass=glass;j.touch()}}>{name(k)}</Choice>)}</Group>
    <Group label={t('剖切方向','Cut direction')}>{(['x','z','y'] as const).map((k,i)=>
      <Choice key={k} pressed={j.cutAxis===k} onClick={()=>{j.cutAxis=k;j.touch()}}>{[t('左右','Across'),t('前后','Depth'),t('上下','Vertical')][i]}</Choice>)}</Group>
    <Scale label={t('移走近侧','Section depth')} value={j.cut} change={x=>{j.cut=x;j.touch()}}/>
    <Scale label={t('日照到夜晚','Day to night')} value={j.night} change={x=>{j.night=x;j.touch()}}/>
    <Group>
      <Choice onClick={()=>{j.cut=0;j.mask=0;j.glass=false;j.xrayOverride=undefined;j.touch()}}>{t('还原外观','Clear layers')}</Choice>
      <Choice onClick={()=>j.togglePanel('section')}>{t('取一平方米','Sample 1 m²')}</Choice>
      <Choice onClick={()=>j.togglePanel('trace')}>{t('选条路线','Follow a line')}</Choice>
    </Group>
  </>
}
function Explore(ui:UI) {
  const {j,l:{name,t}}=ui
  return <>
    <Group label={t('从一个房间出发','Begin in a room')}>
      {rooms.map(k=><Choice key={k} onClick={()=>focusItem(j,k)}>{name(k)}</Choice>)}
    </Group>
    <Group label={t('从楼里到楼外','Change scale')}>
      {scales.map(k=><Choice key={k} onClick={()=>j.visit(k)}>{name(k)}</Choice>)}
      {j.activeFocus!=='stroll'&&<Choice onClick={()=>j.stroll()}>{t('花园散步','Garden walk')}</Choice>}
    </Group>
    <Points {...ui} list={['socket','trap','media','livingPort','lift','ev','rebar','alarm']}/>
    <Group label={t('选择工具','Tools')}>
      <Choice onClick={()=>j.enter('peel')}>{t('拆解','Explode')}</Choice>
      <Choice onClick={()=>j.enter('measure')}>{t('测量','Measure')}</Choice>
      <Choice onClick={()=>j.togglePanel('section')}>{t('取一平方米','Sample 1 m²')}</Choice>
      <Choice onClick={()=>j.togglePanel('systems')}>{t('剖切透视','Cut and layer')}</Choice>
    </Group>
    <See label={t('浏览全部故事和实验','All stories and experiments')} click={()=>j.togglePanel('index')}/>
    <See label={t('跟随一条线路','Trace a route')} click={()=>j.togglePanel('trace')}/>
    <See label={t('播放速度与复原','Speed and reset')} click={()=>j.togglePanel('time')}/>
  </>
}
function Index({j,l:{t}}:UI){
  const tx=useExperienceI18n()
  const chapters=['home','lines','building','below','events']
  const titles=[t('家里','Home'),t('水电与信息','Services'),t('楼里','Tower'),t('地下','Below ground'),t('联动','Stories')]
  return <>{chapters.map((c,i)=><Group label={titles[i]} key={c}>
    {order.filter(k=>tour[k].chapter===c).map(k=>
      <Choice key={k} pressed={j.step===k} onClick={()=>j.enter(k)}>{tx(tour[k].title)}</Choice>)}
  </Group>)}</>
}
function Clock({j,l:{t,en}}:UI){
  const [link,setLink]=useState('')
  // Plain HTTP review links and some embedded browsers cannot write to
  // the clipboard. Provide the same URL in a selectable, stable field.
  const manual=typeof navigator!=='undefined'&&!navigator.clipboard?.writeText
  const snapshot=()=>{
    const base=attributedShareUrl(window.location.href,en?'en':'zh',{worldId:'inside-a-neighborhood'})
    setLink(withShareState(base,encodeShareState(save(j))))
  }
  return <>
    <Group label={t('播放速度','Playback speed')}>{timeScales.map(x=>
      <Choice key={x} pressed={j.speed===x} onClick={()=>{j.speed=x;j.touch()}}>{x} ×</Choice>)}</Group>
    <Switch label={t('暂停所有模拟','Pause all simulations')} on={j.paused} toggle={()=>{j.paused=!j.paused;j.touch()}}/>
    <See label={t('回到推荐视角','Reframe camera')} click={()=>{j.panel='';j.changeView()}}/>
    {manual&&<See label={link?t('更新视角链接','Update view link'):t('生成视角链接','Get link to this view')} click={snapshot}/>}
    {manual&&link&&<label className="nh-share-field">
      {t('选中链接即可手动复制','Select the link to copy it manually')}
      <input type="text" value={link} readOnly onFocus={e=>e.currentTarget.select()} onClick={e=>e.currentTarget.select()}/>
    </label>}
    <See label={t('重做当前实验','Reset this experiment')} click={()=>j.enter(j.step)}/>
    <See label={t('复原整个小区','Reset the world')} click={()=>j.enter('home')}/>
  </>
}
function Stops({j,l}:UI) {
  const {t,name}=l,ride=j.ride,r=j.riding
  if(!ride||!r)return null
  const i=stopIndex(r),max=ride.ids.length-1
  const go=(index:number)=>{
    j.seek(stopTime(ride,index))
    j.panel='lab';j.selected='';j.picked=undefined
    j.changeView()
  }
  const key=r.active
  return <>
    <Group label={(i+1)+' / '+(max+1)+' · '+name(r.active)}>
      <Choice disabled={i===0} onClick={()=>go(i-1)}>{t('← 上一站','← Previous')}</Choice>
      <Choice onClick={()=>select(j,key,j.layout.p[key])}>{t('看部件','Inspect')}</Choice>
      <Choice disabled={i>=max||ride.legs[i+1]?.start>j.journeyLimit()+1e-7||j.progress>=j.journeyLimit()-1e-7}
        onClick={()=>go(i+1)}>{t('下一站 →','Next →')}</Choice>
    </Group>
    {(key==='pump'||key==='sewer'&&ride.ids.includes('pump'))&&
      <See label={t('给增压泵的电从哪来？','What powers the pump?')} click={()=>j.trace('pumpFeed')}/>}
    {(key==='sink'||key==='sewer'&&j.track==='sink')&&
      <See label={t('洗菜水排走了，菜叶呢？','What about the vegetable scraps?')} click={()=>focusItem(j,'kitchenWaste')}/>}
    {key==='pumpMotor'&&j.track!=='homeCable'&&
      <See label={t('沿电缆回客厅','Trace the cable home')} click={()=>j.trace('homeCable')}/>}
    {key==='intercom'&&j.track==='call'&&j.net.intercom&&<See label={t('把应答送回单元门','Send a reply downstairs')} click={()=>j.trace('answer')}/>}
    {key==='tv'&&j.track!=='wired'&&<See label={t('电视有电了，画面从哪来？','Where does the picture come from?')} click={()=>j.trace('wired')}/>}
    {key==='tv'&&j.track==='wired'&&<See label={t('换手机，用无线网络看','Try video over Wi-Fi')} click={()=>j.trace('packet')}/>}
    {key==='washer'&&<See label={j.track==='laundry'?t('洗衣机也要电','Find the power feed'):t('洗衣水排到哪儿？','Where does wash water go?')}
      click={()=>j.trace(j.track==='laundry'?'washerFeed':'laundry')}/>}
    {key==='ac'&&j.track==='coolFeed'&&<See label={t('热量排到哪里？','Where does heat go?')} click={()=>j.trace('cooling')}/>}
    {key==='hob'&&j.track==='hobFeed'&&<See label={t('油烟排到哪里？','Where do fumes go?')} click={()=>j.trace('exhaust')}/>}
  </>
}

function Trace(ui:UI){
  const {l:{t}}=ui
  const labels=[t('给排水','Water'),t('强电','Electricity'),t('通信','Data'),t('雨水','Runoff'),t('通风与消防','Air and fire')]
  return <>{routeGroups.map((list,i)=><Routes key={i} {...ui} list={list} label={labels[i]}/>)}</>
}

const homeKeys=['corner','partition','slab','underlay','screed','tiles','ceiling','insulation','window','waterproof','wall','furniture']
const electricKeys:Record<string,Appliance>={lamp:'lights',dryer:'hair'}
const routesAt:Record<string,Track[]>={
  pump:['pumpFeed','homeCable','water'],pumpMotor:['pumpFeed','homeCable'],panel:['pumpFeed','electric','charger','pathLight'],light:['pathLight','standby'],basin:['washbasin'],toilet:['flush'],
  cells:['standby'],genset:['standby','dewatering'],transfer:['standby','dewatering'],emergencyBus:['standby'],safeLight:['standby'],sumpPower:['dewatering','ramp'],
  outletRun:['electric'],acRun:['coolFeed','cooling'],dataRun:['wired'],socket:['electric'],tv:['electric','wired'],ev:['charger'],lamp:['lightsFeed'],shower:['water','hot'],tub:['bath','waste'],
  trap:['water'],branch:['water','waste'],drain:['water'],plug:['waste'],sink:['sink'],heater:['hot','heatFeed'],main:['electric'],
  phone:['packet'],media:['packet'],ont:['packet'],router:['packet','wired','routerFeed'],bell:['call','answer'],intercom:['call','answer'],access:['answer','call'],camera:['gate'],
  gate:['gate'],pa:['broadcast'],security:['call','answer','gate','broadcast'],sump:['ramp','dewatering'],garden:['garden'],road:['road'],roofDrain:['roof'],hood:['exhaust'],
  outdoor:['cooling','coolFeed'],roofVent:['exhaust'],flue:['exhaust'],louvre:['vent'],blower:['vent'],fridge:['fridgeFeed'],hob:['hobFeed','exhaust'],kettle:['kettleFeed'],dryer:['dryerFeed'],washer:['washerFeed','laundry'],
  livingPort:['wired'],switch:['wired'],ac:['coolFeed','cooling'],fan:['vent'],fire:['fire'],alarm:['report'],alarmBus:['report'],alarmPanel:['report'],sprinkler:['fire'],transformer:['electric','charger'],
}
function LayerInfo(ui:UI) {
  const {j,l}=ui,{t}=l
  const list=layers[j.sample]
  const index=list.findIndex(([key])=>key===j.selected)
  const [key,zh,en,mm,color]=list[index]
  const top=-Math.round(1000*layerStart(j.sample,index,0))
  const next=(i:number)=>{
    j.selected=list[i][0];j.picked=undefined
    j.touch()
  }
  return <>
    <p>{entry(key,l.en).text}</p>
    <Rows rows={[[t(zh,en),mm+' mm',color],[t('距表面，合拢时','Depth when assembled'),top+'–'+(top+mm)+' mm']]}/>
    {j.sample==='bath'&&<p>{t('湿区有坡度，表中采用名义厚度。','The floor slopes. Dimensions are nominal.')}</p>}
    <Group>
      {index>0&&<Choice onClick={()=>next(index-1)}>↑ {t(list[index-1][1],list[index-1][2])}</Choice>}
      {index<list.length-1&&<Choice onClick={()=>next(index+1)}>{t(list[index+1][1],list[index+1][2])} ↓</Choice>}
    </Group>
    <Scale label={t('拉开各层','Separate layers')} value={j.progress} change={x=>j.seek(x)}/>
    <See label={t('换个地方取样','Sample elsewhere')} click={()=>{j.selected='';j.picked=undefined;j.togglePanel('section')}}/>
    {j.sample==='living'&&<Points {...ui} list={['socket','livingPort','rebar']}/>}
    {j.sample==='bath'&&<Points {...ui} list={['drain','trap','stack']}/>}
    {j.sample==='garden'&&<Routes {...ui} list={['garden']}/>}
    {j.sample==='parking'&&<Points {...ui} list={['ev','sump','pump']}/>}
    {j.sample==='tower'&&<Points {...ui} list={['raft','pile','soil']}/>}
  </>
}
function Info(ui:UI){
  const {j,l}=ui,{name,t}=l
  const key=wordKey(j.selected),focus=j.activeFocus
  const part=entry(j.selected,l.en)
  if(j.activePlace==='sample'&&layers[j.sample].some(([k])=>k===j.selected))return <LayerInfo {...ui}/>
  if(has(key,'baseSlab','wearing','roofSlab'))return <>
    <p>{part.text}</p>
    <See label={t('取一平方米','Sample 1 m²')} click={()=>j.showSample(key==='roofSlab'?'garden':'parking',j.picked)}/>
    <See label={t('去主楼下看筏板','See the raft below the tower')} click={()=>focusItem(j,'raft')}/>
    <See label={t('看看车库上面的花园','See the garden above')} click={()=>j.enter('garden')}/>
  </>
  const support=membersAt(key)
  const experiment=()=>{
    // A local laboratory operates its own mechanism, even when the part was
    // selected from a different view or by following a leader line.
    const detail=has(key,'vessel','impeller')?'pump':has(key,'line','neutral','earth')?'socket':has(key,'jackBox','jackPins','jackLatch')?focus:key
    if(focus!==detail&&(binKeys.includes(detail)||has(detail,'light','bins','meter','valve','socket','trap','drain','heater','mixer','main','meterPower','transformer','ont','switch','media','router','intercom','phone','bell','access','fibreDetail','ethernetDetail','alarm','sprinkler','alarmPanel','pump','pumpMotor','camera','pa','security','livingPort','bedPort','roomPort'))){
      focusItem(j,detail)
      if(detail==='pump'&&key!=='pump'){j.detail=key;j.changeView()}
      if(detail==='socket'&&key!=='socket'){j.detail=key;j.seek(1)}
    }
    j.togglePanel('lab')
  }
  const chosen=appliances.includes(key as Appliance)?key as Appliance:electricKeys[key]
  const tap=taps.includes(key as Tap)?key as Tap:undefined
  // Aliases select a caption, never a different connection in the graph.
  const id=Object.hasOwn(j.layout.p,j.selected)?j.selected:key
  const next=neighbours(j.layout,id)
  const links=(up:boolean)=>{
    const parts=next.filter(a=>a.up===up)
    if(!parts.length)return null
    return <Group label={up?t('上游','Upstream'):t('下游','Downstream')}>
      {parts.map(({node,line})=><Choice key={node} color={ink[line.kind]} onClick={()=>beside(j,id,node)}>{up?'← ':''}{name(node)}{up?'':' →'}</Choice>)}
    </Group>
  }
  return <>
    <p>{part.text}</p>
    {chosen&&<Switch label={name(key)} note={(j.e.powered[chosen]?watts[chosen]:0)+' W'} on={j.o.on[chosen]} toggle={()=>j.appliance(chosen)}/>}
    {key==='valve'&&<Switch label={t('进水阀开启','Inlet open')} on={!j.o.valveClosed} toggle={()=>j.change('valveClosed',!j.o.valveClosed)}/>}
    {tap&&<Switch label={tap==='toilet'?t('冲水','Flush'):t('放水','Run water')} disabled={tap==='toilet'&&(j.d.cistern<4||j.d.flush>0)}
      note={tap==='toilet'?j.d.cistern.toFixed(1)+' / 6 L':rate(j.w.flows[tap])} on={tap==='toilet'?j.d.flush>0:j.o.open[tap]} toggle={()=>j.tap(tap)}/>}
    {key==='sink'&&<See label={t('菜叶去哪里？','Where do the scraps go?')} click={()=>focusItem(j,'kitchenWaste')}/>}
    {has(key,'garden','parking','stroll')&&<See label={focus==='stroll'?t('切换地上和地下','Switch levels'):t('在花园散步，看看脚下','Walk above the garage')} click={()=>j.stroll()}/>}
    {has(key,'tub','plug')&&<See label={t('拔掉浴缸塞子','Pull the plug')} click={()=>j.trace('waste')}/>}
    <Group>
      {id!==focus&&!has(key,'wireReference','wireSample','jackPins','jackBox','jackLatch','condenser','outdoorFan','compressor')&&<Choice onClick={()=>focusItem(j,id)}>{t('靠近看','Look closer')}</Choice>}
      <Choice onClick={experiment}>{t('调整条件','Experiment')}</Choice>
      {has(key,'wall','window','insulation','curtain')&&focus!=='envelope'&&<Choice onClick={()=>focusItem(j,'envelope')}>{t('拆开外窗','Open up window')}</Choice>}
      {homeKeys.includes(key)&&<Choice onClick={()=>j.enter('peel')}>{t('分层拆开','Peel layers')}</Choice>}
      {has(key,'corner','screed','tiles','waterproof','bath','parking','garden','pile','raft','slab')&&
        <Choice onClick={()=>j.showSample(has(key,'tiles','waterproof','bath')?'bath':has(key,'pile','raft')?'tower':key==='parking'||key==='garden'?key:'living',j.picked)}>{t('取一平方米','Sample 1 m²')}</Choice>}
    </Group>
    {links(true)}{links(false)}
    {support.above.length>0&&<Group label={t('这里托着什么','Members above')}>{support.above.map(k=>
      <Choice key={k} onClick={()=>focusItem(j,k)}>↑ {name(k)}</Choice>)}</Group>}
    {support.below.length>0&&<Group label={t('力传到哪里','Where the load goes')}>{support.below.map(k=>
      <Choice key={k} onClick={()=>focusItem(j,k)}>{name(k)} ↓</Choice>)}</Group>}
    {isMember(key)&&<Group>
      <Choice onClick={()=>focusItem(j,'rebar')}>{t('看钢筋','See the steel')}</Choice>
      <Choice onClick={()=>focusItem(j,'load')}>{t('看整栋楼受力','Whole load path')}</Choice>
    </Group>}
    {has(key,'outletRun','outletJunction','acRun','split')&&<Points {...ui} list={['socket','main','meterPower','gauge']}/>}
    {has(key,'pumpHeader','vessel','supplyTank','waterMain','waterBase')&&<Points {...ui} list={['pump','inlet','meter']}/>}
    {has(key,'sewer','outfall','cleanout')&&<Points {...ui} list={['cleanout','sewer','outfall']}/>}
    {has(key,'dataRun','livingPort','bedPort','roomPort','patch','jackPins','jackBox','jackLatch')&&<Points {...ui} list={['ethernetDetail','switch','media']}/>}
    {has(key,'fibre','fiberBase','isp','optical')&&<Points {...ui} list={['fibreDetail','ont']}/>}
    {has(key,'counterweight','guideRail','shaft')&&<Points {...ui} list={['machine','lift']}/>}
    {routesAt[key]&&<Routes {...ui} list={routesAt[key]}/>}
    {!next.length&&!isMember(key)&&!routesAt[key]&&<See label={t('选择一条追踪路线','Choose a route')} click={()=>j.togglePanel('trace')}/>}
  </>
}
export function labFor(j:Journey){
  const k=j.selected||(j.ridingNow?j.track!:j.activeFocus)
  if(has(k,'pathLight','light','bins')||binKeys.includes(k))return Garage
  if(!j.selected&&j.ridingNow){
    if(loadFor(j.track)||k==='homeCable')return Power
    if(has(k,'roof','road','garden','ramp'))return Storm
    if(has(k,'water','hot','sink','washbasin','laundry','flush','bath','pumpFeed'))return Water
  }
  if(j.activePlace==='sample')return Section
  if(j.activeFocus==='envelope'||j.measure==='wall'&&j.activeFocus==='measure')return j.activeFocus==='envelope'?EnvelopeLab:MeasureLab
  if(!j.saved&&(!j.selected||has(k,'lane','car','drive'))&&j.step==='drive')return DriveLab
  if(!j.saved&&!j.selected&&j.step==='evening')return Evening
  if(!j.saved&&!j.selected&&j.step==='outage'||has(k,'standby','dewatering','cells','transfer','emergencyBus','safeLight','genset','sumpPower'))return Outage
  if(k==='stroll')return Garage
  if(has(k,'gauge','wireReference','wireSample'))return Gauge
  if(has(k,'socket','line','neutral','earth'))return Socket
  if(has(k,'jackPins','jackBox','jackLatch','packet','wired','dataRun','roomPort','bedPort','patch','isp','pa','entryBus','access','fiberBase','comms','switch','media','ethernetDetail','fibreDetail','router','call','answer','ont','bell','wifi','fibre','intercom','phone','gate','broadcast','camera','optical','livingPort','desk','security'))return NetworkLab
  if(has(k,'pumpMotor','impeller','pressure','supplyTank','vessel','pumpHeader','inlet','waterMain','waterBase','coldTee','hotTee','stackFoot','kitchenStack','kitchenFoot','balconyStack','balconyFoot','cleanout','sewer','ventStack','tap','tubTap','toilet','basin','sink','washer','heater','trap','hot','mixer','water','stack','drain','bathTap','meter','pump','branch','shower','valve'))return Water
  if(has(k,'outdoor','outdoorFan','condenser','compressor','cooling','ac'))return ClimateLab
  if(has(k,'air','exhaust','hood','flue','roofVent','vent','fan','blower','louvre'))return AirLab
  if(has(k,'power','electric','split','bus','grid','outletRun','outletJunction','acRun','ac','transformer','lamp','dryer','kettle','hob','fridge','tv','main','panel','meterPower','wiring','circuit'))return Power
  if(has(k,'fire','sprinkler','alarmPanel','alarm','alarmBus','report'))return Safety
  if(has(k,'charge','ev','charger','car'))return Charge
  if(isMember(k)||has(k,'tub','rebar','foundation','weight','raft','pile','footing','soil','plug','waste','load'))return Load
  if(has(k,'stairs','shaft','lift','machine','core','hall','rope','fireLift','passenger','counterweight','guideRail'))return Core
  if(has(k,'storm','ramp','sumpWide','sump','road','gully','roofDrain','roofFoot','grate','rainGarden','pumpOutlet','trench','break','outfall','stormMain')||j.step==='storm')return Storm
  if(k==='peel')return Peel
  if(k==='measure')return MeasureLab
  if(j.step==='outage')return Outage
  if(k==='free')return Systems
  if(has(k,'tower','site'))return Explore
  if(has(k,'drive','garage','parking','garden','ceiling','plant','tray','ramp'))return Garage
  return Flat
}
export function PanelView(ui:UI){
  const {j,l}=ui,{t}=l
  const tx=useExperienceI18n()
  if(!j.panel)return null
  const labels:Record<Panel,string>={
    '': '',info:entry(j.selected,l.en).title,lab:tx(tour[j.step].title),systems:t('自由透视','Cut and layer'),
    explore:t('想去哪里？','Where to?'),section:t('一平方米剖面','One square metre'),trace:t('跟着它走','Trace a route'),
    time:t('时间和视角','Time and view'),index:t('故事与实验','Stories and experiments'),scale:t('选择尺度','Choose a scale'),text:'',
  }
  const panel=j.panel
  const Content=panel==='info'?Info:panel==='explore'?Explore:panel==='systems'?Systems:panel==='index'?Index:
    panel==='time'?Clock:panel==='section'?Section:panel==='trace'?Trace:labFor(j)
  const close=()=>{j.panel='';j.selected='';j.choosing=false;j.touch()}
  const title=panel==='lab'&&j.activeFocus==='measure'&&j.measure==='area'?t('面积，量到哪儿？','Where do you measure?'):
    panel==='lab'&&j.track&&!j.selected?t(...tracks[j.track]):panel==='lab'&&j.measure==='wall'&&j.activeFocus==='measure'?l.name('envelope'):panel==='lab'&&(j.selected||j.saved)?l.name(j.selected||j.activeFocus):labels[panel]
  return <Card key={panel+j.selected} title={title} kicker={panel==='info'?t('你点到的部件','Selected part'):panel==='lab'?t('动手试试','Experiment'):t('自由探索','Explore')}
    onClose={close} closeLabel={tx('关闭')}>
    {panel==='lab'&&j.ridingNow&&!j.selected&&<Stops {...ui}/>}
    <Content {...ui}/>
    {j.saved&&<See label={t('回到原来的位置','Back to your view')} click={()=>j.back()}/>}
  </Card>
}
