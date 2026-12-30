import * as T from 'three'
import { coupe, distantCoupe, roadWheel } from './car'
import { bicycle } from './cycle'
import { pixelsPerMetre } from './detail'
import { smooth } from './model'
import { avenueLights } from './street-lights'
import { twilight, overcast } from './light-cycle'
import { motorcar } from './motorcars'
import { omnibus } from './omnibus'
import { chassis, type Chassis, type Vehicle } from './vehicle-body'
import { streetFinish, limit } from './car-skin'

import { HERO, heroX, trailingOffset, wrap } from './car-motion'
export { HERO, heroX }

/** One soft shadow under every vehicle, leaning away from the sun, which
 * stands over the near-left corner of the block. */
function shadows(fleet: Chassis[], lanes: number[]) {
  const dull = { value: 0 }
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { dull },
    vertexShader: `
      attribute vec3 tread;
      varying vec3 tires;
      varying vec2 coord, half_;
      varying float along, height;
      void main(){
        tires = tread;
        half_ = instanceColor.xy;
        height = instanceColor.z;
        coord = position.xy * 2. * (half_ + height + .4);
        vec4 p = instanceMatrix * vec4(coord.x, .012, -coord.y, 1.);
        along = p.x;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec2 coord, half_;
      varying float along, height;
      varying vec3 tires;
      uniform float dull;
      void main(){
        if (along < -60. || along > 80.) discard;
        float radius = min(.31, half_.y*.5);
        float under = 1. - smoothstep(-.11, .27, length(max(abs(coord) - half_ + radius, 0.)) - radius*.74);
        vec2 q = coord - vec2(.33, .488)*height;
        vec2 cover = half_ + vec2(.055,.215)*height;
        float shade = 1. - smoothstep(-.1, .28, length(max(abs(q) - cover + radius, 0.)) - radius);
        vec2 delta = vec2(min(abs(coord.x-tires.x),abs(coord.x-tires.y)),abs(abs(coord.y)-tires.z));
        float radiusX = tires.z > .1 ? .34 : .138;
        float contact = 1.-smoothstep(.31,1.28,length(delta/vec2(radiusX,.57*radiusX)));
        float occlusion = max(.96*contact,under*(tires.z>.1 ? .84 : .38));
        gl_FragColor = vec4(.004,.006,.012, max(occlusion,shade*.52*(1.-.73*dull)));
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), mat, fleet.length)
  mesh.name = 'Vehicle shadows'
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const patch = new T.InstancedBufferAttribute(new Float32Array(fleet.length*3),3)
  mesh.geometry.setAttribute('tread',patch)
  fleet.forEach(({rear,front,track},i)=>{
    const sign=Math.sign(lanes[i])
    patch.setXYZ(i,sign*rear,sign*front,track)
  })
  const place = new T.Matrix4(), size = new T.Color()
  fleet.forEach(({length,width,height},i)=>mesh.setColorAt(i, size.setRGB(length*.488,width*.49,height)))
  return { mesh, dull, put(i: number, x: number, z: number) { mesh.setMatrixAt(i, place.makeTranslation(x, 0, z)) } }
}

/** Positions are integrated in the world clock. Changing the rain and traffic
 * conditions never jumps a vehicle forward or makes a wheel slip. */
export function buildTraffic(surface: T.Group, mobile: boolean, camera: T.PerspectiveCamera) {
  const fleet = new T.Group()
  fleet.name = 'Traffic'
  surface.add(fleet)
  const mat = streetFinish()
  const parts = coupe(), glass = streetFinish(true)
  // The actual panes and their reflections stay in place across both
  // body resolutions. Only the trim, interior and wheel detail change.
  const body = new T.Group()
  const near = new T.Mesh(parts.body,mat)
  const windows = new T.Mesh(parts.windows,glass)
  windows.name = 'Rain on glass'
  body.name = 'Fastback'
  const wheels = new T.InstancedMesh(roadWheel(mobile),mat,4)
  wheels.name = 'Rolling wheels'
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const distant = new T.Mesh(distantCoupe(),mat)
  distant.name = 'Fastback / distance'
  // The curbside lane at the back is offset to leave room for the bicycle.
  // Vehicles sharing a lane have the same velocity and cannot overtake.
  const cars = ([
    { kind:'bus', lane:1.65, x:-21, tint:0x1a7476 },
    { kind:'taxi', lane:-1.65, x:11, tint:0xe6af39 },
    { kind:'suv', lane:-4.36, x:-19, tint:0x587773 },
    { kind:'van', lane:1.65, x:12, tint:0xe2ded2 },
    { kind:'saloon', lane:HERO.lane, x:trailingOffset, tint:0x96aeb8 },
    { kind:'truck', lane:-1.65, x:51, tint:0x95b6c6 },
    { kind:'bike', lane:-6.04, x:19, tint:0x47736d },
    { kind:'suv', lane:1.65, x:62, tint:0x9d422f },
    { kind:'taxi', lane:-1.65, x:-36, tint:0xe4ad36 },
    { kind:'van', lane:-4.36, x:56, tint:0xadbbb7 },
    { kind:'saloon', lane:-4.36, x:-46, tint:0x345168 },
  ] as const).slice(0,mobile ? 7 : 11)
  const clip = new T.Frustum(), projection = new T.Matrix4()
  const car = new T.Sphere(new T.Vector3(), 2.85)
  const specs = [chassis.saloon,...cars.map(c=>chassis[c.kind])]
  const lanes = [HERO.lane,...cars.map(c=>c.lane)]
  const fx = shadows(specs, lanes)
  const lights = avenueLights(fleet,specs,lanes)
  const detail = streetFinish(false,true)
  detail.uniforms.wet = mat.uniforms.wet
  const folds = new T.Mesh(parts.trim,detail)
  folds.name = 'Panel lines'
  body.add(near,distant,windows,folds)
  fleet.add(body,wheels,fx.mesh)
  wheels.frustumCulled = false
  const batches = new Map<Vehicle,ReturnType<typeof batch>>()
  function batch(kind:Vehicle) {
    const {shell,trim}=kind==='bus' ? omnibus() : kind==='bike' ? bicycle() : motorcar(kind)
    const count=cars.filter(c=>c.kind===kind).length
    const coat=new T.InstancedMesh(shell,mat,count), parts=new T.InstancedMesh(trim,detail,count)
    const roll=new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
    trim.setAttribute('roll',roll)
    coat.name=kind
    parts.name=kind+' / trim'
    for (const mesh of [coat,parts]) {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      // Establish the coloured shader variant even before a car enters the frame.
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false
      fleet.add(mesh)
    }
    return { coat,parts,roll }
  }
  const stream=cars.map(c=>{
    if(!batches.has(c.kind))batches.set(c.kind,batch(c.kind))
    const speed=c.kind==='bike' ? .43 : c.lane===1.65 ? 1.175 : c.lane===-1.65 ? 1.06 : c.lane<0 ? .83 : 1
    return { ...c, batch:batches.get(c.kind)!, paint:new T.Color(c.tint), spec:chassis[c.kind], speed }
  })
  const rot = new T.Matrix4()
  const faceAway = new T.Matrix4().makeRotationY(Math.PI)
  let phase = 2.75, previousTime = 0, film = 0
  function update(distance:number, t:number, slow:number, rain:number, pixels:number, water=0) {
    const x = heroX(distance)
    const amount = 1 - .72*limit(slow)
    const bob = (.0025*Math.sin(distance*2.23)+.0014*Math.sin(8.77*distance)) * amount
    // Integrate the motor independently of the weather slider. If it stops
    // raining mid-stroke the blades return to the bottom before parking.
    const dt = Math.min(.25,Math.max(0,t-previousTime))
    previousTime=t
    const wet = limit(rain)
    if (wet>.012 || phase<1) {
      phase += dt * (phase<1 ? .88 : .45+1.476*wet)
      if (phase>=2.75) phase=0
    } else phase=2.75
    const wiper=Math.min(1,phase)
    film += (Math.min(1,wet*3.75)-film)*(1-Math.exp(-dt*(wet>.012?2:.26)))
    glass.uniforms.wet.value = mat.uniforms.wet.value = film
    fx.dull.value = Math.max(film,twilight.value,overcast.value)
    lights.begin(t,water)
    lights.vehicle(0,x,camera)
    glass.uniforms.sweep.value = .093 + 1.47*Math.sin(Math.PI*wiper)**2
    body.position.set(x,bob,HERO.lane)
    body.rotation.z = .0018*Math.sin(distance*1.6-.2)*amount
    let i = 0
    for (const axle of [-HERO.axle,HERO.axle]) for (const side of [-1,1]) {
      rot.makeRotationZ(-distance/HERO.radius)
      if (side < 0) rot.multiply(faceAway)
      wheels.setMatrixAt(i++,rot.setPosition(x + axle,HERO.radius,HERO.lane+side*HERO.track))
    }
    clip.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    car.center.set(x, surface.position.y + .8, HERO.lane)
    car.radius=2.85
    const visible = clip.intersectsSphere(car)
    const fine = pixelsPerMetre(camera,pixels,car.center) > 10
    body.visible = visible
    folds.visible = near.visible = wheels.visible = visible && fine
    distant.visible = !fine
    if (wheels.visible) wheels.instanceMatrix.needsUpdate = true
    fx.put(0,x,HERO.lane)
    for (const {coat,parts} of batches.values()) coat.count=parts.count=0
    for (let k=0;k<stream.length;k++) {
      const {lane,x:offset,spec,speed,paint,batch:{coat,parts,roll}}=stream[k]
      const along = offset+Math.sign(lane)*distance*speed
      // Allow for the bus overhang at both ends of the bridge.
      const xx = lane===1.65 ? ((along+66)%152+152)%152-66 : wrap(along)
      fx.put(k+1,xx,lane)
      lights.vehicle(k+1,xx,camera)
      car.center.set(xx, surface.position.y+spec.height/2, lane)
      car.radius = .52*Math.hypot(spec.length,spec.width,spec.height)
      if (!clip.intersectsSphere(car)) continue
      rot.makeRotationY(lane>0 ? 0 : Math.PI)
      rot.setPosition(xx,0,lane)
      coat.setColorAt(coat.count,paint)
      coat.setMatrixAt(coat.count++,rot)
      // The distant model keeps the wheel arches, lamps and exact silhouette.
      // Only the hardware (spokes, window trims, grilles) fades in at scale.
      const weight=smooth(38,64,pixelsPerMetre(camera,pixels,car.center))
      if (weight>0) {
        const angle=-distance*speed/spec.radius
        roll.setXYZ(parts.count,Math.cos(angle),Math.sin(angle),weight)
        parts.setColorAt(parts.count,paint)
        parts.setMatrixAt(parts.count++,rot)
      }
    }
    for (const {coat,parts,roll} of batches.values()) {
      for(const mesh of [coat,parts]) {
        mesh.visible=mesh.count>0
        if(!mesh.visible) continue
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true
      }
      if(parts.visible) roll.needsUpdate=true
    }
    lights.end()
    fx.mesh.instanceMatrix.needsUpdate = true
  }
  update(0,0,0,0,1)
  return { update }
}
