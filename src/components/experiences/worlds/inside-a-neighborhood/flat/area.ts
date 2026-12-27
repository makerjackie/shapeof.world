import * as T from 'three'
import { outlines, perimeter, type Area } from '../footprint'
import type { Frame } from '../plan'

type Sheet=T.InstancedMesh<T.PlaneGeometry,T.MeshBasicMaterial>
const fills={gross:0xffb24f,inside:0x72c7ff,clear:0x46c3ab,balcony:0xffbd58}
const borders={gross:0xad661e,inside:0x106599,clear:0x086459,balcony:0xcf7619}

function sheet(root:T.Group,count:number,opacity:number,order:number) {
  const material=new T.MeshBasicMaterial({transparent:true,opacity,depthWrite:false,side:T.DoubleSide,toneMapped:false})
  const layer=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),material,count)
  layer.renderOrder=order;layer.userData.pass=true;layer.userData.stay=true
  layer.castShadow=layer.receiveShadow=false
  root.add(layer)
  return layer
}
function draw(layer:Sheet,rects:readonly (readonly number[])[],color:number,width=0){
  layer.material.color.setHex(color)
  const m=new T.Matrix4()
  layer.count=rects.length
  let i=0
  for(const [l,r,a,b] of rects){
    m.makeScale(r-l+width,1,b-a+width)
    m.setPosition((l+r)/2,.028,(a+b)/2)
    layer.setMatrixAt(i++,m)
  }
  layer.computeBoundingSphere()
  layer.instanceMatrix.needsUpdate=true
}

// A thin measuring foil laid on top of the floor, in apartment metres.
export function floorArea(root:T.Group) {
  let fill:Sheet|undefined,edge:Sheet|undefined,old:Area|undefined
  return (v:Frame)=>{
    const area=v.area
    if(!area){if(fill&&edge)fill.visible=edge.visible=false;return}
    fill??=sheet(root,outlines.clear.length,.46,5)
    edge??=sheet(root,4*outlines.clear.length,.87,6)
    fill.visible=edge.visible=true
    // In plan view the outline also marks the hidden footprint of each wall.
    const over=(v.camera[1]-v.y)/Math.max(.01,v.distance)>.87
    fill.material.depthTest=edge.material.depthTest=!over
    if(old===area)return
    old=area
    const rects=outlines[area]
    draw(fill,rects,fills[area])
    draw(edge,perimeter(rects),borders[area],.041)
  }
}
