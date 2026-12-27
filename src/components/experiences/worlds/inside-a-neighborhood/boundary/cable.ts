import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly, P } from '../plan'
import { bake, box, group, mat, mesh, rod, shade, type Ink } from '../kit'
import { TAU } from '../flat/forms'
import { signal, tube } from './parts'
import { chips, inletStreet, type Finish } from './street'

function sheath(g:T.Group,data:boolean,r:number,inner:number){
  const conduit=mat(data?'#594f7d':'#b45829',.39,.13)
  const ridge=mat(data?'#786699':'#d88239',.41,.14)
  const jacket=mat('#202c35',.54,.19)
  const outer=data?.0244:.0375
  // Longitudinal window in the protective duct, then two steps in the jacket.
  for(const [a,b]of [[-1.39,-.49],[1.106,1.39]]){
    tube(g,a,b,r,inner,conduit)
    tube(g,a+.001,b-.001,inner-.001,outer+.0005,'#22222b')
  }
  tube(g,-.49,1.106,r,inner,conduit,[2.37,1.95])
  for(const x of [-1.006,-.98,-.957,-.935,-.913,-.89,-.865,-.843]){
    tube(g,x,x+.018,r+.008,r-.001,ridge)
  }
  for(const x of [-.518,1.116])tube(g,x,x+.018,r+.007,r,ridge)
  for(const [a,b]of [[-1.39,-.142],[.938,1.39]]){
    tube(g,a,b,outer,outer-.004,jacket)
    tube(g,a-.0003,b+.0003,outer-.004,0,'#3a434c')
  }
  for(const [a,b] of [[-.143,-.072],[.846,.939]]){
    tube(g,a,b,outer-.003,outer-.006,data?'#d8cda6':'#89765e')
    tube(g,a,b,outer-.006,0,'#3c4145')
    for(let i=0;i<5;i++){
      const x=a+.004+.012*i
      tube(g,x,x+.002,outer-.002,outer-.003,data?'#e5c76f':'#bd9761',undefined,.0005)
    }
  }
  for(const [a,b] of [[-.49,-.156],[.951,1.11]]){
    for(const u of [-.41,.41]){
      box(g,[(a+b)*.5,outer*Math.sin(u),outer*Math.cos(u)],[b-a,.002,.001],data?'#bb9aca':'#e59b49')
    }
  }
}

function strand(g:T.Group,p:P[],r:number,c:Ink,sides=10,n=18) {
  const curve=new T.CatmullRomCurve3(p.map(q=>new T.Vector3(...q)))
  mesh(g,new T.TubeGeometry(curve,n,r,sides),c)
}

function powerCore(g:T.Group,index:number) {
  const y=index*.0146,z=index===0?.0175:-.0088
  const dy=.021+index*.074,dz=index===0?.113:.081
  const a=.184+.026*index,b=.626-.046*index
  const jacket=mat('#303b41',.37,.15),copper=mat('#ea9152',.259,.69)
  for(const [k,x1,x2]of [[0,-.076,a-.074],[1,.852,b+.076]]){
    const d=k?-1:1
    strand(g,[[x1,y,z],[x1+.04*d,y+.2*(dy-y),z+.18*(dz-z)],
      [x2-.045*d,dy-.12*(dy-y),dz-.08*(dz-z)],[x2,dy,dz]],.0143,jacket,16)
    const q=group(g,[x2,dy,dz]);q.rotation.y=k?Math.PI:0
    tube(q,0,.021,.0139,.0124,copper)
    tube(q,0,.024,.0125,.0121,'#202425')
    tube(q,0,.06,.0121,.0088,'#ecdbc1')
    tube(q,0,.077,.0089,.0076,'#474346')
  }
  // A short exposed section shows how strands form a conductor.
  rod(g,[a-.003,dy,dz],[b+.003,dy,dz],.00365,copper)
  for(let k=0;k<8;k++){
    const run:P[]=[]
    for(let i=0;i<=32;i++){
      const u=i/32,theta=TAU*(k/8+u*1.36)
      run.push([a-.003+u*(b-a+.006),dy+.0054*Math.sin(theta),dz+.0054*Math.cos(theta)])
    }
    strand(g,run,.00223,k%3?copper:'#ad6334',7,36)
  }
}

/** The loose tubes are spread apart in the window. Only their cross section
 * and the fibre cable jacket use the 4× reading scale. */
function fibreCore(g:T.Group){
  const fills=['#168bc8','#ed9637','#59955a','#905532','#969ca2','#efeadd',
    '#c83748','#232735','#e8ba43','#9552ae','#ce7896','#49b7c1']
  for(let k=0;k<12;k++){
    const a=k*TAU/12,y=.016*Math.cos(a),z=.016*Math.sin(a)
    const dy=.125-.0146*k,dz=.076+.009*Math.cos(k*.71)
    strand(g,[[-.075,y,z],[.022,.82*y+.18*dy,z+.013],[.185,.94*dy,.88*dz],
      [.275,dy,dz],[.539,dy,dz],[.653,.96*dy,.91*dz],[.78,.72*y+.28*dy,z+.016],[.85,y,z]],
      .004,fills[k],9,30)
  }
  rod(g,[-.075,0,0],[.853,0,0],.012,'#c3bba9',undefined,16)
}

export function cable(j:Journey,k:'grid'|'isp',finish:Finish):Assembly {
  const root=new T.Group(),g=group(root)
  const data=k==='isp',l=j.layout.byId[data?'isp-optical':'grid-transformer']
  const r=l.radius,inner=r-(data?.006:.009)
  inletStreet(g,finish,-j.layout.p[k][1],false,r)
  shade(g,[0,-r-.008,0],3.81,.39,.6)
  chips(g,[-1.37,1.37],[r+.013,.295],-r-.009,145)
  sheath(g,data,r,inner)
  if(data)fibreCore(g)
  else for(let i=-1;i<=1;i++)powerCore(g,i)
  bake(g)
  // Both paths run east. The optical return also shares this cable.
  const signalPath:P[]=[[-1.376,0,r+.021],[-.47,0,r+.02],[.16,.021,.136],
    [.65,.021,.136],[1.09,0,r+.022],[1.39,0,r+.021]]
  const pulse=signal(group(root),signalPath,data?.0125:.017,data?0xc3a1ff:0xffb246,data?0x82dfff:undefined)
  return {root,update(v){
    const active=data?j.net.ont&&j.net.fiber:v.grid&&(j.e.watts>0||j.e.evKW>0)
    pulse(v.time,active)
  }}
}
