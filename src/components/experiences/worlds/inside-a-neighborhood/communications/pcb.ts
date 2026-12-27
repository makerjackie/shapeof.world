import * as T from 'three'
import { box, group, mat, mesh, rod, type Ink } from '../kit'
import { badge, canvas, disk, gold, type Host, ink, ivory, panel, screw, solder, steel, tau } from './forms'

/** Printed traces, test pads and silk screen on the solder mask. Origin is the board face. */
export function pcb(parent:Host,w:number,h:number,z:number,key:string) {
  const g=group(parent,[0,0,z],key),col=key==='switch'?'#195065':'#126353'
  box(g,[0,0,-1.08],[w,h,2],col,.75)
  const {ctx:c,map}=canvas(768,Math.round(768*h/w))
  c.scale(768/w,768/w)
  c.fillStyle=col;c.fillRect(0,0,w,h)
  const via=(x:number,y:number)=>{
    c.fillStyle='#d5ae67';c.beginPath();c.arc(x,y,.69,0,tau);c.fill()
    c.fillStyle='#0e3d3d';c.beginPath();c.arc(x,y,.29,0,tau);c.fill()
  }
  c.lineWidth=.42
  for(let j=0;j<34;j++)for(let i=0;i<6;i++){
    const x=w*.5+Math.sin(j*13.6)*w*.43+i*.98,y=h*.5+Math.cos(j*2.29)*h*.41+i*.63
    const sx=j%3?1:-1,sy=j%2?-1:1
    c.strokeStyle=key==='switch'?'#4f888e':j%2?'#529575':'#2f8979'
    c.beginPath();c.moveTo(x,y);c.lineTo(x+sx*12,y)
    c.lineTo(x+sx*17,y+sy*5);c.lineTo(x+sx*17,y+sy*(11+i*1.37));c.stroke()
    if(i%2)via(x,y)
  }
  c.lineWidth=.32;c.strokeStyle='#dbdecf'
  c.strokeRect(2.5,2.5,w-5,h-5)
  c.fillStyle='#dddccd';c.font='bold 3px monospace'
  c.fillText(key==='ont'?'GPON     02':key==='switch'?'GE  05':'RF     03',14,10)
  for(let i=0;i<49;i++)via(w*i/51+4.4,h-3.6)
  mesh(g,new T.PlaneGeometry(w-1.2,h-1.2),mat(0xffffff,.43,.16,{map}),[0,0,0])
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=a*(w*.5-6),y=b*(h*.5-6)
    disk(g,[x,y,.13],4,.4,gold)
    screw(g,[x,y,.35],2.57)
  }
  return g
}

/** Top view IC package with an exposed thermal pad or finned sink. */
export function chip(g:Host,x:number,y:number,w:number,h:number,sink=false) {
  const p=group(g,[x,y,0])
  box(p,[0,0,1.85],[w,h,3.4],'#21282c',.68)
  for(const a of [-1,1]){
    for(let i=1;i<w/1.7;i++)box(p,[1.7*i-w*.5,a*(h*.5+.21),.67],[1,2.63,1.08],solder)
    for(let i=1;i<h/1.7;i++)box(p,[a*(w*.5+.21),1.7*i-h*.5,.67],[2.63,1,1.08],solder)
  }
  if(sink){
    const metal=mat('#899ba2',.31,.64)
    box(p,[0,0,4.21],[w-2,h-2,1.4],metal,.45)
    for(let i=0;i<9;i++)box(p,[(i-4)*(w-5)/8,0,8.46],[1.65,h-3.34,7.1],metal,.57)
  }else{
    disk(p,[-w*.5+2,h*.5-2,3.65],.75,.28,'#849293',10)
    for(let i=0;i<3;i++)box(p,[-.06*w,-h*.11+i*1.6,3.62],[w*(.52-.075*i),.53,.16],'#56666c')
  }
}

