/** Dust drifting in the sunbeams. A speck shows only while light falls on it, tinted where the light came through glass. */
import * as T from 'three'
import { lightGlsl, type Light } from './light'

export class Dust {
  readonly points: T.Points
  private material: T.ShaderMaterial
  constructor(light: Light, many: number) {
    const g = new T.BufferGeometry(), at = new Float32Array(many * 3), seed = new Float32Array(many); let s = 17; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    for (let i = 0; i < many; i++) { at.set([-1.6 + r() * 5, r() * 2.5, -2.2 + r() * 3.6], i * 3); seed[i] = r() }
    g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('aSeed', new T.BufferAttribute(seed, 1))
    this.material = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { ...light.uniforms, uTime: { value: 0 }, uTall: { value: 900 } }, vertexShader: `attribute float aSeed; uniform float uTime, uTall; varying vec3 vLight;${lightGlsl}
void main() { float t = uTime * .035, a = aSeed * 6.283; vec3 p = position + vec3(sin(t * 2.1 + a * 5.), sin(t * 1.3 + a * 9.) * .7 - .0, cos(t * 1.7 + a * 3.)) * .22;
  float sun = windowLight(p) * uDay; vLight = uSunColour * sun * throughGlass(p) * (.35 + .65 * pow(.5 + .5 * sin(uTime * (.5 + aSeed) + a * 7.), 2.));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); float size = (.0016 + .0022 * aSeed) * uTall / gl_Position.w * 1.4; gl_PointSize = clamp(size, 1.5, 7.); vLight *= min(1., size / 2.) * smoothstep(.25, .9, gl_Position.w); }`, fragmentShader: 'varying vec3 vLight; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vLight * .13 * smoothstep(1., .1, d), 1.); }' })
    this.points = new T.Points(g, this.material); this.points.frustumCulled = false; this.points.renderOrder = 6
  }
  tick(time: number, tall: number) { this.material.uniforms.uTime.value = time; this.material.uniforms.uTall.value = tall }
  dispose() { this.points.geometry.dispose(); this.material.dispose() }
}
