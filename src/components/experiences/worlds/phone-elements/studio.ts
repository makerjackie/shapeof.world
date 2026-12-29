import * as T from 'three'
import type { Room } from './frame'
import { skyGlsl, SUN } from './light'
import { clamp, mix, ramp } from './model'

/** A dark mineral surface, lit by the same blue and amber sources as the
 * metal. This is a single background pass, independent of viewing distance. */
export class Studio {
  private material = new T.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: {
      uPit: { value: null as T.Texture | null }, uMix: { value: 0 },
      uSize: { value: new T.Vector2() }, uFocus: { value: new T.Vector2() }, uTime: { value: 0 },
    },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: /* glsl */`
uniform vec2 uSize, uFocus;
uniform float uTime, uMix;
uniform sampler2D uPit;
float noiseAt(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1431,.1031,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float rock(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(noiseAt(i), noiseAt(i+vec2(1.,0.)), f.x),
             mix(noiseAt(i+vec2(0.,1.)), noiseAt(i+1.), f.x), f.y);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uSize;
  vec2 d=(uv-uFocus)*vec2(uSize.x/uSize.y,1.);
  float m=sin(uTime*.24);
  vec3 c=vec3(.0011,.0027,.006);
  vec2 key=d-vec2(-.16,.28);
  c+=vec3(.017,.053,.081)*exp(-dot(key,key)*3.6);
  vec2 fill=d-vec2(.47,-.08+.04*m);
  c+=vec3(.105,.050,.022)*exp(-dot(fill,fill)*4.5);
  c+=vec3(.006,.024,.052)*exp(-9.*dot(d,d));
  // Fine mineral grain and a few soft strata. Never a literal grid.
  vec2 p=d*vec2(3.,6.)+vec2(0.,d.x*3.);
  float n=rock(p)+.32*rock(p*2.3)+.14*rock(p*6.1);
  float r=sin((p.y+1.24*n)*4.1);
  c*=.77+.22*n+.053*r+.049*noiseAt(gl_FragCoord.xy);
  if (uMix > 0.) c=mix(c,texture2D(uPit,mix(uv,uFocus,.05*(1.-uMix))).rgb,uMix);
  gl_FragColor=vec4(c,1.);
}`,
  })
  readonly wall = new T.Mesh(new T.PlaneGeometry(2, 2), this.material)
  readonly sun = new T.DirectionalLight(0xffb27a, 3.4)
  readonly key = new T.DirectionalLight(0xfff4ea, 2)
  readonly rim = new T.DirectionalLight(0xaeeaff, 0)
  constructor(scene: T.Scene) {
    this.wall.frustumCulled = false; this.wall.renderOrder = -999
    this.rim.position.set(-.52, .77, -.68)
    scene.add(this.wall, this.sun, this.key, this.rim)
  }
  set(active: boolean) {
    this.wall.visible = active
    this.sun.position.copy(SUN).multiplyScalar(100)
    this.sun.color.set(active ? '#ffe3b7' : '#ffb27a')
    this.sun.intensity = active ? 2.1 : 3.4
    this.key.position.set(-60, 70, 80)
    this.key.color.set(active ? '#f1f8ff' : '#fff4ea')
    this.key.intensity = active ? 2.7 : 2
    this.rim.intensity = active ? 3.8 : 0
  }
  backdrop(pit?: T.Texture, amount = 0) {
    this.material.uniforms.uPit.value = pit ?? null
    this.material.uniforms.uMix.value = amount
  }
  update(room: Room, width: number, height: number, pixelWidth: number, pixelHeight: number, time: number) {
    const u = this.material.uniforms
    u.uSize.value.set(pixelWidth, pixelHeight)
    u.uFocus.value.set(room.x / width, 1 - room.y / height)
    u.uTime.value = time
  }
  dispose() { this.wall.geometry.dispose(); this.material.dispose() }
}

export function quarrySky() {
  const sky = new T.Mesh(new T.SphereGeometry(70000, 32, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`varying vec3 vD;
${skyGlsl}
void main(){
  vec3 d=normalize(vD);
  vec3 c=d.y>0.?skyAt(d):mix(airAt(vec3(d.x,0.,d.z))*.55,vec3(.05,.035,.03),smoothstep(0.,.2,-d.y));
  gl_FragColor=vec4(c,1.);
}`,
  }))
  sky.frustumCulled = false
  return sky
}

export const LENS = Math.tan(13 * Math.PI / 180)
/** Carry the same handset from the pit to the close-up. Express the first
 * pose in camera coordinates. At t=0 even the corners project to exactly
 * the old pixels, including after the user has rotated or zoomed the view. */
