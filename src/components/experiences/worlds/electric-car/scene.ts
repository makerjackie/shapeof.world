import * as T from 'three'
import { motion, projectedPull, pullPart, releaseCase, releasePlug, spinGear, type Linkage } from './drag'
import { Fine } from '~/lib/fine-screen'
import { cancelWorldFrame, requestWorldFrame, subscribeWorldPlayback } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import { chargePercent } from './model'
import { lateFrames } from './hill'
import { recoveryLevel } from './edrive-kinematics'
import { createCabin } from './cabin'
import { Director,wrap } from './camera'
import { clamp,fade,lerp,v,type Point } from './fabrication'
import { createShell } from './shell'
import { prepareSedan, halfRanges } from './sedan'
import { SECTION, clipOffset } from './section'
import { createStudio } from './studio'
import { advance, isMotor, LAYER_LIFT, onRoad, ONE_TURN, within, type Part, type Visit } from './tour'
import { createWheels } from './wheels'
import type { createDrive } from './edrive'
import type { createPlatform } from './platform'
import type { createCharger } from './charger'
import type { useCarSound } from './sound'

function parts(s:Visit) {
  const {id,open}=s
  const drive=isMotor(id), moving=onRoad(id), plugged=id==='plug'
  const bare=id==='frame'||id==='pack'||id==='heat'||drive
  return {
    layers:id==='layers'?open:0,
    off:bare?1:0,
    pack:id==='pack'?open:(moving||id==='heat'||plugged&&s.skin!==0?1:0),
    module:id==='pack'&&s.detail?1:0,
    disc:id==='brake'&&s.detail?1:0,
    extract:drive?1:0,
    inverter:id==='inverter'?open:0,
    cut:id==='motor'||id==='gears'?open:id==='rotor'?1:0,
    split:id==='rotor'?open:0,
    field:id==='motor'||id==='inverter'?open:id==='rotor'?1-open:0,
    slice:moving||plugged?(s.skin===1? SECTION:s.skin===2?1:0):0,
    hatch:id==='cargo'?1:0,
    spread:id==='layers'?open:id==='brake'&&s.skin!==0?1:0,
    station:id==='plug'?1:0,
    road:moving&&!s.downhill?1:0,
    inside:within(id)?1:0,
    heat:id==='heat'?1:0,
    temperatureMap:id==='heat'?open:0,
    energy:moving||id==='frame'?1:0,
    incline:s.grade/100,
  }
}
type Pose=ReturnType<typeof parts>
const speeds:Partial<Record<keyof Pose,number>>={layers:3.25,module:3.64,disc:6,off:4.3,extract:4.8,slice:6.5,station:6,hatch:4.1,pack:4.7,inside:6}
const groups:Part[]=['shell','cabin','wheel','platform','pack','inverter','motor','gear','cooling','charge']
const point = new T.Vector3()
const cursor = new T.Vector2()

