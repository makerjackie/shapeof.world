import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, type Ink } from '../kit'
import { B1,hub,type Frame,type P } from '../plan'
import { arrow, chalk, glow, honey, ink, limit, plate, sea, steel, stencil, surface, type Holder } from './drawing'
import { carPose, ramps, rampY, run } from './drive'
import { crestSheet, poolMask } from './crest-sheet'

type Ramp = (typeof ramps)[number]
const road=0x666f73, sand=0xd8ccb7
function slab(g:Holder,r:Ramp,start:number,end:number,offset:number,width:number,lo:number,height:number,color:Ink,name='ramp'){
  const rise=rampY(end)-rampY(start)
  const slope=Math.atan2(rise,end-start)
  const p:P=[r.x+offset,(rampY(start)+rampY(end))*.5+lo+height/2,r.z+r.sign*(start+end)*.5]
  const m=box(g,p,[width,height,Math.hypot(end-start,rise)],color,0,name)
  m.rotation.x=-slope*r.sign
  return m
}

function grate(g:Holder,r:Ramp,s:number) {
  const w=6.98
  slab(g,r,s-.215,s+.215,0,w,.012,.019,ink,'sump')
  for(let j=0;j<=75;j++) slab(g,r,s-.18,s+.18,-w/2+.07+j*.091,.033,.032,.009,steel,'sump')
  for(const edge of [-1,1])slab(g,r,s+.2*edge-.018,s+.2*edge+.018,0,w,.032,.012,steel,'sump')
}

function retaining(g:Holder,r:Ramp,led:Ink){
  const sw=r.sign
  const walls=group(g,undefined,'ramp')
  const span=[0,1,2,3,4,9.9,16.15,22.4,28.65,32.2,35,36,37,38,39]
  for(let k=1;k<span.length;k++){
    const a=span[k-1],b=span[k]
    slab(walls,r,a,b,0,7.48,-.23,.23,road)
    for(const s of [-1,1]){
      slab(walls,r,a,b,s*3.604,.249,0,.165,0x9b9c92)
      slab(walls,r,a,b,s*3.46,.10,.005,.012,honey)
      slab(walls,r,a,b,s*.082,.077,.005,.01,0xf0c485)
      slab(walls,r,a,b,s*3.52,.099,.15,.048,(k%2===0)?ink:honey)
      if(a<32.2) {
        const x=r.x+s*3.815, d=b-a, z=r.z+sw*(a+b)*.5
        box(walls,[x,(B1+.44)*.5,z],[.265,.44-B1,d],sand)
        box(walls,[x,.436,z],[.317,.092,d],ink)
        box(walls,[x-s*.142,-.14,z],[.018,.85,d],0x9aa8a7)
        slab(walls,r,a,b,s*3.66,.054,.21,.595,sea)
        slab(walls,r,a,b,s*3.643,.045,.82,.092,honey)
      }
    }
  }
  for(let j=0;j<90;j++){
    const a=.74+j*.42
    slab(walls,r,a,a+.041,0,6.76,.002,.009,0x52606a)
  }
  for(let j=0;j<6;j++) {
    const a=2.3+j*5.55,h=rampY(a)
    for(const s of [-1,1]){
      const x=r.x+3.576*s,z=r.z+sw*a
      box(walls,[x,h+1.3,z],[.12,.525,.281],ink)
      box(walls,[x-.06*s,h+1.3,z],[.025,.401,.197],led,0,'light')
      const arrowAt=group(walls,[x+.056*s,h+1.42,z+1.32])
      arrowAt.rotation.y=-s*Math.PI/2
      for(let k=0;k<2;k++){
        const p=plate(arrowAt,[[-.14,.32],[.098,0],[-.14,-.32],[.032,-.32],[.296,0],[.032,.32]],honey)
        p.scale.x=sw*s
        p.position.x=k*.45*sw*s
      }
    }
  }
  for(const s of [-1,1]){
    for(const d of [5,16.7,28.8]){
      const k=arrow(walls,[r.x+1.74*s,rampY(d)+.025,r.z+sw*d],s===1?0:Math.PI,2.48,chalk,'ramp')
      k.rotation.order='ZXY'
      k.rotation.x=sw*Math.atan(.14857)
    }
  }
  grate(walls,r,.22)
  grate(walls,r,37.57)
  // A head beam and a strong, readable entrance stripe.
  box(walls,[r.x,-1.438,r.z+sw*32.27],[7.54,.283,.53],ink)
  for(let i=0;i<22;i+=2)box(walls,[r.x-3.46+i*.33,-1.44,r.z+sw*31.99],[.217,.317,.033],honey).rotation.z=-.38
  const sign=group(walls,[r.x,-1.005,r.z+sw*32.01])
  sign.rotation.y=sw===1?Math.PI:0
  box(sign,[0,0,0],[7.44,.63,.106],sea)
  stencil(sign,'B1',[0,0,.058],.405,chalk)
  for(const p of [-1,1]) {
    const m=plate(sign,[[-.20,.10],[0,-.12],[.2,.10],[.114,.10],[0,.002],[-.114,.10]],p===1?chalk:honey)
    m.position.set(p*1.76,0,.064)
    if(p<0)m.rotation.z=Math.PI
  }
}

