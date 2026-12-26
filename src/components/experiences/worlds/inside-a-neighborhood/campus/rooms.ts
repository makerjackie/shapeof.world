import { bake,box,group,pipe,rod,shade,type Ink } from '../kit'
import { B1, emergencyUnit, hub, type Frame } from '../plan'
import {chalk, glow, honey, ink, sea, steel, surface, type Holder} from './drawing'

const blue=0x428ca1, red=0xb14c39, zinc=0x99a6a9, copper=0xa85c37, white=0xbec8c7

function plantBase(g:Holder,w:number,d:number) {
  box(g,[0,.095,0],[w,.19,d],0x99a6a7,.03)
  box(g,[0,.221,0],[w-.12,.075,d-.12],ink)
  shade(g,[0,.027,0],w+2.7,d+2.3,.41)
}

function tank(g:Holder,x:number,z:number,w:number,d:number,fire:boolean) {
  const name=fire?'fire':'supplyTank'
  const shell=group(g,[x,0,z],name)
  plantBase(shell,w+.3,d+.3)
  box(shell,[0,1.443,0],[w,2.37,d],zinc,.094)
  const n=Math.ceil(w),m=Math.ceil(d)
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    box(shell,[-w/2+(i+.5)*w/n,2.64,-d/2+(j+.5)*d/m],[w/n-.023,.056,d/m-.023],white)
  }
  for(const side of [-1,1]){
    for(let i=0;i<n;i++)for(let j=0;j<3;j++){
      box(shell,[-w/2+(i+.5)*w/n,.67+j*.78,d*.5*side],[w/n-.035,.751,.076],white)
    }
    for(let i=0;i<m;i++)for(let j=0;j<3;j++){
      box(shell,[w*.5*side,.67+j*.78,-d/2+(i+.5)*d/m],[.076,.751,d/m-.033],white)
    }
  }
  rod(shell,[.39,2.645,0],[.39,2.73,0],.348,ink)
  rod(shell,[.39,2.694,0],[.39,2.75,0],.304,steel)
  for(let i=0;i<8;i++)rod(shell,[-w*.246-.2,.288+i*.28,d*.5+.135],[-w*.246+.2,.288+i*.28,d*.5+.135],.027,ink,undefined,6)
  for(const dx of [-.2,.2])rod(shell,[-w*.246+dx,.164,d*.5+.135],[-w*.246+dx,2.82,d*.5+.135],.028,steel)
}

