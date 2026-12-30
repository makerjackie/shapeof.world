import * as T from 'three'
import { mainsPower, overcast, twilight } from './light-cycle'
import { edgeResolve } from './edge-resolve'
import { clipLongRuns, DetailBands } from './detail'
import { daylight, anchorShadows } from './daylight'
import { casting, trimTrain } from './finish'
import { LIFT } from './levels'
import { mark } from './flow'
import { spotlight, type Layer } from './focus'
import { buildGround, EAST, FACE, WEST } from './ground'
import { buildMains } from './mains'
import { buildMetro } from './metro'
import { smooth } from './model'
import { buildOutfall } from './outfall'
import type { StepId } from './story'
import { buildStreet } from './street'
import { aim, type View } from './view'
import { disposeTree, glowMap, group } from './workshop'

export type Frame = {
  time:number; train:number; distance:number; stage:StepId; watching:StepId; still:boolean; visit:number; layer?:Layer; metres:number
  cover:number; action:number; rise:number; pump:number; gravity:number; flow:number; fill:number
  tide:number; rain:number; dusk:number; cloud:number; pond:number; slow:number; blocked:number; inletPhase:number
  /** Mains power on this street, the morning rush, settlement, pumps switched off. */
  live:number; rush:number; sink:number; halted:boolean
}

// Match entire groups. In particular, "water" also occurs in the names
// Tidewater Avenue and Tidewater Bay, both of which need static shadows.
const moving = new Set(['Traffic', 'Waiting at the kerb and under the bus canopy', 'Tap handle',
  'Rising flood barrier', 'Office on piles', 'Line 2', 'Non-return flap', 'Pump impeller', 'Camphor leaves on the grate'])

