import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod } from '../kit'
import { grid, tau, type Host } from '../waterworks/form'
import { disk, nuts, plinth, radial, ring, shell, turned, type Paints } from './cast'
import { neck, pocketRadius, vesselX, vesselZ } from './lens'

function gauge(parent:Host,body:Host,p:Paints){
  const face=group(body,[.435,1.837,.683])
  const along=(z:number,n:number,r:number,ink:T.Material)=>rod(face,[0,0,z],[0,0,z+n],r,ink,undefined,40)
  // The gauge taps the water branch at its base. The bracket takes its weight.
  pipe(body,[[.151,.74,.74],[.151,.74,.675],[.435,.74,.675],[.435,1.697,.675]],
    .014,p.brass,undefined,.055,12)
  rod(face,[0,-.194,-.008],[0,-.154,-.008],.03,p.bright,undefined,6)
  rod(face,[.109,0,-.483],[0,0,-.106],.032,p.iron)
  along(-.125,.066,.102,p.iron)
  along(-.082,.071,.164,p.gasket)
  along(-.034,.036,.16,p.bright)
  along(-.016,.022,.144,p.grey)
  along(.002,.006,.138,mat(0xede7d6,.6))
  const mark=mat(0x27353c,.48)
  for(let i=0;i<=30;i++){
    const a=(i/30-.5)*Math.PI*1.5
    const big=i%5===0
    const r=big?.11:.116
    box(face,[Math.sin(a)*r,Math.cos(a)*r,.010],[big?.007:.004,big?.028:.016,.003],mark).rotation.z=-a
  }
  const needle=group(parent,[.435,1.837,.697])
  box(needle,[0,.037,0],[.011,.14,.005],mat(0xbd592e,.46,.22),.002)
  along(.011,.013,.017,p.brass)
  along(.025,.001,.141,p.glass)
  return needle
}

function casing(g:Host,p:Paints){
  plinth(g,1.32,1.32,p)
  disk(g,.258,.039,.581,p.shade)
  turned(g,[[.519,.296],[.52,.316],[.511,.353],[.442,.481],[.414,.531]],p.body)
  nuts(g,.296,.547,.019,12,p,Math.PI/12)
  const opening=1.195
  shell(g,[[.113,.371],[.266,.396],[.414,.456],[.504,.513],[.559,.58],[.582,.655],[.586,.725],
    [.586,2.062],[.579,2.133],[.556,2.197],[.508,2.262],[.423,2.324],[.308,2.371],[.179,2.401],[.074,2.416]],
    .022,opening,p.teal,mat(0x938b75,.5,.256),p.lip)
  for(const h of [.659,2.078]){
    turned(g,[[.58,h-.04],[.598,h-.033],[.605,h-.024],[.605,h+.024],[.598,h+.033],[.58,h+.04]],
      p.bright,44,opening)
    turned(g,[[.605,h-.011],[.61,h-.006],[.61,h+.006],[.605,h+.011]],p.iron,44,opening)
  }
  disk(g,2.398,.038,.089,p.iron)
  disk(g,2.436,.031,.041,p.bright,6)
  disk(g,2.467,.033,.018,p.brass,16)
  // The detachable bottom flange and rubber cuff remain in place at zero drawdown.
  disk(g,.375,.169,.104,p.shade)
  disk(g,.498,.031,.203,p.iron)
  disk(g,.529,.018,.207,p.bright)
  nuts(g,.547,.18,.014,10,p)
  disk(g,.547,.152,.122,p.rubber)
  turned(group(g,[0,.107,0]),[[.118,.573],[.132,.596],[.127,.612],[.073,.626],[.044,.667],[.037,.654],[.055,.601]],
    p.gasket)
  ring(g,.697,.127,.009,p.iron)
}

// A longitudinal slice of the flexible water pocket exposes its blue interior.
// Both surfaces scale about the lower port. No dependence on the camera angle.
function bladder(parent:Host,p:Paints){
  const bladder=group(parent,[0,neck,0])
  bladder.name='Water pocket'
  const section=grid(40,59,(i,k)=>{
    const angle=.99+k*(tau-1.98)/58
    const lat=Math.PI*i/39
    const f=1.049+.014*Math.cos(10*angle)
    return radial(angle,1-Math.cos(lat)*1.014,Math.sin(lat)*f)
  },true)
  const lining=mat(0x334f5c,.43,.16,{side:T.DoubleSide})
  mesh(bladder,section,lining)
  for(const s of [-1,1]) {
    const seam=grid(38,6,(i,k)=>{
      const a=Math.PI*i/37,t=Math.PI*k/5
      return radial(s*(.986+.028*Math.cos(t)),1-Math.cos(a)*1.015,Math.sin(a)*(1.021+.026*Math.sin(t)))
    })
    mesh(bladder,seam,mat(0xc3d4cd,.44,.34,{side:T.DoubleSide}))
  }
  mesh(bladder,new T.SphereGeometry(1,36,26),p.liquid,[0,1,0])
  return bake(bladder)
}

export function vessel(parent:Host,p:Paints){
  const holder=group(parent,[vesselX,0,vesselZ]),body=group(holder)
  casing(body,p)
  const needle=gauge(holder,body,p),pocket=bladder(holder,p)
  // A pinched membrane still occupies the flange after all usable water is gone.
  const folds=mesh(holder,grid(17,43,(i,k)=>{
    const a=tau*k/42,t=i/16
    const r=.071+.051*Math.sin(Math.PI*t)+.009*Math.sin(5*Math.PI*t)
    return [r*Math.sin(a)*(1-.84*t),neck+.128*t,r*Math.cos(a)*(1-.95*t)]
  },true),p.rubber)
  bake(body)
  return (litres:number,relative:number|undefined)=>{
    const r=pocketRadius(litres)
    pocket.visible=r>0
    pocket.scale.set(r,1.86*r,r)
    folds.visible=r<.08
    folds.scale.y=1-Math.min(1,r/.08)
    folds.position.y=neck*(1-folds.scale.y)
    needle.visible=relative!==undefined
    if(relative!==undefined)needle.rotation.z=(.5-relative)*Math.PI*1.5
  }
}
