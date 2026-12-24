/** The Sun as NASA's Solar Dynamics Observatory saw it on 31 August 2012, while a thread of gas 800,000 km long broke loose. */
import * as T from 'three'
import type { Pictures } from './stage'

/** The picture is this many solar radii from the middle to its edge. */
export const FRAME = 2048 / 1589
const NOISE = /* glsl */`float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1)), f.x), f.y); }`

export class Sun {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  constructor(private files: { disc: string; limb: string }) {
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: { uDisc: { value: null }, uLimb: { value: null }, uHave: { value: new T.Vector2() }, uTime: { value: 0 }, uGain: { value: 1 }, uTurn: { value: new T.Vector2(1, 0) }, uShow: { value: 1 }, uGlare: { value: 0 } },
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`uniform sampler2D uDisc, uLimb; uniform vec2 uHave, uTurn; uniform float uTime, uGain, uShow, uGlare; varying vec2 vAt; ${NOISE}
void main() {
  vec2 at = vAt * 1.5, p = vec2(at.x * uTurn.x + at.y * uTurn.y, -at.x * uTurn.y + at.y * uTurn.x); float r = length(at);
  // A slow stir, a few thousand km across; the real gas moves too.
  vec2 q = p * 26.; p += (vec2(noise(q + uTime * .10), noise(q.yx + 7.3 - uTime * .09)) - .5) * .0042 + (vec2(noise(q * 3.1 - uTime * .22), noise(q.yx * 3.1 + 3.1 + uTime * .2)) - .5) * .0016;
  vec2 uv = vec2(p.x, -p.y) / ${FRAME.toFixed(5)} * .5 + .5, src = uv * 4096.;
  float inside = 1. - smoothstep(.490, .499, max(abs(uv.x - .5), abs(uv.y - .5)));
  vec3 light = texture2D(uDisc, uv).rgb * uHave.x;
  vec2 close = vec2(src.x / 2560., (src.y - 600.) / 2960.), edge = smoothstep(vec2(0.), vec2(.05), 1. - close) * smoothstep(vec2(0.), vec2(.04), close.yy + vec2(1., 0.));
  if (close.y > 0. && close.y < 1. && close.x < 1.) light = mix(light, texture2D(uLimb, close).rgb, uHave.y * edge.x * edge.y);
  light *= inside;
  float disc = 1. - smoothstep(.994, 1.003, r);
  // Before the picture arrives: a plain ball in its colour.
  light = mix(vec3(.62, .20, .02) * disc, light, uHave.x);
  light = light * (1. + .10 * (noise(p * 9. + uTime * .05) - .5)) + vec3(1., .5, .16) * exp(-max(r - 1., 0.) * 7.) * .05 * (1. - disc) * (1. - smoothstep(1.2, 1.5, r));
  // From afar the eye sees only glare.
  light = mix(light, vec3(3.2, 2.7, 2.1) * disc + vec3(1., .7, .42) * exp(-max(r - 1., 0.) * 6.) * (1. - smoothstep(1., 1.5, r)), uGlare);
  gl_FragColor = vec4(light * uGain * uShow, disc * uShow);
}` }))
    this.mesh.frustumCulled = false
  }
  /** Half the width of the quad in solar radii. */
  static readonly HALF = 1.5
  update(pictures: Pictures, time: number, sharp: boolean) {
    const u = this.mesh.material.uniforms, disc = pictures.get(this.files.disc), limb = sharp ? pictures.get(this.files.limb) : null
    if (disc) { u.uDisc.value = disc; u.uHave.value.x = Math.min(1, u.uHave.value.x + .04) }
    if (limb) { u.uLimb.value = limb; u.uHave.value.y = Math.min(1, u.uHave.value.y + .04) }
    u.uTime.value = time
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}
