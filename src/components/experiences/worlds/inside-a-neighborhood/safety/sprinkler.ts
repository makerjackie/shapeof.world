import * as T from 'three'
import type { Journey } from '../journey'
import type { Assembly } from '../plan'
import { bake, ball, group, mat, mesh, pipe } from '../kit'
import { body, tau } from '../communications/forms'
import { bead, turned } from './turning'
import { spray } from './water'

/** Small down-facing sprinkler. Draw only the short section next to the head. */
function frame(g:T.Group) {
  const brass=mat('#d19c62',.237,.78),cast=mat('#b5804d',.41,.69)
  const steel=mat('#a3b5b7',.29,.72),cut=mat('#ffcd80',.28,.65)
  const paint=mat('#b43b30',.42,.3),red=mat('#7b2d25',.41,.25)
  const dark=mat('#44342a',.36,.57)
  turned(g,paint,[[12.2,44],[13.2,44],[13.4,45],[13.4,105],[13,105.4],[12.2,105.4],[12.2,44]])
  turned(g,red,[[10.5,25],[13.8,25],[15.6,26],[16,27.5],[16,30],[15.4,31],[15.4,46],[16.25,47],[16.25,51],
    [15.8,52],[14,52.5],[13.5,52.5],[13.3,46],[10.5,40],[10.5,25]])
  for(const y of [29,49])bead(g,15.5,y,1,paint)
  bead(g,13.6,25,.66,steel)
  bead(g,10.6,24.3,.7,'#dcdfdc')
  // Flush dark bore through the bronze body. The button belongs to the
  // movable closure and disappears with the bulb when it has operated.
  turned(g,brass,[[6.2,12.6],[8,12.6],[10.5,14],[10.5,35.4],[6.2,35.4],[6.2,12.6]])
  turned(g,dark,[[5.8,13.2],[6.2,13.2],[6.2,29],[5.8,29],[5.8,13.2]])
  for(let i=0;i<5;i++)bead(g,10.38,19.7+i*1.17,.46,cut)
  const flats=turned(g,cast,[[10.2,13.8],[12.7,13.8],[13.86,14.9],[13.86,18.65],
    [12.7,19.75],[10.2,19.75],[10.2,13.8]],6)
  flats.geometry=flats.geometry.toNonIndexed()
  flats.geometry.computeVertexNormals()
  flats.rotation.y=Math.PI/6
  bead(g,8.45,13.18,.57,cut)
  // Paired cast cheeks taper into a central hub, leaving a clear space for the bulb.
  const s=new T.Shape()
  s.moveTo(8.8,14.7)
  s.lineTo(12.4,14.7)
  s.bezierCurveTo(13.15,12,13.06,8.9,12.9,6)
  s.lineTo(12.02,-5.4)
  s.bezierCurveTo(11.72,-9.2,7.16,-11.6,3.01,-15.45)
  s.lineTo(1.83,-12.15)
  s.bezierCurveTo(6.22,-8.62,8.57,-7.46,8.94,-4.27)
  s.lineTo(9.26,5.5)
  s.bezierCurveTo(9.4,11.21,5.75,9.58,6.96,13)
  s.closePath()
  const arch=new T.ExtrudeGeometry(s,{depth:3.13,bevelEnabled:true,bevelSegments:3,
    bevelSize:.54,bevelThickness:.57,curveSegments:9})
  arch.translate(0,0,-1.565)
  for(const sign of [-1,1]){
    mesh(g,arch,brass).rotation.y=sign<0?Math.PI:0
    // A rolled edge on each side of the casting picks up the rim light.
    for(const side of [-1,1]){
      const z=1.99*side
      pipe(g,[[sign*11.14,13.95,z],[sign*11.11,6,z],[sign*10.53,-5.99,z],
        [sign*3.3,-12.85,z]],.43,brass,undefined,3.45,10)
    }
  }
  turned(g,cast,[[0,-19],[4.3,-19],[4.95,-18.45],[4.95,-13.68],[4,-11.68],[0,-11.68]])
  turned(g,steel,[[0,-12.11],[2.91,-12.11],[2.91,-10.84],[2.57,-10.39],[0,-10.39]])
  for(const y of [-11.75,-11.22,-10.69])bead(g,2.78,y,.21,dark,28)
  bead(g,4.92,-17.48,.25,cut)
  // Slotted, stamped deflector plate with alternating tongues.
  const disc=new T.Shape()
  for(let i=0;i<18;i++){
    const blade=(u:number,r:number)=>{
      const a=tau*(i+u)/18,x=r*Math.sin(a),z=r*Math.cos(a)
      if(!i&&!u)disc.moveTo(x,z)
      else disc.lineTo(x,z)
    }
    const d=i%3===0?8.9:10.6
    const r=i%2?15.36:14.62
    blade(0,d);blade(.14,d);blade(.19,r-.45);blade(.27,r);blade(.87,r);blade(.95,r-.42)
  }
  disc.closePath()
  const plate=new T.ExtrudeGeometry(disc,{depth:.98,bevelSize:.15,bevelThickness:.16,bevelSegments:2})
  mesh(g,plate,cut,[0,-18.72,0]).rotation.x=Math.PI/2
  bead(g,7.31,-18.57,.16,cut)
  bead(g,6.42,-19.8,.23,cast)
  bead(g,5.32,-19.82,.23,cast)
  turned(g,brass,[[0,-21.54],[2.75,-21.54],[3.53,-20.72],[3.65,-19.75],[0,-19.75]],24)
}

