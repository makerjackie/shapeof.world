/** Short solid burns and vented gas as the Saturn V stages part.
 * Motor counts and the four attachment locations are from the flight hardware
 * description in the Apollo 11 press kit. Port dimensions are illustrative. */
import * as T from 'three'
import { firstSplit, secondSplit } from './ascent'
import { cloud3, thinFlame } from './fire'
import { Kit, looks, put } from './kit'
import { ease, RAD, vec } from './math'
import type { Rocket } from './rocket'
import { over } from './stage'

type Parent = 's1' | 'ring' | 'cone' | 's3'
type Port = { parent: Parent; point: T.Vector3; way: T.Vector3; radius: number }
const ports: Port[] = []
function port(parent: Parent, turn: number, y: number, r: number, pitch: number, radius: number, x = 0) {
  const rotate = put(0, 0, 0, 0, turn)
  const point = vec(x, y, r).applyMatrix4(rotate)
  const way = vec(0, Math.cos(pitch), Math.sin(pitch)).transformDirection(rotate)
  ports.push({ parent, point, way, radius })
}

for (let i = 0; i < 4; i++) {
  const a = i * Math.PI / 2
  // These eight exit ports are already part of the fin fairings.
  for (const side of [-1, 1]) port('s1', a + Math.PI / 4, 9.19, 5.63, .97, .216, side * .4)
  port('ring', a + .36, .57, 5.36, 153 * RAD, .218)
  port('cone', a + .72, 3.64, 4.28, 25 * RAD, .171)
}
for (const turn of [1.76, 1.76 + Math.PI]) port('s3', turn, .51, 3.67, 147 * RAD, .136)

/** The motor casing and its plume share the exact exit centre. */
export function motorCases(k: Kit, parent: Exclude<Parent, 's1'>, side = 0) {
  for (const p of ports) if (p.parent === parent && side * p.point.x >= 0) {
    const at = (d: number) => p.point.clone().addScaledVector(p.way, d)
    const r = p.radius
    const throat = at(-r * 1.58)
    const upper = throat.clone()
    upper.y += parent === 'cone' ? -1.22 : 1.69
    if (parent === 'cone') upper.multiply(vec(1.09, 1, 1.09))
    k.rod(looks.white, upper, throat, r * 1.24, 12)
    k.rod(looks.grey, throat, p.point, r * .54, 12, r)
    k.rod(looks.black, p.point, at(.015), r * .86, 12)
    for (const t of [.1, .72, .91]) {
      k.rod(looks.dark, upper.clone().lerp(throat, t), upper.clone().lerp(throat, t + .032), r * 1.31, 12)
    }
  }
}

const down = vec(0, -1, 0)
// First-stage braking time is tabulated. The other brief pulses are illustrative.
const pulseSeconds = { s1: .6, ring: 3.7, cone: .91, s3: 3.65 } as const
/** Independent left-behind and continuing stages. No plume inherits a parent
 * transform from a previous visit to this part of the timeline. */
export class SolidBurns {
  readonly root = new T.Group()
  private jets = ports.map(p => {
    const brake = p.parent === 's1' || p.parent === 'cone'
    const long = brake ? 12 : 8.7
    const mesh = thinFlame([1, .54, .24], p.radius, long, long * .27, brake ? 3.9 : 3.2)
    const rotation = new T.Quaternion().setFromUnitVectors(down, p.way)
    this.root.add(mesh)
    return { mesh, rotation, p }
  })

  at(r: Rocket, t: number) {
    for (const { mesh, rotation, p } of this.jets) {
      const body = r.parts[p.parent]
      const age = t - (p.parent === 's1' || p.parent === 'ring' ? firstSplit : secondSplit)
      const duration = pulseSeconds[p.parent]
      mesh.visible = age > 0 && age < duration && body.visible
      if (!mesh.visible) continue
      mesh.quaternion.multiplyQuaternions(body.quaternion, rotation)
      mesh.position.copy(p.point).applyQuaternion(body.quaternion).add(body.position)
      const u = mesh.material.uniforms
      u.uPower.value = ease(0, .045, age) * ease(duration, duration - .19, age)
      u.uTime.value = age
    }
  }
  dispose() {
    for (const { mesh } of this.jets) { mesh.geometry.dispose(); mesh.material.dispose() }
  }
}

