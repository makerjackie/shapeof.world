/** The home: a gold ring on the ground. */
import * as T from 'three'
import type { Scene } from './globe'
import type { V3 } from './plates'

export class Marks {
  private geometry = new T.BufferGeometry()
  private material: T.RawShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  constructor() {
    const v3 = () => ({ value: new T.Vector3() }); this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3))
    this.material = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: { uEye: v3(), uRight: v3(), uUp: v3(), uAhead: v3(), uHome: v3(), uLook: v3(), uLens: { value: new T.Vector4() }, uTime: { value: 0 } },
      vertexShader: `precision highp float; in vec3 position; uniform vec3 uEye, uRight, uUp, uAhead, uHome, uLook; uniform vec4 uLens; out float vShown;
void main() { vec3 v = uHome * 1.003 + position - uEye; vec2 k = vec2(dot(v, uRight), dot(v, uUp)) / dot(v, uAhead) / uLens.xy + uLens.zw;
  vShown = uLook.x * smoothstep(.02, .16, dot(uHome, normalize(-v))); gl_Position = vShown > 0. ? vec4(k, 0., 1.) : vec4(9., 9., 9., 1.); gl_PointSize = uLook.y; }`,
      fragmentShader: `precision highp float; in float vShown; uniform vec3 uLook; uniform float uTime; out vec4 o;
void main() { float r = length(gl_PointCoord - .5) * uLook.y, s = uLook.y / 60., sure = uLook.z; vec3 gold = vec3(1.5, .92, .24);
  float core = smoothstep(5.2 * s + .7, 5.2 * s - .7, r) * sure, rim = smoothstep(7.4 * s + .7, 7.4 * s - .7, r) * sure, ring = smoothstep(1.5 * s + .8, 1.5 * s - .3, abs(r - 13. * s)), beat = fract(uTime * .42), wave = smoothstep(1.6 * s, 0., abs(r - (13. + 15. * beat) * s)) * (1. - beat) * .7, glow = exp(-r * r / (s * s * 95.)) * .42 * sure;
  float dark = max(rim, smoothstep(3.6 * s, 0., abs(r - 13. * s))) * .5, a = clamp(core + ring + wave, 0., 1.); vec3 c = mix(gold, vec3(2.4, 1.9, 1.05), core); o = vec4(c * a + gold * glow, clamp(a + dark * (1. - a), 0., 1.)) * vShown; }`,
    })
    const point = new T.Points(this.geometry, this.material); point.frustumCulled = false; this.scene.add(point)
  }
  /** `sure`: a known place gets a full dot, a guess only a ring. */
  draw(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, s: Scene, home: V3, shown: number, size: number, sure: boolean) {
    const u = this.material.uniforms; u.uEye.value.set(...s.eye); u.uRight.value.set(...s.right); u.uUp.value.set(...s.up); u.uAhead.value.set(...s.ahead); u.uLens.value.set(...s.lens); u.uTime.value = s.time; u.uHome.value.set(...home); u.uLook.value.set(shown, size, +sure)
    gl.setRenderTarget(target); gl.render(this.scene, this.camera)
  }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
