import * as T from 'three'
import { partitions as wallRuns } from '../footprint'
import { studyPlant } from '../envelope/plant'
import { bake, box, group, pipe, rod, type Ink } from '../kit'
import { CH, type Frame, type P } from '../plan'
import { ash, brass, chalk, disc, ink, ivory, oak, sheet, walnut, type Host, type Palette } from './forms'

type Axis='x'|'z'
const plaster='#f3eee2'
const stone='#e0d3be'
const side='#e9e3d6'
const trim='#a58562'
const high=2.92
const pos=(axis:Axis,u:number,y:number,v:number):P=>axis==='x'?[u,y,v]:[v,y,u]
function run(parent: Host,axis:Axis,start:number,end:number,at:number,w:number,bottom:number,top:number,colour:Ink,pick:string,round=0) {
  return box(parent,pos(axis,(start+end)/2,(bottom+top)/2,at),pos(axis,end-start,top-bottom,w),colour,round,pick)
}

/** Each opening is bounded by real reveals. A cut removes the upper wall, not the glazing alone. */
function windowBay(parent:Host, p:Palette, axis:Axis, a:number,b:number,at:number,h0:number,h1:number,n:number,slide=false) {
  const pick=slide?'balcony':'window'
  const g=group(parent,undefined,pick)
  const width=(b-a)/n
  const dark='#32464c'
  const stop=(u:number,lo:number,hi:number,o:number,r:number)=>run(g,axis,u-r,u+r,at+o,.061,lo,hi,dark,pick)
  for(const y of [h0+.021,h1-.021]) run(g,axis,a,b,at,.113,y-.021,y+.021,dark,pick)
  for(let i=0;i<n;i++){
    const x=a+i*width
    const offset=slide?(i%2===0?-.033:.033):0
    stop(x+.021,h0+.042,h1-.042,offset,.021)
    stop(x+width-.021,h0+.042,h1-.042,offset,.021)
    // Insulated unit with visible spacers sitting inside the sash.
    if(!slide) run(g,axis,x+.042,x+width-.042,at+offset,.056,h0+.40,h0+.442,dark,pick)
    for (const y of [h0+.047,h1-.047]) run(g,axis,x+.042,x+width-.042,at+offset,.035,y-.006,y+.006,trim,pick)
    for(const d of [-.0085,.0085])run(g,axis,x+.042,x+width-.042,at+offset+d,.005,h0+.052,h1-.052,p.glazed,pick)
    if(i===0||slide&&i===2) {
      const v=axis==='x'?-.052:.052
      const h=slide?1.11:h0+.56
      pipe(g,[pos(axis,x+width-.025,h,at+offset+v*.45),pos(axis,x+width-.025,h,at+offset+v*1.4),
        pos(axis,x+width-.025,h+.114,at+offset+v*1.4),pos(axis,x+width-.025,h+.114,at+offset+v*.45)],.009,p.bronze)
    }
  }
  if(!slide) run(g,axis,a-.025,b+.025,at+(axis==='x'?-.075:.075),.326,h0-.033,h0,ivory,pick,.005)
  if(slide) run(g,axis,a,b,at,.172,-.006,.01,p.chrome,pick,.004)
}

function drapeCurtains(parent:Host,p:Palette, axis:Axis,a:number,b:number,at:number,low:number) {
  const center=(a+b)/2,span=b-a
  const g=group(parent,pos(axis,center,0,at),'window')
  if(axis==='z')g.rotation.y=-Math.PI/2
  rod(g,[-span/2-.1,2.543,0],[span/2+.1,2.543,0],.018,p.bronze)
  for(const d of [-1,1]) {
    const path:P[]=[]
    for(let j=0;j<=8;j++){
      const t=j/8
      path.push([0,2.525-(2.525-low)*t,-.018*t])
    }
    const curtain=group(g,[d*(span*.5-.08),0,0])
    const cloth=sheet(curtain,path,.37,p.fabric,.046,'x',28)
    const pts=cloth.geometry.attributes.position
    for(let i=0;i<pts.count;i++){
      const v=Math.min(1,(2.525-pts.getY(i))/(2.525-low))
      pts.setX(i,pts.getX(i)*(.88+.28*v)+d*Math.sin(v*Math.PI)*.045)
    }
    cloth.geometry.computeVertexNormals()
    for(let i=0;i<6;i++) rod(curtain,[-.14+i*.055,2.506,0],[-.14+i*.055,2.56,0],.009,ash)
  }
}