function pumpRack(g:Holder,x:number,z:number,fire:boolean,light:Ink) {
  const name=fire?'fire':'pump',color=fire?red:blue
  const rack=group(g,[x,0,z],name)
  plantBase(rack,3.88,1.67)
  for(const side of [-1,1]){
    rod(rack,[-1.813,.704,side*.61],[1.813,.704,side*.61],.101,color)
    rod(rack,[-1.81,.704,side*.61],[-1.834,.704,side*.61],.119,steel)
    for(const dx of [-1.444,1.444]){
      box(rack,[dx,.462,side*.61],[.076,.445,.168],ink)
      rod(rack,[dx-.023,.704,side*.61],[dx+.023,.704,side*.61],.132,zinc)
    }
  }
  for(const dx of [-1.08,0,1.08]){
    const p=group(rack,[dx,0,0])
    rod(p,[0,.26,0],[0,.98,0],.238,color)
    rod(p,[0,.97,0],[0,1.412,0],.211,ink)
    rod(p,[0,1.423,0],[0,1.91,0],.238,color)
    if(!fire&&dx===0){
      box(p,[.236,1.631,.062],[.177,.277,.209],ink,.013,'pumpMotor')
      rod(p,[.254,1.767,.059],[.254,1.833,.059],.034,zinc,'pumpMotor')
      rod(p,[.254,1.83,.059],[.254,2.916,.059],.022,ink,'pumpMotor')
    }
    rod(p,[0,1.914,0],[0,1.97,0],.217,steel)
    for(let n=0;n<10;n++) {
      const a=n*Math.PI*.2
      box(p,[Math.sin(a)*.24,1.68,Math.cos(a)*.24],[.041,.403,.051],color).rotation.y=a
    }
    for(const height of [.429,.841,.952,1.404,1.83]){
      rod(p,[0,height,0],[0,height+.051,0],.268,steel)
    }
    rod(p,[0,.704,-.61],[0,.704,.61],.083,color)
    for(const s of [-1,1]){
      rod(p,[0,.704,.38*s],[0,.704,.42*s],.148,steel)
      rod(p,[0,.732,.39*s],[0,.958,.39*s],.021,zinc)
      rod(p,[-.121,.96,.39*s],[.121,.96,.39*s],.024,honey)
    }
    box(p,[.24,1.602,0],[.148,.297,.228],ink,.015)
    box(p,[.274,1.659,.121],[.056,.037,.019],light)
  }
  if(fire){
    pipe(rack,[[1.786,.704,.61],[1.986,.704,.61],[1.986,1.002,0],[.9,1.002,0],[.9,3.43,0]],.08,color,name,.12)
    pipe(rack,[[-1.787,.704,-.61],[-2.624,.704,-.61],[-2.624,.704,-3.2]],.117,color,name,.142)
    pipe(rack,[[0,.903,0],[0,3.17,0],[-4.4,3.17,0]],.074,color,name,.136)
  }else{
    pipe(rack,[[1.763,.704,-.61],[2.426,.704,-.61],[2.426,.704,.8],[3.04,.704,.8]],.106,color,name,.167)
    pipe(rack,[[1.786,.704,.61],[1.986,.704,.61],[1.986,3.43,.61],[1.986,3.43,0],[3.3,3.43,0]],.058,color,'pumpHeader',.105)
    pipe(rack,[[0,3.55,-1],[3.89,3.55,-1],[3.89,3.55,-.36],[3.89,2.616,-.36]],.083,color,'supplyTank',.095)
  }
}

function waterPlant(g:Holder,pump:Ink,alarm:Ink) {
  pumpRack(g,-13.4,-16,false,pump)
  pumpRack(g,-13,-24.8,true,alarm)
  tank(g,-9.05,-15.26,2.64,2.65,false)
  tank(g,-12.2,-30.56,6.94,3.71,true)
  const pressure=group(g,[-16.45,0,-15.63],'vessel')
  plantBase(pressure,1.32,1.32)
  rod(pressure,[0,.26,0],[0,2.41,0],.586,0x398599)
  for(const h of [.26,.41,2.32])rod(pressure,[0,h,0],[0,h+.081,0],.616,zinc)
  rod(pressure,[0,1.84,.55],[0,1.84,.725],.153,ink)
  rod(pressure,[0,1.84,.714],[0,1.84,.74],.126,chalk)
  box(pressure,[0,1.871,.744],[.022,.117,.018],red).rotation.z=-.52
  pipe(pressure,[[0,.74,0],[0,.74,.74],[1.48,.74,.74],[1.48,.704,.24]],.053,blue,'vessel',.122)
}

