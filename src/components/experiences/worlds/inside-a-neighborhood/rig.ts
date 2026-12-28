import * as T from 'three'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { bound, lerp } from './model'
import { jointMove } from './tower/joint'
import { mainLens } from './views'
import type { Frame, P } from './plan'
import type { Journey, Viewpoint } from './journey'
import { has } from './tour'

export interface ScreenRoom {
  x:number; y:number; width:number; height:number
  tools?:{left:number;top:number}
}
const vector=(p:P)=>new T.Vector3(...p)
const ideal=(a:number,k:number,dt:number)=>1-Math.exp(-k*dt*a)
const reduced=worldPrefersReducedMotion

/** Measure the remaining part of the stage after a translation, toolbar or phone rotation. */
export function measureRoom(root:HTMLElement) {
  const rect=root.getBoundingClientRect(), w=rect.width,h=rect.height
  const opening=!!root.querySelector('.wk-title.is-opening')
  const tools=root.querySelector<HTMLElement>('.wk-tools')
  const title=root.querySelector<HTMLElement>('.wk-title')
  const card=root.querySelector<HTMLElement>('.wk-card')
  const steps=root.querySelector<HTMLElement>('.wk-steps')
  const transport=root.querySelector<HTMLElement>('.wk-transport')
  const floating=root.querySelector<HTMLElement>('.nh-toolbar')
  const short=w>h&&h<=510
  if(title){
    const last=title.lastElementChild
    // Only scroll when a long translation actually exceeds the safe area.
    const content=last?last.getBoundingClientRect().bottom-title.getBoundingClientRect().top+title.scrollTop:0
    title.classList.toggle('nh-scroll-title',short&&content>title.clientHeight+1)
  }
  const rainTitle=title?.classList.contains('nh-rain-title')&&title.offsetWidth?title:undefined
  const sideColumn=rainTitle&&rainTitle.offsetWidth<w*.65
  const portrait=!short&&!sideColumn&&(w<=720||w/h<.9)
  const clean=!steps?.offsetHeight&&!title?.offsetHeight&&!card?.offsetHeight
  if(clean)return {x:.5,y:.485,width:.9,height:.88}
  if(portrait){
    const top=title?.offsetHeight?title.getBoundingClientRect().bottom-rect.top+4:66
    // In a very short portrait the four tools occupy only the lower
    // right corner. Let the ramp use the rest of that strip and keep the
    // projected labels clear of the actual touch targets.
    const corner=h<=650&&rainTitle&&tools?.offsetHeight
      ?tools.getBoundingClientRect():undefined
    const low=[steps,corner?null:tools,transport,card,floating].filter(i=>i?.offsetHeight).map(i=>i!.getBoundingClientRect().top-rect.top)
    const bottom=Math.max(top+72,Math.min(...low,h-56)-6)
    return {x:.5,y:(top+bottom)/2/h,width:.952,height:bound((bottom-top)/h,.14,.68),
      tools:corner?{left:corner.left-rect.left,top:corner.top-rect.top}:undefined}
  }
  if(short)return {x:.695,y:transport?.offsetHeight?.45:.48,width:.57,height:transport?.offsetHeight?.57:.73}
  // The minimum width of the translated comparison can take more than
  // 35% of a tablet. Keep the ramp camera and its projected tags in the
  // same free area, using the actual right edge of the table.
  if(sideColumn){
    const safe=(rainTitle.getBoundingClientRect().right-rect.left+14)/w
    if(safe>.35){
      const bottom=Math.min(...[transport,tools].filter(el=>el?.offsetHeight)
        .map(el=>el!.getBoundingClientRect().top-rect.top),h-56)-8
      const top=Math.max(64,h*.12)
      return {x:(safe+.98)/2,y:(top+bottom)/2/h,width:.98-safe,height:(bottom-top)/h}
    }
  }
  const left=card?.offsetWidth?card.getBoundingClientRect().right-rect.left:0
  const x=left?bound(.5+left/w*.48,.615,.74):opening?.674:.635
  return {x,y:transport?.offsetHeight?.442:.475,width:Math.min(1.97*(1-x),opening?.625:.666),
    height:transport?.offsetHeight?bound((h-226)/h,.48,.726):.774}
}

