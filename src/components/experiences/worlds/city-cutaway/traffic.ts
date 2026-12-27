import * as T from 'three'
import { bus, commuter, coupe, roadWheel } from './car'
import { streetFinish, limit } from './car-skin'

import { HERO, heroX, trailingOffset, wrap } from './car-motion'
export { HERO, heroX }

/** Shadows, diffuse headlight cones on wet asphalt and camera-facing haloes.
 * Ground and lamp quads all share one instance stream. */
function pools(count: number) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      varying vec2 coord;
      varying vec3 spec;
      varying float facing;
      varying float horizontal;
      void main(){
        coord = position.xy*2.;
        spec = instanceColor;
        mat4 frame = modelMatrix * instanceMatrix;
        vec4 center = frame[3];
        vec3 tangent = frame[0].xyz;
        float d = spec.x;
        float w = spec.y;
        vec3 eye = normalize(cameraPosition - center.xyz);
        facing = dot(tangent, eye);
        horizontal = instanceMatrix[3].x;
        if (spec.z == 0.) {
          coord = vec2(2.1 + coord.x*(d+5.05), coord.y*2.92);
          vec4 p = frame * vec4(coord.x, .016, coord.y, 1.);
          horizontal += coord.x*instanceMatrix[0].x;
          gl_Position = projectionMatrix * viewMatrix * p;
        } else {
          vec4 p = viewMatrix * center;
          p.xy += coord * vec2(1.23,.636) * w;
          gl_Position = projectionMatrix * p;
        }
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      varying vec3 spec;
      varying float facing;
      varying float horizontal;
      void main(){
        float edge = 1.-smoothstep(58.9,60.,abs(horizontal));
        float z = abs(coord.y);
        float d = spec.x;
        float w = spec.y;
        vec3 light;
        float alpha;
        if (spec.z == 0.) {
          float x = coord.x;
          float floorSize = length(max(vec2(abs(x)-d+.59,z-.5*w),vec2(0.)));
          float shadow = .74*(1.-smoothstep(.05,.88,floorSize));
          vec2 contact = vec2(abs(x)-(.6*d),z-.806*w);
          shadow += .31*(1.-smoothstep(.05,.29,length(contact*vec2(.69,1.))));
          float ahead = max(0.,x-d);
          float trail = max(0.,-x-d);
          float shift = z - (.63*w+ahead*.037);
          float cone = exp(-shift*shift/(.035+ahead*.108));
          float lamps = smoothstep(.03,1.23,ahead)*(1.-smoothstep(.6,7.,ahead)) * cone;
          float tails = smoothstep(.0,.32,trail)*(1.-smoothstep(.46,2.82,trail))*exp(-5.*pow(abs(z-.71*w),2.));
          light = mix(vec3(.88,.046,.018),vec3(.55,.81,1.),step(0.,x)) * step(.001,lamps+tails);
          alpha = max(shadow,.315*lamps+.22*tails);
        } else {
          float radial = length(coord);
          float angle = smoothstep(-.09,.62,facing*spec.z);
          float glare = .65*exp(-radial*5.) + .12*exp(-radial*2.)
            + .28*(1.-smoothstep(.0,.045,z))*(1.-smoothstep(0.,.98,abs(coord.x)));
          light = spec.z > 0. ? vec3(.63,.886,1.) : vec3(1.,.09,.025);
          alpha = glare * angle * (1.-smoothstep(.5,1.,radial));
        }
        gl_FragColor = vec4(light,clamp(alpha*edge,0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(),mat,count*5)
  mesh.name = 'Wet light pools'
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const plane = new T.Matrix4(), cc = new T.Color()
  function position(index: number, x: number, z: number, direction: number, coach: boolean) {
    const d = coach ? 5.16 : 2.38, w = coach ? 1.23 : 1
    let i = index*5
    plane.makeRotationY(direction < 0 ? Math.PI : 0)
    mesh.setMatrixAt(i,plane.setPosition(x,0,z))
    mesh.setColorAt(i++,cc.setRGB(d,w,0))
    for (const end of [1,-1]) for (const side of [1,-1]) {
      const y = coach ? .75 : end > 0 ? .555 : .762
      mesh.setMatrixAt(i,plane.setPosition(x+end*direction*(d+.033),y,z+side*w*.583))
      mesh.setColorAt(i++,cc.setRGB(d,w,end))
    }
  }
  return { mesh, position }
}

/** Positions are integrated in the world clock. Changing the rain and traffic
 * conditions never jumps a vehicle forward or makes a wheel slip. */
export function buildTraffic(surface: T.Group, mobile: boolean) {
  const fleet = new T.Group()
  fleet.name = 'Traffic'
  surface.add(fleet)
  const mat = streetFinish()
  const parts = coupe()
  const body = new T.Mesh(parts.body,mat)
  const windows = new T.Mesh(parts.windows,streetFinish(true))
  windows.name = 'Rain on glass'
  body.add(windows)
  body.name = 'Amber fastback'
  const wheels = new T.InstancedMesh(roadWheel(mobile),mat,4)
  wheels.name = 'Rolling wheels'
  wheels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const cars = [
    { lane: 1.65, x: -14, tint: 0x68879e },
    { lane: -1.65, x: -7, tint: 0x284955 },
    { lane: -4.8, x: -31, tint: 0xb8b7a9 },
    { lane: 1.65, x: 33, tint: 0x8d453c },
    { lane: HERO.lane, x: trailingOffset, tint: 0x325778 },
    { lane: -1.65, x: 39, tint: 0x6ea3b2 },
    { lane: -4.8, x: 58, tint: 0x60687e },
  ].slice(0,mobile ? 5 : 7)
  const convoy = new T.InstancedMesh(commuter(),mat,cars.length)
  convoy.name = 'Commuter traffic'
  convoy.instanceMatrix.setUsage(T.DynamicDrawUsage)
  for (let i = 0; i < cars.length; i++) convoy.setColorAt(i,new T.Color(cars[i].tint))
  const coach = new T.Mesh(bus(),mat)
  coach.name = 'Electric bus'
  coach.rotation.y = Math.PI
  const fx = pools(cars.length+2)
  fleet.add(body,wheels,convoy,coach,fx.mesh)
  wheels.frustumCulled = convoy.frustumCulled = false
  const rot = new T.Matrix4()
  const faceAway = new T.Matrix4().makeRotationY(Math.PI)
  let phase = 0, previousTime = 0, film = 1
  function update(distance:number, t:number, slow:number, rain=.29) {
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
    windows.material.uniforms.wet.value = film
    windows.material.uniforms.sweep.value = .093 + 1.47*Math.sin(Math.PI*wiper)**2
    body.position.set(x,bob,HERO.lane)
    body.rotation.z = .0018*Math.sin(distance*1.6-.2)*amount
    let i = 0
    for (const axle of [-HERO.axle,HERO.axle]) for (const side of [-1,1]) {
      rot.makeRotationZ(-distance/HERO.radius)
      if (side < 0) rot.multiply(faceAway)
      wheels.setMatrixAt(i++,rot.setPosition(x + axle,HERO.radius,HERO.lane+side*HERO.track))
    }
    wheels.instanceMatrix.needsUpdate = true
    fx.position(0,x,HERO.lane,1,false)
    const busX = wrap(20-distance*.83)
    coach.position.set(busX,.0045*Math.sin(t*4.5)*amount,-4.8)
    fx.position(1,busX,-4.8,-1,true)
    for (let k = 0; k < cars.length; k++) {
      const {lane,x:offset} = cars[k]
      const dir = Math.sign(lane)
      const speed = lane === 1.65 ? 1.175 : lane === -1.65 ? 1.06 : lane < 0 ? .83 : 1
      const xx = wrap(offset + dir*distance*speed)
      rot.makeRotationY(dir === 1 ? 0 : Math.PI)
      convoy.setMatrixAt(k,rot.setPosition(xx,0,lane))
      fx.position(k+2,xx,lane,dir,false)
    }
    convoy.instanceMatrix.needsUpdate = true
    fx.mesh.instanceMatrix.needsUpdate = true
  }
  update(0,0,0)
  return { update }
}
