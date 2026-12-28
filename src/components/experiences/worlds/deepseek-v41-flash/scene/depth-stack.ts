import type { DepthGraph, SceneProps } from '../contract'
import { badge, bead, finish, fraction, lead, panel, type Panel } from './depth-parts'
import { chip, cyan, gold, ice, peak, periwinkle, piece, solid } from './parts'
import { add, clamp, curve, tint, type Pick, type V } from './space'

const layer=(i:number):Pick=>['layer',i]
interface Rib {
  i:number
  center:V
  direction:number
  port:V
  tail:V
}

function geometry(aspect:number) {
  const tall=aspect<.79, fold=!tall && aspect<1.2
  const ratio=tall ? 1/aspect : aspect
  const step=fold ? .786*aspect : clamp(.556*ratio/2.28,.556,.94)
  const pitch=fold ? .474 : clamp(1.102/ratio,.527,.74)
  const half=5.5*pitch
  const height=fold ? 1.84 : clamp(5.01/ratio-.81,.71,3.39)
  const ribs:Rib[]=Array.from({length:40},(_,i)=>{
    const second=i>=20
    const direction=fold && second ? -1 : 1
    const t=fold ? (second ? 39-i : i)/19 : i/39
    const u=fold ? (t-.5)*19*step : (i-19.5)*step+(second ? .441 : -.441)
    const v=fold ? direction*(half+1.55+height*Math.sin(Math.PI*t)**2)
      : -height*Math.cos(2*Math.PI*t)
    const z=Math.sin(Math.PI*2*t+.34)*1.387+direction*.28
    const center:V=[u,v,z]
    return {
      i,center,direction,
      port:add(center,[0,direction*(half+.414),.24]),
      tail:add(center,[0,-direction*(half+.321),.14]),
    }
  })
  return {ribs,fold,tall,step,pitch,half}
}
type Geometry=ReturnType<typeof geometry>

/** Arrowheads attach to the actual transfer from one layer to its successor.
 * All three components are local coordinates, including for a folded turn. */
function arrow(view:Panel, a:V, b:V, color:number, pen:number, pick?:Pick, big=false) {
  const dx=b[0]-a[0], dy=b[1]-a[1], length=Math.hypot(dx,dy)
  if (!length) return
  const x=dx/length, y=dy/length
  const center:V=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2+.139]
  const w=Math.min(big ? .32 : .262,length*.405)
  const wing=(side:number)=>add(center,[-x*w*.497-y*w*side,-y*w*.497+x*w*side,0])
  const tip=add(center,[x*w*.54,y*w*.54,0])
  lead(view,[wing(-.688),tip,wing(.688)],color,pen,.988,undefined,pick)
}

/** The moving lead joins whole-layer ports, one dependency per layer.
 * There are deliberately no edges from coordinate i to coordinate i of
 * the next layer. Even neighbouring vectors include dense transformations. */
function rail(view:Panel, g:Geometry, from:V, to:V, selected:number) {
  const {ribs,fold}=g
  for (const rib of ribs) {
    const {port:b,i}=rib
    const a=i===0 ? from : ribs[i-1].port
    const interval:[number,number]=[i/41,(i+1)/41]
    const active=i===selected || i===selected+1
    const color=i===0 || active ? gold : i<20 ? cyan : periwinkle
    const line=i===20 && fold
      ? curve(a,add(a,[1.63,0,.52]),add(b,[1.63,0,.52]),b,30)
      : [a,b]
    lead(view,line,color,active ? 2.728 : i===20 ? 2.38 : 1.91,.88,interval,layer(i))
    if (active || i%5===0) {
      const a=line.length===2 ? line[0] : line[14]
      const b=line.length===2 ? line[1] : line[16]
      arrow(view,a,b,active ? 0xffebaa : ice,active ? 2.63 : 1.647,layer(i))
    }
  }
  lead(view,[ribs[39].port,to],gold,1.96,.91,[40/41,1])
  arrow(view,ribs[39].port,to,0xffe7b4,2.155)
}

function row(view:Panel, g:Geometry, rib:Rib, values:readonly number[], max:number, active:boolean, cut:boolean) {
  const {i,center,port,tail}=rib
  const pick=layer(i)
  const tinting=active ? gold : cut ? ice : i<20 ? cyan : periwinkle
  const cap=Math.min(g.step,g.pitch)*(active ? .968 : .889)
  const origin=add(center,[0,0,active ? .89 : 0])
  const beam=active ? .226 : .153
  const length=g.half*2+.68
  // The spine belongs to the holder. It has no pulse and carries no scalar.
  const dim:V=view.tall ? [length,beam,.086] : [beam,length,.086]
  // A tilted, eight-unit holder can project toward the eye by .7 units.
  // Place its front edge behind even the back face of the two end spheres.
  solid(view.m,view.point(add(center,[0,0,-1.139])),dim,tint(tinting,active ? .41 : .23),{back:true,pick})
  solid(view.m,view.point(port),[.218,.208,.152],tinting,{pick})
  const rear=center[2]-.504
  lead(view,[[port[0],port[1],rear],[tail[0],tail[1],rear]],tinting,
    active ? 1.76 : 1.05,active ? .79 : .38,undefined,pick)
  values.forEach((x,k)=>{
    const t=fraction(k,values.length)
    const point=add(origin,[0,-g.half*t,.584*(1-t*t)])
    bead(view,point,x,max,cap,(i+1)/41,pick,active ? gold : undefined)
  })
}