function transformer(g:Holder,grid:Ink) {
  const core=group(g,[-25,0,-22],'transformer')
  plantBase(core,3.12,1.91)
  for(const h of [.342,1.932]){
    box(core,[0,h,0],[2.773,.229,.736],ink,.017)
    box(core,[0,h,.36],[2.68,.154,.066],zinc)
  }
  for(const x of [-.891,0,.891]){
    rod(core,[x,.46,0],[x,1.821,0],.366,copper)
    for(let n=0;n<12;n++)rod(core,[x,.504+n*.112,0],[x,.544+n*.112,0],.389,0xc6783c,undefined,10)
    rod(core,[x,2.043,0],[x,2.315,0],.093,white)
    for(let j=0;j<3;j++)rod(core,[x,2.098+j*.066,0],[x,2.13+j*.066,0],.163,zinc)
    pipe(core,[[x,2.306,0],[x,2.6,0],[x,2.6,-.722],[x,3.144,-.722]],.042,ink,'transformer',.084)
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*.802-20
    const p=group(g,[x,0,-22],'panel')
    box(p,[0,1.17,0],[.788,2.34,.922],0x596f79,.019)
    box(p,[0,1.21,.47],[.719,2.155,.064],white)
    box(p,[0,1.732,.508],[.51,.304,.041],ink)
    box(p,[0,1.751,.533],[.366,.181,.023],0x3a6875)
    for(const dx of [-.166,0,.166])box(p,[dx,1.369,.521],[.077,.064,.029],dx>0?honey:grid)
    box(p,[.19,.911,.55],[.054,.257,.084],ink)
    for(let j=0;j<6;j++)box(p,[0,.289+j*.06,.51],[.513,.027,.025],steel)
  }
  box(g,[-22.2,3.021,-22.756],[6.675,.212,.616],steel,0,'panel')
  for(const x of [-23,-21])box(g,[x,3.483,-22.756],[.034,.835,.376],ink,0,'panel')
  const rs=group(g,[-30.2,0,-22.37],'panel')
  for(const x of [-1.05,0,1.05]){
    box(rs,[x,1.256,0],[1.022,2.512,1.522],0x617783,.034)
    box(rs,[x,1.652,.771],[.89,1.545,.042],white)
    box(rs,[x,1.879,.797],[.728,.386,.032],ink)
    box(rs,[x,1.863,.822],[.407,.125,.026],grid)
  }
  pipe(rs,[[0,2.5,0],[0,3.03,0],[5.2,3.03,0]],.111,steel,'panel',.12)
}

