import * as T from 'three'
import { bus, commuter, coupe, roadWheel } from './car'
import { streetFinish, limit } from './car-skin'

import { HERO, heroX, trailingOffset, wrap } from './car-motion'
export { HERO, heroX }

/** One soft shadow under every vehicle, leaning away from the sun, which
 * stands over the near-left corner of the block. */
function shadows(count: number) {
  const dull = { value: 0 }
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { dull },
    vertexShader: `
      varying vec2 coord, half_;
      varying float along;
      void main(){
        half_ = instanceColor.xy;
        coord = position.xy * 2. * (half_ + 1.3);
        vec4 p = instanceMatrix * vec4(coord.x, .018, coord.y, 1.);
        along = p.x;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec2 coord, half_;
      varying float along;
      uniform float dull;
      void main(){
        if (along < -60. || along > 80.) discard;
        float under = 1. - smoothstep(-.12, .26, length(max(abs(coord) - half_ + .3, 0.)) - .16);
        vec2 q = coord - vec2(.42, -.52);
        float shade = 1. - smoothstep(-.1, .5, length(max(abs(q) - half_ + .3, 0.)) - .3);
        gl_FragColor = vec4(.05,.05,.07, max(under * .62, shade * .44 * (1. - .75 * dull)));
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), mat, count)
  mesh.name = 'Vehicle shadows'
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const place = new T.Matrix4(), size = new T.Color()
  for (let i = 0; i < count; i++) mesh.setColorAt(i, size.setRGB(i === 1 ? 5.16 : 2.34, i === 1 ? 1.23 : .92, 0))
  return { mesh, dull, put(i: number, x: number, z: number) { mesh.setMatrixAt(i, place.makeTranslation(x, 0, z)) } }
}

/** Positions are integrated in the world clock. Changing the rain and traffic
 * conditions never jumps a vehicle forward or makes a wheel slip. */
export function buildTraffic(surface: T.Group, mobile: boolean, camera: T.Camera) {
  const fleet = new T.Group()
  fleet.name = 'Traffic'
  surface.add(fleet)
  const mat = streetFinish()
  const parts = coupe(), glass = streetFinish(true)
  const body = new T.Mesh(parts.body,mat)
  const windows = new T.Mesh(parts.windows,glass)
  windows.name = 'Rain on glass'
  body.add(windows)
  body.name = 'Fastback'
  const wheels = new T.InstancedMesh(roadWheel(mobile),mat,4)
  wheels.name = 'Rolling wheels'
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const cars = [
    { lane: 1.65, x: -14, tint: 0xe9e7e0 },
    { lane: -1.65, x: -7, tint: 0x3f6f8e },
    { lane: -4.8, x: -31, tint: 0xd8d2c2 },
    { lane: 1.65, x: 33, tint: 0xb8432f },
    { lane: HERO.lane, x: trailingOffset, tint: 0x9db3bb },
    { lane: -1.65, x: 39, tint: 0xf1efe8 },
    { lane: -4.8, x: 58, tint: 0x55606a },
    { lane: 1.65, x: 74, tint: 0x4d7a5c },
    { lane: -1.65, x: -48, tint: 0xd9a441 },
    { lane: -4.8, x: -54, tint: 0xf1efe8 },
  ].slice(0,mobile ? 7 : 10)
  const convoy = new T.InstancedMesh(commuter(),mat,cars.length)
  convoy.name = 'Commuter traffic'
  convoy.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const paints = cars.map(car => new T.Color(car.tint))
  // Reuse the same car instances from frame to frame. A close look at a
  // single pipe should not submit the cars on the far side of town.
  const clip = new T.Frustum(), projection = new T.Matrix4()
  const car = new T.Sphere(new T.Vector3(), 2.85)
  const coach = new T.Mesh(bus(),mat)
  coach.name = 'Electric bus'
  coach.rotation.y = Math.PI
  const fx = shadows(cars.length+2)
  fleet.add(body,wheels,convoy,coach,fx.mesh)
  wheels.frustumCulled = convoy.frustumCulled = false
  const rot = new T.Matrix4()
  const faceAway = new T.Matrix4().makeRotationY(Math.PI)
  let phase = 2.75, previousTime = 0, film = 0
  function update(distance:number, t:number, slow:number, rain=0) {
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
    fx.dull.value = film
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
    wheels.visible = clip.intersectsSphere(car)
    if (wheels.visible) wheels.instanceMatrix.needsUpdate = true
    fx.put(0,x,HERO.lane)
    const busX = wrap(20-distance*.83)
    coach.position.set(busX,.0045*Math.sin(t*4.5)*amount,-4.8)
    fx.put(1,busX,-4.8)
    let active = 0
    for (let k = 0; k < cars.length; k++) {
      const {lane,x:offset} = cars[k]
      const dir = Math.sign(lane)
      const speed = lane === 1.65 ? 1.175 : lane === -1.65 ? 1.06 : lane < 0 ? .83 : 1
      const xx = wrap(offset + dir*distance*speed)
      fx.put(k+2,xx,lane)
      car.center.set(xx, surface.position.y + .8, lane)
      if (!clip.intersectsSphere(car)) continue
      rot.makeRotationY(dir === 1 ? 0 : Math.PI)
      convoy.setColorAt(active,paints[k])
      convoy.setMatrixAt(active++,rot.setPosition(xx,0,lane))
    }
    convoy.count = active
    convoy.visible = active > 0
    convoy.instanceMatrix.needsUpdate = true
    if (convoy.instanceColor) convoy.instanceColor.needsUpdate = true
    fx.mesh.instanceMatrix.needsUpdate = true
  }
  update(0,0,0)
  return { update }
}