export class Pickup {
  private position: T.Vector3
  private turn: T.Quaternion
  private zoom: number
  private x: number
  private y: number
  elapsed = 0
  constructor(camera: T.PerspectiveCamera, rig: T.Group, readonly background: T.Texture) {
    this.position = camera.worldToLocal(rig.position.clone())
    this.turn = camera.quaternion.clone().invert().multiply(rig.quaternion)
    this.zoom = camera.zoom
    const v = camera.view!
    this.x = v.offsetX / v.fullWidth
    this.y = v.offsetY / v.fullHeight
  }
  move(camera: T.PerspectiveCamera, rig: T.Group, dt: number) {
    this.elapsed = clamp(this.elapsed + dt / 1.05)
    const k = 1 - ramp(this.elapsed), p = this.position, v = camera.view!
    rig.quaternion.slerp(this.turn, k)
    camera.position.set(-k * p.x, -k * p.y - 4 * k * (1 - k), mix(camera.position.z, -p.z, k))
    camera.zoom = mix(1, this.zoom, k)
    camera.setViewOffset(v.fullWidth, v.fullHeight, mix(v.offsetX, this.x * v.fullWidth, k),
      mix(v.offsetY, this.y * v.fullHeight, k), v.width, v.height)
    camera.updateMatrixWorld()
    return k
  }
}

const vector = new T.Vector3()
const rotation = new T.Euler()
const orientation = new T.Quaternion()
const matrix = new T.Matrix4()
const shift = new T.Vector2()
export type Facing = { yaw: number; pitch: number; roll: number; centre: T.Vector3; fill: number }

/** Fit *all* of the moving layers to the measured space, not a fixed screen
 * ratio. Use the designed orientation for the fit so dragging never fights zoom. */
export class FitPhone {
  private bounds = new T.Box3()
  private d = 0
  private x = 0
  private y = 0
  private turn = new T.Matrix4()
  private count = 0
  private points = Array.from({ length: 8 * 40 }, () => new T.Vector3())

  measure(meshes: readonly T.Mesh[], view: Facing, extra: T.Box3 | null) {
    this.count = 0
    this.bounds.makeEmpty()
    orientation.setFromEuler(rotation.set(view.pitch, view.yaw, view.roll, 'YXZ'))
    this.turn.makeRotationFromQuaternion(orientation)
    this.turn.setPosition(vector.copy(view.centre).negate().applyQuaternion(orientation))
    for (const m of meshes) {
      if (!m.visible) continue
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      m.updateMatrix()
      this.include(m.geometry.boundingBox!, matrix.multiplyMatrices(this.turn, m.matrix))
    }
    if (extra && !extra.isEmpty()) this.include(extra, this.turn)
  }
  private include(b: T.Box3, m: T.Matrix4) {
    for (let i = 0; i < 8; i++) {
      const v = this.points[this.count++]
      v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m)
      this.bounds.expandByPoint(v)
    }
  }
  frame(camera: T.PerspectiveCamera, room: Room, width: number, height: number, fill: number, zoom: number, dt: number, instant: boolean) {
    const focal = height / (2 * LENS), centre = this.bounds.getCenter(vector)
    const h = room.height * fill, w = room.width * fill
    let far = .1
    // Each projected corner must satisfy both screen bounds.
    for (let i = 0; i < this.count; i++) {
      const p = this.points[i]
      far = Math.max(far, p.z + 2 * focal * Math.max(Math.abs(p.x - centre.x) / w, Math.abs(p.y - centre.y) / h))
    }
    const d = far / zoom
    this.d = mix(this.d || d, d, instant ? 1 : 1 - Math.exp(-dt * 10))
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity
    for (let i = 0; i < this.count; i++) {
      const p = this.points[i], k = focal / Math.max(far * .06, far - p.z)
      xmin = Math.min(xmin, p.x * k); xmax = Math.max(xmax, p.x * k)
      ymin = Math.min(ymin, p.y * k); ymax = Math.max(ymax, p.y * k)
    }
    shift.set(room.x - (xmin + xmax) / 2, room.y + (ymin + ymax) / 2)
    const rate = instant ? 1 : 1 - Math.exp(-dt * 11)
    this.x = mix(this.x || shift.x, shift.x, rate)
    this.y = mix(this.y || shift.y, shift.y, rate)
    camera.position.set(0, 0, this.d)
    camera.rotation.set(0, 0, 0)
    camera.near = clamp(this.d * .025, .002, 1)
    camera.far = this.d + 120
    camera.setViewOffset(width, height, width / 2 - this.x, height / 2 - this.y, width, height)
    camera.updateMatrixWorld()
  }
}