/** Enlarge the two dependencies on either side of the layer under the
 * pointer. E is the initial embedding and RMS the final normalization.
 * At an endpoint neither of those is an invented extra layer. */
function sequence(view:Panel, g:Geometry, selected:number, labels:V[]) {
  const {fold,tall,ribs}=g
  const w=fold ? 1.75 : 2.134
  const h=fold ? .854 : 1.027
  const pitch=fold ? 2.635 : tall ? 2.07 : 3.382
  const span=tall ? h : w
  const limit=pitch+span+.127
  const clear=tall ? 2.21 : 1.176
  const v=fold ? 0 : Math.min(
    Math.min(...ribs.map(r=>r.tail[1]))+.32,
    ...labels.filter(q=>Math.abs(q[0])<limit).map(q=>q[1]-clear))
  const middle:V=[0,v,1.718]
  const tag=(at:number)=>at<0 ? 'E' : at>=40 ? 'RMS' : 'L'+at
  for (const step of [-1,0,1]) {
    const i=selected+step
    const pick=i<0 || i>=40 ? undefined : layer(i)
    const point=add(middle,[pitch*step,0,0])
    badge(view,point,tag(i),w,h,step===0 ? gold : i<20 ? 0x19615d : 0x444881,pick,step===0)
    if (step<1) {
      const a=add(point,[span*.474,0,-.02]), b=add(point,[pitch-span*.474,0,-.02])
      lead(view,[a,b],gold,1.772,.942)
      arrow(view,a,b,0xffe4ad,2.687,undefined,true)
    }
  }
}

/** Snap the label to a free lane if the selected layer neighbours an
 * endpoint. Keep all four architecture landmarks present at every step. */
function captions(view:Panel, g:Geometry, selected:number, cut:number, changes:boolean) {
  const {ribs,tall,fold}=g
  const marks=new Set([0,19,20,39,selected]), labels:V[]=[]
  const w=fold ? 1.66 : 1.783, h=fold ? .768 : .852
  const advance=tall ? h+.193 : w+.22
  const far=(i:number)=>i===0 || i===39
  const side=(i:number)=>fold ? (far(i) ? 1 : -1) : i===0 || i===20 ? 1 : -1
  const slot=(i:number)=>ribs[i].tail[0]+side(i)*(tall ? .053 : .514)
  for (const i of marks) {
    const active=i===selected
    const {tail,direction:s}=ribs[i]
    const bank=ribs.filter(r=>r.direction===s)
    const a=i<20 ? 0 : 20, b=a+19
    const left=Math.min(slot(a),slot(b)), right=Math.max(slot(a),slot(b))
    const u=i===a || i===b ? slot(i) : clamp(tail[0],left+advance,right-advance)
    const near=bank.filter(r=>Math.abs(r.tail[0]-u)<advance*.61+.2)
    const lane=Math.min(...near.map(r=>s*r.tail[1]),s*tail[1])
    const q:V=[u,s*(lane-(tall ? 1.08 : .659)),tail[2]+.57]
    labels.push(q)
    const color=active ? gold : i<20 ? 0x19615d : 0x484c89
    badge(view,q,'L'+i,w,h,color,layer(i),active)
    lead(view,[tail,[tail[0],q[1],tail[2]],q],active ? gold : ice,active ? 1.94 : .98,.79,undefined,layer(i))
  }
  sequence(view,g,selected,labels)
  if (changes) {
    const v=Math.max(...ribs.map(r=>r.port[1]))+(tall ? 1.778 : 1.03)
    badge(view,[0,v,.88],cut<0 ? 'Δ' : 'Δ L'+cut,cut<0 ? 1 : 2.46,.883,0x535d7e,
      cut<0 ? undefined : layer(cut))
  }
}

/** Allow the chip to clear the wave even on screen ratios between presets. */
function terminal(g:Geometry, i:0|39, w:number, h:number):V {
  const {ribs,tall,fold}=g
  const {port,direction:s}=ribs[i]
  const du=(tall ? h : w)*.55
  const dv=(tall ? w : h)*.59
  const u=port[0]+(i===0 || fold ? 1 : -1)*du*.91
  const crowd=ribs.filter(r=>r.direction===s && Math.abs(r.port[0]-u)<du+.193)
  const v=Math.max(...crowd.map(r=>s*r.port[1]))+dv+.163
  return [u,s*v,port[2]+.88]
}

export function stack(p:SceneProps, graph:DepthGraph, aspect:number) {
  const g=geometry(aspect), view=panel(g.tall)
  const values=graph.differences ?? graph.outputs
  const max=peak(values.map(peak))
  for (const rib of g.ribs) {
    row(view,g,rib,values[rib.i],max,rib.i===p.layer,rib.i===graph.cut)
  }
  captions(view,g,p.layer,graph.cut,!!graph.differences)
  const width=g.fold ? 2.72 : 3.256
  const entry=terminal(g,0,width,width*.63)
  const top=p.candidates[0]
  const exit=terminal(g,39,width,width*.439)
  chip(view.m,p,view.point(entry),width,false)
  badge(view,exit,piece(top.text),width,width*.439,gold,['candidate',top.id],true)
  rail(view,g,entry,exit,p.layer)
  return finish(view,g.ribs[p.layer].center,.434)
}
