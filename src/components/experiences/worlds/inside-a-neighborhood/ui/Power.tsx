import { focusItem } from '../selection'
import { CH } from '../plan'
import { feeds } from '../routes'
import { appliances, bound, circuits, loadRatio, watts, wireComparison } from '../model'
import { Choice, Group, Points, Routes, Rows, Scale, See, Switch, kw, pct, type UI } from './common'
import { circuitNames, tripWarning } from './readings'
import { has } from '../tour'

function Compare({j,l:{t}}:UI){
  return <See label={t('为什么电线有粗有细？','Why do wire sizes differ?')} click={()=>focusItem(j,'gauge')}/>
}
export function Gauge(ui:UI){
  const {j,l:{t}}=ui
  const {areaRatio:a,currentRatio:i}=j.o
  const m=wireComparison(a,i)
  const x=(n:number)=>n.toFixed(2)+' ×'
  const alter=(area:number,current:number)=>{j.o.areaRatio=area;j.change('currentRatio',current)}
  return <>
    <p>{t('上面一段作基准。两段铜线一样长，温度相同。改变下面一段的截面积和电流，看发热功率如何变化。','The upper piece is the reference. Both copper samples have the same length and temperature. Change the lower one and compare the power lost as heat.')}</p>
    <Scale label={t('铜芯截面积','Copper area')} value={a} min={.5} max={2.5} step={.05} display={x(a)} change={v=>alter(v,i)}/>
    <Scale label={t('电流有效值','RMS current')} value={i} min={0} max={2} step={.05} display={x(i)} change={v=>alter(a,v)}/>
    <Rows rows={[[t('直径','Diameter'),x(m.diameter)],[t('电阻','Resistance'),x(m.resistance)],[t('发热功率','Heat loss'),x(m.loss)]]}/>
    <Group>
      <Choice onClick={()=>alter(1,1)}>{t('两段相同','Match both')}</Choice>
      <Choice onClick={()=>alter(2,1)}>{t('截面加倍','Double area')}</Choice>
      <Choice onClick={()=>alter(1,2)}>{t('电流加倍','Double current')}</Choice>
    </Group>
    <p>{t('电阻随截面积增大而减小。发热功率等于电流的平方乘以电阻，所以同一段线电流加倍，发热功率会变成四倍。','A larger area lowers resistance. Heat loss is current squared times resistance. Doubling current in the same wire produces four times the heating power.')}</p>
    <p>{t('光圈示意相对发热功率。样本已放大，不改变家中电表读数，也不用于选择实际线径。','Rings show relative heating. Enlarged samples do not affect the home meter. They cannot be used to size real wiring.')}</p>
    <Points {...ui} list={['socket','main','meterPower']}/>
  </>
}
export function Power(ui:UI){
  const {j,l:{name,t}}=ui,{o,d,e}=j
  const trial=(overload:boolean)=>{
    const here=j.activeFocus
    j.enter('power')
    if(overload)j.perform()
    if(has(here,'main','meterPower','transformer')){
      j.visit(here==='transformer'?'garage':'flat',here)
    }
    j.togglePanel('lab')
  }
  const circuitName=circuitNames(ui.l)
  return <>
    <Rows rows={[[t('实际负载','Actual load'),kw(e.watts)],[t('本次电量','Meter gain'),d.kwh.toFixed(4)+' kWh'],[t('保护状态','Protection'),tripWarning(ui)]]}/>
    {(j.track||!o.grid)&&<Switch label={t('市电','Grid')} on={o.grid} toggle={()=>j.toggleGrid()}/>}
    <Switch label={t('普通插座分路','General sockets')} on={o.sockets} toggle={()=>{j.change('sockets',!o.sockets);j.sounds('click')}}/>
    <Group label={t('电器开关 · 数字为示例功率','Appliances · example watts')}>
      {appliances.map(k=><Choice key={k} pressed={o.on[k]} color={e.powered[k]?'#ffc57c':o.on[k]?'#ff8b7c':undefined} onClick={()=>j.appliance(k)}>
        {k==='lights'?t('灯','Lights'):k==='heater'?t('热水器','Tank'):k==='ac'?t('空调','AC'):k==='tv'?t('电视','TV'):k==='router'?t('路由器','Wi-Fi'):name(k)}
        <small>{watts[k]} W</small>
      </Choice>)}
    </Group>
    <div className="nh-circuits">
      {circuits.map(c=>{
        const ratio=loadRatio(e,c)
        const off=!!d.trip[c]||!!d.trip.main||!e.feed.grid||c==='general'&&!o.sockets
        return <div key={c} data-hot={ratio>1||off||undefined}><span>{circuitName[c]}</span>
          <i><b style={{width:pct(bound(ratio))}}/></i>
          <span>{off?t('断开','Off'):pct(ratio)}</span></div>
      })}
    </div>
    <p>{t('条形表示各回路的模拟负载率。超过 100% 会积热，持续过载才触发这里的保护。本实验加速显示积热。','Bars show a simulated load ratio. A sustained overload above 100% builds heat and trips protection. Heating is illustrative.')}</p>
    <Group>
      <Choice onClick={()=>trial(true)}>{t('卫浴过载','Overload bath')}</Choice>
      <Choice onClick={()=>trial(false)}>{t('重置实验','Reset trial')}</Choice>
    </Group>
    <p>{t('示例支路和动作时间仅为科普。真实用电故障需交由专业人员处理。','Example circuits and timing illustrate the principle. Real faults require qualified help.')}</p>
    <Compare {...ui}/>
    <Points {...ui} list={['socket','main','meterPower','transformer','grid']}/>
    <Routes {...ui} list={[...feeds,'charger','pumpFeed','homeCable']} label={t('启动设备并追踪供电','Start a load and trace its supply')}/>
  </>
}
export function Socket(ui:UI) {
  const {j,l:{t,name}}=ui
  return <>
    <Scale label={t('面板拆分','Separate parts')} value={j.progress} change={x=>j.seek(x)}/>
    <Group label={t('点一条导体','Select a conductor')}>
      {['line','neutral','earth'].map(k=><Choice key={k} pressed={j.detail===k}
        onClick={()=>{j.detail=j.detail===k?'':k;j.seek(1);j.changeView()}}>{name(k)}</Choice>)}
    </Group>
    <p>{j.detail==='earth'?t('保护导体为故障电流提供路径，帮助保护装置及时切断。正常工作时它不带负载电流。','Protective earth provides a fault path to enable disconnection. It normally carries no load current.'):
      t('电流沿闭合回路交替改变方向。保护地线 PE 平时不承担工作电流。模型只讲原理，请勿拆动真实插座。','AC reverses direction around a closed circuit. PE normally carries no load current. This is a concept model. Leave real sockets intact.')}</p>
    <p>{t('用两极插头的电视作示例。光点把交流方向放慢到百分之一，间隙的连线表示组装后的通路。保护接地和检测剩余电流的装置分工不同。','This example TV has a two-pin plug. Dots slow the AC pattern to 1/100 speed. Gap lines show assembled paths. Earthing and residual current detection perform different roles.')}</p>
    <Switch label={t('给电视供电','Power the TV')} on={j.o.on.tv} toggle={()=>j.appliance('tv')}/>
    <Compare {...ui}/>
    <Routes {...ui} list={['electric']}/>
    <Points {...ui} list={['main','meterPower']}/>
  </>
}
export function Charge(ui:UI){
  const {j,l:{t}}=ui,{e,o}=j
  return <>
    <Rows rows={[[t('充电总功率','EV total'),e.evKW+' kW'],[t('等效 1.25 kW 空调','1.25 kW air conditioners'),(e.evKW/1.25).toFixed(1)],
      [t('家用表功率','Home meter'),kw(e.watts)]]}/>
    <Scale label={t('同时接入汽车','Plugged-in cars')} min={0} max={24} step={1} value={o.evs} display={o.evs+' / 24'} change={x=>j.change('evs',x)}/>
    <Group>{[0,1,6,12,24].map(x=><Choice key={x} pressed={x===o.evs} onClick={()=>j.change('evs',x)}>{x}</Choice>)}</Group>
    <Switch label={t('显示供电路径','Show feeder')} on={!!(j.mask&CH.power)} toggle={()=>{j.mask^=CH.power;j.touch()}}/>
    <p>{t('假设每车此刻都用满 7 千瓦。实际功率会受充电策略、电池状态和配电容量限制。','All cars here draw 7 kW at once. Real charging is limited by scheduling, the battery and available capacity.')}</p>
    <Points {...ui} list={['ev','panel','garage']}/>
    <Routes {...ui} list={['charger']}/>
  </>
}
