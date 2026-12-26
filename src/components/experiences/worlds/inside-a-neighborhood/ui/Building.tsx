import { areaNames, area, areaMode, type Area } from '../footprint'
import { cooling } from '../model'
import { rooms,focusItem } from '../selection'
import { B1, CH, binKeys, floorY } from '../plan'
import { length } from '../links'
import { liftMotion, type Measure, type ScaleTool } from '../journey'
import { samples, has, type Sample } from '../tour'
import { layers, samplePosition } from '../sections'
import { Choice, Floor, Group, Points, Routes, Rows, Scale, See, Switch, kw, type UI } from './common'
import { meterText, pullName } from './readings'
import { motion } from '../tower/mechanics'
import { strollAt } from '../campus/gardenLoop'

export function Flat(ui:UI) {
  const {j,l:{t,name}}=ui
  return <>
    <Points {...ui} list={rooms} label={t('从房间出发','Start in a room')}/>
    <Scale label={t('掀起地板','Lift a corner')} value={j.corner} change={x=>{j.playing=false;j.homeUnfold=false;j.corner=x;j.touch()}}/>
    <Scale label={t('分解整套住宅','Explode the flat')} value={j.explode} change={x=>{j.playing=false;j.homeUnfold=false;j.peel=j.roof=j.corner=0;j.explode=x;j.touch()}}/>
    <Group>
      <Choice onClick={()=>j.enter('peel')}>{t('逐层拆开','Peel layers')}</Choice>
      <Choice onClick={()=>j.enter('measure')}>{t('量尺寸','Measure')}</Choice>
      <Choice onClick={()=>j.showSample('living')}>{t('一平方米','One square metre')}</Choice>
    </Group>
    <Points {...ui} list={['socket','livingPort','media','trap','heater','phone','door','envelope']}/>
  </>
}
export function Peel(ui:UI) {
  const {j,l:{t}}=ui,options:Record<ScaleTool,string>={explode:t('空间分解','Explode'),peel:t('逐层移走','Remove'),roof:t('看吊顶','Ceiling')}
  const set=(tool:ScaleTool)=>{
    j.scaleTool=tool;j.explode=j.peel=j.roof=0;j.corner=0;j.mask=0
    j.seek(0);j.play();j.changeView()
  }
  return <>
    <Group>{(Object.keys(options) as ScaleTool[]).map(k=>
      <Choice key={k} pressed={j.scaleTool===k} onClick={()=>set(k)}>{options[k]}</Choice>)}</Group>
    <Scale label={pullName(j,ui.l)} value={j.progress} change={x=>j.seek(x)}/>
    {j.scaleTool==='peel'&&<Group label={t('看到这一层','Reveal')}>
      {[[0,'furniture'],[.19,'corner'],[.38,'underlay'],[.45,'screed'],[.55,'ceiling'],[.71,'partition'],[.86,'outletRun'],[1,'slab']].map(([x,k])=>
        <Choice key={k} onClick={()=>j.seek(+x)}>{ui.l.name(String(k))}</Choice>)}
    </Group>}
    <p>{t('分解时拉大各层间距。管线按原来的安装位置保留，复原后可以核对它们和墙面的位置。','The illustration adds gaps between layers. Services stay at their installed locations for comparison on reassembly.')}</p>
    <Group>
      <Choice onClick={()=>j.seek(0)}>{t('合回去','Reassemble')}</Choice>
      <Choice onClick={()=>j.showSample('bath')}>{t('只拆卫生间','Bathroom section')}</Choice>
      <Choice onClick={()=>j.enter('measure')}>{t('量一量','Measure')}</Choice>
    </Group>
  </>
}
export function EnvelopeLab(ui:UI) {
  const {j,l:{t}}=ui
  return <>
    <Scale label={t('分开窗墙构造','Separate window and wall')} value={j.progress} change={p=>j.seek(p)}/>
    <Group>
      <Choice onClick={()=>j.seek(0)}>{t('合拢测厚','Measure assembled')}</Choice>
      <Choice onClick={()=>j.seek(1)}>{t('拉开各层','Spread layers')}</Choice>
    </Group>
    <Rows rows={[[t('混凝土外墙','Concrete'),'200 mm'],[t('保温材料','Insulation'),'80 mm'],[t('外饰面','Facing'),'20 mm'],
      [t('外墙合计','Exterior total'),'300 mm'],[t('中空玻璃','Insulating glass'),'5 + 12 + 5 mm'],[t('普通内隔墙','Light partition'),'100 mm']]}/>
    <p>{t('书房西窗里，两片玻璃夹着密封空气层，减慢室内外传热。窗下的保温层延伸至窗台，外侧窗台向室外倾斜，便于排雨。间距已拉开以便观察。','Two panes seal an air gap to slow heat transfer. Insulation runs up to the west window in the study. The outer sill slopes outwards to drain rain. Gaps are enlarged for clarity.')}</p>
  </>
}
export function MeasureLab(ui:UI){
  const {j,l:{t}}=ui
  const list:Record<Measure,string>={height:t('层高','Height'),wall:t('墙厚','Wall'),floor:t('楼面总厚','Floor depth'),area:t('面积','Area'),ruler:t('两点测距','Tape')}
  const change=(k:Measure)=>{
    j.measure=k;j.detail='';j.ruler=[];j.playing=false;j.progress=0;j.mask=0;j.roof=k==='height'?.46:0
    j.corner=k==='floor'?.9:0;j.peel=k==='area'?.21:0;j.cut=0;j.explode=0
    if(k==='ruler')j.panel=''
    j.changeView()
  }
  return <>
    <Group>{(Object.keys(list) as Measure[]).map(k=><Choice key={k} pressed={j.measure===k} onClick={()=>change(k)}>{list[k]}</Choice>)}</Group>
    {j.measure==='height'&&<Rows rows={[[t('楼层间距','Floor to floor'),'3.10 m'],[t('装修与楼板','Finish + slab'),'180 mm'],
      [t('楼板下皮','Slab soffit'),'2.92 m'],[t('客厅吊顶上方','Ceiling void'),'320 mm'],[t('客厅净高','Living room'),'2.60 m'],[t('厨卫净高','Kitchen and bath'),'2.40 m']]}/>}
    {j.measure==='wall'&&<EnvelopeLab {...ui}/>}
    {j.measure==='floor'&&<Rows rows={layers.living.map(([,zh,en,x,color])=>[t(zh,en),x+' mm',color])}/>}
    {j.measure==='area'&&<>
      <Group label={t('选一条边界','Choose a boundary')}>
        {(Object.keys(areaNames) as Area[]).map(k=><Choice key={k} pressed={areaMode(j.detail)===k} onClick={()=>{j.detail=k;j.changeView()}}>{t(...areaNames[k])}</Choice>)}
      </Group>
      <Rows rows={[[t('户型矩形','Plan outline'),'12 × 9 = 108 m²'],
        [t('外围墙内侧','Inside perimeter'),area('inside').toFixed(2)+' m²'],
        [t('内墙占地','Wall footprints'),(area('inside')-area('clear')).toFixed(2)+' m²'],
        [t('扣去内墙','Between walls'),area('clear').toFixed(2)+' m²'],
        [t('阳台另计','Balcony footprint'),area('balcony').toFixed(2)+' m²']]}/>
      <p>{t('同一个家，沿着不同边界量，面积就变了。这里按墙的实际落地轮廓扣减，门洞保留，内墙交叉处只扣一次。','The same home gives different areas depending on the boundary. Doorways stay in the floor area. Intersecting walls are deducted only once.')}</p>
      <p>{t('墙间面积还包括柜子和管道占的位置。建筑面积还可能计入墙体和公摊。阳台单独展示，数字只比较模型几何，不作产权测算。','The area between walls still includes cabinets and pipes. Gross area may include walls and shares of common spaces. The balcony is shown separately. This is a geometric comparison only.')}</p>
    </>}
    {j.measure==='ruler'&&<><p>{meterText(j,ui.l)}</p>
      <p>{t('点模型上任意两点，测量模型表面之间的空间直线距离。第三次点选会开始新的一段。','Pick two surfaces for a straight-line distance in 3D. A third pick starts a new measurement.')}</p>
      <See label={t('清除测量','Clear tape')} click={()=>{j.ruler=[];j.touch()}}/></>}
    <p>{t('各项尺寸是这个虚构住宅的设计值。','All dimensions refer to this example design.')}</p>
  </>
}
export function Section(ui:UI){
  const {j,l:{t,name}}=ui,at=samplePosition(j)
  const labels:Record<Sample,string>={living:t('客厅','Living'),bath:t('卫生间','Bath'),garden:t('花坛','Garden'),parking:t('车位','Bay'),tower:t('楼下','Tower')}
  const choose=(place:'site'|'flat'|'garage'|'tower')=>{
    j.visit(place);j.mask=0;j.glass=false;j.choosing=true;j.touch()
  }
  return <>
    <Group>{samples.map(x=><Choice key={x} pressed={j.activePlace==='sample'&&j.sample===x} onClick={()=>j.showSample(x)}>{labels[x]}</Choice>)}</Group>
    {j.activePlace==='sample'&&<>
      <Rows rows={layers[j.sample].map(([,zh,en,x])=>[t(zh,en),x+' mm'])}/>
      <Scale label={t('拉开各层','Separate layers')} value={j.progress} change={x=>j.seek(x)}/>
      <p>{t('剖面边长 1 米，标高 ','A 1 m square at ')}{at[1].toFixed(2)} m{t('。间隔为观察而放大。',' relative to grade. Gaps are enlarged.')}</p>
    </>}
    <Group label={t('在模型上点选','Pick on the model')}>
      {(['flat','site','garage','tower'] as const).map(k=><Choice key={k} onClick={()=>choose(k)}>{name(k)}</Choice>)}
    </Group>
    <p>{t('点模型取该区域的典型做法。不同位置使用干区、卫生间、绿地、车位或塔楼五类断面。塔楼剖面取最近的普通桩位，避开下沉的电梯底坑。','Pick a region to sample one of five typical details. The tower section snaps to the closest standard pile head, clear of the lift pit.')}</p>
  </>
}
export function Core(ui:UI){
  const {j,l:{t}}=ui,{o}=j
  const lift=j.step==='lift'
  const y=lift?liftMotion(o.floor,j.progress).liftY:floorY(o.floor)
  const {counterweight}=motion(y,0)
  const view=(k:string)=>{
    if(!lift){focusItem(j,k);return}
    j.focus=k;j.location='core';j.selected='';j.panel='';j.changeView()
  }
  return <>
    <Floor {...ui}/>
    {lift&&<p>{t('改变目的楼层，会从 B1 重新计算行程。','Changing the destination restarts the trip from B1.')}</p>}
    {lift&&<Rows rows={[[t('轿厢标高','Car elevation'),y.toFixed(2)+' m'],[t('对重标高','Counterweight'),counterweight.toFixed(2)+' m'],
      [t('行程','Full travel'),(floorY(o.floor)-B1).toFixed(2)+' m']]}/>}
    <Group label={t('观察位置','Viewpoint')}>{['lift','shaft','machine','hall','stairs'].map(k=>
      <Choice key={k} pressed={j.activeFocus===k} onClick={()=>view(k)}>{ui.l.name(k)}</Choice>)}</Group>
    <See label={t('从 B1 重新上楼','Ride again from B1')} click={()=>{const floor=o.floor;j.enter('lift');j.change('floor',floor)}}/>
    <Points {...ui} list={['meter','meterPower','door','roof']}/>
    <p>{t('本楼两处楼梯连接各层，电梯前室和楼梯间由门分隔。这里只解释空间关系，不能用来判断真实建筑的疏散路线。','Two staircases connect these floors. Doors separate lobbies from stairs. This model shows spatial relationships only. It cannot guide real evacuation.')}</p>
  </>
}
export function ClimateLab(ui:UI){
  const {j,l:{t,on}}=ui
  const balance=cooling(j.e.powered.ac)
  return <>
    <Switch label={t('客厅空调制冷','Living room AC')} on={j.o.on.ac} toggle={()=>j.appliance('ac')}/>
    <Rows rows={[[t('风扇','Fan'),on(j.e.powered.ac)],[t('耗电功率','Electricity'),kw(balance.work)],
      [t('从屋里搬走','Heat removed'),kw(balance.indoor)],[t('排到室外','Heat released'),kw(balance.outdoor)]]}/>
    <p>{t('制冷剂在两台机器间循环。室外风扇吹过换热器，让空气带走热量。流出机壳的暖风来自室外。','Refrigerant circulates between two units. Outdoor air passes over the coil and carries the heat away. That warm breeze started outside.')}</p>
    <p>{t('假设每用 1 份电能，能搬走 3.2 份热量。室外会收到 4.2 份热量，其中包括机器消耗的电能。实际表现随气温和工况变化。','Here each unit of electricity moves 3.2 units of heat. Outside, 4.2 units are released, including the energy used by the machine. Real performance varies with conditions.')}</p>
    <Points {...ui} list={['ac','outdoor','hood','roofVent','fan']}/>
    <Routes {...ui} list={['cooling','coolFeed','exhaust','vent']}/>
  </>
}

