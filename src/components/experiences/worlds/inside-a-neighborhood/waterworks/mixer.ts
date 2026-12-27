import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod } from '../kit'
import { bound, lerp } from '../model'
import type { Journey } from '../journey'
import type { Frame } from '../plan'
import { axial, down, grid, metalwork, ring, section, sector, Specks, tau, type Host, type Metals } from './form'

/** Topology of the section in the shower wall. Local x increases towards the cold inlet. */
const riser=-.096
const cold=new T.Color('#28bce8'),warm=new T.Color('#f3a14f'),hot=new T.Color('#ff5937')
function tint(target:T.Color,temp:number){
  if(temp<=39)target.copy(cold).lerp(warm,bound((temp-22)/17))
  else target.copy(warm).lerp(hot,bound((temp-39)/12))
}

function handle(parent:Host,m:Metals,sign:number) {
  const g=group(parent,[sign*.122,0,0],'mixer')
  if(sign<0)g.rotation.y=Math.PI
  const mark=sign<0?m.hot:m.cold
  const length=.041
  rod(g,[0,0,0],[length,0,0],.0328,m.nickel,undefined,56)
  rod(g,[.001,0,0],[.004,0,0],.0333,m.seal,undefined,56)
  rod(g,[.005,0,0],[.008,0,0],.0336,mark,undefined,56)
  rod(g,[.036,0,0],[.0395,0,0],.0334,m.steel,undefined,56)
  rod(g,[length,0,0],[length+.001,0,0],.0274,m.nut,undefined,48)
  rod(g,[length+.001,0,0],[length+.0021,0,0],.0255,m.nickel,undefined,48)
  for(let k=0;k<44;k++){
    const a=tau*k/44
    const y=.0328*Math.cos(a),z=.0328*Math.sin(a)
    box(g,[.025,y,z],[.017,.0015,.0014],m.steel,.00047).rotation.x=a
    if(k%2===0)box(g,[.0115,y,z],[k%6?.0029:.005,.0007,.00071],m.nut).rotation.x=a
  }
  box(g,[.024,.033,0],[.016,.006,.0105],m.nut,.0025)
  box(g,[.024,.036,0],[.013,.0008,.0053],mark,.00035)
  bake(g)
  return g
}

function wall(parent:Host) {
  const g=group(parent,undefined,'wall')
  box(g,[0,.024,-.142],[.414,.287,.049],'#b7ae9d',.001)
  const cuts=[[-.207,-.128],[-.080,-.024],[.024,.080],[.128,.207]]
  for(const [i,[a,b]] of cuts.entries()) {
    // The removed strip of facing exposes the two wall feeds and the riser.
    const x=(a+b)*.5
    box(g,[x,.024,-.096],[b-a,.287,.044],'#acaca2',.00065)
    for(let k=0;k<2;k++){
      const tile=mat((i+2*k)%3===1?'#b5c8bf':'#bdd0ca',.25,.13)
      box(g,[x,.024+(k-.5)*.1435,-.071],[b-a,.1415,.007],tile,.0008)
    }
  }
  for(const x of [-.104,0,.104]){
    box(g,[x,-.072,-.096],[.048,.095,.044],'#acaca2')
    box(g,[x,-.0715,-.071],[.048,.093,.007],'#bdcbc5',.0008)
    box(g,[x,.072,-.117],[.048,.191,.002],'#6b797b')
  }
}

function conduit(parent:Host,m:Metals,side:number) {
  const x=.104*side
  const g=group(parent,[x,0,riser],side===0?'shower':side<0?'hotTee':'coldTee')
  const c=side===0?m.brass:side<0?m.hot:m.cold
  const radius=side===0?.011:.013
  const path=[down(.1675),down(.014)]
  section(g,path,radius,radius-.0024,m.nickel,m.bore,m.nickel,m.cover)
  for(const y of [.15,.050]) {
    section(g,[down(y+.006),down(y-.006)],radius+.0025,radius,m.steel,m.nut,m.nickel)
    section(g,[down(y+.0015),down(y-.0015)],radius+.0028,radius+.002,c,m.nut,c)
  }
  pipe(g,[[0,.018,0],[0,0,0],[0,0,.081]],radius,m.nickel,undefined,.015,24)
  rod(g,[0,0,-.0135],[0,0,.004],.023,m.nut,undefined,32)
  rod(g,[0,0,.002],[0,0,.007],.021,m.nickel,undefined,32)
  rod(g,[0,0,.008],[0,0,.022],.017,m.brass,undefined,6)
  rod(g,[0,0,.021],[0,0,.060],.0155,m.steel,undefined,24)
  rod(g,[0,0,.049],[0,0,.072],.019,m.nickel,undefined,24)
  for(const z of [.023,.055])rod(g,[0,0,z],[0,0,z+.004],.0195,c,undefined,24)
}