export class Showroom {
  private renderer:T.WebGLRenderer
  private scene=new T.Scene()
  private rig=new T.Group()
  private director=new Director()
  private studio:ReturnType<typeof createStudio>
  private fine=new Fine(.52)
  private cabin:ReturnType<typeof createCabin>
  private shell:ReturnType<typeof createShell>
  private readonly clipCar: ReturnType<typeof halfRanges>
  private wheels=createWheels()
  private charger?:ReturnType<typeof createCharger>
  private auxiliary=false
  private preparedDrive=false
  private vehiclePlane = new T.Plane(new T.Vector3(0,0,-1),2)
  private pose:Pose
  private ray=new T.Raycaster()
  private raf=0
  private observer:ResizeObserver
  private panels?:MutationObserver
  private closeHands:()=>void
  private closePlayback:()=>void
  private last=0
  private untilRead=0
  private plugReading=-1
  private waitingRead=false
  private time=0
  private gone=false
  private failed=false
  private small:boolean
  private w=0
  private h=0
  private quality=1
  private frames=0
  private cost=0
  private sceneKey=''
  private opacity=.9
  private dirty=true
  private presentUntil=0
  private page:Element|null
  private clean=false
  private delayed=0
  private compact=false
  private forceDetail=false
  private userDrag=false
  private heldLoad=false
  private warm=0
  private previousCases=0
  calm=false
  private epoch=0
  get revision() {return this.epoch}
  set revision(next:number) {
    if(next===this.epoch)return
    this.epoch=next
    this.last=this.untilRead=0
    this.waitingRead=false
    this.sound.silence()
  }
  onReading:(sameFrame?:boolean)=>void=()=>{}
  onInspect:(part:Part|null)=>void=()=>{}
  onSimplify:()=>void=()=>{}
  onFailure:(e:unknown)=>void=()=>{}
  constructor(private canvas:HTMLCanvasElement,private host:HTMLDivElement,
    private pins:HTMLDivElement,private visit:()=>Visit,private sound:ReturnType<typeof useCarSound>,calm:boolean,
    asset:T.Group,private platform:ReturnType<typeof createPlatform>,private drive:ReturnType<typeof createDrive>) {
    this.page=host.closest('.experience-page')
    this.calm=calm
    this.small=matchMedia('(pointer: coarse)').matches||Math.min(innerWidth,innerHeight)<580
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
    this.renderer.localClippingEnabled=true
    this.studio=createStudio(this.renderer,this.scene,this.small)
    const sedan=prepareSedan(asset,this.studio)
    this.clipCar=halfRanges(sedan)
    this.shell=createShell(sedan)
    this.cabin=createCabin(sedan)
    this.pose=parts(visit())
    this.previousCases=Math.floor(visit().loading)
    this.rig.add(this.shell.root,this.wheels.root,this.cabin.root,platform.root,drive.root)
    this.shell.root.userData.evPart='shell'
    this.wheels.root.userData.evPart='wheel'
    this.scene.add(this.rig)
    for(const body of [this.shell.root,this.cabin.root]) {
      body.traverse(o=>{
        if(o instanceof T.Mesh) {
          const m=o.material as T.Material
          m.clippingPlanes=[this.vehiclePlane]
          if(m.name==='Glass') this.opacity=m.opacity
        }
      })
    }
    this.closeHands=this.hands()
    this.observer=new ResizeObserver(this.size)
    this.observer.observe(host)
    document.addEventListener('visibilitychange',this.visibility)
    canvas.addEventListener('webglcontextlost',this.lost)
    // Shell dialogs leave the page visible. Park the existing clock while
    // a player reads or shares, so a live run cannot finish behind a panel.
    if(this.page) {
      this.panels=new MutationObserver(this.visibility)
      this.panels.observe(this.page,{attributes:true,attributeFilter:['data-panel-open']})
    }
    // The global pause guard keeps its pending frame on tab changes.
    const resetClock=()=>{this.last=0}
    this.closePlayback=subscribeWorldPlayback({onPause:resetClock,onResume:resetClock})
    this.size()
    this.visibility()
  }

  private size=()=>{
    if(this.gone)return
    const w=this.w=Math.max(2,this.host.clientWidth)
    const h=this.h=Math.max(2,this.host.clientHeight)
    const cap=Math.sqrt((this.small?1.65e6:3.32e6)/(w*h))
    const usual=Math.min(devicePixelRatio,this.small?1.86:2,cap)*this.quality
    this.renderer.setPixelRatio(this.fine.ratio(w,h,usual))
    this.renderer.setSize(w,h,false)
    this.dirty=true
  }
  private visibility=()=>{
    this.last=this.delayed=0
    cancelWorldFrame(this.raf)
    if(document.hidden||this.page?.getAttribute('data-panel-open')==='true') {
      this.sound.silence()
      return
    }
    if(!this.gone&&!this.failed)this.raf=requestWorldFrame(this.tick)
  }
  private lost=()=>{
    this.failed=true
    cancelWorldFrame(this.raf)
    this.sound.silence()
  }
  private fail=(error:unknown)=>{
    if(this.gone||this.failed)return
    this.lost()
    this.onFailure(error)
  }

  /** Only the charging equipment is specific to one stop. */
  private reveal(s:Visit) {
    if(!this.charger&&!this.auxiliary&&s.id==='plug') {
      this.auxiliary=true
      import('./charger').then(module=>{
        if(this.gone||this.failed)return
        this.charger=module.createCharger()
        this.rig.add(this.charger.root)
        this.dirty=true
      }).catch(this.fail)
    }
  }

