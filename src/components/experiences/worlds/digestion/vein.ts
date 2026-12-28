import * as T from 'three'
import type { Lens } from './lens'
import { pulseAt, ramp } from './model'
import { dioxide, erythrocyte, field, glow, group, loop, part, random, relief, sheet, soft, turn, v3 } from './tissue'

const { cos, sin, pow } = Math
const cx = (z: number) => 1.62*sin(z*.196) - .18
const cy = (z: number) => .78*cos(z*.235+.57)

/** Inside a vein on the way back to the lungs. The labelled carbon travels
 * through one red cell and leaves it as bicarbonate. */
export function makeVein(): Lens {
  const root = new T.Group()
  // Long folds only, and no room reflections. A glossy wall this close to the
  // lens turned into a pale striped sheet on tall screens.
  const lining = soft('#5d2029',{vertexColors:true,roughness:.92,envMapIntensity:.12,bumpMap:relief(722,6,8),bumpScale:.03})
  const wall = part(root,sheet(110,150,(u,v,p,c) => {
    const a = turn*u, z = 9-45*v
    const fold = pow(.5+.5*cos(9*a+1.3*sin(z*.3)),3)
    const r = 5.6+.12*sin(3*a+z*.5)-.2*fold
    p.set(cx(z)+r*cos(a),cy(z)+r*sin(a),z)
    c.setRGB(1,.8,.82).multiplyScalar(.5+.24*fold)
  }),lining,'vessel')
  const cellMat = soft('#a81f2b',{roughness:.46,vertexColors:true})
  const total = 34, cells = field(root,erythrocyte(28),cellMat,total,'redCell')
  const lamp = new T.PointLight('#ff7a5c',10,18,1.64)
  lamp.position.set(-1,1.6,-4.3)
  root.add(lamp)
  const distance = glow(root,'#d9584c',15,.5)
  distance.position.set(-1.55,1,-15)
  const rnd = random(348)
  const flows = Array.from({length:total},(_,i) => {
    const hue = .67+.32*rnd()
    cells.cloud.setColorAt(i,new T.Color(1,hue,hue*.92))
    return { phase:(i+.52*rnd())/total, speed:.76+.41*rnd(), angle:i*2.408+.32*rnd(),
      r:1.95+2.1*rnd(), scale:.62+.2*rnd(), spin:rnd()*turn }
  })
  const cargo = group(root,'cargo')
  glow(cargo,'#ffbf54',1.36,.72)
  const gas = dioxide(cargo,.125,true)
  // One passing red cell surrounds the molecule. Fade its near side so the
  // change can be seen inside.
  const membrane = cellMat.clone()
  membrane.transparent = true
  membrane.depthWrite = false
  const carrier = part(root,cells.cloud.geometry,membrane,'redCell')
  const tracer = v3()
  return {
    root, mist:{color:'#3d1119',near:6.9,far:24},
    shot: () => ({eye:[.2,.43,6.25],look:[.02,.16,-.39],dive:[.24,.45,-.96]}),
    frame(f) {
      const { age, time, work } = f
      const beat = pulseAt(age,work), throb = pow(.5+.5*cos(turn*beat),6)
      const course = age*1.32+work*.76
      lamp.intensity = 9+1.4*throb
      wall.scale.x = wall.scale.y = 1+.006*throb
      flows.forEach((lane,i) => {
        const z = 5.2-loop(lane.phase+course*lane.speed/30)*30
        const a = lane.angle+.15*sin(time*.44+i*1.5)+.042*course, s = lane.scale, tumble = time*.49+i*2.66
        // Nothing may pass between the lens and the labelled carbon.
        const open = lane.r+1.3*ramp(-1,4,z)
        cells.place(i,cx(z)+open*cos(a),cy(z)+open*sin(a),z,s,s*.94,s*(1+.066*sin(tumble)),.93+.48*sin(tumble),
          lane.spin+.48*cos(.39*tumble),a+.77*cos(.71*tumble))
      })
      cells.update()
      gas.bicarbonate(ramp(1,2,age))
      cargo.position.set(.13+.36*sin(.76*time),.12+.29*sin(1.27*time),.53+.7*cos(.56*time))
      cargo.rotation.set(.28*sin(.48*time),.57*cos(.74*time),time*.3)
      tracer.copy(cargo.position)
      const inside = ramp(.08,.96,age)*(1-ramp(2,2.92,age))
      carrier.position.copy(tracer)
      carrier.position.x += -1.92*(1-ramp(.04,1,age))+2.42*ramp(2,3.7,age)
      carrier.position.z -= .78*(1-inside)
      carrier.rotation.set(1.21+.25*sin(.85*age),.26*age,-.21+.19*sin(age))
      carrier.scale.setScalar(1.04)
      membrane.opacity = .97-.54*inside
    },
    marker(out) { out.copy(tracer); return true },
  }
}