function entrance(parent:Holder) {
  const gates=group(parent,undefined,'gate')
  const led=glow(0xffefd2,.7), glass=mat(0x284854,.28,.52)
  const check=glow(0x59dfa8,.9)
  const armPivot=group(parent,[-37.51,.888,43],'gate')
  box(armPivot,[-1.412,0,0],[2.875,.093,.065],chalk,.017)
  for(let i=0;i<6;i++)box(armPivot,[-.269-.464*i,0,.039],[.210,.096,.012],0xd1503b)
  bake(armPivot)
  for(const [i,r] of ramps.entries()){
    const {x,z,sign:s}=r
    const len=i?32.1:5.7
    const front=i?-1.09:-.705
    const roof=group(gates,[x,0,z+s*(front+len*.5)])
    box(roof,[0,3.42,0],[9.43,.223,len],ink,.047)
    box(roof,[0,3.421,-s*(len/2+.012)],[9.31,.098,.044],honey)
    for(let k=0;k<len-1;k+=4.2) {
      const at=-s*(len*.5-.45-k)
      box(roof,[0,3.31,at],[9,.2,.216],steel)
      for(const side of [-1,1]) {
        box(roof,[4.2*side,1.662,at],[.194,3.34,.219],ink)
        box(roof,[4.2*side,.286,at],[.309,.562,.339],sea)
        box(roof,[1.75*side,3.18,at],[2.44,.032,.132],led,0,'light')
      }
    }
    for(let k=-3;k<=3;k++)box(roof,[k*1.279,3.541,0],[1.23,.029,len-.214],glass)
    for(const side of [-1,1]){
      box(gates,[x+side*4.24,.29,z+s*16.07],[.483,.575,32.2],0xcfc3ad)
      rod(gates,[x+side*4.24,1.12,z],[x+side*4.24,1.12,z+s*32.2],.052,ink)
      for(let q=0;q<=16;q++)box(gates,[x+side*4.24,.833,z+s*2*q],[.056,.587,.056],0x725946)
    }
    const sign=group(gates,[x,2.907,z+s*front])
    if(s>0)sign.rotation.y=Math.PI
    box(sign,[0,0,0],[3.87,.607,.214],sea,.041)
    stencil(sign,'P B1',[0,0,.115],.344,chalk)
    for(const a of [-1,1]){
      const m=plate(sign,[[-.196,.12],[0,-.138],[.196,.12],[.115,.12],[0,-.026],[-.115,.12]],a>0?0x7bdfa7:honey)
      m.position.set(1.443*a,0,.118)
      if(a<0)m.rotation.z=Math.PI
    }
  }
  box(gates,[-37.51,.511,43],[.352,1.011,.379],sea,.03)
  box(gates,[-37.51,1.083,43],[.311,.161,.231],check,.039)
  // Fictional lane sensor, deliberately no unique plates or identifying image.
  const [x,y,z]=hub.camera
  rod(gates,[x,.07,z],[x,y,z],.098,ink,'camera')
  box(gates,[x,.16,z],[.524,.32,.524],steel,.023,'camera')
  const lens=group(gates,[x,y,z],'camera')
  lens.rotation.y=-.38;lens.rotation.x=.342
  box(lens,[0,0,0],[.407,.28,.575],chalk,.048)
  rod(lens,[0,0,.267],[0,0,.321],.114,ink)
  rod(lens,[0,0,.316],[0,0,.339],.062,glass)
  box(lens,[0,.154,.05],[.444,.044,.589],chalk,.016)
  bake(gates)
  return (v:Frame)=>{
    const z=carPose(v.drive).z
    const openness=Math.max(v.gateSignal,limit((49-z)/3.4)*limit((z-27)/8))
    // Cap the rise below the canopy. The demonstrated car clears the raised arm.
    armPivot.rotation.z=-.93*openness
    check.emissiveIntensity=v.emergency?.9:0
    check.emissive.setHex(openness>.9?0x62ffab:0xed6d37)
    led.emissiveIntensity=v.grid?.36+1.7*v.night:v.emergency?.59:0
  }
}