/** Open jambs reveal where an interior room begins. */
function jamb(parent:Host,p:Palette,axis:Axis,at:number,start:number,end:number,depth:number,pick:string) {
  const g=group(parent,undefined,pick)
  for(const u of [start+.02,end-.02]) {
    run(g,axis,u-.022,u+.022,at,depth+.022,0,2.2,walnut,pick)
    run(g,axis,u-.033,u+.033,at,depth+.043,0,2.201,oak,pick,.004)
  }
  run(g,axis,start-.013,end+.013,at,depth+.043,2.17,2.216,oak,pick,.005)
  run(g,axis,start+.054,end-.054,at,depth+.006,0,.008,p.bronze,pick)
}

/** The leaf hinges about the actual jamb, so the closer and lock follow the door. */
function mainDoor(parent:Host,p:Palette) {
  const d=group(parent,[.506,0,-4.478],'door')
  box(d,[-.505,1.089,0],[1.01,2.15,.065],'#804f34',.011)
  for(const sign of [-1,1]) {
    box(d,[-.58,1.112,.033*sign],[.79,1.995,.012],'#995f3c',.004)
    for(let i=0;i<5;i++) box(d,[-.048-.026*i,1.098,.036*sign],[.013,2.085,.012],'#633a26',.002)
    box(d,[-.892,1.061,.046*sign],[.083,.326,.024],ink,.008)
    rod(d,[-.892,1.047,.056*sign],[-.892,1.047,.11*sign],.022,p.bronze)
    rod(d,[-.904,1.047,.11*sign],[-.753,1.047,.11*sign],.017,p.bronze)
    box(d,[-.886,1.164,.06*sign],[.035,.009,.008],brass)
  }
  rod(d,[-.498,1.521,-.05],[-.498,1.521,.05],.014,p.bronze)
  return bake(d)
}

