import * as T from 'three'
import { bake, ball, box, group, mat, pipe, rod } from '../kit'
import { aperture, body, disk, ink, led, live, mint, panel, type Path, screw, tau, traffic } from '../communications/forms'
import { caps, chip, parts, shield } from '../communications/pcb'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { smooth } from '../model'
import { reveal } from './lens'
import { alloy, board, carbon, collar, dark, ice, paint, removable, ring, signal, turn } from './parts'

function enclosure(root:T.Group){
  const structure=group(root),wall=group(root),grille=group(root)
  const cream=mat(paint,.51,.13),graphite=dark(),metal=alloy()
  rod(structure,[0,-3862,0],[0,-314,0],92,carbon,undefined,48)
  for(const [y,r,d] of [[-397,93,9],[-351,101,34],[-326,126,21]]){
    rod(structure,[0,y-d/2,0],[0,y+d/2,0],r,y===-397?metal:graphite,undefined,48)
  }
  for(let i=0;i<8;i++){
    const x=113*Math.cos(i*tau/8),z=113*Math.sin(i*tau/8)
    rod(structure,[x,-345,z],[x,-336,z],7,metal,undefined,6)
  }
  // Caps and rear stay on the post. Reveal the signal path by removing the near side.
  for(const s of [-1,1]){
    const end=group(structure,[0,290*s,0])
    end.rotation.x=-s*Math.PI/2
    panel(end,[0,0,2],[429,460,50],43,10,cream)
    panel(end,[0,0,-24],[419,449,6],39,2,graphite)
    panel(end,[0,0,-30],[395,425,8],34,2,metal)
    panel(end,[0,0,-36],[364,397,9],26,2,carbon)
    for(const x of [-149,149])for(const z of [-168,168])screw(end,[x,z,27],5)
  }
  panel(structure,[0,0,-212],[407,530,34],16,8,cream)
  panel(structure,[0,0,-189],[364,509,15],14,6,carbon)
  panel(structure,[191,0,-4],[42,528,393],19,7,cream)
  panel(structure,[168,0,-4],[9,515,369],4,1.9,carbon)
  const side=group(structure,[212.3,0,0]);side.rotation.y=Math.PI/2
  for(const s of [-1,1])for(const a of [-1,1])screw(side,[158*s,227*a,0],5)
  for(let i=0;i<3;i++)ring(side,[-21,0,1],23+i*17,3.5,0x938774,34,1.74).rotation.z=-.87
  disk(side,[-15,0,1],7,3,carbon)
  panel(side,[0,-212,0],[161,12,4],5,1,carbon)
  for(const y of [-206,206])box(structure,[0,y,-181],[379,14,25],graphite,4)
  // Acoustic lining on the far side is relieved around the driver.
  const lining=group(structure,[162,0,-7]);lining.rotation.y=-Math.PI/2
  panel(lining,[0,0,0],[337,422,13],18,5,0x16242e)
  for(let i=-8;i<=8;i++){
    const z=18.3*i
    panel(lining,[z,0,7],[14,388,12],6,4,i%2?0x293b43:0x24343e)
  }
  for(const y of [-175,175])panel(lining,[0,y,15],[324,6,4],3,1.5,0x415459)
  panel(wall,[-191,0,-4],[42,528,393],19,7,cream)
  const badge=group(wall,[-212.3,0,0]);badge.rotation.y=-Math.PI/2
  for(const s of [-1,1])for(const a of [-1,1])screw(badge,[158*s,227*a,0],5)
  panel(badge,[0,-212,0],[161,12,4],5,1,carbon)
  for(let i=0;i<3;i++)panel(badge,[-63+i*13,-212,2.4],[7,7,1],3,.4,0xc89954)
  // Both sides have weather louvres like the low-detail garden model.
  panel(grille,[0,0,212],[404,528,32],16,7,cream)
  panel(grille,[0,0,228],[352,373,11],27,5,graphite)
  panel(grille,[0,0,234],[327,337,4],18,1.5,0x101b21)
  for(let i=0;i<6;i++){
    const y=-149+i*59
    for(const s of [-1,1]){
      const g=s>0?grille:structure
      const blade=panel(g,[0,y,235*s],[317,21,21],8,4,carbon)
      blade.rotation.x=s*.34
      box(g,[0,y+5.4,246*s],[297,2.8,2],0x52646b)
    }
  }
  for(const x of [-171,171])for(const y of [-226,226])screw(grille,[x,y,228.7],5)
  bake(structure)
  const skin=removable(wall),screen=removable(grille)
  return (u:number)=>{
    const a=smooth(u,0,.56),b=smooth(u,.045,.57)
    wall.position.x=-97*a;grille.position.z=137*b
    skin(1-smooth(a,.12,1));screen(1-smooth(b,.11,1))
  }
}

