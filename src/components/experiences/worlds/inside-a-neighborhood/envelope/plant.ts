import * as T from 'three'
import { ball, group, mat, mesh, pipe, rod, shade } from '../kit'
import { disc, profile, random, surface, TAU } from '../flat/forms'
import type { P } from '../plan'
import { centre, sill } from './lens'

/** The same little pilea sits on the room ledge and the window section. */
export function studyPlant(parent:T.Object3D,room=false){
  const g=group(parent,[.15+(room?centre:0),sill,-.17],'window')
  const rnd=random(5572)
  const fired=mat('#bf6b49',.64,.02)
  const slip=mat('#f2d7b3',.34,.04)
  const n=room?12:36
  shade(g,[0,.00056,0],.198,.186,.52)
  profile(g,[0,0,0],[[0,0],[.049,0],[.056,.002],[.059,.007],[.059,.011],[.056,.011],[.053,.005],[0,.005]],fired,n)
  profile(g,[0,.005,0],[[0,0],[.035,0],[.038,.005],[.048,.055],[.049,.065],[.049,.087],[.047,.09],
    [.043,.089],[.043,.077],[0,.076]],fired,n)
  profile(g,[0,.005,0],[[.0477,.054],[.0494,.055],[.05,.082],[.0488,.084]],slip,n)
  disc(g,[0,.082,0],.043,.004,'#543824',n)
  if(!room){
    for(let i=0;i<23;i++){
      const a=2.4*i,r=.04*Math.sqrt(rnd()),s=.003+rnd()*.005
      ball(g,[r*Math.cos(a),.084,r*Math.sin(a)],[s,s*.58,s*.86],['#99795a','#664d35','#c1a586'][i%3],undefined,6)
    }
    for(let i=0;i<40;i++){
      const a=TAU*i/40,c=Math.cos(a),s=Math.sin(a)
      rod(g,[.039*c,.018,.039*s],[.048*c,.059,.048*s],.00125,'#d7875f',undefined,5)
    }
  }
  const leaf=mat('#ffffff',.77,.015,{side:T.DoubleSide,vertexColors:true})
  const colours=['#39744a','#61994f','#517e36','#86a946','#487640']
  const count=room?11:17
  rod(g,[0,.082,0],[0,.205,0],.0036,'#8b8443')
  for(let k=0;k<count;k++){
    const q=group(g)
    q.rotation.y=k*2.4
    const t=k/(count-1),h=.135+t*.127+rnd()*.019,r=.078-.044*t*t+.017*(rnd()-.5)
    const size=(.035+.008*rnd())*(1-.33*t),slope=.3+.52*(1-t)+.17*rnd()
    const at:P=[r,h,0]
    const base=.089+t*.115
    if(room)rod(q,[0,base,0],at,.0018,'#75904e',undefined,5)
    else pipe(q,[[0,base,0],[r*.63,h-.041,0],at],.0016,'#8fa655',undefined,.026,6)
    const rings=room?1:4,spokes=room?9:24
    const v=[r,h,0],idx:number[]=[],col:number[]=[]
    const colour=new T.Color(colours[k%5]), eye=new T.Color('#bed67c')
    col.push(eye.r,eye.g,eye.b)
    for(let j=1;j<=rings;j++)for(let i=0;i<spokes;i++){
      const a=i*TAU/spokes,u=j/rings,rad=size*u*(1+.04*Math.cos(a*3+2*t))
      const x=rad*Math.cos(a),z=rad*Math.sin(a)
      v.push(r+x*Math.cos(slope),h-x*Math.sin(slope)+size*u*u*(.14+.065*Math.sin(4*a)),z*.94)
      const light=(i%3===0?1.12:1)*(.91+.19*u)
      col.push(colour.r*light,colour.g*light,colour.b*light)
      const a0=1+(j-1)*spokes+i,a1=1+(j-1)*spokes+(i+1)%spokes
      if(j===1)idx.push(0,a1,a0)
      else idx.push(a0-spokes,a1,a0,a0-spokes,a1-spokes,a1)
    }
    const geo=surface(v,idx)
    geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
    mesh(q,geo,leaf)
  }
}