function closure(g:T.Group) {
  const chrome=mat('#c2b8a0',.2,.8)
  const clear=mat('#f9cfc4',.08,.24,{transparent:true,opacity:.127,depthWrite:false})
  const fluid=mat('#b80411',.09,.16,{emissive:'#8b000d',emissiveIntensity:.14})
  turned(g,chrome,[[0,9.52],[2.8,9.52],[4,10.42],[5.76,10.81],[6.72,11.35],[7.07,12.7],[0,12.7]],42)
  bead(g,6.97,12.48,.44,'#452a1f')
  turned(g,fluid,[[0,-9.21],[1.14,-9],[1.82,-8.13],[2.05,-6.97],[2.05,5.38],[1.79,6.58],[1.24,7.44],[0,7.8]],32)
  turned(g,clear,[[0,-10.62],[1.61,-10.62],[1.68,-9.4],[2.33,-8.3],[2.5,-6.85],[2.5,5.57],
    [2.19,6.9],[1.79,7.45],[1.55,7.97],[1.55,9.64],[0,9.64]],36)
  const bubble=mat('#691420',.09,.33,{transparent:true,opacity:.73,depthWrite:false})
  ball(g,[.67,5.2,1.41],[1.93,2.07,1.88],bubble,undefined,18)
  ball(g,[.28,5.88,2.07],[.66,.25,.41],'#ffdcd4',undefined,10)
  const shine=new T.MeshBasicMaterial({color:'#fff5e5',transparent:true,opacity:.72,depthWrite:false})
  ball(g,[-.23,-1.27,2.456],[.29,11,.17],shine)
  ball(g,[-.03,5.53,2.45],[.36,1.59,.12],shine)
}

export function sprinkler(j:Journey):Assembly {
  const root=body('sprinkler'),metal=group(root),bulb=group(root),water=group(root)
  frame(metal);closure(bulb)
  bake(metal);bake(bulb)
  const flow=spray(water)
  let released:number|undefined
  return {root,update(v){
    bulb.visible=!j.o.heatedHead
    water.visible=j.spraying
    if(water.visible){
      if(released===undefined||v.time<released)released=v.time-(v.paused?.25:0)
      flow(v.time,Math.min(1,(v.time-released)*4))
    }else released=undefined
  }}
}