function seats(parent:Host,m:Metals) {
  const path=[axial(-.122),axial(.122)]
  section(parent,path,.033,.030,m.nickel,m.bore,m.nickel,m.cover,48)
  section(parent,path,.030,.0287,m.brass,m.nut,m.brass,undefined,42)
  for(const side of [-1,1]){
    const sleeve=(a:number,b:number,r:number,j:number,k:T.Material)=>{
      const run=side>0?[axial(a),axial(b)]:[axial(-b),axial(-a)]
      section(parent,run,r,j,k,m.nut,k)
    }
    sleeve(.035,.042,.0287,.014,m.brass)
    sleeve(.041,.043,.0287,.015,m.nut)
    sleeve(.035,.036,.0168,.013,m.seal)
    sleeve(.113,.123,.033,.009,m.steel)
    for(const x of [.049,.089,.112]){
      ring(parent,side*x,0,.0278,.0011,m.brass)
    }
    rod(parent,[side*.107,0,0],[side*.123,0,0],.021,m.nut,undefined,32)
    rod(parent,[side*.102,0,0],[side*.114,0,0],.014,m.brass,undefined,24)
    rod(parent,[side*.068,0,0],[side*.105,0,0],.0042,m.steel)
    for(let k=0;k<8;k++)ring(parent,side*(.087+k*.0019),0,.00434,.00046,m.nickel,false)
    ring(parent,.118*side,0,.0326,.0015,m.nickel,false)
  }
}

function spring(parent:Host,x:number,m:Metals) {
  const g=group(parent,[x,0,0])
  const points=Array.from({length:135},(_,i)=>{
    const t=i/134,a=tau*t*8.5
    return new T.Vector3(.05*t,.0105*Math.cos(a),.0105*Math.sin(a))
  })
  mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points),136,.0014,7,false),m.nickel)
  return g
}

function cartridge(parent:Host,m:Metals) {
  const body=group(parent,undefined,'mixer')
  const left=spring(parent,-.102,m),right=spring(parent,.052,m)
  // The sensor lies in the mixed stream. The paired lands slide together between their seats.
  rod(body,[-.073,0,0],[.073,0,0],.0033,m.nickel)
  for(const sign of [-1,1]){
    const disk=(a:number,b:number,r:number,k:T.Material)=>
      rod(body,[a*sign,0,0],[b*sign,0,0],r,k,undefined,34)
    disk(.023,.026,.018,m.brass)
    disk(.026,.027,.0175,m.seal)
    disk(.021,.023,.011,m.steel)
    disk(.047,.052,.0127,m.brass)
    disk(.043,.048,.007,m.nut)
    disk(.014,.019,.0078,m.nut)
    ring(body,.020*sign,0,.005,.00095,m.nickel,false)
    ring(body,.024*sign,0,.0178,.00065,m.nickel,false)
  }
  const copper=mat('#ba6f3c',.28,.79)
  rod(body,[-.016,0,0],[.016,0,0],.0095,copper,undefined,36)
  for(let i=-2;i<=2;i++)ring(body,.004*i,0,.0094,.00066,m.brass,false)
  bake(body)
  return (fraction:number)=>{
    const shift=(fraction-.5)*.016
    body.position.x=shift
    left.scale.x=1+shift/.05
    right.position.x=.052+shift
    right.scale.x=1-shift/.05
  }
}

