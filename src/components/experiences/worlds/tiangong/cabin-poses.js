import {map,mix,clamp} from './kit.js'
import {roomLength,findEquipment} from './equipment.js'

// Conservative camera body inside a continuous central aisle. None of
// these limits are measurements of clearances or actual flight paths.
export function bounds(idx,x,y,z){
 const len=roomLength[idx],front=len*.5-.339,back=-len*.5+.618
 z=clamp(z,back,front)
 let radius=idx===0?.37:.54,ceiling=.657,floor=-.66
 if(idx===0){
  radius=mix(.384,.542,map(-z,.18,-.48))
  const close=Math.abs(z-findEquipment(0,'run').pin[2])
  floor=mix(.159,floor,map(close,1.193,1.594))
  // Stay out of the stair-step in the width of the small cylinder.
  if(z< -1&&z> -2.34)radius=.34
  // Folding tables and their supports are at different heights.
  radius=Math.min(radius,.391+.16*map(Math.abs(z-3.667),.536,.923))
  ceiling=Math.min(ceiling,.312+.346*map(z,-4.66,-4.286))
 }
 if(idx===1){
  const bike=Math.abs(z-findEquipment(1,'bike').pin[2])
  x=Math.max(x,-.172-.371*map(bike,.678,.996))
  if(Math.abs(z-2.12)<.799)x=clamp(x,-.31,.31)
  ceiling=.306+.351*map(-z,-3.567,-3.28)
  floor=-.314-.346*map(z,-3.638,-3.218)
 }
 if(idx===2){
  ceiling=.309+.161*map(-z,-3.608,-3.258)
  floor=-.355-.305*map(z,-3.189,-2.869)
  x=Math.max(x,-.407-.133*map(z,-2.634,-2.387))
 }
 return [clamp(x,-radius,radius),clamp(y,floor,ceiling),z]
}
export function visit(item,portrait=false){
 const {side,pin:[x,y,z],room,type,distance}=item
 const depth=distance??(type==='bike'?1.01:type==='sleep'||type==='upright'?.64:.308)
 let eye
 if(type==='technology')eye=bounds(room,.435,.387,z-.439)
 else if(item.ceiling)eye=bounds(room,.113,-.395,z-.625)
 else if(type==='upright')eye=bounds(room,-.369,.088,z+.174)
 else if(type==='human')eye=bounds(room,-.267,.179,z-.229)
 else if(type==='bike')eye=bounds(room,.377,.135,z-1.084)
 else eye=bounds(room,side*-(portrait?.38:.31),side?type==='sleep'?.29:.092:.322,z+depth)
 const dx=x-eye[0],dy=y-eye[1],dz=z-eye[2]
 return {eye,yaw:Math.atan2(dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))}
}

// These are viewing positions, not reconstructions of the camera lenses.
// Times refer to CCTV's full broadcasts, including studio introductions.
function scene(title,time,eye,point){
 const [dx,dy,dz]=point.map((n,i)=>n-eye[i])
 return {title,time,eye,yaw:Math.atan2(dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))}
}
export const classroom=[
 {ref:'classTH',source:'第一课 · 2021.12.09',views:[
  scene('监控屏与折叠桌','1:04:54',[.076,.35,5.013],[.029,.113,-3]),
  scene('通道两边的厨房','1:08:20',[.078,.289,.116],[.081,-.066,-3.892]),
  scene('医学样本制备','1:15:20',[-.31,.175,3.52],[1.02,.242,3.714])
 ]},
 {ref:'classWT',source:'第三课 · 2022.10.12',views:[
  scene('气闸舱通道','1:03:08',[-.236,.216,-2.65],[.108,.029,-4.32]),
  scene('睡袋旁的舷窗','1:03:30',[-.38,.033,-3.02],[.9,.083,-3.23]),
  scene('科学手套箱','1:05:48',[.19,.19,1.912],[-1,.294,2.897]),
  scene('变重力实验柜','1:09:00',[-.224,.17,1.848],[.989,.144,2.74])
 ]},
 {ref:'classMT',source:'第四课 · 2023.09.21',views:[
  scene('打开的内舱门','52:09',[-.121,.166,-1.41],[-.168,.015,-4.13]),
  scene('圆形入口','52:43',[.102,.052,.746],[.078,-.081,4.25]),
  scene('头顶的高温材料柜','54:57',[-.135,-.421,3.012],[.078,.811,3.662]),
  scene('维修柜的操作孔','57:52',[.18,.22,2.245],[-1,.18,2.7]),
  scene('脚下的机柜盖板','59:13',[.143,.27,2.464],[0,-1.035,3.684])
 ]}
]
