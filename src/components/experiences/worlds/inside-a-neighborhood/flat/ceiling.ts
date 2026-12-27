import { bake, box, group, pipe, rod } from '../kit'
import { CH, type Frame } from '../plan'
import { brass, chalk, disc, ink, type Host, type Palette } from './forms'

const zones:Array<[string,number,number,number,number,number]> = [
  ['living',-2.10,2.5,-1.25,4.3,2.60],
  ['bedroom',2.70,5.9,-1.20,4.30,2.60],
  ['smallBedroom',-5.80,-2.20,1.10,4.30,2.60],
  ['study',-5.8,-2.2,-1.2,1,2.60],
  ['kitchen',-5.8,-2.7,-4.4,-1.30,2.40],
  ['entry',-2.5,2.5,-4.4,-1.25,2.6],
  ['bath',2.65,5.9,-4.4,-1.3,2.40],
]

/** Drop rods and carrying channels lead up to the underside of the next slab at 2.92 m. */
export function createCeiling(parent:Host,p:Palette){
  const face=group(parent), rails=group(parent), lamps=group(parent)
  for(const [room,x1,x2,z1,z2,h] of zones){
    const x=(x1+x2)/2,z=(z1+z2)/2,w=x2-x1,d=z2-z1
    const wet=room==='kitchen'||room==='bath'
    const panel=group(face,undefined,'ceiling')
    const hang=group(rails,undefined,'ceiling')
    if(wet) {
      const nx=Math.ceil(w/.60),nz=Math.ceil(d/.60)
      for(let i=0;i<nx;i++)for(let j=0;j<nz;j++) box(panel,[x1+w*(i+.5)/nx,h+.009,z1+d*(j+.5)/nz],[w/nx-.003,.018,d/nz-.003],'#ede9de')
    }else box(panel,[x,h+.007,z],[w,.014,d],chalk)
    for(let i=0;i<3;i++) {
      const u=x1+(i+.5)*w/3
      for(let j=0;j<3;j++){
        const v=z1+(j+.5)*d/3
        rod(hang,[u,h+.111,v],[u,2.916,v],.0045,p.chrome,undefined,6)
        box(hang,[u,2.914,v],[.057,.012,.057],p.chrome)
      }
      box(hang,[u,h+.081,z],[.047,.052,d-.024],p.chrome)
    }
    const n=Math.ceil(d/.42)
    for(let i=0;i<n;i++)box(hang,[x,h+.034,z1+d/n*(i+.5)],[w-.022,.037,.029],'#9eacac')
    for(const a of [-1,1]) {
      const u=x+a*(w/2-.35)
      box(panel,[x,h+.034,z+a*(d/2-.033)],[w,.041,.052],ink)
      pipe(hang,[[u,h+.084,z-.51],[u,h+.186,z-.51],[x,h+.186,z-.51],[x,h+.186,z-d/2]],.010,'#b7714a')
      for(const v of [z-d*.24,z+d*.24]){
        const g=group(lamps,[u,h,v],'lamp')
        disc(g,[0,.025,0],.053,.067,brass)
        disc(g,[0,-.009,0],.066,.013,chalk)
        disc(g,[0,-.017,0],.046,.007,p.lamp)
      }
    }
    if(wet) {
      // Exhaust plenum above the ceiling drains into the designated service side.
      const sign=room==='bath'?1:-1
      box(hang,[x,h+.19,z],[.305,.15,.307],'#a8b4b3')
      box(hang,[x,h+.089,z],[.285,.095,.285],ink)
      pipe(hang,[[x,h+.185,z],[x,h+.258,z],[x+sign*(w/2-.26),h+.258,z],[x+sign*(w/2-.26),h+.258,z1+.24]],.073,'#849ea0')
      const grille=group(lamps,[x,h-.015,z],'air')
      box(grille,[0,0,0],[.31,.028,.31],chalk)
      for(let i=-5;i<=5;i++)box(grille,[.021*i,-.015,0],[.012,.004,.23],ink)
    }
  }
  const light=group(lamps,[.13,2.52,1.70],'lamp')
  disc(light,[0,.036,0],.354,.088,'#c2a782',42)
  disc(light,[0,.001,0],.352,.021,brass,48)
  disc(light,[0,-.008,0],.343,.023,'#e3dfd2',48)
  disc(light,[0,-.013,0],.322,.026,p.lamp,48)
  for(let i=0;i<4;i++){
    const a=Math.PI*(.25+.5*i)
    disc(light,[.333*Math.cos(a),-.021,.333*Math.sin(a)],.0036,.004,brass,8)
  }
  for(const part of [face,rails,lamps])bake(part)
  return (v:Frame)=>{
    const visible=v.peel<.68&&!(v.mask&CH.structure)
    const inside=(v.focus==='lamp'||v.focus==='ac')&&v.camera[1]-v.y<2.574
    face.visible=visible&&(v.roof>.5||inside)
    rails.visible=visible&&v.roof>.06
    lamps.visible=rails.visible||inside
    const lift=4.87*v.explode
    lamps.position.y=face.position.y=lift
    rails.position.y=lift+v.explode*.32
  }
}