/** Rapid expansion at low ambient pressure. Integrate the transient layer
 * along a ray in the separation plane's local frame. Density falls as the
 * area grows. A few glints remain after the gas is no longer visible. */
export class Vent {
  readonly mesh: T.Mesh<T.CylinderGeometry, T.ShaderMaterial>
  constructor(noise: T.Texture, light: boolean) {
    const stage = new T.CylinderGeometry(1, 1, 2, 28)
    const material = new T.ShaderMaterial({
      ...over, side: T.BackSide, depthWrite: false,
      uniforms: {
        uGrain: { value: noise }, uAge: { value: 0 }, uRadius: { value: 5.02 }, uEye: { value: vec() }, uFit: { value: vec() },
      },
      vertexShader: /* glsl */`
uniform vec3 uFit;
varying vec3 vPoint;
void main(){
  vPoint = position * uFit;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vPoint,1.);
}`,
      fragmentShader: /* glsl */`
uniform vec3 uEye, uFit;
uniform float uAge, uRadius;
uniform mat4 modelViewMatrix, projectionMatrix;
varying vec3 vPoint;
${cloud3}
void main(){
  vec3 ray = normalize(vPoint-uEye);
  vec3 inv = 1./(ray+1e-7);
  vec3 a = (-uFit-uEye)*inv, b = (uFit-uEye)*inv;
  vec3 front = min(a,b);
  float start = max(0.,max(front.x,max(front.y,front.z)));
  float end = length(vPoint-uEye);
  if (end<=start) discard;
  float dt = (end-start)/float(${light ? 11 : 18});
  float phase = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float pressure = .272/(1.+uAge*uAge*13.);
  float birth = smoothstep(.0,.09,uAge)*(1.-smoothstep(.52,1.88,uAge));
  float first = -1., amount = 0.;
  for(int i=0;i<${light ? 11 : 18};i++){
    float t = start+dt*(float(i)+phase);
    vec3 p = uEye + t*ray;
    float r = length(p.xz);
    vec2 radial = p.xz / max(.01,r);
    vec3 q = vec3(radial*6., p.y/(1.+uAge*1.9));
    float spread = puff(q*.54) - .5;
    float speed = 12.2 + 10.*spread;
    float edge = r - uRadius - speed*uAge;
    float high = p.y + (1.56+2.9*spread)*uAge;
    vec2 band = vec2(edge/(.46+5.2*uAge), high/(.34+2.97*uAge));
    if(dot(band,band)>1.98 || r<uRadius-.21)continue;
    float w = puff(q*1.36+edge*.37) * .71 + puff(p*.99) * .29;
    float density = max(0.,(1.13-length(band)+w-.5)*smoothstep(.23,.89,w));
    amount += density*dt;
    if(density>.01 && first<0.)first=t;
  }
  if(first<0.)discard;
  float opacity = (1.-exp(-amount*pressure))*birth;
  vec3 tint = mix(vec3(2.,1.,.39), vec3(.54,.67,.83), smoothstep(.04,.25,uAge));
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(uEye+ray*first,1.);
  gl_FragDepth = .5+.5*clip.z/clip.w;
  gl_FragColor = vec4(tint*opacity,opacity);
}`,
    })
    this.mesh = new T.Mesh(stage, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
  }
  at(camera: T.Camera, age: number, seam: number, radius: number) {
    this.mesh.visible = age > 0 && age < 2.1
    if (!this.mesh.visible) return
    this.mesh.position.set(0, seam, 0)
    this.mesh.updateWorldMatrix(true, false)
    const u = this.mesh.material.uniforms
    u.uAge.value = age
    u.uRadius.value = radius
    u.uFit.value.set(6 + age * 24, .52 + age * 8.6, 6 + age * 24)
    u.uEye.value.copy(camera.position).applyMatrix4(this.mesh.matrixWorld.clone().invert())
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