  private flex(s:Visit,dt:number) {
    const goal=parts(s),p=this.pose
    let speed=0
    for(const k of Object.keys(goal) as (keyof Pose)[]) {
      const a=p[k],b=goal[k]
      if(a===b)continue
      const rate=this.userDrag?23:(speeds[k]??5.15)
      const u=this.calm||s.downhill&&k==='incline'||Math.abs(a-b)<.001?b:T.MathUtils.damp(a,b,rate,dt)
      if(k!=='road'&&k!=='energy'&&k!=='incline') speed=Math.max(speed,Math.abs(u-a)/(dt||1))
      p[k]=u
      this.dirty=true
    }
    return clamp(speed*.46)
  }
  private place(s:Visit,dt:number) {
    const p=this.pose,c=s.car
    const side=s.downhill?-1:1
    const recovery=s.downhill?recoveryLevel(c.regenKW):undefined
    const lift=p.layers,hidden=p.off>.966||p.slice>.96
    const shell=this.shell.root,room=this.cabin.root,rims=this.wheels.root
    shell.visible=room.visible=!hidden
    // The first cut runs down the centre tunnel and preserves a whole
    // outboard seat. A second cut removes the remaining half of the body.
    this.vehiclePlane.normal.z=-side
    this.vehiclePlane.constant=clipOffset(p.slice)
    this.clipCar(side,this.vehiclePlane.constant)
    shell.position.y=LAYER_LIFT.body*lift+4.73*p.off
    room.position.y=LAYER_LIFT.cabin*lift+3.68*p.off
    this.shell.update(Math.min(1,c.brake*4),Math.max(p.station,fade(s.lead,0,.335)),p.hatch)
    this.shell.glass.traverse(o=>{ if(o instanceof T.Mesh) o.material.opacity=lerp(this.opacity,.139,p.inside) })
    if(!hidden) {
      const exposed=p.slice>.02||lift>.03
      const close=p.inside>.05||s.view.manual&&s.view.zoom<.7||exposed&&s.paused
      this.cabin.update(c,s.slide,s.loading,close,s.downhill?-c.brake:s.pedal,exposed)
    }
    const down=fade(p.extract,.04,1)
    this.rig.rotation.z=-Math.atan(p.incline)
    rims.visible=down<.987&&p.inside<.975
    rims.position.y=-down*1.24
    if(rims.visible) {
      const thermal=s.downhill?Math.max(p.disc,fade(p.slice,.03,SECTION)):p.disc
      this.wheels.update(s.angle,c.friction,p.spread,p.disc,c.brakeC,side,thermal)
    }
    if(this.charger) {
      this.charger.root.visible=p.station>.005
      this.charger.root.position.x=(1-p.station)*2.22
      if(this.charger.root.visible) this.charger.update(c,s.lead,this.time,p.slice>.21)
    }
    const prepare=s.id==='car'&&!this.host.hasAttribute('data-ready')
    // Do not submit the whole skateboard while the cut is still outside
    // the sill. This is especially costly with the pass behind the car.
    const instruments=prepare||lift>.001||p.off>.001||this.vehiclePlane.constant<.962||p.extract>.001
    const base=this.platform
    base.root.position.y=-down*1.24
    base.root.visible=instruments&&down<.987
    base.section.root.scale.z=side
    base.section.root.visible=Math.abs(p.slice-SECTION)<.003&&p.off<.005&&p.layers<.005&&p.hatch<.005
    base.section.bag.visible=s.loading>=2
    if(base.root.visible) base.update(c,s.paused||prepare?0:dt,s.downhill?c.elapsed:this.time,p.pack,p.energy,p.heat,p.pack>.02,p.module,p.temperatureMap,recovery)
    // Looking across the road the rear drive stays behind the uncut
    // floor pan until the knife reaches the outer wall of the tray.
    this.drive.root.visible=instruments&&(!s.downhill||this.vehiclePlane.constant<=.716||lift>.001||p.off>.001)
    if(this.drive.root.visible) {
      const state={
        wheelAngle:s.angle,motorAngle:s.angle*9,torque:c.torque,power:c.dcKW,heat:clamp((c.motorC-35)/65),
        split:p.split,open:p.inverter,cut:p.cut,field:p.field,
        motorC:c.motorC,temperatureMap:p.temperatureMap,recovery,measureGap:s.id==='motor'&&s.detail,
      }
      if(!this.preparedDrive&&((s.id==='frame'&&p.off>.99)||s.id==='pack'||s.id==='inverter')) {
        // The winding colours and fading covers need different programs
        // from the closed assembly. Link them ahead of the first cut.
        this.preparedDrive=true
        this.drive.update({...state,cut:.5})
        this.renderer.compile(this.drive.root,this.director.eye,this.scene)
        if(s.id==='frame')this.renderer.compile(this.platform.pack,this.director.eye,this.scene)
      }
      this.drive.update(state)
    }
    this.host.toggleAttribute('data-close-view',s.view.manual&&s.view.zoom<.87)
    this.director.update(s,dt,this.w,this.h,lift,this.calm,this.clean,this.revision,p.split,this.host.hasAttribute('data-inspect'))
  }

