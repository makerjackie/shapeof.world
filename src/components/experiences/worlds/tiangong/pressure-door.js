import * as T from 'three'
import {pi} from './kit.js'

// The two views of Mengtian share the outline of the inner door and
// its round window. None of these measurements describe the outer hatch.
export function outline(path,w,h,r){
 const x=w/2-r,y=h/2-r
 path.moveTo(x,-h/2)
 for(let i=0;i<4;i++)path.absarc(i<2?x:-x,i===0||i===3?-y:y,r,(i-1)*pi/2,i*pi/2,false)
 path.closePath()
 return path
}

export function innerDoor(f,m,includeSurround=true){
 // Model the generous corner radius independently of the small bevel.
 const plate=(mat,at,w,h,depth,r)=>{
  const path=outline(new T.Shape(),w,h,r)
  const shape=new T.ExtrudeGeometry(path,{depth:depth-.018,curveSegments:7,
   bevelSize:.009,bevelThickness:.009,bevelSegments:2})
  const layer=new T.Mesh(shape,mat);layer.position.z=at-depth/2+.009;f.add(layer)
 }
 if(includeSurround){
  plate(m.rim,.019,1.657,1.723,.158,.392)
  plate(m.ink,.069,1.485,1.566,.164,.314)
 }
 plate(m.frame,.088,1.429,1.503,.169,.288)
 plate(m.shell,.144,1.335,1.399,.104,.248)
}
