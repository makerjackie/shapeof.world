import * as T from 'three'
import { bake, ball, box, group, mat, pipe, rod } from '../kit'
import { panel, type Path, screw, traffic } from '../communications/forms'
import type { P } from '../plan'
import { axial, copper, iron, services, slate } from './core'

/** The slot between the fin banks carries the insulated pair through the back plate. */
function exchanger(g:T.Group) {
  const levels=[288,258,228,198,168,84,54,24,-6,-36,-66,-96,-126,-156,-186,-216,-246,-276]
  const points:P[]=[]
  const fin=mat(0x7697a8,.29,.61),edge=mat(0x86b1c4,.38,.51)
  for(const [lo,hi] of [[153,303],[-294,98]]){
    for(let i=0;i<80;i++){
      const x=-289+i*5
      box(g,[x,(lo+hi)*.5,-165],[1.23,hi-lo,38],i%3?fin:edge)
    }
    for(const x of [-293,110])box(g,[x,(lo+hi)*.5,-165],[5,hi-lo,43],slate)
    for(const y of [lo,hi])box(g,[-91,y,-164],[414,5,46],0xacc3c6)
  }
  for(let i=0;i<levels.length;i++){
    const y=levels[i],a=i%2?-316:132,b=i%2?132:-316
    points.push([a,y,-165],[b,y,-165])
  }
  for(const x of [-311,121]){
    box(g,[x,126,-183],[18,54,19],iron)
    box(g,[x,126,-156],[22,44,3],slate)
    screw(g,[x,126,-153],4.8)
  }
  panel(g,[-170,126,-164],[251,47,8],8,3,0x3b535b)
  panel(g,[79,126,-164],[70,47,8],8,3,0x3b535b)
  for(const side of services) {
    const {x,outer,bore,jacket}=side
    axial(g,[x,126,-243],outer,159,jacket)
    axial(g,[x,126,-115],outer,97,jacket)
    axial(g,[x,126,-58],outer+1,15,iron)
    for(const z of [-48,-23])axial(g,[x,126,z],bore+6,11,0xb48c5b,6)
  }
  for(const z of [-300,-224])panel(g,[0,126,z],[79,42,9],11,2,slate)
  return points
}

function compressor(g:T.Group) {
  const unit=group(g,[247,-116,28])
  const steel=mat(0x9aa3a3,.37,.58),graphite=mat(0x25343a,.33,.28)
  rod(unit,[0,-159,0],[0,124,0],76,graphite,undefined,56)
  for(const [y,d] of [[-158,55],[124,73]])ball(unit,[0,y,0],[152,d,152],graphite,undefined,32)
  for(const y of [-143,83,91,124])rod(unit,[0,y-3,0],[0,y+3,0],78,y===83?steel:iron,undefined,56)
  for(const x of [-48,48])for(const z of [-52,52]){
    rod(unit,[x,-206,z],[x,-177,z],15,iron,undefined,18)
    rod(unit,[x,-177,z],[x,-164,z],9,steel,undefined,6)
  }
  box(unit,[0,-176,0],[139,8,136],graphite,4)
  panel(unit,[0,-59,72],[76,72,13],6,2,iron)
  panel(unit,[0,-59,79],[67,49,4],5,1,0xa3aaa4)
  for(let i=0;i<6;i++)box(unit,[-6,-42-i*6,82],[i===0?43:22+i*4,2,1],slate)
  for(const [x,z] of [[-23,22],[26,12]]){
    rod(unit,[x,143,z],[x,171,z],11,steel,undefined,18)
    rod(unit,[x,169,z],[x,178,z],10,copper,undefined,16)
  }
  // A small finned inverter module and its retained loom.
  panel(unit,[0,346,4],[175,145,113],10,4,iron)
  panel(unit,[0,346,62],[165,138,8],7,2,steel)
  for(let i=-8;i<=8;i++)box(unit,[i*8.8,346,76],[3.4,114,23],steel,1.4)
  for(const x of [-77,77])for(const y of [291,401])screw(unit,[x,y,67],3.2)
  pipe(unit,[[65,274,28],[73,241,28],[79,173,53],[73,81,78],[56,60,88],[34,60,88]],5.1,0x394047,undefined,23)
  box(unit,[22,58,73],[41,45,31],iron,5)
  // Metering device in this illustrative cooling-only flow.
  rod(unit,[-79,-15,-127],[-79,97,-127],21,0xbb8750,undefined,24)
  rod(unit,[-79,38,-127],[-79,83,-127],27,0x324a55,undefined,26)
  for(const y of [-11,31,90])rod(unit,[-79,y,-127],[-79,y+5,-127],22,steel,undefined,18)
}

export function loop(root:T.Group){
  const g=group(root)
  const coil=exchanger(g)
  compressor(g)
  const lines:Path[]=[
    {points:[[-19,126,-322],[-19,126,-2],[-19,174,-2],[102,174,-2],[102,125,31],[224,125,50],[224,60,50]],r:6.35,bend:27},
    {points:[[273,60,40],[273,128,40],[273,128,-99],[143,128,-99],[143,288,-99],coil[0]],r:6,bend:24},
    {points:coil,r:6.2,bend:15},
    {points:[coil.at(-1)!,[168,-276,-165],[168,-276,-99],[168,-130,-99]],r:4.3,bend:22},
    {points:[[168,-20,-99],[168,66,-99],[19,66,-99],[19,66,-2],[19,126,-2],[19,126,-322]],r:3.175,bend:22},
  ]
  const hot=mat(0xcb7544,.29,.44,{emissive:0xf36724,emissiveIntensity:0})
  hot.userData.live=true
  const brass=mat(copper,.34,.58)
  lines.forEach(({points,r,bend},i)=>pipe(g,points,r,i===1||i===2?hot:brass,'outdoor',bend,10))
  const marks:[number,number,number,number][]=[
    [0,1,0x85cffa,.25],[1,1,0xff9464,0],[3,1,0xffb36b,.62],[4,1,0x71e3fa,.29],
  ]
  for(let i=0;i<13;i++)marks.push([2,1,0xffab71,i/13])
  bake(g)
  const pulse=traffic(root,lines,marks)
  const all=lines.map(()=>true),none=lines.map(()=>false)
  return (time:number,working:boolean)=>{
    hot.emissiveIntensity=working?.43:0
    pulse(3*time,working?all:none)
  }
}