function pumpWell(g:Holder,well:Holder,active:Ink) {
  const available=glow(0xf6b140,.82)
  const [x,,z]=hub.sump, bottom=B1-1.285
  // A 1.8 m x 2.0 m net wet well. Its 1 m usable band stores 3.6 m³.
  const p=group(g,[x,B1,z],'sump')
  box(p,[0,-1.324,0],[1.934,.176,2.22],0x687d89)
  for(const s of [-1,1]){
    box(p,[s*.93,-.623,0],[.062,1.26,2.17],0x5e7881)
    box(p,[0,-.623,1.05*s],[1.919,1.26,.1],0x768d91)
    box(p,[s*1.007,.034,0],[.12,.062,2.22],honey)
    box(p,[0,.034,s*1.143],[2.11,.062,.12],honey)
    // Twin submersible pumps and check-valved risers.
    const dx=s*.49
    rod(p,[dx,-1.22,.16],[dx,-.962,.16],.242,0x213b47)
    rod(p,[dx,-.98,.16],[dx,-.502,.16],.188,0x2e9098)
    for(const yy of [-.537,-.744,-.788,-.832,-.876,-.92])rod(p,[dx,yy,.16],[dx,yy+.029,.16],.203,0x2b6164)
    pipe(p,[[dx,-.463,.16],[dx-.116,-.423,.28],[dx-.10,-.322,.419],[dx-.07,.83,.812]],.016,ink,'sump',.048)
    pipe(p,[[dx,-1.097,.16],[dx,-1.097,.618],[dx,1.119,.618],[0,1.119,.618]],.071,sea,'sump',.132)
    for(const yy of [.138,.296,.554,.741])rod(p,[dx,yy,.618],[dx,yy+.038,.618],.121,steel)
    rod(p,[dx,.161,.618],[dx,.297,.618],.115,0x279490)
    rod(p,[dx,.572,.618],[dx,.744,.618],.091,0x317b80)
    rod(p,[dx,.682,.61],[dx,.682,.389],.036,steel)
    const wheel=mesh(p,new T.TorusGeometry(.151,.022,5,14),0xc75841,[dx,.682,.384])
    wheel.rotation.z=.48
    for(let i=0;i<3;i++)box(p,[dx,.682,.384],[.279,.012,.019],0xc75841).rotation.z=Math.PI/3*i
  }
  pipe(p,[[0,1.119,.618],[-.65,1.119,.618],[-.65,1.27,0],[-.65,3.965,0]],.094,sea,'sump',.146)
  box(p,[-.741,.577,.804],[.414,.579,.239],chalk,.024,'sumpPower')
  box(p,[-.744,.719,.677],[.242,.071,.016],active,0,'sumpPower')
  box(p,[-.741,.591,.679],[.265,.087,.024],ink,0,'sumpPower')
  box(p,[-.784,.594,.664],[.081,.033,.011],available,0,'sumpPower')
  for(let i=0;i<3;i++)box(p,[-.741,.37+i*.039,.675],[.255,.012,.02],steel,0,'sumpPower')
  // Low-level and high-level floats.
  for(const [dx,y] of [[-.83,-.932],[.819,-.317]]){
    rod(p,[dx,y,-.343],[dx,.072,-.343],.013,ink)
    rod(p,[dx,y-.085,-.343],[dx,y+.036,-.343],.056,honey)
  }
  pipe(p,[[-4,-.068,-2.77],[0,-.33,-2.77],[0,-.592,-.887]],.113,steel,'sump',.23)
  for(let i=0;i<9;i++)box(p,[0,.091,.247+i*.091],[1.812,.037,.029],0x35515c)
  // A removable cover exposes a cutaway only when the sump is being explained.
  const lid=group(well,[x,B1,z],'sump')
  for(let i=0;i<13;i++)box(lid,[0,.091,.15-i*.091],[1.812,.037,.029],0x39535e)
  for(const dx of [-.66,0,.66])box(lid,[dx,.068,-.421],[.043,.038,1.191],steel)
  bake(lid)
  const water=mat(0x36bbcc,.118,.18,{transparent:true,opacity:.575,depthWrite:false})
  const pool=box(well,[x,bottom,z],[1.78,1,1.98],water,0,'sump')
  const rings=Array.from({length:2},()=>{
    const m=mesh(well,new T.TorusGeometry(.416,.012,4,30),mat(0xccf7ff,.32,0,{transparent:true,opacity:.68,depthWrite:false}),[x,bottom,z],'sump')
    m.rotation.x=Math.PI/2
    return {ring:m,waterline:m.material as T.Material}
  })
  return (v:Frame)=>{
    available.emissiveIntensity=v.drainPower?1.82:0
    const h=.064+v.sump
    lid.visible=v.rain<1&&v.focus!=='sump'&&v.focus!=='sumpPower'&&v.selected!=='sump'&&!(v.focus==='sumpWide'&&v.pumpLps!==undefined)
    pool.scale.y=h;pool.position.y=bottom+h*.5+.047
    pool.visible=v.sump>.002
    for(const [i,{ring,waterline}] of rings.entries()){
      ring.visible=v.sump>.01&&(v.rain>0||(v.pumpLps??0)>0)
      if(!ring.visible)continue
      const q=(v.time*1.37+i*.5)%1
      ring.position.set(x-.43,bottom+h+.052,z-.48)
      ring.scale.setScalar(.04+.91*q)
      waterline.opacity=(1-q)*.91
    }
  }
}