  private tick=(stamp:number)=>{
    if(this.gone||this.failed||document.hidden)return
    try {
      const interval=this.last?clamp((stamp-this.last)/1000,.001,.25):0
      const dt=Math.min(.09,interval||1/60)
      this.last=stamp
      const s=this.visit(),key=s.id+this.revision+(s.downhill?'-pass':'')
      // Drop only the expensive picture. Input sampling, clocks, the pack
      // model and mechanical audio keep running on this same frame loop.
      if(!this.compact&&!this.forceDetail) {
        this.delayed=s.downhill&&!s.paused&&key===this.sceneKey ? lateFrames(this.delayed,interval) : 0
        if(this.delayed>=3) {
          this.compact=true
          this.onSimplify()
        }
      }
      const sketch=!!s.downhill&&this.compact
      if(key!==this.sceneKey) {
        this.sceneKey=key
        this.previousCases=Math.floor(s.loading)
        this.fine.rest()
        if(!sketch)this.reveal(s)
        this.cost=this.frames=0
        this.warm=.64;this.dirty=true
      }
      const clean=this.page?.getAttribute('data-overlays-hidden')==='true' && this.page?.getAttribute('data-guide-autoplay')!=='true'
      if(clean!==this.clean) {this.clean=clean;this.dirty=true}
      const servo=this.flex(s,dt)
      let completed=false
      if(!s.paused) {
        const turns=Math.floor(s.angle*9/ONE_TURN)
        advance(s,s.downhill?interval:dt,this.heldLoad)
        completed=!!s.downhill&&s.paused
        if(s.id==='gears'&&s.detail&&Math.floor(s.angle*9/ONE_TURN)>turns)this.sound.hit('tick')
        this.time+=dt
        this.dirty=this.waitingRead=true
        if(this.previousCases<Math.floor(s.loading)) this.sound.hit('bag')
        this.previousCases=Math.floor(s.loading)
      }
      if(!sketch&&(this.dirty||stamp<this.presentUntil||!this.director.settled||this.director.reframing)) {
        this.place(s,dt)
        this.draw()
        // A paused deep link may otherwise submit just one frame. Keep the
        // back buffer readable across the opening poster's two samples.
        if(!this.presentUntil)this.presentUntil=performance.now()+170
        this.marks(s)
        this.dirty=false
        this.warm-=dt
        if(this.fine.tick(dt)) this.size()
        if(this.warm<=0 && !this.fine.on) {
          this.cost+=strain(dt);this.frames++
          if(this.frames===45) {
            if(this.cost>1.76 && this.quality>.68){this.quality*=.84;this.size()}
            this.cost=this.frames=0
          }
        }
      }
      this.sound.update(s.car,{inside:this.pose.inside,focus:this.pose.extract,servo,paused:s.paused,
        downhill:s.downhill,disc:this.pose.disc})
      const display=s.id==='plug'?chargePercent(s.car.soc)*1000+Math.round(s.car.chargeKW):-1
      const meterChanged=display!==this.plugReading
      if(((this.untilRead-=dt)<=0||meterChanged||completed)&&this.waitingRead) {
        this.plugReading=display
        this.onReading(completed||meterChanged&&display>=0)
        this.untilRead=s.downhill?.045:.105;this.waitingRead=false
      }
      if(!this.gone&&!this.failed)this.raf=requestWorldFrame(this.tick)
    } catch(e) { this.fail(e) }
  }