/** Let the inner edge follow the coil, the outer lip stays bolted to the basket. */
function suspension(m:T.Mesh,inner:number,outer:number) {
  const pos=m.geometry.attributes.position,origin=new Float32Array(pos.count),gain=new Float32Array(pos.count)
  for(let i=0;i<pos.count;i++) {
    origin[i]=pos.getZ(i)
    gain[i]=1-smooth(Math.hypot(pos.getX(i),pos.getY(i)),inner,outer)
  }
  return (dz:number)=>{
    for(let i=0;i<pos.count;i++)pos.setZ(i,origin[i]+dz*gain[i])
    pos.needsUpdate=true
  }
}

function transducer(root:T.Group){
  const diskSet=group(root),hardware=group(diskSet),moving=group(diskSet)
  const steel=alloy(),graphite=dark(),copper=mat(0xd47030,.29,.58),paper=mat(0x37434d,.77,.05,{side:T.DoubleSide})
  const cutStart=-.32,cutArc=Math.PI+.64
  // Fixed magnetic circuit. The near sector of the magnet and basket is omitted.
  disk(hardware,[0,0,-185],99,12,steel,64)
  disk(hardware,[0,0,-139],27,96,graphite,52)
  collar(hardware,-155,97,42,56,ink,cutArc,cutStart)
  collar(hardware,-127,99,14,41,steel,cutArc,cutStart)
  for(const a of [cutStart,cutStart+cutArc]){
    const side=group(hardware)
    side.rotation.z=a-Math.PI/2
    box(side,[76.5,0,-155],[40,1.5,41],carbon)
    box(side,[70,0,-127],[57,1.5,14],0xb5b8ae)
    for(let i=0;i<4;i++)box(side,[62+i*9,0,-155],[1.65,1.9,37],0x53616a).rotation.y=.19
  }
  for(let i=0;i<6;i++){
    const rib=group(hardware)
    rib.rotation.z=cutStart-Math.PI/2+i*cutArc/5
    pipe(rib,[[84,0,-121],[91,0,-94],[151,0,-42],[158,0,-18]],9,graphite,undefined,18,10)
    pipe(rib,[[91,0,-114],[99,0,-94],[158,0,-42],[161,0,-18]],2.4,steel)
  }
  collar(hardware,-11,176,19,144,graphite)
  collar(hardware,-1,174,7,145,steel)
  collar(hardware,3,168,7,145,carbon)
  for(let i=0;i<10;i++){
    const a=tau*(i+.5)/10,x=157*Math.cos(a),y=157*Math.sin(a)
    screw(hardware,[x,y,6.62],5.9)
  }
  // Leads pass around the edge of the back plate to a pair of tabs.
  box(hardware,[-107,0,-142],[23,44,23],graphite,4)
  for(const s of [-1,1]){
    box(hardware,[-118,10*s,-142],[5,12,18],0xd5a666,1)
    pipe(hardware,[[-118,10*s,-142],[-108,10*s,-119],[-69,11*s,-106],[-37,7*s,-117]],2.3,s<0?0x3b4b55:0xcf8249,undefined,12)
  }
  // Thin former and copper turns translate together with the cone.
  collar(moving,-104,34,74,30,0xa77540)
  for(let i=0;i<16;i++)ring(moving,[0,0,-144+i*2.38],35.9,1.28,copper,44)
  ring(moving,[0,0,-105],35.4,1.14,0xffbe6e)
  const fabric=mat('#b08552',.76,.06,{side:T.DoubleSide})
  const spider=turn(diskSet,Array.from({length:45},(_,i):[number,number]=>[34+i*1.29,-92+3*Math.sin(i*tau/11)]),fabric,cutArc,cutStart)
  const damper=suspension(spider,34,90)
  const cone:[number,number][]=[[126,-8],[121,-10],[109,-15],[93,-23],[77,-33],[61,-46],[45,-62],[34,-75]]
  turn(moving,cone,paper,tau,0,88)
  for(const [r,z] of cone.slice(1,5))ring(moving,[0,0,z],r,1.24,0x29333a,72)
  ball(moving,[0,0,-57],[93,93,59],mat(0x1f2830,.46,.26),undefined,36)
  ring(moving,[0,0,-54],47,1.34,graphite)
  const rubber=mat(0x242d34,.51,.1,{side:T.DoubleSide})
  const roll=turn(diskSet,[[147,1],[145,3],[143,7],[139,10],[134,11],[130,9],[127,5],[126,-2],[125,-8]],rubber)
  const surround=suspension(roll,126,146)
  for(const y of [-1,1]){
    rod(hardware,[0,y*154,-22],[0,y*217,-22],9,graphite)
    box(hardware,[0,y*228,-22],[44,41,38],graphite,6)
    for(const x of [-14,14])screw(hardware,[x,y*228,-2.6],4)
  }
  bake(moving);bake(hardware)
  return {diskSet,push(dz:number){
    moving.position.z=dz;damper(dz);surround(dz)
  }}
}

