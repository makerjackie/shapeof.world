import * as T from 'three'
import { bake, box, group, mat, mesh, pipe, rod, type Ink } from '../kit'
import { bone, brass, carbon, copper, plate, steel, type Host } from '../electric/forms'
import { colours, terminal } from './pairs'

const both=[-1,1]
const green=mat(0x126851,.42,.13)
const gold=mat(0xf5b646,.24,.69)
const nylon=mat(0x293841,.39)
const graphite=mat(0x394c58,.45)
const ivory=mat(0xd9e2db,.4)
export const pitch=(k:number)=>(k-3.5)*1.02

// A profile in depth and height, stamped across the width of a contact or clip.
export function stamp(parent:Host,profile:T.Shape,x:number,w:number,ink:Ink,b=.04){
  const g=new T.ExtrudeGeometry(profile,{depth:w-2*b,bevelSegments:1,bevelThickness:b,bevelSize:b,curveSegments:5})
  g.translate(0,0,-w/2+b)
  mesh(parent,g,ink,[x,0,0]).rotation.y=-Math.PI*.5
}

/** Insulation displacement contacts sit in two grooved mouldings. */
function terminations(g:Host){
  for(const s of both){
    box(g,[5.65*s,0,-3.56],[4.79,17.58,4.82],ivory,.55)
    for(const t of both){
      box(g,[s*5.64,t*8.55,-5.26],[4.86,1.1,8.84],bone,.28)
      box(g,[s*5.66,t*1.88,-5.18],[4.71,1.08,8.45],bone,.22)
    }
    box(g,[s*3.81,0,-3.3],[1.12,18.49,4.48],bone,.24)
    box(g,[s*7.6,0,-3.4],[.97,15.4,4.52],ivory,.18)
  }
  for(let i=0;i<4;i++){
    const {x,y}=terminal(i)
    for(const d of both) {
      const ty=y+d*1.23
      box(g,[x,ty,-4.42],[2.07,1.26,6.76],brass,.19)
      rod(g,[x,ty,-8.26],[x,ty,-6.62],.31,copper)
      for(const k of both){
        box(g,[x+k*.82,ty,-7.71],[.55,1.36,2.76],gold,.12)
        box(g,[x+k*1.22,ty,-7.3],[.32,1.56,2.62],0x647079,.09)
      }
      rod(g,[x,ty,-7.26],[x,ty,.28],.64,steel)
      rod(g,[x,ty,0],[x,ty,.15],.93,brass)
    }
    for(const d of [-1,0,1]){
      box(g,[x,y+2.45*d,-7.66],[4.4,.82,4.42],ivory,.17)
      box(g,[x,y+2.45*d,-9.69],[3.26,.8,.57],colours[i],.16)
    }
  }
}

function contacts(g:Host){
  plate(g,[0,0,-.61],[15.93,19.43,1.22],.81,.11,green)
  // Surface pads and vias. The board represents connectivity, not a pinout.
  for(const s of both)for(let y=-2;y<=2;y+=2){
    rod(g,[5.16*s,y,-1.27],[5.16*s,y,.21],.55,brass)
    rod(g,[5.16*s,y,-1.32],[5.16*s,y,.27],.26,carbon)
    pipe(g,[[s*5.16,y,.07],[s*3.2,y,.07],[s*2.2,y+.84,.07]],.091,brass,undefined,.22,7)
  }
  const pins=group(g,undefined,'jackPins')
  const spring=new T.Shape()
  spring.moveTo(.21,6.15)
  spring.lineTo(13.02,6.15)
  spring.bezierCurveTo(14.33,6.15,14.51,5.01,13.12,4.62)
  spring.lineTo(7.41,2.99)
  spring.quadraticCurveTo(6.72,2.78,5.86,3.48)
  spring.lineTo(5.98,3.71)
  spring.quadraticCurveTo(6.77,3.06,7.37,3.27)
  spring.lineTo(13.04,4.91)
  spring.bezierCurveTo(14.02,5.21,13.99,5.86,12.94,5.86)
  spring.lineTo(.21,5.86)
  spring.closePath()
  for(let i=0;i<8;i++){
    const x=pitch(i)
    box(g,[x,6,.26],[.79,1.51,.48],brass,.086)
    box(g,[x,6,1.02],[.51,.42,1.91],steel,.09)
    stamp(pins,spring,x,.47,gold,.041)
    const pad=group(g,[x,5.05,.078])
    box(pad,[0,-.52,0],[.32,2.23,.11],brass)
    rod(pad,[0,-1.78,-.06],[0,-1.78,.09],.36,brass)
    rod(pad,[0,-1.78,.072],[0,-1.78,.14],.16,carbon)
  }
}

/** The keyed tongue slot stays below the eight springs. The near side and
 * roof of the housing lift together to expose how the contact tips overlap. */
export function jack(parent:Host){
  const g=group(parent),core=group(g),shell=group(g)
  terminations(core)
  contacts(core)
  box(core,[0,-9.03,8.79],[16.03,3.36,17.38],nylon,.54)
  box(core,[0,-8.32,11.43],[7.27,1.78,9.67],graphite,.27)
  for(const s of both){
    box(core,[s*4.9,-5.57,8.82],[3.67,3.72,17.48],nylon,.28)
    box(core,[s*4.97,-4.26,9.19],[3.57,.7,16.88],graphite,.17)
    box(core,[s*7.23,-6,8.72],[1.81,6.88,17.38],nylon,.29)
    box(core,[s*2.67,-6.37,15.31],[.78,2.04,3.31],graphite,.16)
  }
  box(core,[0,-2.08,1.58],[12.41,10.5,3.09],nylon,.47)
  box(core,[0,1.11,3.24],[10.64,2.82,.41],carbon,.18)
  for(let k=0;k<8;k++)box(core,[pitch(k),.95,3.52],[.54,1.86,.24],graphite,.08)
  for(const s of both){
    const piece=s<0?shell:core
    box(piece,[s*7.21,2.92,8.77],[1.8,11.09,17.4],nylon,.27)
    box(piece,[s*7.68,.22,10.41],[.93,2.98,9.44],graphite,.21)
    for(let n=0;n<4;n++)box(piece,[s*7.9,4.32,3.8+n*3.42],[.48,4.46,1.02],graphite,.16)
    box(piece,[s*5.68,5.57,9.91],[1.38,3.69,15.1],nylon,.25)
  }
  box(shell,[0,8.49,8.83],[16.12,4.49,17.46],nylon,.41)
  box(shell,[0,5.55,16.35],[12.81,3.21,2.4],nylon,.28)
  for(let i=0;i<9;i++)box(shell,[(i-4)*1.02,5.58,9.17],[.32,1.65,11.67],graphite,.1)
  for(let i=0;i<3;i++)box(shell,[0,10.76,10.26+i*1.63],[8.94,.28,.66],graphite,.12)
  box(shell,[0,10.76,3.88],[10,.33,2.66],0x367ca8,.11)
  bake(core)
  bake(shell)
  return {g,shell}
}
