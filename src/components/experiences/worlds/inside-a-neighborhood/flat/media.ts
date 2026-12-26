import * as T from 'three'
import { bake, ball, box, group, mat, mesh, pipe, rod, shade } from '../kit'
import { port, tvLeads, type Frame } from '../plan'
import { routerAt, phones } from '../model'
import { pilotKeys, ash, brass, chalk, ink, oak, walnut, type Host, type Palette } from './forms'

/** A thumbnail of the same evening sky is used by the television and the phone. */
function sunset(){
  const w=480,h=272,data=new Uint8Array(w*h*4)
  const heights=[.52,.43,.34]
  const colours=[[178,119,115],[87,89,110],[47,73,85]]
  const sun=[255,239,185]
  for(let i=0;i<w;i++)for(let j=0;j<h;j++){
    const x=i/w,y=j/h,t=1-y
    const k=(i+j*w)*4
    let colour=[39+237*t,82+93*t,115+5*t]
    const ds=Math.hypot((x-.676)*w/h,y-.661)
    if(ds<.134) colour=sun
    for(let n=0;n<heights.length;n++){
      const peak=heights[n]+.079*Math.sin(x*8+n*2)+.031*Math.sin(x*23+n*3)+.011*Math.sin(x*65+n*5)
      if(y<peak)colour=colours[n]
    }
    if(y<.24){
      const wave=.08*Math.sin(j*7)+.017*Math.sin(i+j)
      const q=Math.max(0,1-Math.abs((x-.676+wave)*6.8))
      colour=[22+90*q+y*240,56+55*q+y*183,64+28*q+y*166]
    }
    for(let n=0;n<3;n++)data[k+n]=colour[n]
    data[k+3]=255
  }
  const map=new T.DataTexture(data,w,h)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter; map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

function socket(parent:Host,p:Palette){
  const g=group(parent,port.socket,'socket')
  box(g,[.003,0,.048],[.004,.103,.199],chalk,.001)
  // A square faceplate with recessed apertures and a separate switch bezel.
  box(g,[.007,0,0],[.015,.092,.092],'#c9bfa9',.0035)
  box(g,[.016,0,0],[.006,.086,.086],p.ceramic,.0025)
  box(g,[.0195,0,0],[.002,.075,.075],'#eee6d5',.001)
  const holes=[[-.01,.024,0],[.01,.024,0],[0,.001,0],[.016,-.017,.59],[-.016,-.017,-.59]]
  for(const [x,y,a] of holes) {
    const aperture=group(g,[.0207,y,x])
    aperture.rotation.x=a
    box(aperture,[0,0,0],[.0015,.0108,.0045],'#b4a992',.0007)
    box(aperture,[.0007,0,0],[.001,.0082,.0026],'#1d2929',.0004)
  }
  const jack=group(g,undefined,'livingPort')
  box(jack,[.006,0,.094],[.014,.086,.086],p.ceramic,.003)
  box(jack,[.014,0,.094],[.007,.073,.071],chalk,.002)
  box(jack,[.018,0,.094],[.002,.014,.017],ink)
  box(jack,[.019,-.003,.094],[.001,.005,.011],'#a38a67')
  box(jack,[.029,.001,.094],[.021,.011,.014],'#b4d3db',.001)
  box(jack,[.044,.001,.094],[.013,.014,.015],'#286492',.002)
  box(g,[.033,.024,0],[.027,.028,.032],chalk,.004)
  pipe(parent,[port.socket,...tvLeads.power,port.tv],.004,'#efebe1','socket',.029)
  pipe(parent,[[-2.075,.33,2.774],...tvLeads.data,port.tv],.0034,'#286492','livingPort',.026)
}
function tvCabinet(parent:Host,p:Palette,map:T.Texture) {
  const g=group(parent,undefined,'tv')
  // Side flutes and discreet wall brackets keep the socket free.
  for(const z of [1.177,2.655]){
    for(let i=0;i<7;i++)box(g,[-2.086,.938,z+i*.043],[.024,1.82,.026],i%2?oak:ash,.002)
  }
  box(g,[-1.849,.399,1.848],[.426,.386,1.331],ash,.012)
  box(g,[-1.844,.604,1.848],[.439,.032,1.354],'#d9c6ab',.007)
  for(let i=0;i<3;i++) {
    box(g,[-1.627,.40,1.402+i*.445],[.022,.367,.436],i===1?'#986342':'#ad734c',.004)
    box(g,[-1.613,.53,1.402+i*.445],[.021,.012,.18],brass,.003)
  }
  shade(g,[-1.823,.003,1.848],.916,2.06)
  for(const d of [-1,1]) box(g,[-2.049,.330,1.85+.47*d],[.102,.217,.096],walnut,.008)
  const frame=group(g,port.tv)
  box(frame,[-.018,0,0],[.04,.396,.69],ink,.01)
  box(frame,[.018,0,0],[.038,.863,1.516],'#1a2328',.014)
  box(frame,[.038,-.424,0],[.005,.016,1.48],ink,.001)
  box(frame,[.041,-.422,.638],[.003,.003,.006],p.pilot.tv)
  const screen=mesh(frame,new T.PlaneGeometry(1.49,.832),p.tv,[.0405,.004,0])
  screen.rotation.y=Math.PI/2
  screen.castShadow=false
  screen.receiveShadow=false
  p.tv.emissiveMap=map; p.tv.emissive.set('#fff8eb')
  p.tv.color.set('#12252a')
  p.tv.roughness=.24
  p.tv.polygonOffset=true; p.tv.polygonOffsetFactor=-1; p.tv.polygonOffsetUnits=-2
}

function phone(parent:Host,p:Palette,map:T.Texture){
  const g=group(parent,port.phone,'phone')
  g.rotation.y=-.49
  box(g,[0,-.005,0],[.084,.012,.169],ink,.005)
  box(g,[0,.001,0],[.079,.002,.164],'#0c171d',.00095)
  const display=mesh(g,new T.PlaneGeometry(.143,.074),p.phone,[0,.0025,0])
  display.rotation.order='YXZ'; display.rotation.set(-Math.PI/2,-Math.PI/2,0)
  p.phone.emissiveMap=map;p.phone.emissive.set('#fff9ef');p.phone.color.set('#132429')
  box(g,[0,.0025,.076],[.024,.001,.004],ink,.0004)
  box(g,[-.042,-.003,.026],[.001,.005,.028],p.bronze)
  return bake(g)
}

function panels(parent:Host,p:Palette){
  const power=group(parent,port.main,'main')
  box(power,[0,0,-.012],[.535,.408,.056],'#e1dbcd',.009)
  box(power,[0,.007,.022],[.5,.313,.018],'#929a94',.004)
  for(let i=0;i<9;i++){
    const lever=group(power,[.049*(i-4),.024,.033])
    box(lever,[0,0,0],[.046,.151,.052],i<2?'#d3c9b9':chalk,.003)
    box(lever,[0,.023,.028],[.033,.034,.012],i<2?ink:'#35566a',.002)
    box(lever,[0,-.033,.027],[.023,.007,.003],i<2?brass:'#9d9b8c')
  }
  box(power,[0,-.084,.047],[.413,.016,.019],ash,.002)
  box(power,[0,.004,.069],[.474,.274,.009],p.glazed,.003)
  const optical=group(parent,port.media,'media')
  box(optical,[0,0,-.018],[.548,.423,.053],'#e6e2d5',.006)
  box(optical,[0,0,.013],[.509,.381,.028],ink,.004)
  box(optical,[-.119,.042,.036],[.217,.173,.038],p.ceramic,.009,'ont')
  box(optical,[.113,.021,.036],[.197,.108,.038],'#6f898f',.004,'switch')
  for(let i=0;i<5;i++) {
    box(optical,[-.189+.034*i,.014,.056],[.015,.004,.004],p.pilot.ont,.001,'ont')
    box(optical,[.043+.034*i,.017,.056],[.022,.018,.004],ink,.001,'switch')
  }
  pipe(optical,[[-.145,-.156,.034],[-.190,-.156,.035],[-.190,-.069,.036],[-.11,-.069,.038],[-.11,-.04,.038]],.0035,'#d9a654','ont')
  pipe(optical,[[-.045,-.038,.041],[-.045,-.105,.041],[.10,-.105,.041],[.10,-.019,.041]],.004,'#97aaae','switch')
  box(optical,[0,-.023,.077],[.49,.293,.012],p.glazed,.005)
  // A low shelf for the movable router. Its rear cable enters the enclosure.
  box(optical,[-.012,-.105,.249],[.406,.041,.252],ash,.005,'router')
  const bell=group(parent,port.intercom,'intercom')
  box(bell,[0,0,-.001],[.268,.195,.044],chalk,.011)
  box(bell,[0,.016,.022],[.237,.139,.009],ink,.003)
  box(bell,[0,.016,.028],[.222,.125,.003],p.screen)
  ball(bell,[.005,.008,.031],[.072,.072,.003],p.screen)
  for(let n=0;n<3;n++)box(bell,[(n-1)*.055,-.071,.023],[.027,.012,.005],n===1?'#419b84':'#94928d',.002)
}

function router(parent:Host,p:Palette){
  const g=group(parent,undefined,'router')
  box(g,[0,-.008,0],[.145,.05,.234],p.ceramic,.012)
  box(g,[0,-.029,0],[.149,.008,.207],'#789593',.0038)
  for(let i=0;i<11;i++)box(g,[-.029,.018,.012*(i-5)],[.052,.0015,.004],'#a19e8b')
  for(let i=-1;i<=1;i++) {
    rod(g,[-.056,.012,i*.083],[-.056,.028,i*.083],.009,ink)
    rod(g,[-.056,.028,i*.083],[-.073,.171,i*.12],.0055,chalk)
    box(g,[.072,-.005,.022*i],[.002,.006,.01],p.pilot.router,.0008)
  }
  return bake(g)
}

export function createMedia(furniture:Host,p:Palette,joined?:T.Group,north?:T.Group){
  const staticItems=joined??group(furniture)
  const map=sunset()
  tvCabinet(staticItems,p,map)
  const handset=phone(furniture,p,map)
  panels(north??staticItems,p)
  socket(staticItems,p)
  for(const [key,x,z,side] of [['roomPort',-2.20,2.82,-1],['bedPort',2.65,3.90,1]] as const){
    const face=group(staticItems,[x,.32,z],key)
    box(face,[side*.006,0,0],[.014,.086,.086],p.ceramic,.003)
    box(face,[side*.014,.001,0],[.004,.052,.052],chalk,.0015)
    box(face,[side*.016,.004,0],[.003,.014,.017],ink)
    for(let pin=0;pin<8;pin++)box(face,[side*.018,.009,-.00525+pin*.0015],[.001,.002,.0005],brass)
  }
  if(!joined)bake(staticItems)
  const wifi=router(furniture,p)
  return (v:Frame)=>{
    wifi.position.fromArray(routerAt[v.router])
    const active=v.phone??'living'
    handset.position.fromArray(v.phoneAt??phones[active]??port.phone)
    handset.rotation.x=active==='living'?0:.91
    wifi.rotation.y=v.router==='living'?0:-Math.PI/2
    p.phone.emissiveIntensity=v.video?(v.network?1.4:.17):.016
    p.tv.emissiveIntensity=v.tvVideo?1.22:0
    p.tv.color.set(v.tvVideo?'#12252a':v.powered.tv?'#16394c':'#101416')
    p.screen.emissiveIntensity=v.bell&&v.grid?1.15:0
    p.screen.color.set(v.bell&&v.grid?'#609387':'#18272a')
    for(const key of pilotKeys){
      const on=key==='ont'?v.ontPowered:v.powered[key]
      const light=p.pilot[key]
      light.emissiveIntensity=on?.84:0
      light.color.set(on?'#43b993':'#364945')
    }
  }
}
