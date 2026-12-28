import * as T from 'three'
import { makeCut } from './cut'
import { buildEastPlant } from './east-plant'
import { casting, trimTrain } from './finish'
import { mark } from './flow'
import { buildMetro } from './metro'
import { networks } from './networks'
import { buildOutfall } from './outfall'
import { buildPipes } from './plumbing'
import { buildSky } from './sky'
import type { StepId } from './story'
import { buildStreet, LIFT } from './street'
import { aim, type View } from './view'
import { buildWaterworks } from './waterworks'
import { disposeTree, glowMap, group } from './workshop'
import { smooth } from './model'

export type Frame = {
  time:number; train:number; distance:number; cut:number; stage:StepId; visit:number
  action:number; elapsed:number; rise:number; pump:number; gravity:number; flow:number; fill:number
  tide:number; rain:number; pond:number; slow:number; blocked:number; inletPhase:number; replay?:StepId
}

export function district(canvas:HTMLCanvasElement, mobile:boolean) {
  const renderer = new T.WebGLRenderer({ canvas, antialias:true, alpha:false, powerPreference:'high-performance' })
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=.90

  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(32,1,.035,1000)
  const sky=buildSky(scene,renderer), map=glowMap()
  const surface=group(scene,'Tidewater Avenue'), distant=group(scene,'Harbour')
  const street=buildStreet(surface,distant,map,mobile)
  const cutaway=makeCut(scene)
  const metro=buildMetro(cutaway.bunker,surface,map,mobile)
  // Changing the number of lights would recompile every lit material,
  // including those on a moving vehicle. Keep both lamps in the scene and
  // vary the current, even when the corresponding district is out of view.
  scene.attach(street.lamp)
  const platformLight=metro.root.getObjectByProperty('isPointLight',true)
  if(platformLight)scene.attach(platformLight)
  const pipes=buildPipes(cutaway.gallery)
  const wires=networks(cutaway.gallery,surface,map)
  mark(metro.root,'metro')
  for (const [name,id] of [
    ['Metro entrance','metro'],['Lamp circuit','lamp'],['Road luminaires','lamp'],
    ['Street fountain','tap'],['Storm inlet','inlet'],
  ] as const){
    const part=surface.getObjectByName(name)
    if(part) mark(part,id)
  }

  const river=group(scene,'River and pump room')
  const outfall=buildOutfall(river)
  const west=group(scene,'Reservoir and water treatment')
  const east=group(scene,'Energy park')
  let water:ReturnType<typeof buildWaterworks>|undefined
  let power:ReturnType<typeof buildEastPlant>|undefined
  const patina=casting()
  patina.finish(surface)
  patina.finish(cutaway.section,true)
  trimTrain(metro.root)
  patina.finish(river)
  const omit:T.Object3D[]=[street.base,street.rain,cutaway.section,west,east,river]
  const pools=surface.getObjectByName('Wet light pools')
  if(pools) omit.push(pools)
  const planes=new T.Frustum(), matrix=new T.Matrix4()
  const westBox=new T.Box3(new T.Vector3(-123,-14,-40),new T.Vector3(-60,26,10.7))
  const eastBox=new T.Box3(new T.Vector3(76,-14,-40),new T.Vector3(126,40,11))
  const pumpBox=new T.Box3(new T.Vector3(50,-14,-40),new T.Vector3(76,6.6,11))
  const streetBox=new T.Box3(new T.Vector3(-62,-1.1,-45),new T.Vector3(62,117,10.6))
  const sectionBox=new T.Box3(new T.Vector3(-60.3,-16.1,-39.3),new T.Vector3(60.3,9.6,10.5))
  const metroBox=new T.Box3(new T.Vector3(-60.4,-14.85,-1.1),new T.Vector3(60.4,-6.41,10.2))
  let warmed=false, first=true
  let w=1,h=1,dpr=1,visit=-1
  const ray=new T.Raycaster()
  const uv=new T.Vector2()
  const hits:T.Object3D[]=[]
  return {
    renderer, camera,
    resize(width:number,height:number,ratio:number){
      w=width; h=height; dpr=ratio
      renderer.setDrawingBufferSize(w,h,dpr)
    },
    paint(view:View,f:Frame,moving:boolean) {
      const {stage,action,cut,time:t,elapsed}=f
      const r=aim(camera,view,w,h,f.replay,f.tide)
      // Start linking the visible set together. During the first splash
      // queue the underground programs ahead of the rise, leaving the
      // platform and street lights in the same shader variant throughout.
      if(first){
        first=false
        renderer.compile(surface,camera,scene)
      }
      if(!warmed && (t>.18 || cut>.001)){
        warmed=true
        renderer.compile(cutaway.section,camera,scene)
        renderer.compile(river,camera,scene)
      }
      planes.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      streetBox.min.y=LIFT*cut-1.1
      streetBox.max.y=LIFT*cut+117
      sectionBox.max.y=LIFT*cut+.021
      surface.visible=planes.intersectsBox(streetBox)
      cutaway.section.visible=planes.intersectsBox(sectionBox)
      metro.root.visible=planes.intersectsBox(metroBox)
      street.lamp.position.y=LIFT*cut+7.84
      west.visible=cut>.3 && planes.intersectsBox(westBox)
      east.visible=cut>.3 && planes.intersectsBox(eastBox)
      river.visible=cut>.25 && planes.intersectsBox(pumpBox)
      // The reservoir first becomes visible at the far edge of the cut.
      // Build it on the approach, while the camera is still at the crossing.
      if(!water && (west.visible || (stage==='street'&&t>.73) || stage==='slice')){
        water=buildWaterworks(west,mobile)
        patina.finish(west)
        renderer.compile(west,camera,scene)
      }
      if(west.visible)water?.update(t,stage)
      if(east.visible) {
        if(!power){power=buildEastPlant(east,mobile);patina.finish(east);renderer.compile(east,camera,scene)}
        power.update(t,stage,action,elapsed)
      }
      if(river.visible) outfall(t,stage,f.tide,f.pump,f.fill,f.gravity)
      const tap=stage==='tap'?action:0
      const lit=stage==='lamp'?1-action:1
      sky.update(t,cut,f.rain,smooth(.1,.82,cut),r)
      street.update(t,f.distance,cut,f.rain,f.pond,f.blocked,lit,tap,f.slow,dpr,view[0],view[2],f.flow,f.inletPhase)
      cutaway.update(cut)
      const trainX=metro.update(f.train,f.rise)
      if(cut>.009){
        pipes(t,stage,tap,f.flow,f.fill)
        wires(t,stage,action,elapsed,visit!==f.visit)
        visit=f.visit
      }
      if(surface.visible)street.road.reflect(renderer,scene,camera,LIFT*cut,omit,t,moving)
      renderer.render(scene,camera)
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
      street.road.dispose()
      sky.dispose()
      patina.dispose()
      disposeTree(scene)
      renderer.dispose()
    },
  }
}
