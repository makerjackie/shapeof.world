import * as T from 'three'
import type { Rig } from './rig'
import type { Journey } from './journey'
import { layerStart, layers, samplePosition } from './sections'
import { length } from './links'
import { bound, phones, signal, wireComparison } from './model'
import { CH, floorY, type P, type Frame } from './plan'
import { has } from './tour'
import { isMember, memberLocations, type Member } from './supports'
import { climateOpen } from './climate/lens'
import { boosterPoints } from './booster/lens'
import { bayJoint, crossHeight, wallOffset, contextWeight } from './tower/joint'
import { underfoot } from './campus/gardenLoop'
import { isEdge } from './boundary/lens'
import { terminalPoints } from './terminals/lens'
import { envelopePoints } from './envelope/lens'
import { select } from './selection'
import { gardenRetention } from './garden-replay'

type Screen=[number,number]
const NS='http://www.w3.org/2000/svg'
const accent='#ffcf8e',pale='#ddebeb',blue='#75d3ff',power='#ffd77f',net='#d6bcff'
function svg<K extends keyof SVGElementTagNameMap>(name:K,parent:SVGElement){
  const node=document.createElementNS(NS,name)
  parent.appendChild(node)
  return node
}
function set(node:SVGElement,props:Record<string,string|number>){
  for(const [k,v] of Object.entries(props))if(node.getAttribute(k)!==String(v))node.setAttribute(k,String(v))
}
function make(root:SVGElement,j:Journey){
  const group=svg('g',root)
  const under=svg('path',group),wire=svg('path',group),point=svg('circle',group)
  const target=svg('circle',group)
  set(target,{r:11,fill:'transparent'})
  const holder=svg('g',group),plate=svg('rect',holder),type=svg('text',holder)
  set(under,{fill:'none',stroke:'#102738','stroke-width':3,'stroke-opacity':.56})
  set(wire,{fill:'none','stroke-width':1.4})
  set(point,{'stroke-width':1.2,stroke:'#152334'})
  set(plate,{y:-12.5,rx:7,height:25,fill:'#0e1b29','fill-opacity':.93,'stroke-width':.9,'stroke-opacity':.44})
  set(type,{y:4,'text-anchor':'middle'})
  let pick='',anchor:P|undefined
  const activate=(e:Event)=>{if(pick){e.stopPropagation();select(j,pick,anchor)}}
  target.addEventListener('click',activate)
  holder.addEventListener('click',activate)
  return {
    hide(){group.style.display='none'},
    show(d:string,color:string, origin:Screen, centre:Screen, width:number, label:string, key='',from?:P,radius=3.4){
      group.style.display=''
      set(under,{d});set(wire,{d,stroke:color})
      set(point,{cx:origin[0],cy:origin[1],r:radius,fill:color})
      set(target,{cx:origin[0],cy:origin[1]})
      target.style.pointerEvents=key&&label?'all':'none'
      target.style.cursor=key?'pointer':'default'
      holder.style.display=label?'':'none'
      if(!label)return
      set(holder,{transform:'translate('+centre.join(' ')+')'})
      set(plate,{x:-width/2,width,stroke:color})
      if(type.textContent!==label)type.textContent=label
      set(type,{fill:color})
      pick=key;anchor=from
      holder.style.pointerEvents=pick?'auto':'none';holder.style.cursor=pick?'pointer':'default'
    },
  }
}
const nearest=(n:number)=>Math.round(n*2)/2
const plus=([x,y,z]:P,[a,b,c]:P):P=>[x+a,y+b,z+c]

