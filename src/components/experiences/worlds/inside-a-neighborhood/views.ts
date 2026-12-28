import { atHome, centres, floorY, hub, lightPole, collectionPoint, binKeys, binX, type P, type Place, type Frame } from './plan'
import { bound, smooth, lerp } from './model'
import { mix } from './links'
import type { Journey, Viewpoint } from './journey'
import { drivePose, carPose } from './campus/drive'
import { circuitLength, onCircuit, strollAt } from './campus/gardenLoop'
import { walkPose } from './walk'
import { has } from './tour'
import { isMember, memberLens } from './supports'
import { bayJoint, closeTie } from './tower/joint'
import { samplePosition, sampleHeight } from './sections'
import { closeUp, type Detail } from './details'

export interface Lens {
  at:P
  from:P
  width:number
  height:number
  fov:number
  inside?:Viewpoint
  unit?:Detail
  limit?:number // Keep the eye in front of nearby walls and trees.
  fitWidth?:boolean // Widen the lens at that limit on narrow displays.
}
const iso:P=[.47,1.03,1]
function lens(at:P,from:P,width:number,height=width*.78,fov=32):Lens {return {at,from,width,height,fov}}
// The same mesh appears at the end of its supply line and in the room.
function fixture(at:P,from:P,width:number,height:number,fov:number,limit:number):Lens {
  return {...lens(at,from,width,height,fov),limit}
}
function seated(eye:P,target:P,fov:number):Lens {
  return {at:target,from:[eye[0]-target[0],eye[1]-target[1],eye[2]-target[2]],width:0,height:0,fov,inside:{eye,target,fov}}
}
export const openFlat=(y:number,t=0,free=false)=>lens([0,y+.59,.33],[.43+.094*Math.sin(t*.21),1.12+.033*Math.sin(t*.27),1],free?15.25:16.45,12.30,29)
export function sectionCentre(j:Journey):P {
  const y=floorY(j.o.floor), c=j.samplePoint
  switch(j.sample) {
    case 'bath':return [c?.[0]??5.43,y,c?.[2]??-1.91]
    case 'garden':return [c?.[0]??9,0,c?.[2]??21]
    case 'parking':return [c?.[0]??-13,-5.2,c?.[2]??2.2]
    case 'tower':return [c?.[0]??4.5,-5.2,c?.[2]??-3.3]
    default:return [c?.[0]??.24,y,c?.[2]??3.66]
  }
}
export function nodePlace(key:string,at:P,y:number):Place {
  if(has(key,'alarmBus','roofDrain','roofVent','rainVent','weight','stack','water','wiring','fibre','entryBus'))return 'tower'
  if(has(key,'lift','hall','stairs','machine','shaft','rope','landing'))return 'core'
  if(has(key,'gate','bell','camera','alarmPanel','inlet','grid','isp','road','garden','access','pa','gully','sewer','outfall','ramp'))return 'site'
  if(at[1]<-1)return 'garage'
  return Math.abs(at[1]-y)<3.4 && at[2]>-5.15 && Math.abs(at[0])<6.2?'flat':'site'
}
export function mainLens(j:Journey,v:Frame):Lens {
  const {focus:k,y,progress:t,place}=v
  const point=j.layout.p[k]??j.picked
  const local=(x:number,dy:number,z:number):P=>[x,y+dy,z]
  if(place==='sample'){
    const pos=samplePosition(j)
    const h=sampleHeight(j.sample)
    const middle={living:-.06,bath:-.06,garden:-.49,parking:-.4,tower:-1.4}[j.sample]
    return lens([pos[0],pos[1]+middle,pos[2]],[.68,.47,1],Math.max(1.85,h*.62),h,28)
  }
  const detail=closeUp(j,v)
  if(detail)return detail
  if(k==='follow'&&j.riding) {
    const {leg,aim,point:p}=j.riding
    if(leg.node==='shower')return lens(local(5.21,1.08,-2.03),[-.83,.59,1],3.14,2.89,37)
    const r=leg.line.reach
    const size=r==='shaft'?Math.min(34,Math.max(11,leg.line.length*.75)):
      r==='room'?Math.min(9,Math.max(2.2,leg.line.length*.88+1.62)):
        Math.min(46,Math.max(8,leg.line.length*.93+3))
    const dir:P=r==='shaft'?[.64,.27,1]:r==='room'?[.42,1.04,1]:[-.48,1.5,1]
    return lens(r==='shaft'?p:aim,dir,size,r==='shaft'?size*1.53:size*.82,37)
  }
  if(k==='services')return lens([1.9,24.6,-4.5],[.46,.31,1],98,97,30)
  if(k==='lane'){
    const {x,y,z,s}=carPose(v.drive)
    const drift=smooth(s,43,55)-smooth(s,68,84)
    const ahead=-3.2*(1-smooth(s,44,59))+2*smooth(s,69,82)
    return lens([x+2.44*drift,y+.83,z+ahead],[-.185,1,.431],17.5,19.4,36)
  }
  if(k==='drive') {const a=drivePose(v.drive); return seated(a.eye,a.target,70)}
  if(v.person>0&&has(k,'ev','walk','hall','door')){
    const {eye,target,fov}=walkPose(v.person)
    return seated(eye,target,fov)
  }
  if(v.person>0){
    if(v.person>=.933)return lens(local(-.374,.96,1.792),[1,.443,.616],4.61,3.42,42)
    if(v.person>=.883)return lens(local(-4.29,1.087,-3.538),[1,1.54,.55],2.834,2.425,39)
    if(v.person>=.823)return lens(atHome(centres.bath,v.floor),[-.51,1.35,1],6.15,5.38,39)
    if(k==='living')return v.person<.777?lens(local(.783,.90,-.56),[.18,.61,1],3.84,3.03,39):
      lens(local(-.176,1.204,1.225),[.49,.64,1],4.88,3.38,39)
  }
  if(k==='home'||k==='flat')return openFlat(y,k==='home'?v.time:0)
  if(k==='floor'||k==='corner')return lens(local(.24,.16,3.66),[.39,.85,1],2.18,1.64,34)
  if(k==='peel')return lens(local(0,.72+v.explode*2.32,.38),[.48,.73,1],16.2,11.7+v.explode*3.5,29)
  if(k==='measure') {
    if(j.measure==='floor')return lens(local(.24,.18,3.66),[.45,.56,1],1.9,1.42)
    if(j.measure==='area')return lens(local(0,0,.44),[0,1,.065],13.5,11,22)
    return lens(local(.3,1.44,1.64),[.22,.46,1],9.8,7.36,35)
  }
  if(isMember(k))return memberLens(k,y)
  if(k==='weight')return lens([6,22,-2.5],[.48,.34,1],42,116)
  if(k==='foundation'||k==='footing')return lens([6,-12,-2.35],[.46,.23,1],51,41,30)
  if(k==='rebar'){
    if(j.detail==='tie')return lens(closeTie(y),[-1,.41,.49],.143,.121,34)
    if(j.detail==='barTower')return lens([6,22.05,-1.25],[-.65,.235,1],64,122,31)
    return lens(bayJoint(y,-.14,-.18,-.08),[-.65,.65,1],3.3,2.7)
  }
  if(k==='fireLift')return lens(local(6.84,1.1,-7.58),[.26,.18,1],4.9,4.1,43)
  if(k==='lift'||k==='cabin')return lens([3.55,v.liftY+1.35,-8.8],[-.24,.21,1],5.97,4.45,37)
  if(k==='machine')return lens([3.85,77.28,-8.94],[.65,.65,1],4.35,3.6,35)
  if(k==='hall'||k==='core')return lens(local(1.4,1,-6.4),[.36,1.05,-.85],12.8,8.4,38)
  if(k==='shaft')return lens([4.8,36,-8.8],[.35,.19,1],31,88,31)
  if(k==='stairs')return lens(local(-3.45,1.25,-7.7),[.6,1.05,.73],8.5,6.8)
  if(k==='walk'){
    const a=bound((t-.34)/.055), pos=mix([-11.4,-4.4,1],[.5,-4.4,-11],smooth(a))
    return lens(pos,[-.22,1.16,1],18.2,12.4,45)
  }
  if(k==='stroll'){
    const {x,z,steps}=strollAt(t)
    if(place==='garage')return lens([x,-4,z],[.32,1.55,1],14,12,41)
    // Follow on the very same path, clear of canopies on the planting beds.
    const follow=onCircuit((circuitLength+steps-4.93)%circuitLength)
    const from:P=[follow.x-x,1.79,follow.z-z]
    return fixture([x,.972,z],from,7,6.2,55,Math.hypot(...from))
  }
  if(k==='garden' && j.step==='garden' && !j.focus){
    const u=smooth(v.rise,.05,.87)
    return lens([6,lerp(21,6,u),lerp(-11,6,u)],[lerp(.52,.21,u),lerp(.59,.225,u),1],lerp(215,153,u),lerp(138,74,u),30)
  }
  if(k==='site'||k==='free'||k==='storm'||k==='outage')return lens([6,20,-10],[.52,.59,1],213,160,30)
  if(k==='garage')return lens([6,-3,4],[.36,1.25,1],139,102)
  if(k==='charge')return lens([-17,-4.04,2],[-.52,.96,1],19,11,41)
  if(k==='light')return fixture([lightPole[0],2.23,lightPole[2]+.424],[-1,-.132,.255],4.1,6.29,55,9.45)
  const bin=binKeys.indexOf(k)
  if(k==='bins')return {...fixture([collectionPoint[0],1.36,collectionPoint[2]+.26],[.053,.103,1],8.42,4.13,50,9.56),fitWidth:true}
  if(bin>=0)return fixture([collectionPoint[0]+binX(bin),1.2,collectionPoint[2]+.32],[.15,.105,1],2.22,2.89,39,7)
  if(k==='ev')return fixture([-13.40,-4.15,4.38],[-.7,.15,1],3.61,2.63,56,6.04)
  if(k==='car')return seated([-16.73,-3.22,8.26],[-12.84,-4.31,3.16],58)
  if(k==='sumpWide')return lens([-37.15,-5.05,8.42],[.84,1,-.84],12,8.35,46)
  if(k==='sump')return lens([-35,-5.58,9.59],[.98,.98,-.92],4.2,3.6,48)
  if(k==='cleanout')return lens(j.layout.p.cleanout,[.43,.69,1],3.84,3.03,41)
  if(k==='gate')return lens([-38.88,1.8,43],[-.22,.068,1],10.2,6.35,39)
  if(k==='lamp')return fixture(local(.13,2.523,1.7),[.38,-1,.61],.96,.89,54,2.01)
  if(k==='tv')return fixture(local(-2.026,1.12,1.95),[1,.19,.32],1.98,1.61,54,4.28)
  if(k==='ac')return fixture(local(-1.93,2.395,.9),[1,-.37,.55],1.35,.86,49,3.08)
  if(k==='washer')return fixture(local(1.79,.49,5.25),[-1,.45,.18],1.03,1.28,54,2.61)
  if(k==='dryer'){
    const [x,h,z]=j.layout.p.dryer
    return fixture([x+.078,h-.073,z],[1,.167,.103],.455,.409,46,1.45)
  }
  if(k==='hob')return fixture(local(-4.164,.97,-3.884),[.36,.45,1],1.06,.82,48,2.54)
  if(k==='kettle')return fixture(local(-5.43,1.028,-1.66),[.74,.46,1],.59,.46,45,1.57)
  if(k==='fridge')return fixture(local(-3.085,.962,-3.76),[-.48,.38,1],1.53,2.42,63,2.94)
  if(k==='hood')return fixture(local(-4.17,1.69,-4.064),[-.45,-.26,1],1.35,1.27,57,2.56)
  if(k==='sink')return fixture(local(-5.452,1,-2.57),[1,1.03,.42],1.08,.94,49,2.68)
  if(k==='basin')return fixture(local(2.967,.994,-2.214),[1,.52,.33],1.04,.86,51,2.14)
  if(k==='toilet')return fixture(local(4.14,.454,-4.014),[-.51,.64,1],.99,1.17,50,2.23)
  if(k==='roofVent')return fixture(j.layout.p.roofVent,[.515,.42,1],2.84,2.45,47,6)
  if(k==='louvre')return fixture([-22.55,1.27,-11.1],[.453,.27,1],3.83,3.73,51,7.55)
  if(k==='blower')return fixture([-29,-2.482,-7.99],[.48,-.4,1],2.624,1.89,60,3.73)
  if(k==='ramp'&&j.trial)return lens([-40.75,-1.55,32],[.78,1.06,1],28,22,40)
  if(k==='ramp')return lens([-40,-1.4,34],[.76,.56,1],27,21,43)
  if(k==='ceiling'){
    const u=smooth(t,.24,1)
    return seated(mix([-29,-3.98,-6.94],[-19,4,-1],u),mix([-18,-2.21,-8.3],[-25,-2,-7.8],u),60)
  }
  if(k==='safeLight')return seated([-22.05,-3.32,-3.077],hub.safeLight,51)
  if(k==='sumpPower')return lens([-35.208,-5.018,9.92],[-.34,.89,-1],3.49,3.33,44)
  if(k==='genset')return lens([hub.genset[0],-3.96,hub.genset[2]],[.346,.841,1],6.12,4.44,38)
  if(has(k,'transfer','emergencyBus','cells'))return lens([hub.emergencyBus[0]*.35+hub[k][0]*.65,-3.82,hub[k][2]+.05],[.574,.701,1],3.86,3.19,41)
  if(k==='plant')return lens([-18,-4.1,-21],[.32,1,1],23,15,40)
  if(k==='air') {
    if(t<.28)return lens(local(-4.46,1.49,-3.77),[.4,.65,1],3.56,2.42,41)
    if(t>.8)return lens([-4.9,75.1,-4],[.49,.84,1],8,6,41)
    return lens([-4.95,lerp(y+2.5,74.8,smooth(t,.28,.8)),-4.14],[-1,.69,.4],15,23,38)
  }
  if(k==='roof')return lens([6,75,-3.35],[.61,.91,1],31,25,31)
  if(k==='tower'||k==='pressure')return lens([5.4,35,-2.8],[.49,.35,1],43,91,28)
  if(k==='water'&&place==='tower')return lens(j.layout.p.water,[.58,.31,-1],12.3,15.8,36)
  if(k==='tap'||k==='water'||k==='shower')return lens(local(4.56,1.10,-2.46),[-.52,1.02,1],4.84,4.12,37)
  if(k==='tub'||k==='plug')return lens(local(5.21,.45,-3.28),[-.75,.82,1],3.22,2.41,38)
  if(k==='power')return lens(local(0,1,-.6),[.34,1.44,1],15.4,13.4,30)
  if(k==='wifi')return lens(local(0,.6,.42),[.08,1,.35],14.15,11.3,27)
  if(k==='bell'||k==='access')return lens([0,1.56,-10.89],[.47,.34,-1],8.2,5.4,40)
  if(k==='door')return lens(local(0,1.1,-4.33),[.12,.62,1],4.7,3.7,43)
  if(centres[k])return lens(atHome(centres[k],v.floor),k==='bath'?[-.51,1.35,1]:[.36,1.48,1],k==='living'?7.6:6.15,k==='living'?5.87:5.38,39)
  if(point){
    const w=place==='flat'?(has(k,'router','livingPort','socket','switch')?.94:2.63):place==='garage'?8.7:place==='tower'?21:12
    return lens(point,iso,w,w*.79,37)
  }
  return openFlat(y)
}