  private draw() {
    const p=this.pose,s=this.visit()
    if(s.id==='car'&&!this.host.hasAttribute('data-ready')){
      // Submit the first layer's VAOs, shaders and instance buffers into
      // a single scissored pixel before presenting the closed car. A bare
      // compile would leave the uploads for the first frame of the lift.
      const outside=[this.shell.root,this.cabin.root,this.wheels.root]
      for(const part of outside)part.visible=false
      this.renderer.setScissor(0,0,1,1)
      this.renderer.setScissorTest(true)
      this.studio.render(this.director.eye,0,p,0)
      this.renderer.setScissorTest(false)
      this.platform.root.visible=this.drive.root.visible=false
      for(const part of outside)part.visible=true
    }
    this.studio.render(this.director.eye,this.rig.rotation.z,p,s.travel,s.downhill,s.car.brake)
    this.fine.show(this.renderer)
    if(!this.host.hasAttribute('data-ready')) this.host.setAttribute('data-ready','')
    if(s.id==='launch'&&p.road>.94)this.studio.approach(this.director.eye)
  }

  resumeDetail() {
    this.forceDetail=true
    this.compact=false
    this.last=0
    this.dirty=true
  }
  invalidate(){this.dirty=true}
  snapshot(compose?:(canvas:HTMLCanvasElement,x:number,y:number)=>string|undefined) {
    if(this.gone||this.failed)return null
    // Sharing can park the frame immediately after an input event. Apply
    // pending wheel angles, colours and current direction without stepping.
    if(this.dirty)this.place(this.visit(),0)
    if(compose) {
      this.draw()
      const lens=this.director.eye.view
      const x=lens?.enabled ? .5-lens.offsetX/lens.fullWidth : .5
      const y=lens?.enabled ? .5-lens.offsetY/lens.fullHeight : .5
      return compose(this.canvas,x,y) ?? this.canvas.toDataURL('image/jpeg',.94)
    }
    const s=this.visit(), renderer=this.renderer
    const size=renderer.getSize(new T.Vector2()), ratio=renderer.getPixelRatio()
    const w=1080, h=918
    try {
      renderer.setDrawingBufferSize(w,h,1)
      this.studio.render(this.director.photo(s,w,h),this.rig.rotation.z,this.pose,s.travel,s.downhill,s.car.brake)
      return this.canvas.toDataURL('image/jpeg',.94)
    } finally {
      renderer.setDrawingBufferSize(size.x,size.y,ratio)
      this.draw()
    }
  }

