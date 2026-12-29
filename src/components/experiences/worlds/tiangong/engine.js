import * as T from 'three'
import {v,pi,clamp,tau,group} from './kit.js'
import {wings,coreAft,cargoLength,armTarget} from './dimensions.js'
import {matchMedia,setTimeout} from './host.js'
import {optics} from './optics.js'
import {baked,lights} from './irradiance.js'
import {planet} from './sky.js'
import {spaceStation,studyVehicle} from './hardware.js'
import {pointInStation} from './transit.js'
import {interiors} from './inside.js'
export const anchors=[[0,1.95,8],[10.65,1.92,.32],[-6.8,1.92,0],[0,1.1,-6.7],[0,1.65,19.3],armTarget,[18.89,.6,12.6]]
export const hero={eye:[36.2,29.6,60.1],to:[0,0,1],roll:-.16,fov:34.5,orbit:.506}
export function cameraFrom(yaw,pitch,r,target=[0,0,0]){
 let c=Math.cos(pitch)*r
 return [target[0]+Math.sin(yaw)*c,target[1]+Math.sin(pitch)*r,target[2]+Math.cos(yaw)*c]
}
export async function createEngine(canvas) {
 const r=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 r.autoClear=false;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap
 r.shadowMap.autoUpdate=false;
 canvas.addEventListener('webglcontextrestored',()=>{r.shadowMap.needsUpdate=true});r.toneMapping=T.ACESFilmicToneMapping
 r.toneMappingExposure=1.055;r.outputColorSpace=T.SRGBColorSpace
 const [sky,orbital]=await Promise.all([planet(),lights()])
 if(baked)r.toneMapping=T.AgXToneMapping
 const ctx=r.getContext()
 if(ctx.isContextLost())await new Promise((ok,fail)=>{
  canvas.addEventListener('webglcontextrestored',ok,{once:true})
  setTimeout(()=>fail(Error('GPU unavailable')),4500)
 })
 const station=spaceStation()
 let fx=optics(r)
 // A resized WebGLRenderTarget dispatches dispose to all subscribed GL
 // contexts. Recreate the offscreen buffers after GPU restoration so the
 // first opened dialog never deletes handles from the lost context.
 canvas.addEventListener('webglcontextrestored',()=>{
  fx=optics(r)
  fx?.size(Math.max(1,canvas.width),Math.max(1,canvas.height))
 })
 const world=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.06,880)
 world.add(station.root)
 const studies=[]
 // Low-altitude reflected light. The cool lower hemisphere and narrow
 // limb give polished metal an environment even on the shaded side.
 const n=128,skyData=new Uint16Array(n*2*n*4)
 for(let j=0;j<n;j++){
  const angle=(j/n-.5)*Math.PI
  const y=Math.sin(angle),dawn=Math.exp(-Math.abs(y+.339)*22)
  for(let i=0;i<2*n;i++){
   const a=i/n*Math.PI
   const f=y<-.339?.38+.137*Math.cos(a+.7)+.086*Math.sin(a*6.+3.*y):.009
   const ix=(j*n*2+i)*4
   let values=[.65*f+.44*dawn,.88*f+.8*dawn,1.24*f+1.32*dawn,1]
   values.forEach((c,k)=>skyData[ix+k]=T.DataUtils.toHalfFloat(c))
  }
 }
 const reflect=new T.DataTexture(skyData,2*n,n,T.RGBAFormat,T.HalfFloatType)
 reflect.mapping=T.EquirectangularReflectionMapping
 reflect.minFilter=reflect.magFilter=T.LinearFilter
 reflect.needsUpdate=true
 if(r.extensions.has('EXT_color_buffer_float')){
  world.environment=orbital||reflect;world.environmentIntensity=.56
 }
 const key=new T.DirectionalLight(0xfff2df,3.7);key.castShadow=true
 const dim=matchMedia('(max-width:800px)').matches?1024:2048
 key.shadow.mapSize.set(dim,dim);key.shadow.bias=-.000165;key.shadow.normalBias=.032
 Object.assign(key.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:.2,far:155})
 key.shadow.camera.updateProjectionMatrix()
 const bounce=new T.HemisphereLight(0xe3e7ed,0xb4d6ff,.66)
 const edge=new T.DirectionalLight(0xa3ceff,1.08)
 edge.position.set(-.3,-.39,-.82)
 world.add(key,bounce,edge)
 let cabin,labScene,dirty='',lastCam,projectionRef
 function size(w,h){
  cam.aspect=w/h;r.setSize(w,h,false);fx?.size(w,h);cam.updateProjectionMatrix()
 }
 function align(o){
  projectionRef=o
  let target=o.to||[0,0,0],eye=o.eye||hero.eye
  if(o.linked){eye=pointInStation(o.inside,eye);target=pointInStation(o.inside,target)}
  cam.position.set(...eye);cam.up.set(...(o.up||[0,1,0]))
  cam.lookAt(...target);cam.rotateZ(o.roll||0)
  cam.fov=o.fov||35
  // At fly-around distances a cabin-scale near plane makes thin
  // strips and solar cells fight for the same depth value. Keep the
  // close-up range for interiors, hardware details and passing ships.
  const clearance=cam.position.length()-52
  cam.near=o.inside!==undefined ? .025 : (o.solo||o.pose) ? .052 : clamp(clearance*.12,.052,16)
  cam.far=1000
  cam.updateProjectionMatrix()
  cam.projectionMatrix.elements[8]=-(o.shift||0)
  cam.projectionMatrix.elements[9]=-(o.rise||0)
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  cam.updateMatrixWorld(true)
 }
 // The offline exporter needs poses, not thousands of offscreen draws.
 // The live path and the exporter prepare the exact same scene graph.
 function prepare(o=hero){
  align(o)
  if(o.cabinet){
   if(!cabin)cabin=interiors(!!world.environment)
   const stage=labScene=cabin.inspect(o.cabinet,world.environment)
   if(o.cabinet.type!==lastCam?.cabinet?.type||o.cabinet.outer!==lastCam?.cabinet?.outer||o.cabinet.fraction!==lastCam?.cabinet?.fraction)r.shadowMap.needsUpdate=true
   r.toneMappingExposure=1.046
   lastCam=o;return stage
  }
  if(o.inside!==undefined){
   if(!cabin)cabin=interiors(!!world.environment)
   cabin.select(o.inside,o.linked,cam.position,o.deckStudy,o.archive,cam)
   r.toneMappingExposure=o.exposure??(baked?1.18:1.15)
   lastCam=o;return cabin.scene
  }
  let night=o.night||0
  let sun=v(...(o.sun||[-.77,.86,.42])).normalize()
  key.position.copy(sun).multiplyScalar(72)
  key.color.set(o.tint||0xfff2e0)
  key.intensity=(o.power??4.31)*(1-night*.9)
  world.environmentIntensity=(o.env??.48)*(1.-.76*night)
  bounce.intensity=(o.fill??.445)*(1-night*.6);edge.intensity=o.rim??.56
  if(baked){
   key.intensity*=1.81
   world.environmentIntensity*=1.65
   bounce.intensity*=.324
   edge.intensity*=.52
   key.shadow.normalBias=.016
  }
  const {wt=1,mt=1,ships=true,depart=-1,coreWings=1}=o
  station.root.rotation.y=o.whirl||0
  const id=[wt,mt,ships,depart,coreWings,o.spread,o.study,o.payload,o.section,sun.x,sun.y,sun.z,...(o.pose||[]),...(o.axis||[]),o.spin||0,o.side,o.whirl].join('/')
  const study=o.study??-1
  station.root.visible=study<0
  if(study>=0&&!studies[study]){
   const rig=studyVehicle(station.m,study)
   studies[study]=rig;world.add(rig.root)
  }
  studies.forEach((rig,i)=>{rig.root.visible=i===study})
  station.core.visible=station.primary.visible=!o.solo
  if(id!==dirty){
   if(study<0)station.configure(o)
   else studies[study].set(o.spread??1)
   const span=o.solo?12:study>=0?15:o.spread>0?44:34
   if(key.shadow.camera.right!==span){
    Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span})
    key.shadow.camera.updateProjectionMatrix()
   }
   if(o.pose){
    station.leaving.visible=true
    station.leaving.position.set(...o.pose)
    // In the side-view diagram the ship's nose follows the station.
    // Avoid a roll discontinuity when the long axis is exactly -Z.
    if(o.phase!==undefined)station.leaving.rotation.set(Math.atan2(-o.pose[1],o.pose[2]),0,0)
    else station.leaving.quaternion.setFromUnitVectors(v(0,0,1),(o.axis?v(...o.axis):station.leaving.position.clone()).normalize())
    station.leaving.rotateZ(o.spin||0)
   }
   r.shadowMap.needsUpdate=true;dirty=id
  }
  station.primary.visible=coreWings>0&&!o.solo
  if(o.solo){
   station.forward.visible=station.aft.visible=false
   station.labs.forEach(({pivot})=>pivot.visible=false)
   dirty=''
  }
  r.toneMappingExposure=o.exposure??1.07
  lastCam=o
  return world
 }
 function render(o=hero){
  const scene=prepare(o)
  fx?.start()
  r.setClearColor(0x060912);r.clear()
  if(scene!==world){
   r.render(scene,cam);fx?.end(cam,true)
   return
  }
  if(o.black){
   r.setClearColor(o.slate?(fx?0x424f63:0x111b29):0x060912)
   r.clear()
  }else sky.draw(r,cam,o,v(...(o.sun||[-.77,.86,.42])).normalize())
  r.clearDepth()
  r.render(world,cam);fx?.end(cam,false)
 }
 function project(p){
  if(projectionRef?.linked)p=pointInStation(projectionRef.inside,p)
  const a=v(...p),vf=a.clone().applyMatrix4(cam.matrixWorldInverse)
  a.project(cam)
  return {x:(a.x+1)/2,y:(1-a.y)/2,z:a.z,front:vf.z<0}
 }
 const tips=[-1,1].flatMap(x=>[-1,1].map(s=>[x*wings.axis,0,s*wings.span*.5])).concat([[0,0,coreAft+cargoLength],[0,0,-10.8]])
 function fitting(box={x:0,y:0,w:1,h:1}){
  const pts=tips.flatMap(([x,y,z])=>[-wings.width*.5-.086,wings.width*.5+.086].flatMap(dx=>[-.45,.45].map(dy=>project([x+dx,y+dy,z]))))
  let xs=pts.map(p=>(p.x-box.x)/box.w),ys=pts.map(p=>(p.y-box.y)/box.h)
  const width=Math.max(...xs)-Math.min(...xs),height=Math.max(...ys)-Math.min(...ys)
  return {inside:pts.every((p,k)=>p.front&&xs[k]>.032&&ys[k]>.032&&xs[k]<.968&&ys[k]<.968),
   coverage:Math.max(width,height),width,height,
   edges:[Math.min(...ys)<.032,Math.max(...xs)>.968,Math.max(...ys)>.968,Math.min(...xs)<.032]}
 }
 return {closeups:sky.closeups,size,align,prepare,render,project,fitting,cam,station,r,get viewScene(){return lastCam?.cabinet?labScene:lastCam?.inside!==undefined?cabin.scene:world},get last(){return lastCam}}
}
