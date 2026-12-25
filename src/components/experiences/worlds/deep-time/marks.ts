/** The home: a gold ring on the ground, and the way it still has to go, as a row of small dots. */
import * as T from 'three'
import type { Scene } from './globe'
import type { V3 } from './plates'

const DOTS = 130
export class Marks {
  private place = new Float32Array((DOTS + 1) * 3)
  private look = new Float32Array((DOTS + 1) * 3)
  private geometry = new T.BufferGeometry()
  private material: T.RawShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  constructor() {
    this.geometry.setAttribute('position', new T.BufferAttribute(this.place, 3)); this.geometry.setAttribute('look', new T.BufferAttribute(this.look, 3))
    this.material = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: { uEye: { value: new T.Vector3() }, uRight: { value: new T.Vector3() }, uUp: { value: new T.Vector3() }, uAhead: { value: new T.Vector3() }, uLens: { value: new T.Vector4() }, uTime: { value: 0 } },
      vertexShader: `precision highp float; in vec3 position, look; uniform vec3 uEye, uRight, uUp, uAhead; uniform vec4 uLens; out vec3 vLook;
void main() { vec3 p = position * 1.003, v = p - uEye; float z = dot(v, uAhead), turn = dot(normalize(position), normalize(-v)); vec2 k = vec2(dot(v, uRight), dot(v, uUp)) / z / uLens.xy + uLens.zw;
  float seen = smoothstep(.02, .16, turn); vLook = vec3(look.x * seen, look.y, look.z); gl_Position = seen * look.x > 0. ? vec4(k, 0., 1.) : vec4(9., 9., 9., 1.); gl_PointSize = look.y; }`,
      fragmentShader: `precision highp float; in vec3 vLook; uniform float uTime; out vec4 o;
void main() { vec2 q = (gl_PointCoord - .5) * vLook.y; float r = length(q), a; vec3 gold = vec3(1.5, .92, .24);
  if (vLook.z < .5) { a = smoothstep(.0, -1.2, r - vLook.y * .5 + .6) * vLook.x; o = vec4(gold * .8 * a, a); return; }
  float s = vLook.y / 60., core = smoothstep(5.2 * s + .7, 5.2 * s - .7, r) * step(1.5, vLook.z), rim = smoothstep(7.4 * s + .7, 7.4 * s - .7, r), ring = smoothstep(1.5 * s + .8, 1.5 * s - .3, abs(r - 13. * s)), beat = fract(uTime * .42), wave = smoothstep(1.6 * s, 0., abs(r - (13. + 15. * beat) * s)) * (1. - beat) * .7, glow = exp(-r * r / (s * s * 95.)) * .42 * step(1.5, vLook.z);
  float dark = max(rim * step(1.5, vLook.z), smoothstep(3.6 * s, 0., abs(r - 13. * s))) * .5; a = clamp(core + ring + wave, 0., 1.); vec3 c = mix(gold, vec3(2.4, 1.9, 1.05), core); o = vec4(c * a + gold * glow, clamp(a + dark * (1. - a), 0., 1.)) * vLook.x; }`,
    })
    const points = new T.Points(this.geometry, this.material); points.frustumCulled = false; this.scene.add(points)
  }
  /** `sure` 1: a known place. 0: only a ring, the place is a guess. */
  set(home: V3, shown: number, sure: boolean, way: V3[], size: number, faint: number) {
    const { place, look } = this; let k = 0
    for (; k < DOTS; k++) { const p = way[k]; if (p && k < way.length) { place.set(p, k * 3); look.set([faint * 0.75, size * 0.066, 0], k * 3) } else look.set([0, 1, 0], k * 3) }
    place.set(home, k * 3); look.set([shown, size, sure ? 2 : 1], k * 3); this.geometry.attributes.position.needsUpdate = true; this.geometry.attributes.look.needsUpdate = true
  }
  draw(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, s: Scene) {
    const u = this.material.uniforms; u.uEye.value.set(...s.eye); u.uRight.value.set(...s.right); u.uUp.value.set(...s.up); u.uAhead.value.set(...s.ahead); u.uLens.value.set(...s.lens); u.uTime.value = s.time
    gl.setRenderTarget(target); gl.render(this.scene, this.camera)
  }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
export const WAY = DOTS