export class Rig {
  camera = new T.PerspectiveCamera(32,1,.02,650)
  orbit:OrbitControls
  rev=-1; width=1;height=1
  room:ScreenRoom={x:.5,y:.5,width:.8,height:.8}
  shift=new T.Vector2(.5,.5)
  elapsed=0
  private wish?:Viewpoint
  private initial=true
  private lock=false
  private moving=false
  private overview=false
  private jointTravel=0
  private lastPose=''
  private lastUnit=''
  private touch:()=>void
  private gestures=new AbortController()
  private eventRoot:Node
  constructor(readonly root:HTMLElement,canvas:HTMLCanvasElement,readonly j:Journey) {
    this.eventRoot=canvas.getRootNode()
    this.orbit=new OrbitControls(this.camera,canvas)
    Object.assign(this.orbit,{enableDamping:true,dampingFactor:.115,autoRotate:false,enablePan:true,
      zoomSpeed:1.03,rotateSpeed:.64,panSpeed:.73,minDistance:.07,maxDistance:750,maxPolarAngle:Math.PI-.11})
    this.touch=()=>{
      this.wish=undefined
      const changed=!this.j.detached
      this.j.detached=true
      if(this.j.playing&&(this.j.ridingNow||has(this.j.activeFocus,'drive','lane','walk','lift','follow'))){
        this.j.playing=false;this.j.touch()
      }else if(changed)this.j.touch()
    }
    const events={capture:true,passive:true,signal:this.gestures.signal}
    let initial:[number,number,number]|undefined
    canvas.addEventListener('pointerdown',e=>{
      if(e.isPrimary)initial=[e.clientX,e.clientY,e.pointerId]
      else this.touch()
    },events)
    canvas.addEventListener('pointermove',e=>{
      if(initial&&e.pointerId===initial[2]&&Math.hypot(e.clientX-initial[0],e.clientY-initial[1])>4){
        this.touch();initial=undefined
      }
    },events)
    canvas.addEventListener('wheel',this.touch,events)
    this.orbit.addEventListener('start',()=>{this.lock=true})
    this.orbit.addEventListener('end',()=>{initial=undefined;this.lock=false})
  }
  size(w:number,h:number){
    this.width=w;this.height=h
    this.camera.aspect=w/h
    this.room=measureRoom(this.root)
    this.camera.updateProjectionMatrix()
  }
  info(){
    return {eye:this.camera.position.toArray(),target:this.orbit.target.toArray(),fov:this.camera.fov}
  }
  reset(){this.j.changeView()}
  update(v:Frame,dt:number){
    const {camera:cam,orbit,j,width:w,height:h,room}=this
    const newView=this.rev!==j.revision
    if(newView){
      this.jointTravel=this.lastPose==='rebar'&&v.focus==='rebar'?(j.detail==='barTower'?2.24:1.52):0
      this.rev=j.revision;this.elapsed=0;this.wish=j.restorePose;j.restorePose=undefined
      this.lock=false;this.overview=false;this.lastPose=''
      orbit.enableDamping=false;orbit.update();orbit.enableDamping=true
    }
    const pose=mainLens(j,v)
    // A restored paused guided shot is a starting eye, never a permanent
    // camera lock. Scrubbing or replaying follows the model from that eye.
    if(!newView&&!j.detached)this.wish=undefined
    const fixed=this.wish??pose.inside
    const direct=!!pose.inside
    // Stay on the road when framing the entire shelter. Dollying back on
    // a tall phone would put the camera behind the opposite tree canopy.
    const span=Math.max(pose.width/Math.max(.1,room.width*cam.aspect),pose.height/room.height)
    // At the site overview on a short handset, a 30° lens would need
    // to retreat past OrbitControls' distance limit and crop the towers.
    const minimum=j.trial?.spot==='site'?T.MathUtils.radToDeg(2*Math.atan2(span,2*orbit.maxDistance))
      :pose.fitWidth&&pose.limit?T.MathUtils.radToDeg(2*Math.atan2(pose.width,2*pose.limit*cam.aspect*room.width)):0
    const angle=fixed?.fov??bound(minimum,pose.fov,90)
    const delta=bound(dt,.0001,.09)
    this.elapsed+=delta
    // Two edits cross solid enclosures. A continuous camera there would
    // cut through the car roof or the apartment wall for a few frames.
    const edit=v.person>0&&(this.lastPose==='drive'&&v.focus==='ev'||this.lastPose==='lift'&&v.focus==='hall')
    // When a shell is exchanged for the device inside, the next model can
    // be a hundred times smaller. Keep its anchor in shot from frame one.
    // With the ceiling reinstalled, approach the lamp from inside the room.
    const crossCeiling=v.focus==='lamp'&&this.lastPose!=='lamp'
    const insert=!!(pose.unit||this.lastUnit)&&
      (this.lastUnit!==pose.unit||this.lastPose!==v.focus||newView)
    this.lastUnit=pose.unit??''
    const jumpOnPath=v.focus==='stroll'&&(newView||Math.hypot(pose.at[0]-orbit.target.x,pose.at[2]-orbit.target.z)>1.15)
    const snap=this.initial||edit||crossCeiling||jumpOnPath||(newView&&(!!this.wish||reduced()||j.step==='drive'&&!j.saved))
    this.lastPose=v.focus
    const f=snap?1:ideal(1,6.4,delta)
    const portrait=w/h<.9, seated=!!pose.inside
    const sx=seated?.5:room.x,sy=seated?portrait?.52:.5:room.y
    this.shift.x=lerp(this.shift.x,sx,f);this.shift.y=lerp(this.shift.y,sy,f)
    if(!this.lock && (!j.detached||newView)) {
      const a=vector(fixed?.target??pose.at)
      const half=Math.tan(T.MathUtils.degToRad(angle*.5))
      const idealDistance=.5*span/half
      const d=Math.min(pose.limit??Infinity,idealDistance)
      const n=fixed?vector(fixed.eye).sub(a):vector(pose.from).normalize().multiplyScalar(d)
      const now=cam.position.clone().sub(orbit.target)
      const old=Math.max(.001,now.length())
      const current=now.normalize(), idealDir=n.clone().normalize()
      const cameraChange=has(v.focus,'follow','drive','lane','lift','ceiling','walk','stroll')||j.ridingNow
      const speed=direct?17:cameraChange?9.8:6.1
      const joint=!snap&&this.elapsed<=this.jointTravel+delta&&this.jointTravel>0
      const part=snap?1:joint?jointMove(this.elapsed,delta,this.jointTravel):ideal(1,speed,delta)
      const t=snap?1:ideal(1,speed*(v.focus==='drive'?2.15:1.38),delta)
      let next=Math.exp(lerp(Math.log(old),Math.log(Math.max(.07,n.length())),part))
      if(snap){
        orbit.target.copy(a)
        cam.position.copy(a).add(n)
      }else{
        const progress=joint&&Math.abs(old-d)>.001?bound((next-old)/(d-old)):joint?part:t
        orbit.target.lerp(a,progress)
        if(insert&&!fixed){
          next=bound(next,d*.68,d*1.54)
          const delta=orbit.target.clone().sub(a)
          orbit.target.copy(a).add(delta.clampLength(0,.075*next))
          if(current.dot(idealDir)<.83)current.copy(idealDir)
        }
        const q=new T.Quaternion().setFromUnitVectors(current,idealDir)
        const out=current.applyQuaternion(new T.Quaternion().slerp(q,part)).normalize()
        cam.position.copy(orbit.target).addScaledVector(out,next)
      }
      cam.fov=lerp(cam.fov,angle,part)
      this.moving=a.distanceTo(orbit.target)>.02 || Math.abs(d-old)>.1
    }
    orbit.update()
    const distance=cam.position.distanceTo(orbit.target)
    cam.near=seated?.047:bound(distance/124,.002,.82)
    cam.far=Math.max(95,distance*2.3+240)
    cam.setViewOffset(w,h,-(this.shift.x-.5)*w,-(this.shift.y-.5)*h,w,h)
    cam.updateMatrixWorld()
    v.camera=cam.position.toArray()
    v.target=orbit.target.toArray()
    v.distance=distance
    v.span=2*distance*Math.tan(cam.fov*Math.PI/360)*Math.min(cam.aspect*room.width,room.height)
    j.pose={eye:v.camera,target:v.target,fov:cam.fov}
    const atHome=Math.abs(orbit.target.x)<7.4&&Math.abs(orbit.target.z)<6.6&&Math.abs(orbit.target.y-v.y)<3.4
    // A close-up stays at its real-world anchor. Zooming out reveals the
    // surrounding room, then the tower and finally the rest of the grounds.
    if(j.detached&&v.place!=='sample'&&pose.unit){
      if(v.span>Math.max(.85,1.77*Math.max(pose.width,pose.height))){
        v.focus=v.place
        v.ghost=j.glass
      }
    }
    const detail=has(v.focus,'rebar','square')
    // A real dolly across scales: keep the target point and only substitute the surrounding shell.
    if(j.detached&&!detail&&v.place!=='drive'&&v.place!=='sample'){
      const fullDistance=32*Math.max(1,1/cam.aspect)
      if(v.place==='flat'&&distance>fullDistance*1.48){v.place='tower';this.overview=true}
      if((v.place==='tower'||this.overview)&&distance>fullDistance*5.4)v.place='site'
      if((v.place==='tower'||v.place==='site')&&distance<fullDistance*.85&&atHome)v.place='flat'
      if(v.place==='site'&&orbit.target.y<-2&&distance<46)v.place='garage'
    }
    this.initial=false
    return v
  }
  dispose(){
    this.gestures.abort()
    // OrbitControls r183 looks up getRootNode() again on disconnect. During
    // a keyed canvas replacement that can already be the detached canvas.
    // The keyup capture may also be live if Ctrl was held during teardown.
    const ctrl=this.orbit as OrbitControls&{
      _interceptControlDown?:EventListener
      _interceptControlUp?:EventListener
    }
    if(ctrl._interceptControlDown)this.eventRoot.removeEventListener('keydown',ctrl._interceptControlDown,true)
    if(ctrl._interceptControlUp)this.eventRoot.removeEventListener('keyup',ctrl._interceptControlUp,true)
    this.orbit.dispose()
  }
}
