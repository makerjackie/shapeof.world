import { applianceShot, parkLights, emergencyUnit, B1, CH, floorY, type Frame, type Place, type P, type Tap, type Appliance } from './plan'
import { advance, BATTERY_SECONDS, bathAfter, bayDepth, bound, dynamics, electricity, flushToilet, lerp, network, options, probeAt, rainRate, smooth, STORM_SECONDS, stormStart, streetDepth, SUMP_L, TOTAL_BATH, water, waterWeight, type Options } from './model'
import { gardenAt, gardenSetting, trialSecond, trialSpeed, type GarageTrial } from './garden-replay'
import { areaMode } from './footprint'
import { detailDuration } from './details'
import { layout, type Layout } from './links'
import { buildRide, loadFor, reviseTime, travel, type Track, type Ride, type Riding } from './routes'
import { duration, has, manual, masks, starts, type StepId, type Panel, type Sample } from './tour'

export type Viewpoint={eye:P;target:P;fov:number}
export type Measure='height'|'wall'|'floor'|'area'|'ruler'
export type ScaleTool='explode'|'peel'|'roof'
export type ChapterSpot='site'|'garage'|'tower'|'flat'|'footing'|'core'
export const timeScales=[.5,1,2,4]
type Saved={night:number;cutAxis:Journey['cutAxis'];xrayOverride?:boolean;sample:Sample;samplePoint?:P;ruler:P[];shown:boolean;timeline:number;detached:boolean;rise:number;corner:number;roof:number;peel:number;explode:number;cut:number;measure:Measure;focus:string; place:Place|''; selected:string; mask:number; glass:boolean; panel:Panel; point?:P; pose?:Viewpoint; ride?:Ride; progress:number; playing:boolean; paused:boolean; detail:string}
const automatic:Partial<Record<StepId,Track>>={water:'water',packet:'packet',bell:'call',plug:'waste'}
export const stepsEvening=[0,.215,.265,.415,.663,.704,.747,.79,.835,.895,.945]
export const ascent=(t:number)=>smooth(t,.17,.84)

// The middle 67% is travel. Cap the cruise at 2.5 m/s and ramps at 1.2 m/s².
export function liftDuration(floor:number) {
  const travel=floorY(floor)-B1
  return Math.max(15,travel/(.67*.84*2.5),Math.sqrt(travel/(.67**2*.84*.16*1.2)))
}

export function liftMotion(floor:number,t:number) {
  const doors=(1-smooth(t,.08,.165))+smooth(t,.846,.93)
  const rider=smooth(t,0,.08)*(1-smooth(t,.93,1))
  // Rounded trapezoid: constant speed in the middle, slowing before each door opens.
  const u=bound((t-.17)/.67),a=.16
  const progress=(u<a?.5*u*u/a:u>1-a?1-a-.5*(1-u)**2/a:u-.5*a)/(1-a)
  return {doors,rider,liftY:lerp(B1,floorY(floor),progress)}
}

export function evening(t:number) {
  const drive=bound(t/.215)
  const lift=liftMotion(12,bound((t-.415)/.248))
  const state=stepsEvening.reduce((last,start,i)=>t>=start?i:last,0)
  const place:Place=state===0?'drive':state<3?'garage':state<6?'core':'flat'
  const focus=['drive','ev','walk','lift','hall','door','living','living','bath','kitchen','tv'][state]
  return {drive,place,focus,state,lift,homeDoor:smooth(t,.705,.720)*(1-smooth(t,.742,.756))}
}

