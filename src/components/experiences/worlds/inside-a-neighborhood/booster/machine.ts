import * as T from 'three'
import { bake, box, group, mat, mesh, rod, type Ink } from '../kit'
import { Specks, tau, type Host } from '../waterworks/form'
import { disk, nuts, radial, ring, shell, turned, type Paints } from './cast'

const stages=[.854,1.03,1.206]
const sweep=.582

// A curved backward-swept blade in the impeller plane, with a thicker root.
function swept(){
  const edge=new T.Shape()
  for(const s of [1,-1]){
    for(let i=0;i<=13;i++){
      const u=s===1?i/13:1-i/13
      const r=.038+.107*u,a=-sweep*u**1.32+s*(.0055-.002*u)/r
      const x=r*Math.sin(a),z=-r*Math.cos(a)
      if(!i&&s===1)edge.moveTo(x,z)
      else edge.lineTo(x,z)
    }
  }
  edge.closePath()
  const vane=new T.ExtrudeGeometry(edge,{depth:.046,bevelSegments:1,steps:1,bevelThickness:.00094,bevelSize:.00094})
  return vane.rotateX(-Math.PI/2)
}
function rotor(parent:Host,p:Paints){
  const wheel=group(parent)
  wheel.name='Impeller stack'
  disk(wheel,.767,.702,.0173,p.bright)
  const vane=swept()
  for(const [k,h] of stages.entries()){
    const stage=group(wheel,[0,h,0])
    stage.rotation.y=k*.29
    turned(stage,[[.017,-.058],[.031,-.058],[.032,-.011],[.049,.017],[.099,.025],[.15,.025],
      [.154,.029],[.154,.035],[.151,.038],[.031,.038],[.027,.051],[.017,.051]],p.bronze)
    for(let i=0;i<7;i++){
      const a=i*tau/7
      mesh(stage,vane,p.brass,[0,-.021,0]).rotation.y=a
      rod(stage,radial(a-sweep,-.021,.145),radial(a-sweep,.025,.145),.0036,p.lip,undefined,9)
    }
    // A central eye stays open around the shaft. The back plate turns with
    // the vanes, while the return channel above it stays fixed.
    turned(stage,[[.052,-.047],[.058,-.047],[.065,-.032],[.107,-.029],[.15,-.029],
      [.15,-.021],[.064,-.021],[.052,-.047]],p.brass)
    ring(stage,.033,.154,.002,p.lip)
  }
  return bake(wheel)
}
function guide(g:Host,h:number,p:Paints){
  const part=group(g,[0,h,0])
  const path:[number,number][]=[[.184,.018],[.184,.063],[.172,.082],[.159,.095],[.119,.101],[.086,.104],[.057,.120]]
  shell(part,path,.007,.91,p.bright,p.iron,p.lip)
  for(let i=0;i<7;i++){
    const a=1.09+i*(tau-2.18)/6
    const guide=group(part);guide.rotation.y=a
    const slant=box(guide,[0,.068,.121],[.007,.04,.085],p.bright,.0014)
    slant.rotation.y=.38
    slant.rotation.x=.188
  }
}
function casting(g:Host,cut:boolean,p:Paints){
  const side=cut?1.30:0
  shell(g,[[.229,.65],[.234,.724],[.227,.763],[.221,.786],[.221,1.317],[.232,1.331]],
    .014,side,p.bright,p.shade,p.lip)
  if(cut) {
    const internal=group(g)
    for(const h of stages)guide(internal,h,p)
    shell(internal,[[.076,.665],[.073,.732],[.062,.786],[.067,.816]],.011,.98,p.body,p.grey,p.lip)
    for(const s of [-1,1]) {
      rod(internal,[s*.199,.696,0],[s*.199,1.308,0],.014,p.liquid)
    }
  }else{
    for(const h of [.775,.935,1.101,1.269]){
      ring(g,h,.223,.008,p.iron)
      ring(g,h+.015,.223,.0035,p.bright)
    }
    box(g,[0,1.019,.223],[.23,.129,.017],p.shade,.007)
    box(g,[.006,1.043,.232],[.172,.014,.004],p.bright)
    for(let i=0;i<3;i++)box(g,[-.018,1.023-.014*i,.232],[.123,.004,.004],p.iron)
  }
  // Tie rods clamp the stage stack between the pedestal and motor stool.
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+Math.PI/4
    const x=cut?Math.sign(Math.sin(a))*.233:Math.sin(a)*.244
    const z=cut?Math.sign(Math.cos(a))*.094:Math.cos(a)*.244
    rod(g,[x,.56,z],[x,1.396,z],.013,p.iron)
    for(const y of [.561,1.31]){
      rod(g,[x,y,z],[x,y+.035,z],.021,p.bright,undefined,6)
    }
  }
}
function motor(g:Host,p:Paints,status?:Ink){
  turned(g,[[.0,1.331],[.262,1.331],[.276,1.346],[.276,1.378],[.227,1.392],[.197,1.426],
    [.202,1.46],[.209,1.481],[.209,1.863],[.214,1.882],[.2,1.926],[.175,1.939],[0,1.939]],p.body)
  for(let i=0;i<26;i++){
    const a=tau*i/26
    box(g,radial(a,1.665,.224),[.015,.36,.044],p.teal,.003).rotation.y=a
  }
  const shroud=group(g,[0,1.841,0])
  turned(shroud,[[.209,0],[.237,0],[.243,.009],[.243,.098],[.224,.117],[.208,.119],[.189,.119],[.184,.116],[0,.116]],p.shade)
  for(const h of [1.346,1.454,1.856])ring(g,h,h===1.346?.271:h===1.454?.201:.245,.005,p.iron)
  disk(g,1.956,.005,.182,p.rubber)
  for(const r of [.063,.1,.138,.181])ring(g,1.963,r,.005,p.teal)
  for(let i=0;i<9;i++)box(g,radial(tau*i/9,1.964,.103),[.008,.009,.166],p.teal).rotation.y=tau*i/9
  disk(g,1.959,.012,.042,p.iron,24)
  nuts(g,1.378,.246,.016,8,p,Math.PI/8)
  const cabinet=group(g,[.236,1.631,.062],status?'pumpMotor':undefined)
  if(status){
    rod(g,[.254,1.767,.059],[.254,1.833,.059],.034,p.iron,'pumpMotor')
    rod(g,[.254,1.83,.059],[.254,2.916,.059],.022,p.rubber,'pumpMotor')
  }
  cabinet.rotation.y=.16
  box(cabinet,[0,0,0],[.177,.277,.209],p.body,.017)
  box(cabinet,[0,0,.103],[.165,.259,.026],p.rubber,.011)
  box(cabinet,[0,.035,.119],[.132,.124,.013],p.grey,.006)
  box(cabinet,[0,.063,.127],[.085,.016,.009],status??p.gasket,.004)
  for(let i=-1;i<2;i++){
    rod(cabinet,[.036*i,.006,.122],[.036*i,.006,.135],.0082,p.bright,undefined,12)
    box(cabinet,[0,-.064+i*.017,.118],[.109,.006,.005],p.shade)
  }
}
export function pump(g:Host,x:number,p:Paints,status?:Ink){
  const body=group(g,[x,0,0])
  box(body,[0,.285,0],[.578,.052,.48],p.shade,.021)
  for(const s of [-1,1])for(const t of [-1,1]){
    const foot=group(body,[s*.24,.311,t*.19])
    disk(foot,0,.009,.035,p.iron,14)
    disk(foot,.009,.027,.024,p.bright,6)
  }
  turned(body,[[0,.31],[.225,.31],[.246,.337],[.244,.384],[.21,.431],
    [.21,.459],[.239,.474],[.249,.487],[.249,.532],[.272,.551],[.272,.578],[.235,.588],[.234,.747],[.203,.768],[.203,.786],[0,.786]],p.body)
  for(const h of [.388,.481,.562])ring(body,h,h===.388?.24:h===.481?.245:.272,.006,p.iron)
  nuts(body,.578,.252,.013,8,p)
  casting(body,status!==undefined,p)
  motor(body,p,status)
}
// Streamlines follow the moving gaps between the vanes and return through
// the stationary diffuser to the eye of the next impeller. Time is slowed
// for visibility. This animation does not infer rpm or velocity from head.
function passages(parent:Host){
  const dots=new Specks(parent,70,mat(0x64dffd,.27,.1,{emissive:0x2db9ea,emissiveIntensity:.67}),'pump')
  return (angle:number,running:boolean)=>{
    if(running)for(let k=0;k<stages.length;k++)for(let i=0;i<7;i++)for(let q=0;q<3;q++){
      const t=(angle*.378+i*.209+q/3+k*.29)%1
      const blade=angle+k*.29+(i+.5)*tau/7
      let a=blade,r=.042,h=0
      if(t<.13){
        h=(t/.13-1)*.059
      }else if(t<.59){
        const u=(t-.13)/.46
        r+=.106*u
        a-=sweep*u**1.32
      }else if(t<.74){
        const u=(t-.59)/.15
        a-=sweep+.2*u
        h=.056*(1-Math.cos(u*Math.PI/2))
        r=.148+.019*Math.sin(u*Math.PI/2)
      }else{
        const u=(t-.74)/.26
        a-=sweep+.2+.652*u
        h=.056+.06*u*u
        r=.167-.125*u
      }
      dots.add(r*Math.sin(a),stages[k]+h,r*Math.cos(a),.0068,.0068,.0068)
    }
    dots.show()
  }
}
export function machines(parent:Host,p:Paints) {
  const signal=mat(0x4fbccd,.35,.3,{emissive:0x69e7f8,emissiveIntensity:1})
  signal.userData.live=true
  const main=group(parent),pair=group(parent)
  pump(main,0,p,signal);pump(pair,-1.08,p);pump(pair,1.08,p)
  bake(main);bake(pair)
  const wheel=rotor(parent,p),path=passages(parent)
  return {pair,update(angle:number,running:boolean,supply:boolean){
    wheel.rotation.y=angle
    path(angle,running)
    signal.emissiveIntensity=running?2.4:supply?.38:0
    signal.color.setHex(supply?0x62c3c5:0x212d35)
  }}
}