/** Thin screen-space leaders; the endpoints themselves are measured in metres in the scene. */
export function createIndicators(root:HTMLElement,j:Journey,rig:Rig,en:boolean){
  const surface=document.createElementNS(NS,'svg')
  surface.classList.add('nh-indicators')
  surface.setAttribute('data-experience-overlay','true')
  surface.setAttribute('aria-hidden','true')
  root.insertBefore(surface,root.querySelector('.wk-title, .wk-steps'))
  const slots=Array.from({length:8},()=>make(surface,j))
  const t=(zh:string,eng:string)=>en?eng:zh
  const tmp=new T.Vector3()
  let width=1,height=1,small=false,portrait=false,used=0
  const project=(p:P):Screen=>{
    tmp.fromArray(p).project(rig.camera)
    if(tmp.z>1||tmp.z< -1)return [-2000,-2000]
    return [nearest((1+tmp.x)*width/2),nearest((1-tmp.y)*height/2)]
  }
  const size=(str:string)=>Math.ceil(18+[...str].reduce((sum,c)=>sum+(/[一-鿿]/.test(c)?12.5:c===' '?3.7:7.36),0))
  const line=(a:Screen,b:Screen)=>'M'+a.join(' ')+' L'+b.join(' ')
  const visible=([x,y]:Screen)=>x>3&&y>42&&x<width-3&&y<height-35
  function dim(a:P,b:P,label:string,color=accent){
    const p=project(a),q=project(b)
    if(!visible(p)&&!visible(q)||used>=slots.length)return
    const dx=q[0]-p[0],dy=q[1]-p[1],r=Math.max(.01,Math.hypot(dx,dy))
    const x=nearest(6*dy/r),y=nearest(-6*dx/r),w=size(label)
    const tick=([u,v]:Screen)=>line([u-x,v-y],[u+x,v+y])
    const c:Screen=[nearest((p[0]+q[0])/2),nearest((p[1]+q[1])/2)]
    if(r<w+8){c[0]+=x*4;c[1]+=y*4}
    c[0]=bound(c[0],w/2+6,width-w/2-6)
    slots[used++].show(line(p,q)+tick(p)+tick(q),color,p,c,w,label,'',undefined,0)
  }
  function tag(p:P,label:string,x:number,y:number,color=pale,key=''){
    const a=project(p),w=size(label)
    if(used>=slots.length||!visible(a))return
    if(!label){slots[used++].show('',color,a,a,0,'','',p,4.8);return}
    const b:Screen=[nearest(bound(x,w/2+5,width-w/2-5)),nearest(bound(y,54,height-57))]
    const end:Screen=[b[0]+(a[0]>b[0]?w/2:-w/2),b[1]]
    const elbow:Screen=[nearest(end[0]+(a[0]-end[0])*.28),end[1]]
    slots[used++].show(line(a,elbow)+line(elbow,end),color,a,b,w,label,key,p)
  }
  function by(p:P,label:string,dx:number,dy:number,color=pale,key=''){
    const [x,y]=project(p)
    let hx=x+dx,hy=y+dy
    // On a short phone the title's soft backing can obscure a tag even
    // when both boxes technically fit. Flip the elbow into the scene.
    if(!portrait&&height<=510){
      const half=size(label)/2,min=width*(width<740?.46:.42)+half
      const right=width-half-6
      if(hx<min&&dx<0&&!j.trial)hx=x-dx
      hx=bound(hx,min,right)
      hy=bound(hy,64,height*(rig.room.y+rig.room.height/2)-(rig.room.height<.6?24:9))
    }
    if(j.trial){
      const half=size(label)/2
      const min=portrait?half+6:Math.max(width*.35,width*(rig.room.x-rig.room.width/2))+half
      hx=bound(hx,min,width-half-6)
      const corner=rig.room.tools
      let end=height*(rig.room.y+rig.room.height/2)-14
      if(corner&&hx+half>corner.left-3)end=Math.min(end,corner.top-16)
      hy=bound(hy,height*(rig.room.y-rig.room.height/2)+14,end)
    }
    tag(p,label,hx,hy,color,key)
  }
  function layerLabels(v:Frame){
    const p=samplePosition(j),k=j.sample,arr=layers[k]
    const right=width*(portrait?.86:.903)
    if(v.progress<.21){
      dim(plus(p,[-.5,.023,.5]),plus(p,[.5,.023,.5]),'1 m')
      return
    }
    const centre=height*rig.shift.y
    const gap=Math.min(74,Math.max(29,rig.room.height*height/7.4))
    arr.forEach(([key,zh,eng,mm],i)=>{
      const y=layerStart(k,i,v.progress)-mm/2000
      const q:P=plus(p,[k==='tower'&&i===2?.426:.5,y,-.19])
      const label=small?mm+' mm':t(zh,eng)+'  '+mm+' mm'
      tag(q,label,right,centre+(i-(arr.length-1)*.5)*gap,(v.selected?v.selected===key:i===0)?accent:pale,key)
    })
  }
  function wallSection(v:Frame) {
    const a=envelopePoints(v)
    if(v.progress<.005){
      dim(a.outside,a.inside,'300 mm')
      by(a.frame,t('窗框','Frame'),small?-76:-131,-26,pale,'window')
      by(a.cavity,'5 + 12 + 5 mm',small?-90:-148,-45,blue,'window')
      return
    }
    const cx=width*rig.shift.x,cy=height*rig.shift.y
    const dy=height*rig.room.height,dx=width*rig.room.width
    const left=cx-.37*dx,right=cx+.37*dx
    tag(a.wall,small?'200 mm':t('混凝土','Concrete')+' 200 mm',right,cy+.23*dy,pale,'wall')
    tag(a.insulation,small?'80 mm':t('保温层','Insulation')+' 80 mm',left,cy+.33*dy,accent,'insulation')
    tag(a.facade,small?'20 mm':t('外饰面','Facing')+' 20 mm',left,cy+.16*dy,pale,'facade')
    tag(a.cavity,t('空气层','Air gap')+' 12 mm',left,cy-.25*dy,blue,'window')
    tag(a.glass,t('玻璃','Glass')+' 5 mm',right,cy-.18*dy,blue,'window')
  }
  function measure(v:Frame){
    const p=(x:number,y:number,z:number):P=>[x,v.y+y,z]
    if(j.measure==='ruler'){
      if(j.ruler.length===2)dim(j.ruler[0],j.ruler[1],length(j.ruler[0],j.ruler[1]).toFixed(3)+' m')
      else if(j.ruler.length)by(j.ruler[0],'A',0,-29,accent)
    }else if(j.measure==='area'){
      if(v.area==='gross'){
        dim(p(-6,.14,4.5),p(6,.14,4.5),'12 m')
        dim(p(6,.14,4.5),p(6,.14,-4.5),'9 m')
      }else if(v.area==='balcony'){
        dim(p(-1.8,.14,5.9),p(2.4,.14,5.9),'4.20 m')
        dim(p(2.4,.14,4.5),p(2.4,.14,5.9),'1.40 m')
      }else{
        dim(p(-5.8,.14,-4.4),p(5.9,.14,-4.4),'11.70 m',blue)
        dim(p(-5.8,.14,-4.4),p(-5.8,.14,4.3),'8.70 m',blue)
        if(v.area==='clear'&&!small){
          by(p(-2.15,.93,.81),t('隔墙','Partition')+' 100 mm',-96,49,pale,'partition')
          by(p(2.6,.93,.67),t('墙肢','Wall pier')+' 200 mm',114,52,pale,'shear')
        }
      }
    }else if(j.measure==='wall'){
      wallSection(v)
    }else if(j.measure==='floor'){
      by(p(.69,-.12,4.1),t('楼板 120 mm','Slab 120 mm'),small?65:110,48,pale,'slab')
      by(p(.3,-.037,3.53),t('线管','Conduit'),small?69:124,-51,power,'outletRun')
      by(p(-.28,.68,3.7),t('木板 14 mm','Boards 14 mm'),-87,-52,accent,'corner')
    }else{
      dim(p(-.48,0,3.17),p(-.48,3.10,3.17),'3.10 m')
      dim(p(.99,0,3.17),p(.99,2.60,3.17),'2.60 m',blue)
      by(p(.99,2.76,3.17),'320 mm',small?54:101,-32,blue,'ceiling')
    }
  }
  function member(k:Member,y:number,dx:number){
    const p=memberLocations(y)
    const labels:Record<Member,string>={
      slab:t('楼板','Slab')+' 120 mm',beam:t('梁','Beam'),shear:t('剪力墙','Shear wall'),
      column:t('柱','Column'),soil:t('土层','Ground'),
      pile:t('桩','Pile')+' Ø 0.9 m',raft:t('筏板','Raft')+' 1.6 m',
    }
    const mark=(key:Member,x:number,y:number,offset:P=[0,0,0])=>
      by(plus(p[key],offset),labels[key],x*dx,y,key===k?accent:pale,key)
    if(k==='slab'||k==='shear'){
      mark('slab',-.84,34)
      mark('shear',.79,-22)
    }else if(k==='beam'||k==='column'){
      mark('beam',-1,-34)
      mark('column',.79,22)
    }else if(k==='raft'||k==='pile'){
      mark('raft',.92,-22)
      mark('pile',-.99,19,[0,k==='raft'?9.48:0,0])
      if(k==='pile'){
        by([4.5,-29.35,3.15],t('桩端','Toe')+' −29.35 m',dx*1.14,-19,blue,'soil')
      }
    }else{
      by([-6.67,-6.6,5.52],t('浅层','Shallower soil'),dx,-16,pale,'soil')
      by([-6.67,-19.8,5.52],t('不同的土层','Soil strata'),dx*.95,-13,accent,'soil')
      by([-6.67,-24.35,5.52],t('深部土层','Deeper soil'),dx,23,blue,'soil')
    }
  }
  function mark(v:Frame){
    if(j.choosing||v.cut>.02||j.panel&&portrait)return
    const k=v.focus, y=v.y
    const lift=(p:P):P=>[p[0],p[1]+y,p[2]]
    const dx=small?63:113
    if(j.trial){
      const soil=j.trial.soil
      if(k==='storm'){
        by([-39,.12,44],t('车库入口','Ramp'),-dx*.88,15,blue,'ramp')
        by([15,0,20],t('园地留雨 ','Garden holds ')+gardenRetention(soil)+'%',dx,-35,accent,'garden')
      }else if(k==='ramp'){
        const crest=portrait&&width<350?t('越坎 ','Spill '):t('漫过坡顶 ','Over crest ')
        by([-40.75,.08,44.4],crest+(v.crestLps??0).toFixed(1)+' L/s',-dx,29,blue)
        by([-40.75,-2.83,23.2],t('去集水坑','See sump'),dx,-26,accent,'sump')
      }else if(k==='sumpWide'){
        // Keep the two leaders on opposite sides on narrow screens.
        const direction=portrait||width<950?-1:1
        by([-35,-5.82,9.6],t('泵排 ','Pump ')+(v.pumpLps??0).toFixed(0)+' L/s',direction*dx,-34,blue)
        by([-39,-5.2,6.83],t('坡底 ','Ramp foot ')+(v.flood*1000).toFixed(1)+' mm',-direction*dx*.8,25,accent,'ramp')
      }
    }else if(v.place==='sample')layerLabels(v)
    else if(isMember(k))member(k,y,dx)
    else if(k==='envelope')wallSection(v)
    else if(k==='measure')measure(v)
    else if(k==='pressure'){
      const at=project(j.layout.p.water)
      const q=j.layout.p.water
      const f=(x:number)=>en?'L'+x:x+' 层'
      const label=j.w.pressure>0?Math.round(j.w.pressure)+' kPa':t('压力不足','No pressure')
      tag(q,f(v.floor)+' · '+label,at[0]+dx*1.24,at[1]-7,accent,'water')
      if(j.o.zone){
        for(const [i,n] of [3,10,20].entries()){
          const p:P=[2.06+.09*i,floorY(n)+1,-5.08]
          const zone=[t('低区 1–5','Low 1–5'),t('中区 6–14','Mid 6–14'),t('高区 15–24','High 15–24')][i]
          by(p,zone,-dx,0,j.w.zone===i?blue:pale,'water')
        }
      }
    }else if(k==='outdoor'){
      const opened=climateOpen(j,v)
      if(opened>.70){
        by(lift([2.592,.78,4.76]),t('换热器','Outdoor coil'),-dx*.74,-36,accent,'condenser')
        by(lift([3.045,.473,4.96]),t('压缩机','Compressor'),dx*.89,-38,pale,'compressor')
      }
      by(lift([2.741,.544,5.071+.245*opened]),t('风扇','Fan'),-dx*.64,small?32:76,blue,'outdoorFan')
    }else if(k==='pumpMotor'){
      by(j.layout.p.pumpMotor,t('供电','Supply'),dx*.66,-46,power,'pumpMotor')
      by(boosterPoints(j).wheel,t('叶轮','Impeller'),-dx*.82,small?16:29,blue,'impeller')
    }else if(k==='pump'){
      const a=boosterPoints(j)
      if(j.detail!=='vessel')by(a.wheel,t('叶轮','Impeller'),dx*.98,small?29:53,power,'impeller')
      if(j.detail!=='impeller')by(a.water,t('余水 ','Water ')+j.d.reserve.toFixed(1)+' L',-dx*.68,small?26:58,blue,'vessel')
      if(j.detail==='vessel')by(a.gas,t('压缩气体','Compressed gas'),-dx*1.08,-28,pale,'vessel')
      if(!j.detail)by(j.layout.p.pumpMotor,t('电机','Motor'),dx*.85,-23,power,'pumpMotor')
      if(!j.detail&&!small)by(a.outlet,t('送往楼上','To the riser'),dx*.67,-57,blue,'pumpHeader')
    }else if(isEdge(k)){
      const p=j.layout.p[k]
      if(k==='inlet'){
        by(plus(p,[0,0,.63]),t('市政干管','City main'),-dx*.89,small?20:40,blue,k)
        by(plus(p,[1.04,0,.05]),t('进小区','To homes'),dx*.77,-37,blue,'waterMain')
      }else if(k==='grid'||k==='isp'){
        const grid=k==='grid'
        by(plus(p,[-.79,0,grid?.08:.04]),t('保护管','Duct'),-dx*.74,-38,pale,k)
        by(plus(p,[.55,0,grid?.03:.01]),grid?t('导体','Core'):t('光缆 ×4','Cable ×4'),dx*.94,-42,grid?power:net,k)
      }else{
        const foul=k==='sewer'
        by(plus(p,[1.22,-.5*p[1],0]),t('检查井','Chamber'),dx,-18,pale,k)
        by(plus(p,[-.81,.01,0]),foul?t('污水','Sewage'):t('雨水','Runoff'),-dx*.72,-35,blue,k)
        if(!small)by(plus(p,[2.56,foul?-.14:-.18,0]),t('流向下游','Downstream'),dx,-35,blue,k)
      }
    }else if(k==='wifi'){
      const r=j.layout.p.router, m=j.layout.p.phone, ok=j.net.router&&j.o.radio
      if(ok){
        const hits:P[]=[]
        signal(j.o.probe??phones[j.o.phone]??phones.living,j.o.router,j.o.wall,j.o.fillOpenings,hits)
        for(const p of hits)tag(lift(p),'',0,0,accent)
      }
      const dir=m[0]<r[0]?-1:1
      by(r,t('路由器','Router'),-dir*dx*.72,-35,net,j.placingPhone?'':'router')
      by(m,ok?j.net.rf.dbm.toFixed(1)+' dBm':t('未连接','Offline'),dir*dx*.8,31,ok&&j.net.wifi?blue:accent,j.placingPhone?'':'phone')
    }else if(k==='gauge'){
      const p=j.layout.p.socket,loss=wireComparison(j.o.areaRatio,j.o.currentRatio).loss
      by(plus(p,[.041,.021,0]),t('基准','Reference')+' 1 ×',dx*.86,small?-22:-47,pale,'wireReference')
      by(plus(p,[.041,-.021,0]),t('发热','Heat')+' '+loss.toFixed(2)+' ×',dx*.84,small?25:48,accent,'wireSample')
    }else if(has(k,'livingPort','roomPort','bedPort')){
      const a=terminalPoints(j,v), tv=k==='livingPort'
      if(v.progress<.18){
        by(a.face,t('网口','Data'),-dx*.8,-39,net,k)
        if(tv)by(a.power,t('电源','Power'),dx*.64,34,power,'socket')
      }else if(v.progress<.69){
        by(a.conduit,t('弱电管','Conduit'),-dx*.88,24,net,'jackBox')
        by(a.contact,t('网口模块','Jack'),dx*.86,38,blue,k)
      }else if(v.progress>.78){
        by(a.pairs,t('双绞线','Twisted pairs'),-dx*.89,portrait&&height<=660?34:-55,net,'ethernetDetail')
        by(a.contact,t('弹片','Contacts'),dx*.69,portrait&&height<=660?-32:-51,power,'jackPins')
        if(tv&&(!portrait||height>660))by(a.latch,t('卡扣','Latch'),dx*.58,42,pale,'jackLatch')
      }
    }else if(k==='floor'&&v.corner>.72){
      by(lift([.412,-.028,3.525]),t('强电','Power'),dx,-58,power,'acRun')
      by(lift([.398,-.026,3.91]),t('弱电','Data'),dx,46,net,'dataRun')
    }else if(k==='trap'||k==='drain'){
      by(lift([5.43,-.404,-2.012]),Math.round(v.seal*55)+' mm',dx*.91,28,blue,'trap')
      if(v.floor>1)by(lift([5.42,-.667,-1.99]),t('楼下吊顶','Ceiling below'),-dx*1.26,10,pale,'ceiling')
    }else if(k==='meter'){
      by(lift([2.12,1.136,-4.625]),j.o.valveClosed?t('进水已关','Closed'):t('进水阀','Inlet valve'),dx*.78,60,accent,'valve')
      by(lift([2.12,1.132,-4.955]),t('来自立管','From riser'),-dx*.55,59,blue,'water')
    }else if(k==='heater'){
      by(lift([3.23,1.84,-4.18]),'18 °C',-dx*.7,38,blue,'coldTee')
      by(lift([3.69,1.84,-4.18]),j.d.hot.toFixed(1)+' °C',dx*.7,38,'#ffad93','hotTee')
    }else if(k==='lift'||k==='shaft'||k==='machine'){
      const p:P=[3.98,v.liftY+2.25,-8.73]
      if(k!=='machine')by(p,t('轿厢','Car'),-dx,0,accent,'lift')
      if(k==='shaft')by([4.79,-5.2+floorY(24)-v.liftY+1.1,-8.94],t('对重','Weight'),dx,3,blue,'counterweight')
      if(k==='machine')by([3.7,77.44,-8.94],t('曳引轮','Sheave'),-dx,-36,accent,'machine')
    }else if(has(k,'transfer','cells','emergencyBus')){
      const p=j.layout.p
      by(plus(p.cells,[0,.6,.5]),t('电池 ','Battery ')+Math.ceil(v.battery*100)+'%',-dx*.77,-38,power,'cells')
      if(!small||k!=='cells')by(plus(p.transfer,[.13,.4,.53]),v.grid?t('市电','Grid'):v.backup?t('备用机','Generator'):t('未接通','Offline'),dx*.78,-37,v.grid||v.backup?power:pale,'transfer')
    }else if(k==='genset'){
      by(plus(j.layout.p.genset,[1.46,.15,.49]),v.backup?t('发电中','Running'):t('未发电','Idle'),dx*.87,-39,power,'genset')
    }else if(k==='sumpPower'){
      by(j.layout.p.sumpPower,v.drainPower?t('有电','Powered'):t('无电','No power'),dx*.71,-42,power,'sumpPower')
      by([-34.51,-5.757,9.76],v.pumping?t('排水中','Pumping'):t('泵停转','Idle'),-dx*.69,39,blue,'sump')
    }else if(k==='sump'||k==='sumpWide'){
      by([-35,-5.82,9.6],Math.round(v.sump*100)+'%',dx,-34,blue,'sump')
      if(k==='sumpWide')by([-39,-5.21,6.83],t('截水沟','Trench'),-dx*.74,25,pale,'trench')
    }else if(k==='rebar'){
      if(contextWeight(v)>.27){
        by(bayJoint(y,0,-.12),t(v.floor+' 层 · 钢筋位置','Level '+v.floor+' · joint'),dx*.93,-31,accent,'rebar')
      }else if((v.span??3)<.75){
        by(bayJoint(y,-.06,crossHeight+.033,wallOffset),t('竖筋','Vertical')+' Ø 16 mm',dx*.81,-24,accent,'rebar')
        by(bayJoint(y,-.073,crossHeight,wallOffset-.032),t('横筋','Horizontal')+' Ø 10 mm',-dx*.78,36,pale,'rebar')
      }else{
        by(bayJoint(y,-.06,.51,wallOffset),t('墙筋','Wall bar')+' Ø 16 mm',dx*.84,-33,accent,'shear')
        by(bayJoint(y,-.45,-.088,.18),t('板筋','Slab bar')+' Ø 10 mm',-dx*.87,45,pale,'slab')
      }
    }else if(k==='weight'||k==='foundation'){
      if(k==='weight'&&v.force>.18)by([6,y,-3.34],v.load.toFixed(2)+' kN',-dx,0,accent,'load')
      if(v.force>.56)by([7.5,-6,-.3],t('筏板','Raft'),dx,-20,pale,'raft')
      if(v.force>.87)by([7.5,-23,-.3],t('桩','Pile'),dx,23,pale,'pile')
    }else if(k==='stroll'&&v.place==='garage'){
      const p=underfoot(v.progress)
      by([p.x,-5.15,p.z],t('脚下','Your steps'),-dx*.84,small?44:63,accent,'stroll')
      if(p.distance>1.42)by([p.pillar.x,-2.26,p.pillar.z],t('柱','Column'),dx*.66,-25,blue,'column')
    }else if(k==='garden'&&v.rise>.38){
      by([7,v.rise*15-1,30],t('覆土与顶板','Soil + deck'),-dx,-39,accent,'garden')
      by([7,-5.2,32],t('地下车库','B1 garage'),dx,35,blue,'garage')
    }else if(k==='peel'&&v.explode>.67){
      by(lift([2,4.52*v.explode+.4,3.4]),t('家具','Furniture'),dx,-34,accent,'furniture')
      by(lift([3.2,-.13-.68*v.explode,4.5]),t('楼板','Slab'),dx,16,blue,'slab')
    }else if(k==='storm'&&v.place==='site'){
      by([-39,.12,44],t('车库入口','Ramp'),-dx*.88,-12,blue,'ramp')
      by([15,0,20],t('绿地','Garden'),dx,22,pale,'garden')
    }else if(k==='services'&&j.wholeEvening&&v.ghost){
      const p=j.layout.p
      if(v.mask&CH.power){
        by(p.main,t('家中 ','Home ')+(j.e.watts/1000).toFixed(2)+' kW',dx*1.35,-65,power,'main')
        by(p.ev,t('充电 ','EV ')+j.e.evKW+' kW',-dx*1.21,19,power,'ev')
      }
      if(v.mask&CH.water)by(p.shower,v.flows.shower.toFixed(1)+' L/min',dx*1.40,24,blue,'shower')
      if(v.mask&CH.data)by(p.tv,v.video?t('视频播放','Streaming'):t('等待播放','Idle'),-dx*1.3,-19,net,'tv')
    }else if(k==='free'&&v.place==='site'&&v.ghost){
      by([0,y,0],(en?'L'+v.floor:v.floor+' 层')+' · '+t('家','Home'),dx,-22,accent,'living')
    }
  }
  function update(v:Frame){
    width=rig.width;height=rig.height
    small=width<900||height<540;portrait=width/height<.9
    used=0
    if(v.focus!=='home'&&v.focus!=='drive'&&rig.elapsed>.46&&(!j.panel||!small))mark(v)
    for(let i=used;i<slots.length;i++)slots[i].hide()
    surface.style.opacity=String(bound((rig.elapsed-.46)*4.9))
  }
  return {update,dispose:()=>surface.remove()}
}