  private marks(s:Visit) {
    if(!this.pins.childElementCount)return
    const p=this.pose
    const anchors:Record<Part,Point>={
      shell:[-.72,1.23+this.shell.root.position.y,.455],cabin:[-.172,.96+this.cabin.root.position.y,.33],
      platform:[-.76,.29,.763],pack:s.detail&&s.id==='pack'?[.184,.57,.44]:[-.13,.335,.1],inverter:[1.322,.546,.08],
      motor:s.detail&&s.id==='motor'?[1.725,.399,.095]:[1.725,.36,.135+p.split*.27],gear:[1.55,.385,-.288],cooling:[-1.91,.562,.2],
      wheel:[-1.45,.36,.891+p.spread*.45*(1-p.disc)],charge:[1.82,.85,1.034],front:[-.78,.945,0],
      rear:[.59,.879,.007],cargo:[1.926,.699,.137],
    }
    if(s.downhill) {
      anchors.shell[2]*=-1
      anchors.cabin[2]*=-1
      // Aim at a visible rear module, clear of the front hub's touch
      // target even in a 320 px high viewport.
      anchors.pack=[.56,.295,-.39]
      anchors.wheel[2]=-(.891+p.spread*.45*(1-p.disc))
    }
    const taken:{x:number;y:number}[]=[]
    for(const node of Array.from(this.pins.children) as HTMLElement[]) {
      const part=node.dataset.point as Part
      point.copy(v(anchors[part]))
      this.rig.localToWorld(point)
      point.project(this.director.eye)
      const x=this.w*(point.x*.5+.5),y=this.h*(.5-point.y*.5)
      const off=point.z>1||point.z<0||x<23||y<72||x>this.w-23||y>this.h-90||!this.director.settled||
        taken.some(a=>Math.abs(a.x-x)<(s.downhill?44:70)&&Math.abs(a.y-y)<47)
      node.style.visibility=off?'hidden':'visible'
      if(!off) {
        node.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0)'
        taken.push({x,y})
      }
    }
  }

  private target(x:number,y:number):Part|null {
    const b=this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(cursor.set((x-b.left)/b.width*2-1,1-(y-b.top)/b.height*2),this.director.eye)
    const meshes:T.Object3D[]=[]
    this.rig.traverseVisible(o=>{if(o instanceof T.Mesh) meshes.push(o)})
    for(const hit of this.ray.intersectObjects(meshes,false)){
      let o:T.Object3D|null=hit.object
      if(o instanceof T.Mesh&&o.material.clippingPlanes?.length && this.vehiclePlane.distanceToPoint(hit.point)<0)continue
      if(this.visit().id==='cargo'){
        const {x,y,z}=hit.point
        if(x>1.19&&x<2.36&&y>.46&&y<.93&&Math.abs(z)<.685)return 'cargo'
      }
      while(o&&!o.userData.evPart)o=o.parent
      const name=o?.userData.evPart as Part|undefined
      if(name&&[...groups,'rear','cargo','front'].includes(name))return name
    }
    return null
  }

  private hands() {
    const screen=this.canvas
    const pointers=new Map<number,T.Vector2>()
    let start=new T.Vector2(),span=0,dragged=false
    let sequence:Visit|undefined
    let hand:{who:Visit;kind:Linkage;initial:Pick<Visit,'lead'|'plugged'|'paused'|'loading'|'bags'>;at:(delta:T.Vector2)=>number}|null=null
    const project=(p:Point)=> {
      const xy=this.rig.localToWorld(v(p)).project(this.director.eye)
      return new T.Vector2((1+xy.x)*this.w/2,(1-xy.y)*this.h/2)
    }
    const catchPart=(delta:T.Vector2)=>{
      const who=this.visit()
      if(!this.director.settled||!['layers','pack','inverter','rotor','gears','rear','plug','cargo'].includes(who.id))return
      let gun=false
      if(who.id==='plug'&&this.charger) {
        const xy=this.charger.grip().project(this.director.eye)
        const b=screen.getBoundingClientRect()
        const offset=new T.Vector2(b.left+(1+xy.x)*this.w/2,b.top+(1-xy.y)*this.h/2)
        gun=offset.distanceTo(start)<Math.max(27,.053*Math.min(this.w,this.h))
      }
      const bounds=screen.getBoundingClientRect()
      const spin=spinGear(who,project,{x:start.x-bounds.left,y:start.y-bounds.top},delta)
      // Expand only the sill's touch area, not the whole open tailgate.
      let target=spin||gun?null:this.target(start.x,start.y)
      if(who.id==='cargo'){
        const edge=project([2.198,.606,-.521]),end=project([2.198,.606,.521])
        const axis=end.sub(edge),offset=start.clone().sub(new T.Vector2(bounds.left,bounds.top)).sub(edge)
        const near=axis.multiplyScalar(clamp(offset.dot(axis)/Math.max(1,axis.lengthSq())))
        if(near.distanceTo(offset)<22)target='cargo'
      }
      const link=spin?null:motion(who,target,gun)
      const at=spin??(link&&projectedPull(link,project,delta))
      if(!at)return
      const kind=link?.kind??'gear'
      hand={who,kind,initial:{lead:who.lead,plugged:who.plugged,paused:who.paused,loading:who.loading,bags:who.bags},at}
      this.heldLoad=kind==='plug'||kind==='case'
      this.onInspect(null)
      screen.dataset.grab=kind
    }
    const release=(cancel:boolean)=>{
      if(hand?.kind==='plug'&&hand.who===this.visit()){
        releasePlug(hand.who,cancel?hand.initial:undefined)
        this.waitingRead=this.dirty=true
      }
      if(hand?.kind==='case'&&hand.who===this.visit()){
        releaseCase(hand.who,cancel?hand.initial:undefined)
        this.waitingRead=this.dirty=true
      }
      this.heldLoad=false
      hand=null
      delete screen.dataset.grab
    }
    const obsolete=()=>{
      if(!sequence||sequence===this.visit())return false
      pointers.clear()
      this.userDrag=false
      release(true)
      sequence=undefined
      return true
    }
    const distance=()=>{const [a,b]=[...pointers.values()];return a&&b?a.distanceTo(b):0}
    const take=()=>{
      this.director.take(this.visit(),this.w,this.h,this.pose.layers,this.clean,this.pose.split)
      this.dirty=true
    }
    const zoom=(amount:number)=>{
      take()
      const s=this.visit(),inCar=within(s.id)
      s.view.zoom=clamp(s.view.zoom*amount,inCar? .68:.275,inCar?1.36:2.65)
    }
    const down=(e:PointerEvent)=>{
      if(e.button!==0)return
      obsolete()
      sequence=this.visit()
      pointers.set(e.pointerId,new T.Vector2(e.clientX,e.clientY))
      screen.setPointerCapture(e.pointerId)
      if(pointers.size===1) {start=new T.Vector2(e.clientX,e.clientY);dragged=false}
      else {release(true);span=distance();dragged=true}
    }
    const move=(e:PointerEvent)=>{
      if(obsolete())return
      const last=pointers.get(e.pointerId)
      if(!last)return
      const p=new T.Vector2(e.clientX,e.clientY)
      if(!dragged && p.distanceTo(start)<5)return
      if(!dragged&&pointers.size===1)catchPart(p.clone().sub(start))
      dragged=this.userDrag=true
      const dx=p.x-last.x,dy=p.y-last.y
      last.copy(p)
      if(hand){
        pullPart(hand.who,hand.kind,hand.at(p.sub(start)))
        this.dirty=this.waitingRead=true
        return
      }
      if(pointers.size>1){
        const next=distance()
        if(span>4&&next>4)zoom(span/next)
        span=next
      } else {
        take()
        const s=this.visit(),k=3.63/Math.max(338,Math.min(this.w,this.h))
        s.view.yaw=wrap(s.view.yaw-dx*k)
        s.view.pitch=clamp(s.view.pitch+dy*k,-1.4,1.54)
      }
    }
    const up=(e:PointerEvent)=>{
      if(obsolete()||!pointers.has(e.pointerId))return
      pointers.delete(e.pointerId)
      if(!pointers.size){
        sequence=undefined
        this.userDrag=false
        if(hand)release(e.type!=='pointerup')
        if(!dragged&&e.type==='pointerup')this.onInspect(this.target(e.clientX,e.clientY))
        this.onReading()
      }
    }
    // A raycast has already handled this tap on pointerup. Suppress its
    // compatibility click before it can hit the newly opened card, even
    // when the card itself has moved underneath the finger.
    const tapped=(e:TouchEvent)=>{
      if (this.visit().downhill && !dragged && e.cancelable) e.preventDefault()
    }
    const scroll=(e:WheelEvent)=>{
      e.preventDefault()
      if(hand)release(true)
      zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?15:1)*.00155,-.43,.43)))
      this.onReading()
    }
    screen.addEventListener('pointerdown',down)
    screen.addEventListener('pointermove',move)
    screen.addEventListener('pointerup',up)
    screen.addEventListener('pointercancel',up)
    screen.addEventListener('lostpointercapture',up)
    screen.addEventListener('touchend',tapped,{passive:false})
    screen.addEventListener('wheel',scroll,{passive:false})
    return ()=>{
      screen.removeEventListener('pointerdown',down)
      screen.removeEventListener('pointermove',move)
      screen.removeEventListener('pointerup',up)
      screen.removeEventListener('pointercancel',up)
      screen.removeEventListener('lostpointercapture',up)
      screen.removeEventListener('touchend',tapped)
      screen.removeEventListener('wheel',scroll)
    }
  }

  dispose() {
    this.gone=true
    document.removeEventListener('visibilitychange',this.visibility)
    this.canvas.removeEventListener('webglcontextlost',this.lost)
    this.observer.disconnect()
    this.panels?.disconnect()
    this.closePlayback()
    this.sound.silence()
    cancelWorldFrame(this.raf)
    this.closeHands()
    const seen=new Set<T.Material>()
    this.scene.traverse(o=>{
      if(o instanceof T.InstancedMesh)o.dispose()
      if(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line){
        o.geometry.dispose()
        for(const m of Array.isArray(o.material)?o.material:[o.material]){
          if(seen.has(m))continue
          for(const texture of Object.values(m)) if(texture instanceof T.Texture)texture.dispose()
          m.dispose();seen.add(m)
        }
      }
    })
    this.studio.dispose()
    this.renderer.dispose()
  }
}
