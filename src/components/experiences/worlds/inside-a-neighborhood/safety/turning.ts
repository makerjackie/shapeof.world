import * as T from 'three'
import { mesh, type Ink } from '../kit'
import type { P } from '../plan'

/** Profile walks up the exterior, then down the bore of a turned part, in mm. */
export function turned(g:T.Group,ink:Ink,profile:[number,number][],sides=64) {
  const path=profile.map(p=>new T.Vector2(...p))
  return mesh(g,new T.LatheGeometry(path,sides),ink)
}

export function bead(g:T.Group,r:number,y:number,wire:number,c:Ink,sides=56){
  const ring=mesh(g,new T.TorusGeometry(r,wire,7,sides),c,[0,y,0])
  ring.rotation.x=Math.PI/2
  return ring
}

export function radial(g:T.Group,a:number,r:number,y:number) {
  const p:P=[r*Math.sin(a),y,r*Math.cos(a)]
  const item=new T.Group()
  item.position.fromArray(p)
  item.rotation.y=a
  g.add(item)
  return item
}