export function createWalls(parent:Host,p:Palette) {
  const shell=group(parent),parts=group(parent),edge=group(parent),jambs=group(parent)
  const west=group(parent),south=group(parent),east=group(parent),north=group(parent)
  const westSkin=group(parent),southSkin=group(parent),trimLow=group(parent),frontEdge=group(parent)
  const outerWest=group(parent),outerSouth=group(parent),bathEast=group(parent)
  const highPartitions=group(parent),highWalls=group(parent),caps=group(parent)
  const frames=group(parent), patio=group(parent)
  const front=mainDoor(parent,p)
  function shear(top:T.Group, axis:Axis, a:number,b:number,at:number,th:number,sill:number,head=high,material=plaster) {
    run(shell,axis,a,b,at,th,-.06,sill,material,'concrete')
    if(head>sill) run(top,axis,a,b,at,th,sill,head,material,'concrete')
  }
  function face(target:T.Group,axis:Axis,a:number,b:number,at:number,h0:number,h1:number) {
    // The facade faces -x on the west and +z on the south.
    const d=axis==='x'?1:-1
    run(target,axis,a,b,at+d*.04,.08,h0,h1,'#d5b478','insulation')
    run(target,axis,a,b,at+d*.09,.02,h0,h1,stone,'facade')
  }
  function skin(top:T.Group,axis:Axis,a:number,b:number,at:number,h:number) {
    face(axis==='x'?frontEdge:edge,axis,a,b,at,-.18,h)
    if(h<high)face(top,axis,a,b,at,h,high)
  }
  function strip(axis:Axis,a:number,b:number,at:number,offset:number) {
    run(trimLow,axis,a,b,at+offset,.014,0,.075,trim,'wall')
  }
  // Exterior wall 200 + insulation 80 + stone-facing 20. Opening heights are to the clear reveals.
  const westOpenings=[[-3.32,-1.82,1.22,2.46],[-1.01,.73,.96,2.50]]
  const southOpenings=[[-5.35,-2.65,.96,2.53],[-1.8,2.4,0,2.55],[3.06,5.47,.96,2.53]]
  let start=-4.5
  for(const [a,b,sill,head] of westOpenings) {
    shear(west,'z',start,a,-5.90,.2,.88)
    skin(westSkin,'z',start,a,-6,.88)
    shear(west,'z',a,b,-5.90,.2,.88,sill)
    face(edge,'z',a,b,-6,-.18,.88)
    face(westSkin,'z',a,b,-6,.88,sill)
    run(west,'z',a,b,-5.90,.2,head,high,plaster,'concrete')
    face(westSkin,'z',a,b,-6,head,high)
    windowBay(outerWest,p,'z',a,b,-5.98,sill,head,2)
    if(a>-2){
      drapeCurtains(outerWest,p,'z',a,b,-5.69,sill+.036)
      studyPlant(outerWest,true)
    }
    start=b
  }
  shear(west,'z',start,4.5,-5.90,.2,.88)
  skin(westSkin,'z',start,4.5,-6,.88)
  start=-6
  for(const [a,b,sill,head] of southOpenings){
    shear(south,'x',start,a,4.4,.2,.78)
    skin(southSkin,'x',start,a,4.5,.78)
    strip('x',start,a,4.3,-.006)
    if(sill>0) {
      shear(south,'x',a,b,4.4,.2,.78,sill)
      face(frontEdge,'x',a,b,4.5,-.18,.78)
      face(southSkin,'x',a,b,4.5,.78,sill)
      strip('x',a,b,4.3,-.006)
    }
    run(south,'x',a,b,4.4,.2,head,high,plaster,'concrete')
    face(southSkin,'x',a,b,4.5,head,high)
    windowBay(outerSouth,p,'x',a,b,4.466,sill,head,sill>0?3:4,sill===0)
    drapeCurtains(outerSouth,p,'x',a,b,4.198,.035)
    start=b
  }
  shear(south,'x',start,6,4.4,.2,.78)
  skin(southSkin,'x',start,6,4.5,.78)
  // The two internal boundaries do not carry exterior insulation.
  shear(east,'z',-1.25,4.3,6,.2,1.04,high,side)
  shear(bathEast,'z',-4.4,-1.25,6,.2,1.14,high,side)
  for(const [a,b] of [[-5.8,-.56],[.56,6.1]]) {
    shear(north,'x',a,b,-4.5,.20,1.1)
    strip('x',a,b,-4.4,.007)
  }
  run(north,'x',-.56,.56,-4.5,.2,2.2,high,plaster,'concrete')
  strip('z',-4.4,4.3,-5.8,.007)
  strip('z',-1.2,4.3,5.9,-.007)
  jamb(jambs,p,'x',-4.5,-.56,.56,.2,'door')

  function partition(axis:Axis,a:number,b:number,at:number,h:number,th=.1,paint=plaster) {
    run(parts,axis,a,b,at,th,-.06,h,paint,'partition')
    run(highPartitions,axis,a,b,at,th,h,high,paint,'partition')
    run(caps,axis,a,b,at,th-.026,h,h+.0017,'#b9ac95','partition')
    for(const sign of [-1,1])strip(axis,a,b,at,(th/2+.007)*sign)
  }
  const bathFront=group(parent)
  for(const [kind,axis,a,b,at,h,th,paint] of wallRuns){
    if(kind==='solid')shear(highWalls,axis,a,b,at,th,h)
    else if(kind==='light')partition(axis,a,b,at,h,th,paint)
    else{
      // Retain the skirting when the foreground hides the shower.
      run(bathFront,axis,a,b,at,th,-.06,h,paint??plaster,'partition')
      run(highPartitions,axis,a,b,at,th,h,high,plaster,'partition')
      run(bathFront,axis,a,b,at,th-.026,h,h+.0017,'#b9ac95','partition')
      for(const s of [-1,1])strip(axis,a,b,at,(th/2+.007)*s)
    }
  }
  // The small room doors retract into wall-side pockets. The principal bedroom has a solid leaf.
  const openings=[[-2.6,-2.43,-1.45,.20,'kitchen'],[2.6,-3.876,-2.88,.10,'bath'],
    [-2.15,-1.112,-.07,.10,'study'],[-2.15,3.04,3.99,.10,'smallBedroom'],[2.6,-1.13,-.118,.20,'bedroom']] as const
  for(const [x,a,b,d,room] of openings){
    run(highPartitions,'z',a,b,x,d,2.2,high,plaster,'partition')
    jamb(frames,p,'z',x,a,b,d,room)
  }
  for(const [x,z,w,k] of [[-2.471,-2.94,.95,'kitchen'],[2.519,-2.389,.93,'bath']] as const) {
    const leaf=group(frames,[x,0,z],k)
    box(leaf,[0,1.087,0],[.026,2.12,w],p.glazed)
    for(const dz of [-w/2,w/2])box(leaf,[0,1.087,dz],[.04,2.13,.031],ink)
    for(const y of [.025,2.147])box(leaf,[0,y,0],[.04,.033,w],ink)
    rod(leaf,[.031,1.01,.39],[.031,1.26,.39],.011,p.bronze)
  }
  // Open solid leaves in the two bedrooms sit against the internal side walls.
  for(const [x,z,w,room] of [[3.151,-1.09,.889,'bedroom'],[-2.606,3.944,.85,'smallBedroom']] as const) {
    const leaf=group(frames,[x,0,z],room)
    box(leaf,[0,1.087,0],[w,2.14,.044],oak,.008)
    box(leaf,[0,1.094,.023],[w-.15,1.975,.009],ash,.004)
    rod(leaf,[w*.33,1.05,-.058],[w*.33,1.05,.058],.025,p.bronze)
    rod(leaf,[w*.33,1.05,.055],[w*.2,1.05,.055],.014,p.bronze)
  }
  // Safety glass and guard in a continuous shoe. No horizontal climbable rails.
  for(const [x,z,w,d] of [[.30,5.837,4.14,.044],[-1.743,5.14,.044,1.38],[2.343,5.14,.044,1.38]]) {
    box(patio,[x,.046,z],[w,.092,d],stone,.005,'balcony')
    box(patio,[x,.642,z],[w*.995,1.088,d*.993],p.glazed,0,'balcony')
    box(patio,[x,1.205,z],[w+.014,.044,d+.014],ink,.008,'balcony')
  }
  for(let i=0;i<=4;i++)box(patio,[-1.7425+i*1.02125,.63,5.835],[.036,1.16,.051],ink,.003,'balcony')
  for(const x of [-1.743,2.343])box(patio,[x,.627,4.561],[.036,1.15,.047],ink,.003,'balcony')
  const shellBits=[shell,west,north,south,east,bathEast,highWalls]
  const skinBits=[edge,frontEdge,westSkin,southSkin,trimLow]
  const fitBits=[jambs,frames,outerWest,outerSouth,patio]
  const partBits=[parts,highPartitions,caps,bathFront]
  for(const piece of [...shellBits,...skinBits,...fitBits,...partBits]) bake(piece)
  return (v:Frame) => {
    const x=v.camera[0]-v.target[0], z=v.camera[2]-v.target[2]
    const e=v.explode
    const frame=!!(v.mask&CH.structure), plain=v.peel>=.68||frame
    const partitions=v.peel<.84&&!frame
    const furnished=(v.focus==='lamp'||v.focus==='ac'||v.focus==='tv'||v.focus==='dryer')&&v.camera[1]-v.y<2.574&&v.distance<4.8
    const whole=v.roof>.66||e>.60||v.place==='core'||furnished
    const highEnough=v.camera[1]-v.y>1.15
    const showLeft=whole||v.camera[0]>-5.48||!highEnough
    const showSouth=whole||v.camera[2]<4.3||!highEnough
    const showNorth=whole||v.camera[2]>-4.18||!highEnough
    west.visible=showLeft
    north.visible=showNorth
    south.visible=showSouth
    east.visible=whole||v.camera[0]<5.91||!highEnough
    bathEast.visible=whole||x<4||v.focus==='bath'||v.step==='shower'||Math.abs(z)>Math.abs(x)
    highWalls.visible=whole||frame||v.peel>=.84
    highPartitions.visible=whole&&partitions
    caps.visible=partitions&&!whole
    parts.visible=partitions
    bathFront.visible=partitions&&(whole||!(v.camera[2]>-1.25&&(v.focus==='shower'||v.focus==='water'||v.focus==='follow'&&v.mask===CH.water)))
    edge.visible=frontEdge.visible=trimLow.visible=!plain
    outerWest.visible=westSkin.visible=!plain&&showLeft
    outerSouth.visible=southSkin.visible=!plain&&showSouth
    patio.visible=!plain
    frames.visible=!plain&&(whole||!highEnough)
    jambs.visible=front.visible=!plain&&showNorth
    front.rotation.y=v.homeDoor*1.48
    for(const piece of [...shellBits,...partBits]) piece.position.y=e*1.38
    for(const piece of [...skinBits,...fitBits]) piece.position.y=e*1.63
    front.position.y=e*1.63
    edge.position.x=westSkin.position.x=outerWest.position.x=-e*.55
    frontEdge.position.z=southSkin.position.z=outerSouth.position.z=patio.position.z=e*.55
    edge.position.y=e*1.63
  }
}
