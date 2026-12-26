import type { CSSProperties, ReactNode } from 'react'
import { CaretRight } from '@phosphor-icons/react'
import { Slider } from '~/components/experiences/world-kit'
import type { Journey } from '../journey'
import type { Track } from '../routes'
import { entry } from './objects'
import { focusItem } from '../selection'

export type Words=ReturnType<typeof words>
export function words(en:boolean){
  const t=(zh:string,eng:string)=>en?eng:zh
  const name=(key:string)=>entry(key,en).title
  const on=(yes:boolean)=>yes?t('开启','On'):t('关闭','Off')
  const floor=(n:number)=>n<=0?'B1':en?'L'+n:n+' 层'
  return {en,t,name,on,floor}
}
export type UI={j:Journey,l:Words}
export const pct=(v:number)=>Math.round(v*100)+'%'
export const litres=(n:number)=>n.toFixed(1)+' L'
export const rate=(v:number)=>v.toFixed(1)+' L/min'
export const kw=(n:number)=>(n/1000).toFixed(2)+' kW'
export const seconds=(n:number)=>Math.floor(n/60)+'∶'+String(Math.floor(n)%60).padStart(2,'0')
export const inkStyle=(color?:string)=>color?{'--nh-color':color} as CSSProperties:undefined
export type Row=[string,ReactNode,string?]
export function Metrics({rows}:{rows:Row[]}){
  if(!rows.length)return null
  return <dl className="nh-metrics">{rows.map(([label,value,color])=>
    <div key={label} style={inkStyle(color)}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}
export function Rows({rows}:{rows:Row[]}){
  return <dl className="nh-rows">{rows.map(([label,value,color])=>
    <div key={label} style={inkStyle(color)}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}
export function Group({label,children}:{label?:string,children:ReactNode}){
  return <div className="nh-group" role="group" aria-label={label}>
    {label&&<span className="nh-label">{label}</span>}<div className="nh-pills">{children}</div>
  </div>
}
export function Choice({children,pressed,onClick,color,disabled=false}:{children:ReactNode,pressed?:boolean,onClick:()=>void,color?:string,disabled?:boolean}){
  return <button className="nh-choice" type="button" style={inkStyle(color)} aria-pressed={pressed} onClick={onClick} disabled={disabled}>
    {color&&<i aria-hidden="true"/>}{children}
  </button>
}
export function Switch({label,on,toggle,note,disabled}:{label:string,on:boolean,toggle:()=>void,note?:string,disabled?:boolean}){
  return <button className="nh-switch" type="button" role="switch" disabled={disabled} aria-checked={on} onClick={toggle}>
    <span>{label}</span>{note&&<small>{note}</small>}<i aria-hidden="true"/>
  </button>
}
export function See({label,click}:{label:string,click:()=>void}){
  return <button className="nh-see" type="button" onClick={click}><span>{label}</span><CaretRight aria-hidden="true"/></button>
}
export function Scale({label,value,max=1,min=0,step=.01,change,display=pct(value)}:{label:string,value:number,min?:number,max?:number,step?:number,display?:string,change:(n:number)=>void}){
  return <div className="nh-scale"><div><span>{label}</span><output>{display}</output></div>
    <Slider label={label} readout={display} value={value} min={min} max={max} step={step} onChange={change}/></div>
}
export function Floor({j,l:{t,floor}}:UI){
  if(j.step==='evening')return <Rows rows={[[t('回家的楼层','Family apartment'),floor(12)]]}/>
  return <Scale label={t('住宅楼层','Home floor')} min={1} max={24} step={1} value={j.o.floor}
    display={floor(j.o.floor)} change={v=>j.change('floor',v)}/>
}
export const tracks:Record<Track,[string,string]>={
  water:['花洒到污水口','Shower to sewer'],hot:['热水与混水','Hot water and mixing'],waste:['浴缸排水','Bath drain'],
  washbasin:['洗手盆排水','Washbasin drain'],laundry:['洗衣用水','Laundry water'],flush:['冲厕排水','Toilet flush'],
  pathLight:['花园路灯','Path lights'],pumpFeed:['增压泵供电','Booster power'],homeCable:['泵房到客厅','Pump to living room'],
  sink:['厨房用水','Kitchen water'],bath:['浴缸注水','Filling the bath'],electric:['电网到电视','Grid to TV'],
  lightsFeed:['照明','Lights'],coolFeed:['空调供电','AC power'],heatFeed:['电热水器','Water heater'],
  dryerFeed:['吹风机','Hair dryer'],hobFeed:['电磁炉','Cooktop'],kettleFeed:['电水壶','Kettle'],
  fridgeFeed:['冰箱压缩机','Fridge compressor'],washerFeed:['洗衣机供电','Washer power'],routerFeed:['路由器供电','Router power'],
  standby:['应急灯从哪儿取电','Emergency lighting'],dewatering:['排水泵的电源','Sump pump supply'],
  wired:['电视有线视频','Wired TV video'],charger:['电网到汽车','Grid to EV'],packet:['视频往返','Video round trip'],call:['门铃呼叫','Intercom call'],
  answer:['对讲应答','Intercom reply'],
  gate:['车辆通行','Parking message'],broadcast:['公共广播','Announcement'],roof:['屋顶来水','Roof runoff'],
  road:['路面来水','Road runoff'],garden:['花园来水','Garden runoff'],ramp:['坡道来水','Ramp runoff'],
  exhaust:['厨房排气','Kitchen fumes'],cooling:['空调散热','AC heat'],fire:['消防供水','Fire water'],report:['火警信号','Detector signal'],vent:['车库通风','Garage air'],
}
export function Routes({j,l:{t},list,label}:{list:Track[],label?:string}&UI){
  return <Group label={label??t('沿线追踪','Follow a route')}>{list.map(x=>
    <Choice key={x} pressed={j.track===x} onClick={()=>j.trace(x)}>{t(...tracks[x])}</Choice>)}</Group>
}
export function Points({j,l:{name,t},list,label}:{list:string[],label?:string}&UI){
  return <Group label={label??t('靠近看','Look closer')}>{list.map(x=><Choice key={x} pressed={j.activeFocus===x}
    onClick={()=>focusItem(j,x)}>{name(x)}</Choice>)}</Group>
}