function generator(g:Holder,running:Ink) {
  const frame=group(g,[hub.genset[0],0,hub.genset[2]],'genset')
  plantBase(frame,4.58,1.916)
  box(frame,[-1.65,1.114,0],[.819,1.78,1.5],0x415861,.041)
  for(let j=0;j<14;j++)box(frame,[-2.069,.461+j*.106,0],[.029,.054,1.39],ink)
  box(frame,[-.205,.923,0],[1.786,1.206,1.263],0x267b65,.034)
  rod(frame,[.586,.833,0],[2.002,.833,0],.534,0x2f7a68)
  for(const x of [1.036,1.966])rod(frame,[x,.833,0],[x+.089,.833,0],.553,zinc)
  for(let j=0;j<6;j++){
    box(frame,[-1.02+j*.303,1.576,0],[.252,.29,.967],0x245b5d,.026)
    pipe(frame,[[-1.02+j*.303,1.447,.478],[-1.02+j*.303,1.34,.701],[-1.02+j*.303,.842,.701]],.042,zinc,'genset',.086)
  }
  rod(frame,[-1.21,2.377,0],[.871,2.377,0],.213,zinc)
  pipe(frame,[[.783,1.41,0],[.783,2.377,0],[.783,2.377,-2],[.783,3.611,-2]],.102,steel,'genset',.163)
  box(frame,[1.709,1.639,.331],[.619,.61,.547],white,.019)
  box(frame,[1.71,1.743,.614],[.389,.174,.02],running)
  // Visible transverse cooling fins, muffler bands and a flexible conduit.
  box(frame,[-1.655,1.13,.752],[.674,1.42,.026],ink)
  for(let n=0;n<13;n++)box(frame,[-1.655,.506+n*.102,.775],[.594,.041,.034],steel)
  for(let n=0;n<8;n++){
    const a=Math.PI*.25*n
    box(frame,[1.532,.833+.54*Math.sin(a),.54*Math.cos(a)],[.705,.033,.034],0x195350)
  }
  for(const x of [-.94,.47]){
    rod(frame,[x,2.377,0],[x+.097,2.377,0],.229,steel)
    rod(frame,[x,1.721,0],[x,2.264,0],.024,steel)
  }
  for(const x of [-.85,-.28,.29]){
    rod(frame,[x,.603,.628],[x,.603,.765],.061,steel)
    rod(frame,[x,.582,.743],[x,.295,.743],.076,white)
  }
  pipe(frame,[[-1.647,1.967,.31],[-1.647,2.085,.31],[-.712,2.085,.31],[-.712,1.703,.31]],.063,ink,'genset',.101)
  pipe(frame,[[-1.245,.435,.447],[-1.148,.435,.684],[-1.148,.705,.794],[.385,.705,.794],[.385,1.243,.701]],.038,steel,'genset',.086)
  for(let i=0;i<4;i++)rod(frame,[1.543+i*.106,1.53,.604],[1.543+i*.106,1.53,.64],.035,i===3?running:ink)
  for(const x of [-1.95,1.96])box(frame,[x,.345,.804],[.077,.174,.123],honey)
}
// The three adjacent enclosures share an equipment plinth. The visible
// cell fronts and the block indicator distinguish stored energy from a
// running engine, even while the load has uninterrupted power.
function emergencySupply(g:Holder,normal:Ink,engine:Ink) {
  const bus=glow(0x9bf5cc,1.2),cells=glow(0xffbd5a,.5)
  const bars=Array.from({length:6},()=>glow(0x78dfbd,.9))
  const [x,,z]=hub.emergencyBus
  const pad=group(g,[x,0,z],'emergencyBus')
  plantBase(pad,3.051,1.046)
  box(pad,[0,2.415,-.24],[3.025,.108,.264],steel)
  for(const key of ['transfer','emergencyBus','cells']){
    const unit=group(g,[hub[key][0],0,hub[key][2]],key)
    box(unit,[0,1.304,0],[.985,2.08,.91],0x4a636a,.023)
    box(unit,[0,1.315,.45],[.921,1.965,.053],0xbad0cd,.014)
    box(unit,[0,2.145,.484],[.89,.126,.026],key==='cells'?0xcc9640:sea)
    box(unit,[-.377,1.528,.51],[.037,.235,.052],ink)
    for(let i=0;i<6;i++)box(unit,[0,.437+i*.037,.483],[.69,.016,.026],0x60787e)
    if(key==='cells'){
      box(unit,[0,1.249,.486],[.732,1.104,.024],ink)
      for(let i=0;i<4;i++){
        const h=.848+i*.265
        box(unit,[0,h,.505],[.68,.214,.061],0x63777c,.012)
        for(const dx of [-.234,.234])box(unit,[dx,h,.54],[.138,.022,.029],steel)
        box(unit,[0,h,.54],[.051,.031,.014],cells)
      }
      for(let i=0;i<6;i++)box(unit,[(i-2.5)*.101,1.925,.495],[.08,.08,.029],bars[i])
    }else{
      box(unit,[0,1.744,.49],[.627,.373,.047],0x385157,.016)
      box(unit,[0,1.78,.519],[.519,.158,.021],ink)
      if(key==='transfer'){
        for(const dx of [-.15,.15]){
          box(unit,[dx,1.781,.535],[.195,.089,.022],dx<0?normal:engine)
          box(unit,[dx,1.25,.488],[.213,.253,.035],steel)
          box(unit,[dx,1.25,.519],[.086,.177,.067],ink,.014)
        }
      }else{
        for(let i=0;i<5;i++)box(unit,[(i-2)*.09,1.78,.537],[.06,.085,.019],bus)
        for(let i=0;i<4;i++){
          box(unit,[.007,1.361-i*.162,.487],[.567,.143,.045],0xc6d2ce,.006)
          box(unit,[.032,1.383-i*.162,.512],[.245,.019,.012],steel)
        }
      }
    }
  }
  return (v:Frame)=>{
    bus.emissiveIntensity=v.emergency?1.43:0
    cells.emissiveIntensity=v.emergency&&!v.grid&&!v.backup?1.4:0
    for(const [i,bar] of bars.entries())bar.emissiveIntensity=v.battery>i/6?1.21:0
  }
}

function network(g:Holder,receive:Ink){
  const frame=group(g,[-8.71,0,-20],'optical')
  for(const x of [-.36,.36]){
    box(frame,[x,1.061,0],[.699,2.122,.911],ink,.018)
    for(let j=0;j<12;j++){
      const h=.207+j*.153
      box(frame,[x,h,.46],[.615,.118,.036],0x385361)
      box(frame,[x+.118,h,.483],[.211,.027,.023],receive)
      box(frame,[x-.198,h,.489],[.113,.039,.026],steel)
    }
    pipe(frame,[[x,2.12,0],[x,2.913,0],[-.986,2.913,0]],.055,0x8d7396,'optical',.139)
  }
}