export function district(canvas:HTMLCanvasElement, mobile:boolean) {
  const renderer = new T.WebGLRenderer({ canvas, antialias:true, alpha:false, powerPreference:'high-performance' })
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.NeutralToneMapping
  renderer.toneMappingExposure=1

  const edges=edgeResolve(renderer)
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(26,1,.05,1200)
  const sun=daylight(scene,renderer,mobile), map=glowMap()
  const bands=new DetailBands()
  const surface=group(scene,'Tidewater Avenue')
  const street=buildStreet(surface,mobile,camera,bands)
  const ground=buildGround(scene,mobile,bands)
  const metro=buildMetro(scene,surface,map,mobile)
  const mains=buildMains(scene,surface,bands)
  const river=group(scene,'River and pump house')
  const outfall=buildOutfall(river,bands)

  // A bright line across the cut follows the reader down.
  const level=new T.Mesh(new T.PlaneGeometry(EAST-WEST,.16),new T.MeshBasicMaterial({color:0xe04a1b,toneMapped:false,transparent:true,opacity:.95,depthWrite:false}))
  level.name='Depth line'
  level.renderOrder=5
  scene.add(level)

  const patina=casting()
  for(const part of [surface,ground.root,river,mains.power,mains.gas,mains.clean,mains.foul,mains.drain,mains.fiber])patina.finish(part)
  trimTrain(metro.root)
  scene.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const m=o.material as T.Material
    const lit=m instanceof T.MeshStandardMaterial||m instanceof T.MeshLambertMaterial
    if(lit)o.receiveShadow=true
    if(m.transparent || !(lit || o.name==='Curtain wall with recessed rooms'))return
    for(let a:T.Object3D|null=o;a;a=a.parent)if(moving.has(a.name))return
    o.castShadow=true
  })

  anchorShadows(scene)
  clipLongRuns(scene)
  const light=spotlight()
  const named=(name:string,layer:Layer,id?:StepId)=>{
    const part=surface.getObjectByName(name)
    if(!part)return
    light.belong(part,layer)
    if(id)mark(part,id)
  }
  named('Avenue','road'); named('Pavement courses','road'); named('Standing water','road')
  named('Metro entrance','metro','metro'); named('Street fountain','water','tap')
  named('Storm inlet','storm','storm'); named('Compact substation','power','lamp')
  named('Road luminaires','power','lamp'); named('LED arrays','power','lamp')
  light.belong(surface,'street')
  light.belong(ground.soil,'soil'); light.belong(ground.rock,'rock'); light.belong(ground.lining,'metro')
  light.belong(ground.well,'river'); light.belong(ground.block,'office',true); light.belong(ground.piles,'pile')
  light.belong(mains.fiber,'fiber'); light.belong(mains.power,'power'); light.belong(mains.gas,'gas')
  light.belong(mains.clean,'water'); light.belong(mains.foul,'sewer'); light.belong(mains.drain,'storm')
  light.belong(metro.root,'metro'); light.belong(river,'river')
  mark(ground.block,'pile'); mark(ground.piles,'pile'); mark(metro.root,'metro'); mark(ground.lining,'metro'); mark(river,'outfall')

  let w=1,h=1,dpr=1,visit=-1,last=0,sunk=0
  // A train or a reflection can enter a shared view long after the first
  // frame. Queue all the links together, including initially hidden meshes,
  // and populate the uniform tables while the printed cover is still up.
  renderer.compile(scene,camera)
  for(const program of renderer.info.programs ?? [])program.getUniforms()
  sun.shade()
  const ray=new T.Raycaster()
  const uv=new T.Vector2()
  const hits:T.Object3D[]=[]
  return {
    renderer, camera,
    resize(width:number,height:number,ratio:number){
      w=width; h=height; dpr=ratio
      renderer.setDrawingBufferSize(w,h,dpr)
    },
    paint(view:View,f:Frame) {
      const {stage,action,time:t}=f
      const r=aim(camera,view,w,h,f.cover)
      const dt=Math.max(0,Math.min(.1,t-last))
      last=t
      const jump=visit<0
      visit=f.visit
      overcast.value=f.cloud
      twilight.value=f.dusk
      sun.update(f.cloud,f.dusk)
      mainsPower.value=f.live
      light.update(stage,f.layer,f.live,dt||1/60,jump||f.still,f.watching)
      const tap=stage==='tap'?action:0
      street(t,f.distance,f.rain,f.pond,f.blocked,tap,f.slow,dpr,h*dpr,view[0],Math.max(view[6],view[5]*w/h),f.flow,f.inletPhase)
      if(Math.abs(sunk-f.sink)>.008||jump){
        sunk=f.sink
        // Only static parts cast into the daylight map. The moving
        // frame and its piles receive shadows without invalidating it.
        ground.settle(f.sink)
      }
      const trainX=metro.update(f.train,f.rise,f.rush,camera,h*dpr)
      const backed=smooth(.90,1,f.fill)*smooth(.004,.03,f.pond)
      mains.update(t,stage,tap,f.flow,f.fill,backed,f.live,f.rush)
      outfall(t,stage,f.tide,f.pump,f.fill,f.gravity,f.halted)
      level.visible=stage==='slice'
      level.position.set((WEST+EAST)/2,LIFT-f.metres,FACE+.12)
      level.scale.y=Math.max(.35,r/150)
      bands.update(camera,h*dpr)
      renderer.render(scene,camera)
      edges.draw()
      return {trainX,r}
    },
    pick(clientX:number,clientY:number) {
      const rect=canvas.getBoundingClientRect()
      uv.set((clientX-rect.left)/rect.width*2-1,1-(clientY-rect.top)/rect.height*2)
      ray.setFromCamera(uv,camera)
      hits.length=0
      scene.traverseVisible(item=>{ if(item.userData.stop) hits.push(item) })
      const touch=ray.intersectObjects(hits,false)[0]
      return touch?.object.userData.stop as StepId|undefined
    },
    dispose(){
      edges.dispose()
      sun.dispose()
      patina.dispose()
      disposeTree(scene)
      renderer.dispose()
    },
  }
}