function amplifier(root:T.Group) {
  const g=group(root),side=group(g,[-124,-6,-126]);side.rotation.y=-Math.PI/2
  panel(side,[0,0,-20],[140,357,22],15,5,carbon)
  const pcb=board(side,[0,0,0],128,329)
  chip(pcb,-9,28,59,64,true)
  chip(pcb,15,-53,41,32)
  shield(pcb,2,107,72,49)
  caps(pcb,36,8,5,true);caps(pcb,-44,-93,8)
  parts(pcb,-48,76,23);parts(pcb,-41,-49,10,true)
  parts(pcb,-34,-19,18)
  panel(pcb,[0,-124,6],[82,23,9],4,1.3,ink)
  const power=live(),link=live()
  const drive=mat(0x995029,.34,.28,{emissive:0xeb782e,emissiveIntensity:.01})
  drive.userData.live=true
  aperture(pcb,[19,-124,11],4.1,power);aperture(pcb,[-19,-124,11],4.1,link)
  const input:Path[]=[
    {points:[[0,-453,0],[0,-220,0],[-139,-220,-82],[-139,-161,-82],[-139,-125,-110],[-139,-58,-110],[-139,22,-135]],r:6.2},
  ]
  pipe(g,input[0].points,5.8,0x654f7a,undefined,23)
  const pulse=traffic(g,input,[[0,1,signal],[0,1,signal,.54]])
  // The pair stays attached as the cutaway pulls forward along the post's guides.
  const leads=group(root,[-139,21,-126])
  for(const s of [-1,1]){
    pipe(leads,[[0,0,0],[-9,s*12,30],[-14,s*30-11,77],[1,s*17-19,131],[21,s*10-21,172]],3.34,s<0?0x3a4b59:drive,undefined,21)
  }
  for(const y of [-228,228]){
    rod(g,[0,y,-186],[0,y,166],10,ink)
    rod(g,[0,y,147],[0,y,175],14,carbon)
  }
  bake(g);bake(leads)
  return (u:number,t:number,on:boolean,active:boolean,phase:number)=>{
    drive.emissiveIntensity=active?.24+.214*Math.sin(phase*tau):0
    led(power,on);led(link,on,active?mint:'#ffab54',active?.93+.38*Math.cos(t*tau):1)
    pulse(t*1.85,[active])
    leads.scale.z=(172+157*u)/172
  }
}

/** Compression crests advance while local air markers move back and forth. */
function pressure(root:T.Group) {
  const air=group(root)
  const arcs=Array.from({length:4},()=>{
    const g=group(air)
    const thin=new T.MeshBasicMaterial({color:ice,transparent:true,opacity:.45,depthWrite:false,blending:T.AdditiveBlending})
    const tint=new T.MeshBasicMaterial({color:0x84d6ff,transparent:true,opacity:.049,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
    const wave=turn(g,[[1,0],[46,-3],[90,-11],[126,-24],[156,-43]],tint)
    wave.castShadow=false
    ring(g,[0,0,-43],156,1.91,thin,68)
    return {g,thin,tint}
  })
  const dots=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshBasicMaterial({
    color:0xc8ecff,transparent:true,opacity:.53,depthWrite:false,blending:T.AdditiveBlending,
  }),96)
  dots.frustumCulled=false;air.add(dots)
  air.traverse(o=>{o.userData.pass=true})
  const transform=new T.Matrix4()
  const spacing=126
  return (origin:number,t:number,active:boolean)=>{
    air.visible=active
    if(!active)return
    air.position.z=origin
    arcs.forEach(({g,thin,tint},i)=>{
      const d=(t+i)%4,u=d/4,gain=smooth(u,0,.13)*(1-smooth(u,.54,1))
      const r=.84+.78*u
      g.scale.set(r,r,r);g.position.z=44+spacing*d
      thin.opacity=.41*gain;tint.opacity=.063*gain
    })
    for(let i=0;i<96;i++){
      const a=i%6*tau/6,d=28+Math.floor(i/6)*29,r=(i%2?71:119)+d*.15
      const phase=(t-d/spacing)*tau,amt=1-d/635,s=1.23+.96*amt*(1+Math.cos(phase))
      dots.setMatrixAt(i,transform.makeScale(s,s,s).setPosition(
        Math.cos(a)*r,Math.sin(a)*r,d+8*amt*Math.sin(phase),
      ))
    }
    dots.instanceMatrix.needsUpdate=true
  }
}

export function pa(j:Journey):Assembly {
  const root=body('pa')
  root.rotation.y=Math.PI/2
  const open=enclosure(root),speaker=transducer(root),signalPath=amplifier(root),wave=pressure(root)
  const slides=group(root)
  for(const y of [-228,228])rod(slides,[0,y,0],[0,y,173],7,alloy())
  slides.position.z=153
  bake(slides)
  return {root,update(v){
    const t=reveal(j,v),u=smooth(t,.29,1),active=j.broadcasting,phase=v.time*1.72
    const z=188+157*u
    open(t);speaker.diskSet.position.z=z
    slides.scale.z=(z-172)/173
    speaker.push(active?8.6*Math.sin(phase*tau):0)
    signalPath(u,v.time,v.emergency,active,phase)
    wave(Math.max(249,z),phase,active)
  }}
}
