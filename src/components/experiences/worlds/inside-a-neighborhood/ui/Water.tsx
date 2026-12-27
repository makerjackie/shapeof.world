import { CH, floorY } from '../plan'
import { dryTrap, taps, waterWeight } from '../model'
import { Choice, Floor, Group, litres, Points, rate, Routes, Rows, Scale, Switch, type UI } from './common'
import { sealText } from './readings'
import { has } from '../tour'
import { focusItem } from '../selection'
import { membersAt } from '../supports'

export function TapControls({j,l}:UI){
  const {t,name}=l
  return <Group label={t('同时用水','Open outlets')}>{taps.map(k=>
    <Choice key={k} pressed={k==='toilet'?j.d.flush>0:j.o.open[k]} disabled={k==='toilet'&&(j.d.cistern<4||j.d.flush>0)}
      onClick={()=>j.tap(k)}>{k==='toilet'?t('冲水','Flush'):k==='sink'?t('厨房','Sink'):name(k)}</Choice>)}</Group>
}

function Booster(ui:UI){
  const {j,l:{t,on,floor}}=ui,{o,d,e,w}=j
  const running=j.boosterRunning
  const look=(k:string)=>{
    if(j.activeFocus!=='pump'||j.ridingNow){j.visit('garage','pump');j.panel='lab'}
    j.detail=k;j.changeView()
  }
  const supply=!w.boosted?t('市政直供','Direct mains'):e.feed.pump?t('分区增压','Zone pump'):
    w.fromVessel&&w.pressure>0?t('带压水罐','Stored pressure'):t('压力不足','No pressure')
  return <>
    <Group label={t('剖开增压设备','Inside the booster station')}>
      <Choice pressed={!j.detail&&j.activeFocus==='pump'} onClick={()=>look('')}>{t('整组','Plant')}</Choice>
      <Choice pressed={j.activeFocus==='pumpMotor'} onClick={()=>{j.visit('garage','pumpMotor');j.panel='lab';j.touch()}}>{t('电机','Motor')}</Choice>
      <Choice pressed={j.detail==='impeller'} onClick={()=>look('impeller')}>{t('泵叶轮','Impeller')}</Choice>
      <Choice pressed={j.detail==='vessel'} onClick={()=>look('vessel')}>{t('带压水罐','Pressure vessel')}</Choice>
    </Group>
    <Rows rows={[[t('供水方式','Supply'),supply],[t('水泵供电','Pump power'),on(e.feed.pump)],
      [t('水泵转动','Pump spinning'),on(running)],[t('罐内可用余量','Drawdown left'),litres(d.reserve)],
      [t('花洒流量','Shower'),rate(w.flows.shower)]]}/>
    <Switch label={t('打开花洒','Shower')} on={o.open.shower} toggle={()=>j.tap('shower')}/>
    <Switch label={t('市电','Grid')} on={o.grid} toggle={()=>j.toggleGrid()}/>
    {j.step!=='evening'&&<Group label={t('比较供水分区','Compare zones')}>
      {[4,12,15,24].map(n=><Choice key={n} pressed={n===o.floor} onClick={()=>j.change('floor',n)}>{floor(n)}</Choice>)}
    </Group>}
    <Switch label={t('分区增压','Zone pumps')} on={o.zone} toggle={()=>j.change('zone',!o.zone)}/>
    <Scale label={t('初始带压储水','Initial drawdown')} min={0} max={160} step={5} value={o.reserve} display={o.reserve+' L'} change={x=>j.change('reserve',x)}/>
    <p>{t('先开花洒，再切断市电。叶轮停止后，压缩气体仍可把水推出去。罐里可能还有水，压力却已经顶不到高层。','Start the shower, then cut mains power. Compressed gas can push water out after the impeller stops. Pressure can fall too low for upper floors while water remains.')}</p>
    <p>{t('这座小区低区靠市政水压。中高区各用一组泵，这里只放大一组。调节初始水量会重新设定罐内余量。','Low floors use mains pressure. Each upper zone has its own pump set. One is enlarged here. Adjusting initial drawdown resets the stored volume.')}</p>
    <Routes {...ui} list={['water','hot','pumpFeed','homeCable']}/>
    <Points {...ui} list={['supplyTank','meter','shower']}/>
  </>
}
export function Water(ui:UI){
  const {j,l}=ui,{t}=l,{w,o,d}=j,k=j.activeFocus
  const mode=has(k,'trap','drain')?'trap':has(k,'heater','mixer')?'heat':'pressure'
  const shower=<Switch label={t('打开花洒','Shower')} on={o.open.shower} note={rate(w.flows.shower)} toggle={()=>j.tap('shower')}/>
  const inlet=<Switch label={t('进水阀开启','Inlet open')} on={!o.valveClosed} toggle={()=>j.change('valveClosed',!o.valveClosed)}/>
  if(has(k,'pump','pumpMotor')||j.track==='pumpFeed')return <Booster {...ui}/>
  if((j.ridingNow&&has(j.track!,'washbasin','laundry','flush'))||!j.ridingNow&&has(k,'toilet','washer','basin')){
    const tap=j.ridingNow?j.track==='laundry'?'washer':j.track==='flush'?'toilet':'basin':k as 'toilet'|'washer'|'basin'
    return <>
      <Rows rows={[[t('进水','Inflow'),rate(w.flows[tap])],[t('水表增量','Meter gain'),litres(d.used)]]}/>
      {tap==='toilet'?<>
        <Rows rows={[[t('冲厕水箱','WC cistern'),litres(d.cistern)],[t('还在排出','Flush left'),litres(d.flush)]]}/>
        <Group><Choice disabled={d.cistern<4||d.flush>0} onClick={()=>j.trace('flush')}>{t('冲水并跟随','Flush and follow')}</Choice></Group>
        <p>{t('试试关闭进水阀。满水箱还可以冲一次，至少要补到 4 升才能再冲。','Close the inlet. A full tank still gives one flush. Here it needs 4 L to flush again.')}</p>
      </>:<Switch label={t('打开进水','Open water')} on={o.open[tap]} toggle={()=>j.tap(tap)}/>}
      {tap==='washer'&&<>
        <Switch label={t('洗衣机电源','Washer switch')} on={o.on.washer} note={l.on(j.e.powered.washer)} toggle={()=>j.appliance('washer')}/>
        <Switch label={t('市电','Grid')} on={o.grid} toggle={()=>j.toggleGrid()}/>
        <p>{t('这里把分开的进水和排水阶段连起来看。切断电源，进水电磁阀就会关上。','Filling and draining are shown in one trip. Cutting power closes the inlet valve.')}</p>
      </>}
      {inlet}
      <Floor {...ui}/>
      <TapControls {...ui}/>
      <Routes {...ui} list={tap==='washer'?['laundry','washerFeed']:tap==='toilet'?['flush','water']:['washbasin','water']}/>
    </>
  }
  if(has(k,'meter','valve'))return <>
    <Rows rows={[[t('水表增量','Meter gain'),litres(d.used)],[t('各龙头合计','Combined flow'),rate(w.total)],
      [t('阀后压力','After valve'),w.pressure.toFixed(0)+' kPa']]}/>
    {inlet}<TapControls {...ui}/>
    <p>{t('看小红针。流量越大，指针转得越快。示例红针转一圈代表通过一升水，黑底数字以立方米累计。关闭进水阀后，管里不再有持续流量。','Watch the red pointer speed up with flow. One turn represents a litre. The counter totals cubic metres. Closing the inlet stops sustained flow.')}</p>
    <Points {...ui} list={['inlet','meter','valve','mixer','shower','basin']}/>
    <Routes {...ui} list={['water','hot','sink']}/>
  </>
  if(mode==='trap')return <>
    <Rows rows={[[t('水封深度','Seal depth'),(55*d.seal).toFixed(0)+' mm · '+sealText(j,l)],
      [t('地面积水','Ponding'),litres(d.pond)],[t('地漏排水能力','Drain capacity'),rate(60*w.showerCapacity)]]}/>
    {shower}
    <Scale label={t('局部堵塞','Blockage')} value={o.clog} change={v=>j.change('clog',v)}/>
    <Group>
      <Choice onClick={()=>{o.open.shower=false;dryTrap(d);j.read();j.touch()}}>{t('模拟久置蒸干','Simulate drying')}</Choice>
      <Choice onClick={()=>{j.change('clog',0);if(!o.open.shower)j.tap('shower');j.paused=false;j.touch()}}>{t('让水流进弯管','Refill trap')}</Choice>
    </Group>
    <p>{t('存水弯里的一小段水隔开了空气。把它蒸干，再开花洒，看水封怎么回来。','Water in the bend separates the two air spaces. Dry it out and watch the seal return when you restart the shower.')}</p>
    <Routes {...ui} list={['water','waste']}/>
    <Points {...ui} list={['bath','stack','heater']}/>
  </>
  if(mode==='heat')return <>
    <Rows rows={[[t('水箱温度','Tank temperature'),d.hot.toFixed(1)+' °C'],[t('混合水温','Mixed outlet'),w.flows.shower?w.outletTemp.toFixed(1)+' °C':'—'],
      [t('热水占比','Hot share'),w.flows.shower?Math.min(100,Math.round(2100/Math.max(.01,d.hot-18)))+'%':'—']]}/>
    {shower}
    <Switch label={t('电热水器','Heater')} note={j.e.powered.heater?'2.60 kW':'0 kW'} on={o.on.heater} toggle={()=>j.appliance('heater')}/>
    <Scale label={t('水箱初温','Set tank temperature')} value={d.hot} min={18} max={60} step={.5} display={d.hot.toFixed(1)+' °C'}
      change={x=>{d.hot=x;j.read();j.touch()}}/>
    <p>{t('把 18°C 的冷水与储水混到 39°C。水箱温度不够时，就算只放热水也到不了目标温度。','The valve mixes 18°C inlet water with stored water to aim for 39°C. A cooler tank cannot reach that target even on hot alone.')}</p>
    <Points {...ui} list={['heater','mixer','trap']}/>
    <Routes {...ui} list={['hot']}/>
  </>
  const zone=o.zone?[t('低区直供','Low · direct'),t('中区增压','Middle · pumped'),t('高区增压','Upper · pumped')][w.zone]:t('市政直供','Direct mains')
  return <>
    <Rows rows={[[t('供水方式','Supply'),zone],[t('出水压力','At outlet'),w.pressure.toFixed(0)+' kPa'],
      [t('花洒流量','Shower'),rate(w.flows.shower)],[t('总流量','Total'),rate(w.total)]]}/>
    <Floor {...ui}/>
    <Switch label={t('分区增压','Zone pumps')} on={o.zone} toggle={()=>j.change('zone',!o.zone)}/>
    <TapControls {...ui}/>
    {inlet}
    <Scale label={t('入口压力','Mains pressure')} min={100} max={450} step={5} value={o.head}
      display={o.head+' kPa'} change={x=>j.change('head',x)}/>
    <Scale label={t('用水需求','Demand')} min={.25} max={2} step={.05} value={o.demand} display={o.demand.toFixed(2)+' ×'} change={x=>j.change('demand',x)}/>
    <Rows rows={[[t('等效用水标高','Reference height'),(floorY(o.floor)+1.6).toFixed(2)+' m'],[t('克服高差','Static loss'),Math.round(w.lift*9.81)+' kPa'],
      [t('流动损失','Flow loss'),w.loss.toFixed(1)+' kPa'],[t('本次水表增量','Meter gain'),litres(d.used)],
      [t('马桶水箱','Cistern'),litres(d.cistern)]]}/>
    <p>{t('这里 1–5 层直接使用市政压力，6–14 层和 15–24 层各有增压泵，部分楼层再减压。泵的来水箱假定有水。','Here floors 1–5 use the mains. Floors 6–14 and 15–24 have separate boosters. Regulators limit excessive pressure. Pump tanks are assumed full.')}</p>
    <Routes {...ui} list={['water','hot','sink','washbasin','laundry','flush','bath','pumpFeed']}/>
    <Points {...ui} list={['inlet','pump','meter','heater','mixer','trap','sewer']}/>
  </>
}
export function Load(ui:UI){
  const {j,l:{t}}=ui,{o,d}=j
  const fill=(v:number)=>j.setVolume(v)
  const {above,below}=membersAt(j.selected||j.activeFocus)
  const drain=j.step==='plug'||j.track==='waste'
  return <>
    {j.activeFocus==='rebar'&&<Group label={t('追踪同一个交点','The same joint at three scales')}>
      {(['tie','','barTower'] as const).map((detail,i)=><Choice key={detail} pressed={j.detail===detail&&!j.detached}
        onClick={()=>{j.panel='';j.detail=detail;j.changeView()}}>
        {[t('钢筋交点','Crossing'),t('楼板与墙','Slab and wall'),t('整栋楼','Whole tower')][i]}</Choice>)}
    </Group>}
    <Rows rows={[[t('水的质量','Water mass'),d.bathL.toFixed(1)+' kg'],[t('家具质量','Furniture'),o.furniture+' kg'],
      [t('新增重力','Added force'),waterWeight(d.bathL,o.furniture).toFixed(3)+' kN']]}/>
    <Scale label={t('浴缸水量','Bath water')} value={d.bathL} max={180} step={1} display={litres(d.bathL)} change={fill}/>
    <Scale label={t('加一组书柜','Add a bookcase')} value={o.furniture} max={500} step={10} display={o.furniture+' kg'} change={x=>j.change('furniture',x)}/>
    {drain&&<>
      <Scale label={t('排水堵塞','Drain blockage')} value={o.clog} change={x=>j.change('clog',x)}/>
      <p>{t('追踪演示前 252 秒的排水。改变堵塞程度，会从当前余量重放。','This trip shows 252 seconds of drainage. Changing the blockage restarts the trip from the remaining volume.')}</p>
    </>}
    <Group>
      <Choice onClick={()=>{if(j.step!=='weight'||j.saved)j.enter('weight');else {j.seek(0);j.play()}}}>{t('从空缸注水','Fill from empty')}</Choice>
      <Choice onClick={()=>{const held=d.bathL,items=o.furniture,clog=o.clog; j.enter('plug');j.o.furniture=items;j.o.clog=clog;j.setVolume(held);j.perform()}}>{t('追踪排水','Follow drain')}</Choice>
    </Group>
    <p>{t('一升水约一千克。箭头只画新增竖向荷载的传递方向，实际各构件分担多少还取决于刚度与受力条件。','One litre is about 1 kg. Arrows show how added gravity load travels. Stiffness and restraint affect how much each member takes.')}</p>
    {above.length>0&&<Group label={t('往上看','Look above')}>{above.map(k=>
      <Choice key={k} onClick={()=>focusItem(j,k)}>↑ {ui.l.name(k)}</Choice>)}</Group>}
    {below.length>0&&<Group label={t('力传到哪里','Where the load goes')}>{below.map(k=>
      <Choice key={k} onClick={()=>focusItem(j,k)}>{ui.l.name(k)} ↓</Choice>)}</Group>}
    <Points {...ui} list={['tub','rebar','slab','beam','shear','raft','pile','soil']}/>
    <Group>
      <Choice onClick={()=>{j.visit('tower','weight');j.mask=CH.structure;j.touch()}}>{t('看整栋楼受力','Whole load path')}</Choice>
      <Choice onClick={()=>j.showSample('tower')}>{t('桩顶剖面','Pile head')}</Choice>
    </Group>
  </>
}