export function AirLab(ui:UI){
  const {j,l:{t,on}}=ui
  return <>
    <Switch label={t('烹饪与排烟','Cooking and extraction')} on={j.o.on.hob} toggle={()=>j.appliance('hob')}/>
    <Switch label={t('客厅空调制冷','Living room AC')} on={j.o.on.ac} toggle={()=>j.appliance('ac')}/>
    <Rows rows={[[t('厨房排气','Kitchen exhaust'),on(j.e.powered.hob)],[t('室外机','Outdoor unit'),on(j.e.powered.ac)],
      [t('车库通风','Garage fan'),on(j.e.feed.fan)]]}/>
    <p>{t('本户做饭时一起开油烟机，含油烟的空气沿排气道离开。空调走另一套管路，制冷剂沿管道循环，把室内的热送到室外。','Here the hood runs when someone cooks. Exhaust air leaves through the flue. A separate sealed AC loop carries heat outside in circulating refrigerant.')}</p>
    <Points {...ui} list={['hood','roofVent','outdoor','fan','blower','louvre']}/>
    <Routes {...ui} list={['exhaust','cooling','vent','fire','report']}/>
  </>
}

export function Garage(ui:UI){
  const {j,l:{t,on}}=ui
  const k=j.selected||j.activeFocus
  if(k==='light'||j.track==='pathLight'&&!j.selected)return <>
    <Scale label={t('日照到夜晚','Day to night')} value={j.night} change={x=>{j.night=x;j.touch()}}/>
    <Switch label={t('家里灯的开关','Home light switch')} on={j.o.on.lights} toggle={()=>j.appliance('lights')}/>
    <Switch label={t('小区市电','Mains supply')} on={j.o.grid} toggle={()=>j.toggleGrid()}/>
    <Rows rows={[[t('户内照明','Home lights'),on(j.e.powered.lights)],[t('花园路灯','Path lights'),on(j.parkLights)],
      [t('车库应急照明','Emergency lights'),on(j.e.feed.emergency)]]}/>
    <p>{t('天暗时，公区控制器会接通路灯。试试关掉家里的灯，再模拟小区停电。哪些灯还亮着？','A controller switches the path lights on at dusk. Turn off the lights at home, then cut mains power. Which lights stay on?')}</p>
    <Routes {...ui} list={['pathLight','lightsFeed','standby']}/>
  </>
  if(k==='bins'||binKeys.includes(k))return <>
    <Points {...ui} label={t('你手上有什么？','What are you carrying?')} list={binKeys}/>
    <p>{t('这里用北京的四类投放示例。不同城市的名称和收集方式会有差别。','These four examples follow Beijing’s categories. Local labels and collection methods vary.')}</p>
    {k!=='bins'&&<See label={t('看整个收集点','See all four bins')} click={()=>focusItem(j,'bins')}/>}
    <See label={t('回厨房，跟着洗菜水走','Follow the water from the sink')} click={()=>j.trace('sink')}/>
  </>
  return <>
    {j.activeFocus==='stroll'?<>
      <See label={t('切换地上和地下','Switch levels')} click={()=>j.stroll()}/>
      <See label={t('最近的车位剖面','Nearest bay section')} click={()=>{
        const {x,z}=strollAt(j.progress)
        j.showSample('parking',[x,B1,z])
      }}/>
    </>:<See label={t('在花园散步，看看脚下','Walk above the garage')} click={()=>j.stroll()}/>}
    {j.step==='garden'&&!j.saved&&<Scale label={t('抬起地面','Lift ground')} value={j.progress} display={(15*j.rise).toFixed(1)+' m'} change={v=>j.seek(v)}/>}
    <Group>
      <Choice onClick={()=>j.visit('garage')}>{t('俯瞰车库','All bays')}</Choice>
      <Choice onClick={()=>j.enter('drive')}>{t('开进车库','Drive in')}</Choice>
      <Choice onClick={()=>j.enter('ceiling')}>{t('飞到管线上方','Above the pipes')}</Choice>
      <Choice onClick={()=>j.visit('garage','plant')}>{t('设备机房','Plant rooms')}</Choice>
      <Choice onClick={()=>j.enter('charge')}>{t('汽车充电','EV load')}</Choice>
    </Group>
    <Switch label={t('管线透视','See services')} on={j.glass} toggle={()=>{j.glass=!j.glass;j.mask=j.glass?CH.water|CH.power|CH.air|CH.rain:0;j.touch()}}/>
    <Points {...ui} list={['ramp','sump','transformer','pump','optical','fire','sprinkler','alarm','ev','light','bins','garden']}/>
    <Routes {...ui} list={['pathLight','vent','fire','report','ramp','charger','gate']}/>
    <See label={t('在这里取一平方米','Sample one square metre')} click={()=>j.showSample(j.activePlace==='garage'?'parking':'garden')}/>
  </>
}
