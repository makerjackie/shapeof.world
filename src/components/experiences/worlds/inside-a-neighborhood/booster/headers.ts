import { bake, box, group, mat, pipe, rod } from '../kit'
import { axial, section, Specks, type Host } from '../waterworks/form'
import { disk, nuts, plinth, turned, type Paints } from './cast'
import { vesselX, vesselZ } from './lens'

const height=.704
const discharge=.61

function joint(g:Host,x:number,y:number,z:number,r:number,p:Paints,axis:'x'|'y'|'z'){
  const flange=group(g,[x,y,z])
  if(axis==='x')flange.rotation.z=-Math.PI/2
  if(axis==='z')flange.rotation.x=Math.PI/2
  turned(flange,[[0,-.036],[r,-.036],[r,-.025],[r*1.26,-.023],[r*1.26,-.004],
    [r,-.004],[r,.004],[r*1.26,.004],[r*1.26,.023],[r,.025],[r,.036],[0,.036]],p.bright,28)
  disk(flange,-.0037,.0074,r*1.21,p.gasket,24)
  nuts(flange,.023,r*1.123,.008,8,p,Math.PI/8)
}

function mount(g:Host,x:number,z:number,p:Paints){
  const s=group(g,[x,0,z])
  box(s,[0,.271,0],[.196,.025,.226],p.iron,.005)
  box(s,[0,.446,0],[.082,.338,.119],p.grey,.009)
  box(s,[0,.596,0],[.093,.022,.258],p.grey,.004)
  for(const t of [-1,1]){
    rod(s,[.067*t,.28,0],[.067*t,.3,0],.016,p.bright,undefined,6)
    rod(s,[0,.593,.112*t],[0,.731,.112*t],.009,p.iron)
  }
  joint(g,x,height,z,.102,p,'x')
}
function castings(g:Host,ports:Host,p:Paints){
  plinth(g,3.88,1.67,p)
  const inlet=-.61
  const line=(z:number)=>group(g,[0,height,z])
  const input=line(inlet)
  const output=line(discharge)
  rod(input,[-1.813,0,0],[1.813,0,0],.101,p.body,undefined,28)
  for(const t of [-1,1]){
    const z=t*discharge
    for(const x of [-1.444,1.444])mount(g,x,z,p)
    joint(g,-1.813,height,z,.103,p,'x')
    for(const x of [-1.08,0,1.08]){
      const b=group(x===0?g:ports,[x,height,0])
      rod(b,[0,0,.19*t],[0,0,z],.083,p.body,undefined,24)
      joint(b,0,0,.309*t,.086,p,'z')
      joint(b,0,0,.468*t,.086,p,'z')
      // Only the discharge side needs a check valve.
      const valve=group(b,[0,0,.389*t])
      valve.rotation.x=Math.PI/2
      if(t>0){
        turned(valve,[[.082,-.054],[.095,-.046],[.114,-.027],[.114,.027],[.095,.046],[.082,.054]],p.brass,24)
      }else{
        disk(valve,-.044,.088,.094,p.teal,24)
        rod(b,[0,.08,-.389],[0,.224,-.389],.016,p.iron)
        rod(b,[-.099,.223,-.389],[.102,.223,-.389],.016,p.brass)
      }
    }
  }
  pipe(input,[[1.76,0,0],[2.426,0,0],[2.426,0,1.41],[3.04,0,1.41]],.106,p.body,undefined,.167,24)
  joint(input,2.426,0,.888,.107,p,'z')
  joint(input,2.983,0,1.41,.107,p,'x')
  section(output,[axial(-1.813),axial(1.784)],.101,.083,p.body,p.liquid,p.lip,p.glass)
  pipe(output,[[1.782,0,0],[1.986,0,0],[1.986,.261,0]],.065,p.body,undefined,.113,24)
  joint(output,1.78,0,0,.096,p,'x')
  const riser=group(output,[1.986,0,0])
  riser.rotation.z=Math.PI/2
  section(riser,[axial(.257),axial(2.431)],.065,.051,p.body,p.liquid,p.lip,p.glass)
  for(const h of [.257,2.431])joint(riser,h,0,0,.068,p,'x')
  pipe(output,[[1.986,2.428,0],[1.986,3.43-height,0],[1.986,3.43-height,-.61],[2.756,3.43-height,-.61]],
    .065,p.body,undefined,.104,22)
  joint(output,2.712,3.43-height,-.61,.068,p,'x')

  // A side connection on the downstream side of all three non-return valves.
  const branch=group(g,[vesselX,.74,vesselZ])
  pipe(branch,[[0,-.119,0],[0,0,0],[0,0,.74],[.21,0,.74]],
    .053,p.body,undefined,.084,18)
  section(group(branch,[0,0,.74]),[axial(.209),axial(1.284)],.053,.043,p.body,p.liquid,p.lip,p.glass)
  pipe(branch,[[1.282,0,.74],[1.48,0,.74],[1.48,height-.74,.24]],.053,p.body,undefined,.125,18)
  for(const x of [.218,1.278])joint(branch,x,0,.74,.054,p,'x')
}

export function headers(parent:Host,p:Paints,pair:Host){
  const body=group(parent),ports=group(pair)
  castings(body,ports,p)
  bake(body);bake(ports)
  const tracer=mat(0xa7f5ff,.254,.027,{emissive:0x60dafa,emissiveIntensity:.74})
  const streak=new Specks(parent,54,tracer,'pump')
  return (time:number,delivery:boolean,refill:boolean,draw:boolean)=>{
    if(delivery){
      for(let i=0;i<7;i++){
        const u=(time*.526+i/7)%1
        streak.add(1.772*u,height,.645,.072,.015,.018)
      }
      for(let i=0;i<9;i++){
        const u=(time*.442+i/9)%1
        streak.add(1.986,.966+2.168*u,.624,.012,.062,.014)
      }
    }
    if(refill||draw){
      const dir=refill?-1:1
      for(let i=0;i<6;i++){
        const u=(1+(dir*time*.642)%1+i/6)%1
        streak.add(-1.568+1.553*u,height,.645,.067,.015,.015)
      }
      for(let i=0;i<5;i++){
        const u=(1+(dir*time*.87)%1+i/5)%1
        streak.add(vesselX+.223+1.049*u,.74,vesselZ+.748,.055,.013,.011)
      }
    }
    streak.show()
  }
}
