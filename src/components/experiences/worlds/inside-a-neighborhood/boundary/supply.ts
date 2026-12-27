import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { bake, group, mat, rod, shade } from '../kit'
import { TAU } from '../flat/forms'
import { chips, inletStreet, type Finish } from './street'
import { signal, tube } from './parts'

/** The municipal line follows the edge of the street. The branch starts on
 * its centreline and heads east at the same elevation as the pressure line. */
export function supply(j:Journey,f:Finish):Assembly {
  const root=new T.Group(),g=group(root)
  const h=-j.layout.p.inlet[1],r=j.layout.byId['inlet-waterMain'].radius
  inletStreet(g,f,h,true,r)
  chips(g,[.307,1.619],[.24,.943],-.118,105)
  chips(g,[-1.044,-.316],[-.25,.945],-.158,98)
  const trunk=group(g)
  trunk.rotation.y=-Math.PI/2
  const iron=mat('#35596a',.48,.41),coat=mat('#347199',.36,.41)
  const enamel=mat('#446f7c',.4,.32),silver=mat('#b7bcc0',.295,.71)
  const seal='#182937'
  const interior=mat('#269cc3',.205,.13,{transparent:true,opacity:.71,depthWrite:false,
    emissive:'#156082',emissiveIntensity:.41})
  const main=.213
  for(const [a,b]of [[-1.14,-.227],[.227,.98]]){
    tube(trunk,a,b,main,main-.016,iron)
  }
  // A sector of the tee is removed across both bores.
  tube(trunk,-.227,.227,main,main-.016,coat,[5.28,3.43])
  for(const z of [-.32,.32]){
    tube(trunk,z-.058,z+.058,.254,.209,coat,undefined,.008)
    for(const sign of [-1,1]){
      const edge=z+sign*.051
      tube(trunk,edge-.009,edge+.009,.258,.211,enamel)
      const ring=z+sign*.066
      tube(trunk,ring-.008,ring+.008,.221,.212,seal)
    }
  }
  for(const [a,b]of [[-.963,-.927],[.631,.666],[.703,.714]])tube(trunk,a,b,.215,.212,coat)
  rod(trunk,[-1.14,0,0],[.98,0,0],main-.0163,interior,undefined,46)
  tube(g,.182,.335,.119,r-.012,coat,[1.1,3.31])
  tube(g,.327,.533,r+.006,r-.012,iron)
  for(const x of [.349,.403]){
    tube(g,x-.021,x+.021,.176,r-.006,coat,undefined,.004)
    tube(g,x-.016,x+.016,.177,.168,enamel)
  }
  tube(g,.37,.382,.158,r-.012,seal)
  for(let i=0;i<10;i++){
    const a=(i+.5)*TAU/10,y=.146*Math.sin(a),z=.146*Math.cos(a)
    rod(g,[.305,y,z],[.449,y,z],.0097,silver,undefined,10)
    for(const x of [.315,.437]){
      rod(g,[x-.009,y,z],[x+.009,y,z],.0169,silver,undefined,6)
      rod(g,[x-.003,y,z],[x+.003,y,z],.0176,silver,undefined,16)
    }
  }
  tube(g,.531,1.331,r,r-.012,coat,[1.14,3.41])
  tube(g,1.331,1.66,r,r-.012,iron)
  for(const x of [.531,1.331])tube(g,x-.029,x+.029,r+.014,r-.003,enamel)
  rod(g,[.168,0,0],[1.66,0,0],r-.0123,interior,undefined,40)
  shade(g,[1.10,-.117,0],1.3,.363,.65)
  bake(g)
  const pulse=signal(group(root),[[.105,.113,-.192],[.155,.082,0],[.305,.047,.042],
    [.483,.042,.039],[1.654,.045,.044]],.026,0x8eeaff)
  return {root,update(v){
    const charging=v.pump&&j.d.reserve<j.o.reserve
    pulse(v.time,j.w.boosted?v.pump&&(j.w.total>0||charging):j.w.total>0)
  }}
}