/** Cut the front of each room down on an aerial view; inside, the partitions continue to the slab. */
export function equipment(parent:Holder) {
  const deck=group(parent),high=group(parent)
  const active=glow(0x75e4a7,1.3), pump=glow(0x83eff9,.71), fire=glow(0xff7049,.6)
  const gen=glow(0xffc156,.64), receive=glow(0x9fefff,1.1)
  deck.position.y=high.position.y=B1
  const border=(x:number,z:number,w:number,d:number)=>{
    box(deck,[x,.462,z],[w,.924,d],0xc5c8bd,0,'garage')
    box(deck,[x,.94,z],[w+.012,.036,d+.012],sea,0,'garage')
    box(high,[x,2.407,z],[w,2.935,d],0xc5c8bd,0,'garage')
  }
  const edge=(x0:number,x1:number,z:number)=>border((x0+x1)*.5,z,x1-x0,.19)
  const side=(x:number,z0:number,z1:number)=>border(x,(z0+z1)*.5,.19,z1-z0)
  edge(-33.75,-6.48,-34)
  edge(-33.75,-29.62,-11.86)
  edge(-27.82,-15.88,-11.86)
  edge(-14.07,-6.48,-11.86)
  edge(-33.75,-27.8,-18.34)
  edge(-26.09,-18.13,-18.34)
  edge(-17.83,-13.65,-18.34)
  edge(-11.91,-6.48,-18.34)
  edge(-33.75,-22.81,-25.54);edge(-20.88,-18.04,-25.54)
  side(-33.75,-34,-11.86);side(-6.48,-34,-22.44);side(-6.48,-20.85,-11.86)
  side(-17.78,-34,-22.4);side(-17.78,-20.7,-11.86)
  side(-11.09,-22.51,-18.34);edge(-11.09,-6.48,-22.51)
  for(const [x,z,w,d,col] of [[-25.7,-21.97,15.52,6.89,0x61717c],[-12.09,-15.1,10.96,6.22,0x628d98],[-12.1,-28.08,10.85,10.54,0x8e6760],[-25.97,-29.70,15.4,7.96,0x8d8271]]){
    surface(deck,[x,.014,z],w,d,col,'garage')
    for(const s of [-1,1]) surface(deck,[x,.02,z+s*(d*.5-.243)],w-.37,.073,honey)
  }
  for(const [x,z,w] of [[-28.72,-11.86,1.81],[-14.97,-11.86,1.85],[-26.946,-18.34,1.73],[-12.77,-18.34,1.78],[-21.82,-25.54,1.95]]){
    box(high,[x,2.964,z],[w,1.79,.176],0xc5c8bd,0,'garage')
    for(const side of [-1,1]){
      box(high,[x+side*w*.25,1.075,z],[w*.5-.018,2.135,.119],0x536c71,0,'garage')
      box(high,[x+side*w*.25,1.648,z+.06],[w*.362,.411,.023],ink,0,'garage')
      box(high,[x+side*.102,.985,z+.112],[.053,.316,.061],chalk)
    }
    box(high,[x,2.34,z+.108],[.654,.121,.021],active)
  }
  waterPlant(deck,pump,fire)
  transformer(deck,active)
  generator(deck,gen)
  const standby=emergencySupply(deck,active,gen)
  network(deck,receive)
  bake(deck);bake(high)
  return (v:Frame)=>{
    high.visible=v.camera[1]<-1.42&&(!emergencyUnit(v.focus)||v.focus==='safeLight'||v.focus==='sumpPower')
    active.emissiveIntensity=v.grid?1.05:0
    receive.emissiveIntensity=(v.grid||v.backup)&&v.network?1.24+.41*Math.sin(v.time*10):.03
    pump.emissiveIntensity=v.pump?1.4:0
    gen.emissiveIntensity=v.backup?1.68:0
    standby(v)
    fire.emissiveIntensity=v.grid||v.emergency?.66:0
  }
}