export class Journey {
  step:StepId='home'
  o=options()
  d=dynamics()
  panel:Panel=''
  focus=''
  selected=''
  detail=''
  picked?:P
  location:Place|''
  measure:Measure='height'
  scaleTool:ScaleTool='explode'
  sample:Sample='living'
  samplePoint?:P
  choosing=false
  ruler:P[]=[]
  mask=0
  cut=0
  cutAxis:'x'|'y'|'z'='z'
  glass=false
  xrayOverride?:boolean
  night=.18
  corner=.83
  roof=0
  explode=0
  peel=0
  rise=0
  bathInitial=TOTAL_BATH
  liftBaseline=0
  stormTour=-1
  trial?: GarageTrial
  private lastTrial?: GarageTrial & {t:number}
  private freeStorm?: Pick<Journey, 'o'|'d'|'focus'|'location'|'shown'|'paused'|'stormTour'|'time'|'elapsed'|
    'night'|'speed'|'mask'|'glass'|'cut'|'cutAxis'|'xrayOverride'|'detached'|'pose'>
  homeUnfold=false
  sound=false
  paused=false
  playing=false
  shown=false
  elapsed=0
  progress=0
  time=0
  speed=1
  timeline=0
  simRate=1
  drive=1
  ride?:Ride
  riding?:Riding
  layout:Layout
  topology=''
  revision=0
  inputRevision=0
  pose?:Viewpoint
  restorePose?:Viewpoint
  detached=false
  saved?:Saved
  traceId=''
  track?:Track
  traceOnly=false
  dataShown=false
  notice=''
  noticeUntil=0
  e=electricity(this.o,this.d)
  w=water(this.o,this.d,this.e)
  net=network(this.o,this.e)
  touch=()=>{}
  sounds: (name:string)=>void=()=>{}
  listen:(v:Frame)=>void=()=>{}
  constructor() {
    this.location=''
    this.layout=layout()
    this.enter('home')
  }
  get wholeEvening(){return this.step==='evening'&&!this.saved&&this.focus==='services'}
  showEvening(wide:boolean){
    if(this.step!=='evening'||this.saved)return
    this.focus=wide?'services':''
    this.location=wide?'site':''
    this.mask=wide?CH.water|CH.power|CH.data:0
    this.glass=wide;this.xrayOverride=undefined
    this.cut=0;this.rise=0;this.selected='';this.picked=undefined
    this.syncTimeline()
    this.changeView()
  }
  seeLane(overhead:boolean){
    if(this.step!=='drive'||this.saved)return
    this.focus=overhead?'lane':''
    this.changeView()
  }
  get defaultPlace() {return starts[this.step]??'flat'}
  get isManual(){return manual.includes(this.step)}
  get timed(){return this.timeline>0}
  get ridingNow(){return !!(this.riding && this.ride && (this.shown || this.saved))}
  get activePlace():Place{
    if(this.location) return this.location
    if(this.ridingNow)return this.riding!.place
    if(this.step==='evening')return evening(this.progress).place
    if(this.step==='weight')return this.progress<.22?'flat':'tower'
    if(this.step==='air' && this.progress<.28)return 'flat'
    if(this.step==='lift' && this.focus==='shaft')return 'core'
    return this.defaultPlace
  }
  get activeFocus(){
    if(this.focus)return this.focus
    if(this.ridingNow)return this.riding!.focus
    if(this.step==='evening')return evening(this.progress).focus
    if(this.step==='weight')return this.progress<.22?'tub':'weight'
    return this.step
  }
  get currentNode(){return this.ridingNow?this.riding!.active:this.selected||this.focus}
  get placingPhone(){return this.activeFocus==='wifi'&&!this.panel&&has(this.detail,'probe','probeMiss')}
  setProbe(x:number,z:number){
    const next=probeAt(x,z)
    if(!next){this.detail='probeMiss';this.touch();return}
    this.detail='probe';this.shown=true
    this.change('probe',next)
    this.sounds('click')
  }
  get xray(){
    if(this.xrayOverride!==undefined)return this.xrayOverride
    if(applianceShot(this.activeFocus)||emergencyUnit(this.activeFocus))return false
    return this.glass || !!(this.mask&(CH.water|CH.power|CH.data|CH.rain|CH.air)) && !has(this.step,'trap','wifi','socket','power','ceiling','outage','storm','evening') && !this.location
  }
  get parkLights(){return parkLights(this.e.feed.grid,this.night)}
  get entryReply(){return this.track==='answer'&&this.progress>=.87&&this.net.intercom}
  get broadcasting(){return this.net.lan&&(this.track!=='broadcast'||this.progress>=.862)}
  get boosterRunning(){return this.e.feed.pump&&(this.w.boosted&&this.w.total>0||this.d.reserve<this.o.reserve)}
  get alarmOn(){return this.o.alarmSignal&&this.e.feed.emergency}
  // Dedicated, already pressurised sample branch. The view compares two
  // independent triggers, not the endurance of a full fire installation.
  get spraying(){return this.o.heatedHead}
  get thermalTrip(){return !!(this.d.trip.main||this.d.trip.bath||this.d.trip.kitchen)}
  get timeFactor(){
    if(this.trial) return trialSpeed
    if(this.track==='waste')return 14
    if(this.track==='ramp')return 60
    if(this.step==='weight'&&!this.saved)return 60
    if(this.step==='plug'&&!this.saved)return 14
    if(this.step==='outage'||this.track==='standby'||this.track==='dewatering'||has(this.activeFocus,'pump','pumpMotor','transfer','genset','cells','emergencyBus','safeLight','sumpPower')&&!this.ridingNow){
      if(this.o.grid&&this.d.restart<9||!this.o.grid&&(this.d.blackout<8||this.o.emergencySet&&!this.e.feed.backup))return 1
      return 30
    }
    if(this.step==='power'||this.step==='storm') return 20
    return this.simRate
  }
  changeView(restore?:Viewpoint) {
    this.detached=false
    this.revision++
    this.restorePose=restore
    this.touch()
  }
  private get supplyPath(){
    return {vessel:!this.e.feed.pump,hotOnly:this.d.hot<=39,source:this.e.feed.source}
  }
  rebuild(remap=true){
    const key=[this.o.floor,this.o.router,this.o.phone,this.o.probe,this.o.zone,this.supplyPath.vessel,this.supplyPath.hotOnly,this.supplyPath.source].join('_')
    if(this.topology===key)return
    this.topology=key
    this.layout=layout(this.o.floor,this.o.router,this.o.phone,this.o.zone,this.o.probe)
    if(this.track){
      const changed=buildRide(this.track,this.layout,this.supplyPath)
      if(remap&&this.ride&&this.ride.name===this.track)this.progress=reviseTime(this.ride,changed,this.progress)
      this.ride=changed
      this.timeline=changed.seconds
    }
  }
  read(remap=true){
    this.e=electricity(this.o,this.d)
    this.w=water(this.o,this.d,this.e)
    this.net=network(this.o,this.e)
    this.rebuild(remap)
    this.riding=this.ride?travel(this.ride,this.progress):undefined
  }
  enter(id:StepId) {
    const linked=has(id,'plug','foundation') && has(this.step,'weight','foundation','plug') && id!==this.step
    const held=linked?{bathL:this.d.bathL,hot:this.d.hot,used:this.d.used,waste:this.d.waste}:undefined
    const furniture=(linked||id==='weight'&&this.step==='foundation')?this.o.furniture:0
    const floor=linked?this.o.floor:12
    if(this.trial)this.lastTrial={...this.trial,t:this.d.rain.duration}
    if(id==='home')this.lastTrial=undefined
    this.trial=undefined
    this.freeStorm=undefined
    this.step=id
    this.o=options()
    this.d=dynamics()
    this.time=0;this.elapsed=0;this.progress=0;this.paused=false;this.speed=1
    this.sample='living';this.samplePoint=undefined;this.measure='height';this.scaleTool='explode';this.ruler=[]
    this.saved=undefined;this.traceId='';this.traceOnly=false
    this.location='';this.panel='';this.picked=undefined;this.focus='';this.selected='';this.detail=''
    this.ride=undefined;this.riding=undefined;this.track=undefined;this.choosing=false
    this.xrayOverride=undefined;this.mask=masks[id]??0;this.cut=0;this.cutAxis='z';this.glass=false
    this.night=.12;this.explode=0;this.peel=0;this.corner=0;this.roof=0;this.rise=0
    this.bathInitial=TOTAL_BATH;this.liftBaseline=0;this.stormTour=-1;this.homeUnfold=id==='home'
    this.drive=1;this.shown=!this.isManual;this.notice='';this.simRate=1
    this.timeline=duration[id]??0;this.playing=this.timed && this.shown
    const {o,d}=this
    o.floor=floor;o.furniture=furniture
    if(held)Object.assign(d,held)
    switch(id){
      case 'home':this.corner=.52;break
      case 'lift':this.timeline=liftDuration(floor);break
      case 'measure':this.roof=0;break
      case 'water':this.mask=0;break
      case 'pressure':o.open.shower=true;break
      case 'trap':o.open.shower=true;this.simRate=4;break
      case 'socket':this.mask=0;break
      case 'power':this.night=.64;this.mask=0;break
      case 'packet':this.mask=0;break
      case 'wifi':o.phone='bedroom';this.mask=CH.data;break
      case 'bell':this.mask=0;this.location='site';this.focus='bell';break
      case 'air':o.on.ac=o.on.hob=true;this.timeline=10;this.playing=true;break
      case 'ceiling':this.mask=0;break
      case 'drive':this.drive=0;break
      case 'charge':o.evs=1;break
      case 'weight':o.open.tub=true;break
      case 'foundation':d.bathL=held?.bathL??TOTAL_BATH;break
      case 'plug':this.bathInitial=d.bathL=held?.bathL??TOTAL_BATH;this.mask=0;this.focus='tub';break
      case 'square':this.measure='floor';break
      case 'evening':
        o.on.lights=false;o.on.tv=false;o.on.router=true;this.night=.86;this.drive=0;break
      case 'outage':
        o.on.ac=true;o.on.heater=true;o.open.shower=true;o.evs=10;this.night=.99;break
      case 'storm':o.rain=28;this.night=.36;break
      case 'free':this.glass=true;o.open.shower=true;o.on.ac=true;o.evs=4;break
    }
    this.read()
    this.syncTimeline()
    this.changeView()
  }
  note(text:string) {this.notice=text;this.noticeUntil=this.time+3; this.touch()}
  togglePanel(panel:Panel) {
    if(this.placingPhone)this.detail=''
    if(this.panel===panel){this.panel='';this.choosing=false}
    else {this.panel=panel;if(panel!=='section')this.choosing=false}
    if(this.panel==='lab'&&(this.ridingNow||this.step==='drive'&&!this.saved))this.playing=false
    this.touch()
  }
  // Programmes and manual controls share identical switches and balances.
  perform() {
    if(this.saved)this.back()
    this.shown=true
    this.paused=false
    this.notice=''
    switch(this.step){
      case 'water':this.o.open.shower=true;this.o.on.heater=true;this.startRide('water');break
      case 'pressure':this.o.floor=24;this.o.zone=false;this.read();this.changeView();break
      case 'socket':this.playing=true;this.progress=0;this.mask=CH.power;break
      case 'power':
        this.d.heat.bath=0;this.d.trip.bath=0;this.d.hot=38
        this.o.on.hair=true;this.o.on.heater=true;this.o.on.lights=true;this.o.sockets=true
        this.mask=CH.power;this.sounds('click');break
      case 'packet':this.startRide('packet');break
      case 'wifi':this.o.router='study';this.o.wall='concrete';this.o.phone='bedroom';this.o.probe=undefined;this.read();break
      case 'bell':this.startRide('call');this.sounds('press');break
      case 'charge':this.o.evs=18;this.mask=CH.power;this.sounds('click');break
      case 'plug':
        this.o.open.tub=false;this.o.plug=false;this.startRide('waste')
        if(this.bathInitial>0)this.sounds('drain')
        break
      case 'outage':this.toggleGrid();break
      case 'storm':
        this.o.rain=145;this.o.drain=.66;this.o.porous=.4
        this.d.rain=stormStart();this.stormTour=0
        this.focus='storm';this.location='site';this.changeView();break
      default:this.seek(0);this.playing=true
    }
    this.read(); this.touch()
  }
  startRide(track:Track) {
    if(track==='waste')this.bathInitial=this.d.bathL
    if(track==='ramp')this.liftBaseline=this.d.rain.lifted
    this.xrayOverride=undefined;this.traceId='';this.picked=undefined;this.track=track;this.ride=buildRide(track,this.layout,this.supplyPath)
    this.shown=true;this.selected='';this.focus='';this.location='';this.panel=''
    this.progress=0;this.playing=true;this.paused=false
    this.mask=has(track,'water','hot','waste','sink','bath','washbasin','laundry','flush')?CH.water:loadFor(track)||has(track,'pumpFeed','homeCable','pathLight','charger','standby','dewatering')?CH.power:
      has(track,'packet','wired','call','answer','gate','broadcast')?CH.data:has(track,'exhaust','cooling','vent','fire','report')?CH.air:CH.rain
    this.timeline=this.ride.seconds
    this.read()
    this.changeView()
  }
  trace(track:Track){
    this.remember()
    this.traceOnly=true
    this.cut=0;this.rise=0;this.explode=0;this.peel=0;this.roof=0;this.corner=0;this.detail='';this.glass=true
    if(has(track,'water','hot'))this.o.open.shower=true
    if(track==='hot')this.o.on.heater=true
    if(track==='bath'){this.o.open.tub=true;this.o.plug=true}
    if(track==='sink')this.o.open.sink=true
    if(track==='washbasin')this.o.open.basin=true
    if(track==='laundry')this.o.on.washer=this.o.open.washer=true
    if(track==='flush'&&this.d.flush<=0)this.tap('toilet')
    if(track==='waste'){
      if(!this.d.bathL&&!this.d.used&&!this.d.waste&&!has(this.step,'plug','foundation','weight'))this.d.bathL=TOTAL_BATH
      this.o.plug=false;this.o.open.tub=false
      if(this.d.bathL>0)this.sounds('drain')
    }
    const device=loadFor(track)
    if(device)this.o.on[device]=true
    if(track==='wired'||track==='homeCable')this.o.on.tv=true
    if(track==='exhaust')this.o.on.hob=true
    if(track==='cooling')this.o.on.ac=true
    if(track==='report')this.o.alarmSignal=true
    if(track==='fire')this.o.heatedHead=true
    if(track==='call'||track==='answer')this.sounds('press')
    if(track==='pathLight')this.night=Math.max(.86,this.night)
    if(track==='charger')this.o.evs=Math.max(this.o.evs,1)
    if(has(track,'roof','garden','road','ramp') && this.step!=='storm'&&!this.o.rain)this.o.rain=65
    this.startRide(track)
  }
  remember(){
    this.saved??={night:this.night,cutAxis:this.cutAxis,xrayOverride:this.xrayOverride,sample:this.sample,samplePoint:this.samplePoint,ruler:[...this.ruler],
      shown:this.shown,timeline:this.timeline,detached:this.detached,rise:this.rise,corner:this.corner,roof:this.roof,
      peel:this.peel,explode:this.explode,cut:this.cut,measure:this.measure,focus:this.focus,place:this.location,selected:this.selected,mask:this.mask,glass:this.glass,
      panel:this.panel==='info'?'info':'',point:this.picked,pose:this.pose,ride:this.ride,progress:this.progress,
      playing:this.playing,paused:this.paused,detail:this.detail}
  }
  back() {
    const s=this.saved
    if(!s){this.enter(this.step);return}
    this.night=s.night;this.xrayOverride=s.xrayOverride;this.cutAxis=s.cutAxis;this.sample=s.sample;this.samplePoint=s.samplePoint;this.ruler=s.ruler
    this.homeUnfold=false;this.focus=s.focus;this.location=s.place;this.selected=s.selected;this.mask=s.mask;this.glass=s.glass
    this.panel=s.panel;this.picked=s.point;this.detail=s.detail
    // Conditions can change while looking at another system. A percentage on
    // the former route might land on a different pipe after a source change.
    this.track=s.ride?.name
    this.ride=s.ride?buildRide(s.ride.name,this.layout,this.supplyPath):undefined
    this.shown=s.shown;this.timeline=this.ride?.seconds??s.timeline;this.rise=s.rise;this.corner=s.corner;this.roof=s.roof
    this.peel=s.peel;this.explode=s.explode;this.cut=s.cut;this.measure=s.measure;this.choosing=false
    this.progress=s.ride&&this.ride?reviseTime(s.ride,this.ride,s.progress):s.progress
    this.playing=s.playing;this.paused=s.paused
    this.saved=undefined;this.traceOnly=false;this.traceId=''
    this.read();this.changeView(s.detached||!s.playing?s.pose:undefined);this.detached=s.detached
  }
  visit(place:Place,focus='',pick?:string,point?:P){
    this.remember()
    this.xrayOverride=undefined;this.traceId='';this.location=place;this.focus=focus||place
    this.selected=pick??'';this.picked=point;this.panel=pick?'info':''
    this.detail='';this.choosing=false;this.traceOnly=false;this.measure='height'
    this.cut=0;this.rise=0;this.corner=0;if(focus!=='peel'){this.explode=0;this.peel=0;this.roof=0}
    this.playing=false;this.track=undefined;this.riding=undefined;this.ride=undefined;this.timeline=0
    if(place==='flat'&&!pick){this.mask=0;this.glass=false}
    if(place==='core'&&!pick){this.mask=0;this.glass=false}
    if(place==='site' || place==='garage')this.rise=0
    if(place==='footing')this.mask=CH.structure
    if(place==='sample')this.measure='floor'
    const animation=detailDuration(focus)
    if(animation){
      this.progress=0;this.timeline=animation;this.playing=true;this.paused=false
    }
    this.changeView()
  }
  stroll() {
    if(this.activeFocus==='stroll'){
      this.location=this.activePlace==='site'?'garage':'site'
      this.panel='';this.selected='';this.picked=undefined
    }else this.visit('site','stroll')
    this.glass=false;this.mask=0;this.cut=0;this.xrayOverride=undefined
    this.changeView()
  }
  showSample(which:Sample,point?:P) {
    if(this.step!=='square')this.remember()
    this.sample=which;this.samplePoint=point;this.traceId='';this.detail='';this.picked=undefined;this.location='sample'
    this.selected='';this.choosing=false;this.focus='square';this.panel='';this.mask=0
    this.track=undefined;this.riding=undefined;this.ride=undefined;this.timeline=3.4;this.shown=true;this.progress=0;this.cut=0;this.glass=false;this.playing=true;this.paused=false
    this.changeView()
  }
  // A shared storm always starts in a clean catchment. Choosing another
  // surface or camera freezes both runs on exactly the displayed second.
  setTrial({t, soil, spot, hold = true}: Partial<GarageTrial & {t:number; hold:boolean}> = {}) {
    const old = this.trial
    if (!old) {
      // enter() allocates fresh options and reservoirs. Keep the free
      // experiment intact so the return button does not throw it away.
      const {o,d,focus,location,shown,paused,stormTour,time,elapsed,night,speed,mask,glass,cut,cutAxis,xrayOverride,detached,pose}=this
      const previous=this.step==='storm'&&!this.saved
        ? {o,d,focus,location,shown,paused,stormTour,time,elapsed,night,speed,mask,glass,cut,cutAxis,xrayOverride,detached,pose}
        : undefined
      this.enter('storm')
      this.freeStorm=previous
    }
    const saved = old ?? this.lastTrial
    const view = spot ?? saved?.spot ?? 'ramp'
    const second = trialSecond(t ?? (old ? this.d.rain.duration : this.lastTrial?.t ?? 480))
    this.trial = {soil:soil ?? saved?.soil ?? 0, spot:view}
    this.shown = true
    this.paused = hold || second === STORM_SECONDS
    this.elapsed = this.time = second / trialSpeed
    this.sampleTrial()
    if (old?.spot !== view || (spot && this.detached)) {
      this.location = view === 'sump' ? 'garage' : 'site'
      this.focus = view === 'site' ? 'storm' : view === 'sump' ? 'sumpWide' : 'ramp'
      this.changeView()
    } else this.touch()
  }
  leaveTrial() {
    if (!this.trial) return
    const previous=this.freeStorm
    this.enter('storm')
    if (!previous) return
    Object.assign(this,previous)
    this.restorePose=previous.detached?previous.pose:undefined
    this.read()
    this.touch()
  }
  private sampleTrial() {
    if (!this.trial) return
    const {soil} = this.trial
    const sample = gardenAt(soil, this.time * trialSpeed)
    this.o.porous = gardenSetting[soil]
    this.o.rain = sample.rate
    // Never give the mutable scene a reference into the shared timeline.
    this.d.rain = {...sample.rain}
  }
  playTrial() {
    if (!this.trial) return
    const t = this.d.rain.duration
    this.setTrial({t:t === STORM_SECONDS ? 0 : t, hold:!this.paused})
  }
  stormView(where:'sumpWide'|'site'|'sump'|'ramp'){
    this.stormTour=-1
    const site=where==='site'||where==='ramp'
    const place=site?'site':'garage',focus=where==='site'?'storm':where
    // A fixed viewpoint leaves the guided droplet, with a way back.
    if(this.ridingNow || this.step!=='storm')this.visit(place,focus)
    this.selected='';this.picked=undefined;this.panel='lab';this.xrayOverride=undefined
    this.location=place;this.focus=focus;this.mask=0;this.cut=0;this.glass=false
    this.changeView()
  }
  restartRain(pumps?:0|2){
    this.d.rain=stormStart()
    this.liftBaseline=0;this.paused=false
    if(this.step==='storm')this.shown=true
    if(pumps!==undefined){
      // Hold runoff below street capacity to isolate the ramp's own catchment.
      Object.assign(this.o,{rain:105,drain:1.2,porous:.9,pumps})
      this.stormView('sumpWide')
    }
    this.read();this.touch()
  }
  skipToRainEnd(){
    if(this.step!=='storm'||this.saved||!rainRate(this.o,this.d.rain))return
    advance(this.o,this.d,STORM_SECONDS-this.d.rain.duration)
    this.d.rain.duration=STORM_SECONDS // Suppress a possible last fractional tick.
    this.paused=true;this.shown=true;this.stormTour=-1
    this.read();this.touch()
  }
  skipToBatteryEnd(){
    if(this.o.grid||this.o.emergencySet||this.d.battery<=90)return
    advance(this.o,this.d,this.d.battery-90)
    this.read()
    this.paused=false
    this.touch()
  }
  toggleGrid(){
    this.o.grid=!this.o.grid
    this.d.blackout=0;this.d.restart=0;this.d.startup=0
    this.shown=true;this.paused=false
    this.sounds('breaker');this.read(); this.touch()
  }
  change<K extends keyof Options>(field:K,value:Options[K]){
    if(field==='floor'&&this.step==='evening')return
    if(field==='clog'&&this.track==='waste'&&this.o.clog!==value){
      this.bathInitial=this.d.bathL;this.progress=0
    }
    if(field==='phone')this.o.probe=undefined
    if(field==='emergencySet'&&!value)this.d.startup=0
    this.o[field]=value
    if(field==='reserve')this.d.reserve=this.o.reserve
    if(field==='floor'){
      if(this.step==='lift'&&!this.saved){
        this.timeline=liftDuration(this.o.floor)
        this.progress=0
      }
      this.rebuild();this.changeView()
    }
    if(field==='rain'&&this.o.rain>0&&!rainRate(this.o,this.d.rain))this.d.rain.duration=0
    if(field==='zone')this.rebuild()
    if(field==='valveClosed')this.sounds('click')
    if(has(this.step,'charge','storm','wifi','pressure','power')) this.shown=true
    this.read();this.touch()
  }
  appliance(k:Appliance){
    this.o.on[k]=!this.o.on[k]
    if(this.step==='power')this.shown=true
    this.sounds('click');this.read();this.touch()
  }
  tap(k:Tap){
    if(k==='toilet'){
      if(!flushToilet(this.d))return
      this.o.open.toilet=true;this.sounds('flush')
    }
    else {this.o.open[k]=!this.o.open[k];this.sounds('click')}
    if(k==='washer')this.o.on.washer=this.o.open.washer
    if(k==='tub'&&this.o.open.tub)this.o.plug=true
    this.read();this.touch()
  }
  // Reintegrate from the same initial condition when the user scrubs.
  // The full 12 s fill represents 12 minutes. The drain follows its square-root law.
  scrubBath(t:number) {
    const next=bathAfter(this.bathInitial,this.o.clog,t*this.timeline*14)
    this.d.waste=Math.max(0,this.d.waste+this.d.bathL-next)
    this.d.bathL=next
    this.o.open.tub=false;this.o.plug=false
  }
  setVolume(volume:number) {
    this.playing=false;this.o.plug=true;this.o.open.tub=false;this.d.bathL=volume
    if(this.track==='waste'||this.step==='plug'&&!this.saved) {
      this.bathInitial=volume;this.progress=0
    }else if(this.step==='weight'&&!this.saved){
      const empty=dynamics()
      const rate=water({...this.o,open:{...this.o.open,tub:true}},empty).flows.tub
      this.progress=rate?bound(volume/(this.timeline*rate)):0
      this.d.used=volume
    }
    this.read();this.touch()
  }
  seek(raw:number){
    if(this.isManual && !this.shown && !this.saved && automatic[this.step]) this.perform()
    const t=this.progress=bound(raw,0,this.journeyLimit())
    if(this.activeFocus==='socket'&&t<.91)this.detail=''
    this.playing=false;this.shown=true
    if(this.step==='weight'&&!this.saved){
      this.o.open.tub=true;this.o.plug=true
      this.d=dynamics()
      advance(this.o,this.d,t*this.timeline*60)
    }
    if(this.track==='waste')this.scrubBath(t)
    if(this.step==='evening'&&!this.saved){this.d=dynamics();this.advanceEvening(0,t)}
    this.syncTimeline();this.read();this.touch()
  }
  play(){
    if(this.isManual&&!this.shown&&!this.saved){this.perform();return}
    if(this.step==='weight'&&!this.saved)this.o.open.tub=true
    if(this.track==='waste')this.o.plug=false
    if(this.track==='flush'&&!this.playing&&(this.progress===0||this.progress>=.999)&&this.d.flush<=0)this.tap('toilet')
    if(this.detached)this.changeView()
    if(this.paused){this.paused=false;this.playing=true}
    else if(this.playing)this.playing=false
    else {if(this.progress>=.999)this.seek(0);this.playing=true
      if(this.step==='plug'&&!this.saved)this.o.plug=false
    }
    this.touch()
  }
  advanceEvening(start:number,end:number){
    let a=start
    for(const b of [.236,...stepsEvening.slice(6),end]){
      if(b<=a||b>end)continue
      this.eventAt(a)
      advance(this.o,this.d,(b-a)*this.timeline)
      a=b
    }
    this.eventAt(end)
  }
  eventAt(t:number){
    this.o.evs=t>=.236?1:0
    this.o.on.lights=t>=stepsEvening[6];this.o.on.ac=t>=stepsEvening[7]
    this.o.on.heater=t>=stepsEvening[8];this.o.open.shower=t>=stepsEvening[8]
    this.o.on.hob=t>=stepsEvening[9];this.o.on.tv=t>=stepsEvening[10]
  }
  syncTimeline(){
    const t=this.progress, u=smooth(t)
    if(this.traceOnly||this.location&&!this.wholeEvening)return
    switch(this.step){
      case 'floor':this.corner=u;break
      case 'peel':if(this.scaleTool==='explode')this.explode=u;else if(this.scaleTool==='peel')this.peel=t;else this.roof=t;break
      case 'measure':if(this.measure==='height')this.roof=t*.48;break
      case 'garden':this.rise=u;break
      case 'drive':this.drive=t;break
      case 'evening':this.drive=evening(t).drive;break
      case 'ceiling':this.mask=t>.72?CH.air:0;break
    }
  }
  advance(seconds:number){
    if(this.trial){
      if(this.paused||!Number.isFinite(seconds)||seconds<=0)return 0
      const dt=Math.min(seconds, STORM_SECONDS/trialSpeed-this.time)
      this.time+=dt;this.elapsed+=dt
      if(trialSecond(this.time*trialSpeed)!==this.d.rain.duration)this.sampleTrial()
      if(this.d.rain.duration===STORM_SECONDS){this.paused=true;this.touch()}
      return dt
    }
    const dt=this.paused?0:Math.min(.12,seconds)*this.speed
    this.time+=dt
    this.elapsed+=dt
    if(this.step==='home'&&this.homeUnfold&&!this.saved&&!this.location){
      this.corner=.52+.41*smooth(this.time,.24,3.25)
      if(this.time>3.25)this.homeUnfold=false
    }
    if(this.stormTour>=0&&!this.saved){
      if(this.detached)this.stormTour=-1
      else {
        const before=this.stormTour
        this.stormTour+=dt
        if(before<3.8&&this.stormTour>=3.8){this.focus='ramp';this.location='site';this.changeView()}
        if(this.stormTour>=8.8){this.focus='sumpWide';this.location='garage';this.stormTour=-1;this.changeView()}
      }
    }
    if(this.notice && this.time>this.noticeUntil)this.notice=''
    const old=this.progress
    const running=this.playing && this.timeline>0
    if(running && dt>0){
      const stop=this.journeyLimit()
      this.progress=bound(this.progress+dt/this.timeline)
      if(this.step==='evening' && !this.saved){
        if(old<.747&&this.progress>=.747)this.sounds('click')
      }
      if(this.ride) {
        if(this.progress>=stop) {this.progress=Math.max(old,stop);this.playing=this.waitingForPump}
      }
      if(this.progress>=1)this.playing=false
      this.syncTimeline()
    }
    const was=this.thermalTrip
    const coupled=!this.saved&&has(this.step,'weight','plug','evening')||this.track==='waste'
    const stepTime=coupled?running?Math.max(0,this.progress-old)*this.timeline:0:dt
    if(stepTime&&this.step==='evening'&&!this.saved)this.advanceEvening(old,this.progress)
    else if(stepTime>0)advance(this.o,this.d,stepTime*this.timeFactor)
    this.read()
    if(!was && this.thermalTrip)this.sounds('breaker')
    if(this.track==='call' && old<.93 && this.progress>=.93 && this.net.intercom)this.sounds('chime')
    if(this.step==='lift' && old<.846 && this.progress>=.846)this.sounds('arrive')
    if(this.step==='evening'&&!this.saved&&old<.6248&&this.progress>=.6248)this.sounds('arrive')
    return dt
  }
  get waitingForPump(){
    const s=this.d.rain
    return this.track==='ramp' && this.o.pumps>0 && this.e.feed.drainPower && this.o.drain>0 &&
      (rainRate(this.o,s)>0||s.pumpOn||s.sump>=SUMP_L*.53) && s.lifted<=this.liftBaseline
  }
  journeyLimit(){
    if(!this.ride)return 1
    const {name,legs}=this.ride
    let blocked=''
    if(name==='packet'&&!this.net.connected)blocked=!this.net.wifi?'phone':!this.net.ont?'router':'media'
    if(name==='wired'){
      if(!this.e.powered.tv)blocked='tv'
      else if(!this.e.switchPowered)blocked='switch'
      else if(!this.net.router||!this.net.ont)blocked='router'
      else if(!this.net.fiber)blocked='media'
    }
    if(name==='answer'&&!this.net.intercom)blocked='intercom'
    if(name==='call'&&!this.net.intercom)blocked=this.net.lan?'entryBus':'bell'
    if(has(name,'gate','broadcast')&&!this.net.lan)blocked=name==='gate'?'camera':'security'
    if(has(name,'water','hot')&&(this.o.clog>=1||this.d.seal<.999))blocked='drain'
    if(name==='waste') {
      if(this.bathInitial<=0)blocked='tub'
      else if(this.o.clog>=1)blocked='plug'
    }
    if(name==='flush'&&this.progress===0&&this.d.flush<=0)blocked='toilet'
    if(has(name,'water','sink','hot','bath','laundry','washbasin') && this.w.pressure<=0)blocked=this.o.valveClosed?'valve':this.w.boosted?this.e.feed.pump?'pump':'vessel':'waterBase'
    else if(has(name,'water','hot')&&this.w.flows.shower<=0)blocked='mixer'
    else if((name==='sink'&&this.w.flows.sink<=0)||(name==='washbasin'&&this.w.flows.basin<=0)||
      (name==='laundry'&&this.w.flows.washer<=0))blocked='coldTee'
    else if(name==='bath'&&this.w.flows.tub<=0)blocked='mixer'
    if(has(name,'roof','road','garden','ramp')){
      if(!rainRate(this.o,this.d.rain)&&!this.progress)blocked=legs[0].node
      else if(!this.o.drain)blocked=name==='ramp'?'trench':'stormMain'
      else if(name==='ramp' && (!this.e.feed.drainPower || this.o.pumps===0 || this.d.rain.lifted<=this.liftBaseline))blocked='sump'
    }
    if(name==='report'&&!this.alarmOn)blocked='alarm'
    if(name==='fire'&&!this.spraying)blocked='fire'
    if(name==='exhaust'&&!this.e.powered.hob)blocked='hob'
    if(name==='cooling'&&!this.e.powered.ac)blocked='ac'
    if(name==='vent'&&!this.e.feed.fan)blocked='fan'
    const device=name==='homeCable'?'tv':loadFor(name)
    if(device){
      const state=this.e.state[device]
      if(state==='grid')blocked=name==='homeCable'?'panel':'grid'
      else if(state==='main'||state==='branch'||state==='sockets')blocked='main'
      else if(state!=='running')blocked=legs[legs.length-1].node
    }
    if(name==='pathLight'&&!this.parkLights)blocked=this.e.feed.grid?'panel':'grid'
    if(name==='pumpFeed'&&!this.e.feed.pump)blocked=this.e.feed.grid?'panel':'grid'
    if(name==='standby'&&!this.e.feed.emergency)blocked='cells'
    if(name==='dewatering'&&!this.e.feed.drainPower)blocked='transfer'
    if(name==='charger'&&(!this.e.feed.charge||!this.o.evs))blocked=this.e.feed.grid?'panel':'grid'
    return blocked?legs.find(l=>l.node===blocked)?.start??0:1
  }
  frame(dt:number,camera:P,target:P,distance:number,mobile:boolean):Frame{
    const {o,d,e,w,step,progress:t}=this, s=d.rain
    const place=this.activePlace,focus=this.activeFocus, y=floorY(o.floor)
    const event=step==='evening'&&!this.saved?evening(t):undefined
    const lift=event?.lift??(step==='lift'?liftMotion(o.floor,t):{liftY:y,doors:0,rider:0})
    const mask=step==='peel'&&this.peel>.28&&this.peel<.99?this.mask|CH.water|CH.power|CH.data:this.mask
    const night=this.night,rain=rainRate(o,s)
    const trial=this.trial&&gardenAt(this.trial.soil,s.duration)
    return {
      time:this.time,dt,step,place,focus,selected:this.selected,floor:o.floor,y,mask,ghost:this.xray,night,
      area:focus==='measure'&&this.measure==='area'?areaMode(this.detail):undefined,
      cut:this.cut,explode:this.explode,corner:this.corner,peel:this.peel,roof:this.roof,rise:this.rise,
      ...lift,homeDoor:event?.homeDoor??(focus==='hall'?1:0),drive:this.drive,camera,target,distance,mobile,paused:this.paused,
      grid:e.feed.grid,emergency:e.feed.emergency,battery:d.battery/BATTERY_SECONDS,backup:e.feed.backup,pump:e.feed.pump,fan:e.feed.fan,powered:e.powered,
      evs:e.feed.charge?o.evs:0,rain,wet:bound(rain/90+streetDepth(s)/50),street:streetDepth(s)/1000,sump:s.sump/SUMP_L,
      crestLps:trial?.overLps,rampLps:trial?.rampLps,pumpLps:trial?.pumpLps,
      pumping:trial?trial.pumpLps>0:s.pumpOn&&o.pumps>0&&e.feed.drainPower,drainPower:e.feed.drainPower,flood:bayDepth(s)/1000,
      pressure:w.pressure,flows:w.flows,flushL:d.flush,bathL:d.bathL,drainLps:w.bathDrain,clog:o.clog,seal:d.seal,
      phone:o.probe?'custom':o.phone,phoneAt:o.probe,router:o.router,network:this.net.connected,wifi:this.net.wifi?this.net.rf.dbm:-110,
      tvVideo:this.net.wired&&e.powered.tv&&(this.track!=='wired'||t>.95),ontPowered:e.ontPowered,
      gateSignal:this.track==='gate'&&this.net.lan?smooth(t,.934,.999):0,
      entryReply:this.entryReply,bell:(this.track==='call'&&t>=.92||this.track==='answer'&&t<.105)&&this.net.intercom,
      video:this.track==='packet'?this.net.connected&&t>.94:this.net.wired&&e.powered.tv&&(this.track!=='wired'||t>.95),
      load:waterWeight(d.bathL,o.furniture),furniture:o.furniture,force:step==='weight'?smooth(t,.09,.99):1,person:event?t:0,progress:t,
    }
  }
}
