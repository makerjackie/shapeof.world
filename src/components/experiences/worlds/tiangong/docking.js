// One mating plane for both faces. Local +Z points into the adjoining
// vehicle. The clamped state is used in the model and the exploded view.
// Shenzhou reference: https://www.cmse.gov.cn/fxrw/sz16/mtjj/202306/t20230607_53816.html
// The seals, guide faces and remaining clearances are schematic.
import {ExtrudeGeometry,Path,Shape,TorusGeometry} from 'three'
import {box,cyl,group,mesh,pi,rod,surface,tau,torus} from './kit.js'
import {coupling} from './surface-detail.js'

export const passageDiameter=.8
export const lockCount=12

function ring(parent,material,bore,radius,z,depth){
 const section=new Shape()
 section.absarc(0,0,radius,0,tau,false)
 const hole=new Path()
 hole.absarc(0,0,bore,0,tau,true)
 section.holes.push(hole)
 const geo=new ExtrudeGeometry(section,{depth,bevelEnabled:false,curveSegments:32})
 return mesh(parent,geo,material,0,0,z)
}

export function port(g,m,face,active=false){
 const root=group(g,0,0,face)
 const bore=passageDiameter/2
 cyl(root,m.gray,.316,.907,.228)
 ring(root,m.edge,bore,.847,.119,.087)
 // A recessed, closed pressure hatch. Its opening and the EVA hatches
 // on the zenith and nadir faces have different clear diameters.
 cyl(root,m.socket,.173,bore,.056)
 cyl(root,m.lacquer,.143,bore-.008,.021)
 torus(root,m.silver,.118,bore+.013,.013)
 for(const s of [-1,1]){
  const h=surface(root,.125,.221,s*pi/2)
  box(h,m.silver,0,0,0,.259,.042,.018)
  box(h,m.gray,0,0,-.013,.205,.016,.015)
 }
 // At z=0 a metal face receives the two compressed seals. There is
 // no scale factor on the mating ring, including the visiting ships.
 ring(root,m.silver,.726,.843,active?.006:0,active?.114:.12)
 if(active)for(const radius of [.753,.8])mesh(root,new TorusGeometry(radius,.009,8,64),m.socket,0,0,.009)
 torus(root,m.gray,.028,.844,.012)
 for(let i=0;i<24;i++){
  const a=i*tau/24
  cyl(root,m.socket,.114,.011,.012,.011,.438*Math.cos(a),.438*Math.sin(a),6)
  if(i%2===0){
   const b=surface(root,.117,.891,a)
   box(b,m.foil,0,0,.03,.117,.111,.184)
   box(b,m.edge,0,.021,-.065,.091,.072,.024)
   for(const s of [-1,1])cyl(b,m.white,-.082,.009,.017,.009,s*.028,.023,6)
  }
 }
 const fittings=group(root,0,0,.293)
 coupling(fittings,m,active,lockCount)
 for(let i=0;i<3;i++){
  const a=surface(root,.066,.49,i*tau/3)
  if(active){
   box(a,m.silver,0,0,0,.192,.028,.103).rotation.x=.305
   for(const s of [-1,1])rod(a,m.gray,[s*.077,.004,.053],[s*.077,.019,-.034],.011,6)
  }else{
   box(a,m.socket,0,0,.028,.203,.057,.058)
   box(a,m.silver,0,.015,.002,.186,.026,.022)
  }
 }
 return root
}
