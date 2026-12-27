import * as THREE from 'three'
import { Skin } from './aircraft-shapes'
import { liveries } from './aircraft-paint'
import { makeFuselage } from './aircraft-hull'
import { makeWings } from './aircraft-wing'
import { makeEngines, undercarriage, lights } from './aircraft-systems'
import { makeCabin } from './aircraft-cabin'

/** Time in seconds, speed in m/s, wheel travel in metres, steering in radians.
 * Other numeric controls are normalised.
 * Local +X points out of the nose, +Z is starboard, and Y=0 is the contact plane. */
export interface AirlinerState {
  time: number
  gear: number
  flaps: number
  /** Deployment of ground spoilers, plus airspeed proxy for visual wing loading. */
  spoilers?: number
  speed?: number
  /** Signed tyre travel. Negative during pushback. */
  wheelTravel?: number
  /** Independent nose-wheel travel from nose contact, defaults to wheelTravel. */
  noseTravel?: number
  /** Nose-wheel steering about the aircraft's local +Y axis. */
  steering?: number
  /** The tracked passenger occupies 1F only after completing the connection. */
  heroSeated?: boolean
  power: number
  doors: number
  cut: number
  night: number
  /** Right cargo door, independent of the forward boarding door. */
  cargo?: number
  /** Relative occupancy, boarded from the rear of the cabin. */
  passengers?: number
  /** Galley lift docking fraction. */
  catering?: number
  /** 0 and 1 hide the cabin crew. Intermediate values move through the cabin. */
  cleaner?: number
}

const finish=(roughness:number, metalness:number) => new THREE.MeshStandardMaterial({
  vertexColors:true, side:THREE.DoubleSide, roughness, metalness,
})
const parked: AirlinerState={time:0,gear:1,flaps:0,power:0,doors:0,cut:0,night:0}
// Never use a live plane as a template. It can have a different pose, markings,
// or a contact shadow attached by the scene after the model has been created.
const traffic = new Map<number,WeakRef<THREE.Group>>()
const ownedTemplate = new WeakMap<THREE.Group,THREE.Group>()

function distantAirliner(key:number) {
  let template=traffic.get(key)?.deref()
  if(!template) {
    const root=new THREE.Group()
    const scheme=liveries[key]
    root.name=scheme.name
    const airframe=new Skin()
    const material=finish(.427,.15)
    makeFuselage(root,airframe,airframe,scheme,false)
    makeWings(root,airframe,material,scheme,false)
    makeEngines(root,airframe,airframe,airframe,scheme,false)
    airframe.finish(root,material,'Wings, nacelles and tailplane',false)
    undercarriage(root,material,false)
    template=root
    traffic.set(key,new WeakRef(template))
  }
  const root=template.clone()
  ownedTemplate.set(root,template)
  const gear=root.getObjectByName('Landing gear')!
  gear.visible=true
  return {
    root,
    update(s: AirlinerState) {
      gear.visible=s.gear>.45
    },
  }
}

/** Original procedural 150-seat jet. The geometry represents a size class, not a specific aircraft. */
export function createAirliner(detail:'hero'|'traffic'='hero', variant=0) {
  const key=Math.abs(Math.floor(variant))%liveries.length
  if(detail==='traffic') return distantAirliner(key)

  const root=new THREE.Group()
  const scheme=liveries[key]
  root.name=scheme.name+' · BY-8236'
  const paint=new Skin(), metal=new Skin(), dark=new Skin(), glass=new Skin()
  const coat=finish(.362,.179)
  const hull=makeFuselage(root,paint,glass,scheme,true)
  const wings=makeWings(root,paint,coat,scheme,true)
  const engines=makeEngines(root,paint,metal,dark,scheme,true)
  const wheels=undercarriage(root,finish(.559,.146),true)
  const lighting=lights(root,paint)
  const interior=makeCabin(root)

  paint.finish(root,coat,'Radome fittings, APU and nacelles')
  metal.finish(root,finish(.255,.697),'Intakes, nozzles and fastenings')
  dark.finish(root,finish(.591,.351),'Acoustic liners',false)
  glass.finish(root,finish(.137,.364),'Flight deck glazing',false)

  function update(s:AirlinerState) {
    const cargo=s.cargo??s.doors
    const galley=THREE.MathUtils.smoothstep(s.catering??0,.823,1)
    hull(s.cut,s.doors,cargo,galley)
    const spoilers=s.spoilers??0
    // Speed is a visual stand-in for lift. Deploying the spoilers unloads
    // the outer wing. Sub-millimetre increments keep the apron pose idle.
    const load=Math.round(256*(1-spoilers)*Math.min(1,(s.speed??0)/72)**2)/256
    wings(s.flaps,spoilers,load)
    wheels(s.gear,s.wheelTravel,s.noseTravel,s.steering,s.speed)
    engines(s.time,s.power)
    lighting(s.time,s.night,s.power,s.gear,s.cut,load)
    interior(s.cut>.001, s.doors>.01||cargo>.01||galley>.01, s.passengers??0, s.cleaner??0, s.time, s.heroSeated)
  }
  update(parked)
  return {root,update}
}
