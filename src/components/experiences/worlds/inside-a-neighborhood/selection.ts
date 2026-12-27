import type { Journey } from './journey'
import { atHome, centres, binKeys, CH, floorY, plan, type P, type Place } from './plan'
import { has } from './tour'
import { isMember } from './supports'
import { nodePlace } from './views'
import { channels } from './links'

export const rooms=['living','kitchen','bath','bedroom','smallBedroom','study','balcony','entry']
const structural=['slab','shear','beam','column','raft','pile','soil','concrete','load','rebar']
const core=['stairs','hall','lift','fireLift','passenger','guideRail','rope','machine','counterweight','shaft']
const garage=['car','garage','ev','parking','sump','pump','pumpMotor','blower','fan','sprinkler','panel','genset','transfer','emergencyBus','cells','safeLight','sumpPower','charger','tray','duct','transformer','optical','fire','plant']
export const aliases:Record<string,string>={sofa:'living',chair:'living',table:'living',carpet:'living',fridge:'kitchen',book:'study',
  bed:'bedroom',closet:'bedroom',curtain:'window',stove:'hob',seating:'living',car:'ev',cabinet:'entry',ceilingLight:'lamp',
  finish:'corner',floor:'corner',electrical:'main',fiber:'fibre',drainPipe:'stack',waterHeater:'heater',waste:'sewer',
  passenger:'lift',rope:'shaft',counterweight:'shaft',guideRail:'shaft',concrete:'rebar',load:'weight',
  riser:'water',spray:'shower',desk:'study',bathroom:'bath',pile:'foundation',soil:'foundation',raft:'foundation',facade:'tower',
  window:'wall',flooring:'corner',entrance:'door',roadway:'road',neighbour:'site',evse:'ev'}
export function select(j:Journey,key:string,point?:P){
  if(j.trial){
    if(has(key,'sump','sumpPower','trench'))j.setTrial({spot:'sump'})
    else if(has(key,'ramp','gate','grate'))j.setTrial({spot:'ramp'})
    else if(has(key,'garden','rainGarden'))j.setTrial({soil:j.trial.soil?0:1})
    else if(has(key,'road','roadway','gully','site'))j.setTrial({spot:'site'})
    return
  }
  if(j.placingPhone&&point){j.setProbe(point[0],point[2]);return}
  if(j.choosing && point) {
    const place=j.activePlace
    const inside=([x0,x1,z0,z1]:number[])=>point[0]>=x0&&point[0]<=x1&&point[2]>=z0&&point[2]<=z1
    // A click requests the closest representative detail, never a fabricated as-built survey.
    const sample=place==='flat'?inside(plan.bath)?'bath':'living':
      has(place,'core','tower','footing')||inside(plan.tower)?'tower':
      has(place,'garage','drive')?'parking':'garden'
    j.showSample(sample,point)
    return
  }
  if(j.activeFocus==='measure'&&j.measure==='ruler'&&point){
    if(j.ruler.length===2)j.ruler=[]
    j.ruler.push(point)
    j.touch()
    return
  }
  if(j.activeFocus==='socket'&&has(key,'line','neutral','earth')){
    j.detail=key;j.seek(1);j.changeView()
  }
  if(!j.shown&&!j.saved&&(key==='plug'&&j.step==='plug'||key==='phone'&&j.step==='packet'||key==='bell'&&j.step==='bell'||key==='socket'&&j.step==='socket')){
    j.perform()
    return
  }
  if(key===''){
    j.panel='';j.selected='';j.picked=undefined;j.touch();return
  }
  j.picked=point
  j.selected=key
  j.panel='info'
  if(j.playing && (j.timed||j.ridingNow))j.playing=false
  j.touch()
}
export function focusItem(j:Journey,key:string){
  if(isMember(key)){
    j.visit(has(key,'raft','pile','soil')?'footing':'tower',key)
    j.mask=CH.structure;j.glass=false
    j.touch()
    return
  }
  if(key==='impeller'||key==='vessel'){
    j.visit('garage','pump')
    j.detail=key
    j.changeView()
    return
  }
  if(has(key,'line','neutral','earth')){
    if(j.activeFocus!=='socket')focusItem(j,'socket')
    j.detail=key;j.seek(1);j.changeView()
    return
  }
  const target=Object.hasOwn(j.layout.p,key)&&key!=='lift'?key:aliases[key]??key
  let point=j.selected===key?j.picked:undefined, k=target
  if(has(key,'window','insulation','wall','curtain')||key==='facade'&&has(j.activeFocus,'envelope','measure'))k='envelope'
  if(rooms.includes(k))point=atHome(centres[k],j.o.floor)
  if(j.layout.p[k])point=j.layout.p[k]
  let place:Place=point?nodePlace(k,point,floorY(j.o.floor)):j.activePlace
  if(rooms.includes(k))place='flat'
  if(core.includes(key))place='core'
  if(garage.includes(key))place='garage'
  if(has(k,'gauge','envelope','corner','alarm','socket','trap','door','tub','wall','lamp','media','meter','valve','meterPower','heater','drain','mixer','phone','router','fibreDetail','ethernetDetail','ont','switch','intercom','main','tv','flat'))place='flat'
  if(has(k,'foundation','rebar','footing'))place='footing'
  if(has(k,'tower','weight','roof'))place='tower'
  if(has(k,'site','garden','ramp','gate','road','bins','pa','bell','light','alarmPanel'))place='site'
  if(binKeys.includes(k))place='site'
  if(k==='tray'&&!point)point=[-19,-2.21,-7]
  if(k==='meter'&&!point)point=j.layout.p.meter
  if(k==='wall'&&!point)point=atHome([-5.8,1.15,.05],j.o.floor)
  j.visit(place,k,undefined,point)
  if(has(k,'bins','light')||binKeys.includes(k)){j.mask=0;j.glass=false}
  if(structural.includes(key)){j.mask=CH.structure;j.glass=false}
  if(k==='corner')j.corner=1
  if(has(k,'supplyTank','pumpHeader','water')){j.mask=CH.water;j.glass=true}
  const route=j.layout.lines.find(l=>l.from===k||l.to===k)
  if(route&&has(k,'outletRun','acRun','dataRun','patch','outletJunction','hotTee','coldTee','split','branch','inlet','grid','isp','sewer','outfall','waterBase','wiring','bus','cleanout','stackFoot','balconyFoot','kitchenFoot','fiberBase')){
    j.mask=CH[channels[route.kind]];j.glass=true
  }
  if(k==='socket')j.mask=CH.power
  if(k==='trap')j.mask=CH.water
  if(has(k,'lift','shaft','machine','stairs','hall')&&j.step!=='lift')j.progress=1
  j.touch()
}
export function beside(j:Journey,from:string,to:string) {
  const next=j.layout.p[to]
  if(!next)return
  j.remember()
  const line=j.layout.lines.find(l=>l.to===to&&l.from===from || l.from===to&&l.to===from)
  if(line) j.mask=CH[channels[line.kind]]
  j.glass=true
  j.visit(nodePlace(to,next,floorY(j.o.floor)),to,to,next)
  j.traceId=from+'-'+to
  j.touch()
}
