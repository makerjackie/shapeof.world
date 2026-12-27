import * as T from 'three'
import { bake, group, mat, mesh, rod, type Ink } from '../kit'
import { canvas, disk, gold, type Host, ink, panel, screw, tau } from '../communications/forms'
import type { P } from '../plan'

export const frost=0xe9eee5, paint=0xe0d6c3, carbon=0x20323b, signal=0xbf96ff, ice=0x7ce3ff
export const alloy=()=>mat(0x9ba6a9,.32,.67)
export const dark=()=>mat(0x29343e,.33,.48)

export function ring(g:Host,p:P,r:number,wire:number,m:Ink,n=64,arc=tau){
  return mesh(g,new T.TorusGeometry(r,wire,8,n,arc),m,p)
}

/** Sections of revolution about the local +Z axis. Profiles are [radius, depth]. */
export function turn(g:Host,profile:[number,number][],finish:Ink,arc=tau,start=0,n=68) {
  const points=profile.map(([r,z])=>new T.Vector2(r,z))
  const shape=new T.LatheGeometry(points,n,start,arc)
  shape.rotateX(Math.PI/2)
  const shell=mesh(g,shape,finish)
  return shell
}

export function collar(g:Host,z:number,r:number,h:number,hole:number,finish:Ink,arc=tau,start=0) {
  const b=Math.min(1.3,h*.21,(r-hole)*.18),a=z-h*.5,c=z+h*.5
  return turn(g,[[hole,a+b],[hole+b,a],[r-b,a],[r,a+b],[r,c-b],[r-b,c],[hole+b,c],[hole,c-b],[hole,a+b]],finish,arc,start)
}

/** Fade a removable skin after moving it clear. Each skin owns its batch materials. */
export function removable(target:T.Group) {
  bake(target)
  const surfaces=new Set<T.Material>()
  target.traverse(o=>{
    if(o instanceof T.Mesh) {
      if(!o.material.vertexColors&&!o.material.userData.live)o.material=o.material.clone()
      surfaces.add(o.material)
    }
  })
  return (fraction:number)=>{
    target.visible=fraction>.003
    for(const m of surfaces){
      const fade=fraction<.997
      if(m.transparent!==fade){
        m.transparent=fade;m.depthWrite=!fade;m.needsUpdate=true
      }
      m.opacity=fraction
    }
  }
}

/** Generic solder mask. The gold pads and printed paths are decoration, not a circuit schematic. */
export function board(g:Host,at:P,w:number,h:number,color='#20575c'){
  const face=group(g,at)
  panel(face,[0,0,-1.8],[w,h,3.2],5,1,color)
  const scale=Math.min(2.5,640/Math.max(w,h))
  const {ctx:c,map}=canvas(Math.ceil(w*scale),Math.ceil(h*scale))
  c.scale(c.canvas.width/w,c.canvas.height/h)
  c.fillStyle=color;c.fillRect(0,0,w,h)
  const via=(x:number,y:number)=>{
    c.fillStyle='#b39264';c.beginPath();c.arc(x,y,1.34,0,tau);c.fill()
    c.fillStyle='#122a33';c.beginPath();c.arc(x,y,.7,0,tau);c.fill()
  }
  for(let i=0;i<Math.round(w*h/2050);i++){
    const x=w*(.5+.42*Math.sin(i*17.593)),y=h*(.5+.417*Math.cos(i*8.278))
    const dx=i%2?1:-1,dy=i%3?1:-1
    c.lineWidth=.9;c.strokeStyle=i%2?'#397977':'#417876'
    for(let k=0;k<5;k++){
      const a=x+k*2.7*dx,b=y-k*2.7*dy
      c.beginPath();c.moveTo(a,y+dy*5);c.lineTo(a,b);c.lineTo(a+dx*12,b-dy*12)
      c.lineTo(a+dx*31,b-dy*12);c.stroke()
      if(k%2)via(a+dx*31,b-dy*12)
    }
  }
  c.strokeStyle='#94bab0';c.lineWidth=.82
  c.strokeRect(4.5,4.5,w-9,h-9)
  for(let x=18;x<w-14;x+=7)via(x,9.5)
  mesh(face,new T.PlaneGeometry(w-4,h-4),mat('#ffffff',.51,.18,{map}),[0,0,0])
  for(const i of [-1,1])for(const j of [-1,1]){
    const x=i*(w/2-10),y=j*(h/2-10)
    disk(face,[x,y,.3],6.25,.58,gold)
    screw(face,[x,y,.63],4)
    rod(face,[x,y,-3],[x,y,-13],4.1,ink)
  }
  return face
}