export function caps(g:Host,x:number,y:number,count:number,vertical=false) {
  for(let i=0;i<count;i++){
    const p=group(g,[x+(vertical?0:i*10.9),y+(vertical?i*10.9:0),0])
    const h=11+i%2*2.4
    disk(p,[0,0,h*.5],4.33,h,'#162833',18)
    disk(p,[0,0,h*.86],4.39,1.1,'#ae965e',18)
    disk(p,[0,0,h],3.86,.68,solder,18)
    for(const a of [-1,1])box(p,[0,0,h+.39],[5.5,.41,.16],steel).rotation.z=a*.78
  }
}

/** Surface-mount passives in rows. */
export function parts(g:Host,x:number,y:number,n:number,vertical=false) {
  const row=group(g,[x,y,0])
  if(vertical)row.rotation.z=tau/4
  for(let i=0;i<n;i++) {
    box(row,[i*3.53,0,.52],[2.13,5.14,.9],solder)
    box(row,[i*3.53,0,1.2],[2.21,3.27,1.35],i%3?'#cb985f':'#393d40')
  }
}

export function shield(g:Host,x:number,y:number,w:number,h:number){
  const silver=mat('#9ca5aa',.36,.6)
  panel(g,[x,y,4],[w,h,8],2.5,.75,silver)
  panel(g,[x,y,8],[w-1.6,h-1.6,1.28],1.9,.4,mat('#bcc5ca',.32,.58))
  for(let i=0;i<4;i++)for(let k=0;k<2;k++)disk(g,[x+w*.5-4.5-k*3,y+h*.5-5-3*i,8.66],.92,.3,ink,8)
}

/** A shielded Ethernet jack, front mouth centred at y=0. Plug extends towards −y. */
export function jack(parent:Host,x:number,y:number,z:number,c?:Ink,pick='ethernetDetail'){
  const g=group(parent,[x,y,z],pick)
  box(g,[0,9.2,0],[19.6,18.9,15.35],mat('#b6b8b4',.31,.62),.78)
  box(g,[0,-.66,0],[16.9,1.05,13.18],'#34414a',.38)
  box(g,[0,-1.21,-.65],[13.03,.44,8.85],'#0c1418')
  box(g,[0,-1.21,4.65],[6.1,.44,2.04],'#0c1418')
  for(let i=0;i<8;i++){
    const a=(i-3.5)*1.22
    box(g,[a,-1.52,-3.41],[.53,.32,2.54],gold)
    box(g,[a,19.39,-6.85],[.55,2.68,1.21],solder)
  }
  for(const a of [-1,1])box(g,[a*6,-1.25,4.7],[3.28,.77,1.91],a===1?'#e4a132':'#89b37a')
  if(c){
    box(g,[0,-4.46,0],[12,6.6,9.6],'#b7c7c7',.5)
    box(g,[0,-8,5.36],[4.8,13,1.36],'#d4dcdd',.57).rotation.x=-.24
    box(g,[0,-11.4,0],[13.8,9,10.74],c,2.74)
    rod(g,[0,-15,0],[0,-24,0],4.59,c)
    for(let i=0;i<3;i++)rod(g,[0,-16-i*3,0],[0,-17.78-i*3,0],5.4-i*.3,c)
  }
}

export function plug(g:Host,x:number,y:number,z:number){
  const socket=group(g,[x,y,z])
  box(socket,[0,5.5,0],[13,12,12],ink,1.3)
  rod(socket,[0,-2,0],[0,0,0],4.25,solder)
  rod(socket,[0,-15,0],[0,-1,0],5.4,ink)
  for(let i=0;i<4;i++)rod(socket,[0,-15-i*1.74,0],[0,-16-i*1.74,0],3.95-.4*i,steel)
}

export function legends(g:Host,x:number,y:number,z:number,labels:string[],pitch:number,white=false) {
  const w=labels.length*pitch
  badge(g,[x,y,z],w,6,(c,W,H)=>{
    c.fillStyle=white?ivory:'#35424b';c.font='bold '+Math.round(H*.74)+'px sans-serif'
    c.textAlign='center';c.textBaseline='middle'
    labels.forEach((s,i)=>c.fillText(s,(i+.5)*W/labels.length,H*.5))
  })
}