export function rampsAndPit(base:Holder,surfaceRoot:Holder) {
  const walls=group(base), wet=group(base), details=group(base)
  const light=glow(0xffedbb,.97), state=glow(0x6deaa3,.82)
  for(const r of ramps)retaining(walls,r,light)
  const gate=entrance(surfaceRoot)
  const sump=pumpWell(walls,details,state)
  let crest:ReturnType<typeof crestSheet>|undefined
  const slick=mat(0x7899ae,.145,.16,{transparent:true,opacity:.42,depthWrite:false})
  const water=mat(0x4d9fae,.127,.29,{transparent:true,opacity:.56,depthWrite:false})
  for(let i=0;i<run;i++)slab(wet,ramps[0],i,i+1,0,6.891,.017,.007,slick,'sump')
  const flowing=mat(0x98d9df,.08,.1,{transparent:true,opacity:.65,depthWrite:false})
  const streams=new T.InstancedMesh(new T.BoxGeometry(.078,.009,.78),flowing,110)
  streams.userData.pick='sump';streams.frustumCulled=false;streams.castShadow=false
  wet.add(streams)
  const m=new T.Object3D()
  const flood=surface(details,[-39.28,B1+.015,2.58],11,10,water,'sump')
  const fall=ramps[0]
  bake(walls);bake(wet)
  return (v:Frame)=>{
    light.emissiveIntensity=v.grid?.85:v.emergency?.51:0
    state.emissiveIntensity=(v.pumpLps??0)>10?3.2:v.pumping?2.1:0
    const height=Math.max(0,v.flood)
    flood.visible=height>.0001
    if(flood.visible&&!water.map){water.map=poolMask();water.needsUpdate=true}
    flood.position.y=B1+.032+height
    const size=limit(.12+Math.sqrt(height*61))
    flood.scale.set(11*size,10*size,1)
    // The teaching storm can spill down the ramp after the last drop.
    // The free tour keeps its original rain-driven texture.
    const flow=limit(v.rampLps===undefined?v.rain/118:v.rampLps/65)
    wet.visible=flow>0||v.wet>.01
    if(wet.visible) {
      slick.opacity=.41*limit(v.wet+.05)
      flowing.opacity=v.rampLps===undefined?.65:.52+.37*flow
      const n=Math.ceil(110*flow)
      streams.count=n
      for(let i=0;i<n;i++){
        const off=i%2?1:-1, lane=.48+((i*1.157)%2.89)
        const s=(i*11.344+v.time*(1.76+(i%4)*.466))%38.7
        m.position.set(fall.x+off*lane,rampY(s)+.054,fall.z-s)
        m.rotation.x=Math.atan((rampY(s+.12)-rampY(s-.12))/.24)
        m.scale.set(i%3===1?1:.54,1,1-.12*(i%5))
        m.updateMatrix()
        streams.setMatrixAt(i,m.matrix)
      }
      streams.instanceMatrix.needsUpdate=true
    }
    if(v.crestLps)crest??=crestSheet(details)
    crest?.(v)
    sump(v)
    gate(v)
  }
}