function streams(parent:Host){
  // Cut through the centre of each riser. The silver edges are the actual tube walls.
  const pipes=[-1,0,1].map(side=>{
    const radius=side===0?.0085:.01045
    const ink=mat('#ffffff',.23,.21,{transparent:true,opacity:.75,depthWrite:false})
    const tube=mesh(parent,grid(2,2,(i,k)=>[side*.104+(i?1:-1)*radius,k?.1675:.014,riser+.0002]),ink,
      undefined,side===0?'shower':side<0?'hotTee':'coldTee')
    tube.renderOrder=3
    return ink
  })
  const fill=[-1,0,1].map(side=>{
    const a=side===0?-.035:side<0?-.113:.042,b=side===0?.035:side<0?-.042:.113
    const ink=mat('#ffffff',.24,.14,{transparent:true,opacity:.65,depthWrite:false,side:T.DoubleSide})
    const tube=sector(parent,[axial(a),axial(b)],.0285,ink,0,Math.PI,28,true)
    tube.renderOrder=1
    return ink
  })
  const beads=new Specks(parent,155,new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.91,depthWrite:false}))
  beads.mesh.renderOrder=4
  const inlet=new T.Color(),mixed=new T.Color(),marker=new T.Color(),white=new T.Color('#ffffff')
  return (v:Frame,temp:number,target:number,fraction:number)=>{
    beads.size=v.mobile?1+.36*bound((v.distance-.36)/.43):1
    const live=v.flows.shower>.001
    const rate=live?bound(v.flows.shower/9,.35,1.8):0
    tint(inlet,temp)
    tint(mixed,target)
    for(let side=-1;side<=1;side++){
      const paint=side===0?mixed:side<0?inlet:cold
      const weight=side===0?1:side<0?fraction:1-fraction
      pipes[side+1].color.copy(paint)
      fill[side+1].color.copy(paint)
      pipes[side+1].emissive.copy(paint).multiplyScalar(live?.33:.08)
      fill[side+1].emissive.copy(paint).multiplyScalar(live&&weight>0?.27:.08)
      if(!live||weight<.0005)continue
      marker.copy(paint).lerp(white,.47)
      const n=Math.ceil(8*Math.sqrt(weight))
      for(let k=0;k<n;k++){
        const f=(v.time*rate*(.29+weight*.57)+k/n)%1
        const y=side===0?lerp(.027,.166,f):lerp(.166,.027,f)
        beads.add(side*.104+.0012*Math.sin(14*f),y,riser+.001,.0014,.0038,.0014,0,marker)
      }
      if(side===0)continue
      const x=side*.035,shift=(fraction-.5)*.016
      const halfGap=weight*.008
      const slot=(x+(side*.027+shift))*.5
      const r=Math.min(.00124,halfGap*.44)
      for(const sign of [-1,1]){
        for(let k=0;k<=n*2;k++){
          const f=(v.time*rate*(.42+weight*.64)+k/(n*2+1))%1
          if(f<.56){
            const u=f/.56
            beads.add(lerp(side*.099,slot,u),sign*(.010+.002*Math.sin(4.9*u)),.009-.006*u,
              .0024,.0012,.0013,0,marker)
          }else if(f<.71) {
            const u=(f-.56)/.15
            beads.add(slot,sign*lerp(.009,.022,u),.002,r,r*1.55,r,0,marker)
          }else{
            const u=(f-.71)/.29
            beads.add(lerp(slot,0,u),sign*(.022-.003*u),.003-.016*u,r*1.65,r,r,0,marker)
          }
        }
      }
    }
    beads.show()
  }
}

export function mixer(parent:Host,j:Journey){
  const root=group(parent,[5.785,1.03,-1.87],'mixer')
  root.rotation.y=-Math.PI/2
  const shell=group(root),m=metalwork()
  wall(shell)
  for(const side of [-1,0,1])conduit(shell,m,side)
  seats(shell,m)
  bake(shell)
  handle(root,m,-1)
  const knob=handle(root,m,1)
  const shuttle=cartridge(root,m)
  const water=streams(root)
  return {root,update(v:Frame){
    const hotShare=bound((39-18)/Math.max(.1,j.d.hot-18))
    knob.rotation.x=v.flows.shower>0?1.14:.22
    shuttle(hotShare)
    water(v,j.d.hot,j.w.outletTemp,hotShare)
  }}
}
