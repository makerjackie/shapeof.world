/** The lit picture of the phone: slices of agate that slowly grow, and whatever the phone wants to say on top. */
import * as T from 'three'

const TOUCHES = 20
const vertexShader = 'varying vec2 vUv; varying vec3 vN, vE; void main() { vUv = vec2(position.x / 6.70 + .5, position.y / 14.5 + .5); vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * vec3(0., 0., 1.); vE = -p.xyz; gl_Position = projectionMatrix * p; }'
const fragmentShader = /* glsl */`
varying vec2 vUv; varying vec3 vN, vE; uniform float uTime, uOn, uBlue, uDim, uShake; uniform sampler2D uWords; uniform vec4 uTouch[${TOUCHES}];
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
float f2(vec2 p) { return n2(p) * .55 + n2(p * 2.1 + 7.) * .28 + n2(p * 4.3 + 3.) * .17; }
vec3 stone(float k) { float a = h2(vec2(k, 1.7)), b = h2(vec2(k, 9.1));
  vec3 c = mix(vec3(.010, .10, .17), vec3(.02, .36, .44), a); c = mix(c, vec3(.62, .82, .80), step(.72, b)); c = mix(c, vec3(.95, .47, .15), step(.86, a) * step(b, .72)); c = mix(c, vec3(.015, .035, .12), step(b, .20)); return c; }
void main() {
  vec2 p = (vUv - .5) * vec2(1., 2.164); float t = uTime * .012;
  vec2 w = vec2(f2(p * 2.3 + t), f2(p * 2.3 + 9. - t)) - .5; vec2 q = p + w * .42 - vec2(.10, -.20);
  float r = length(q * vec2(1., .74)) * 24. + f2(q * 5.) * 2.2 - uTime * .07, k = floor(r), f = fract(r);
  float soft = fwidth(r) * 1.2; vec3 c = mix(stone(k), stone(k + 1.), smoothstep(1. - max(soft, .10), 1., f)); c *= .72 + .28 * n2(vec2(r * 6., 3.)) + .22 * n2(p * 60.); c += vec3(.9, .95, .9) * smoothstep(.05, 0., abs(f - .5) - .01) * .10;
  float core = smoothstep(3.6, 1.2, r + uTime * .07); vec2 g = p * 34.; float cr = abs(n2(g) - n2(g + 17.)); c = mix(c, mix(vec3(.05, .20, .36), vec3(.55, .85, 1.), pow(cr, 1.4) * 1.6), core);
  c *= mix(.70, 1., smoothstep(0., .5, vUv.y)) * uDim;
  for (int i = 0; i < ${TOUCHES}; i++) { vec4 m = uTouch[i]; if (m.w <= 0.) continue; float d = length((vUv - m.xy) * vec2(1., 2.164)), a = 1. - m.z; c += vec3(1., .85, .55) * (smoothstep(.055, .0, d) * a * a * 1.6 + smoothstep(.02, 0., abs(d - m.z * .34)) * a * a * .9) * m.w; }
  vec4 words = texture2D(uWords, vec2(vUv.x, vUv.y)); c = mix(c, words.rgb / max(words.a, .001) * 1.15, words.a);
  c = mix(c, vec3(0., 0., 1.) * (dot(c, vec3(.18, .34, .60)) * 1.25), uBlue);
  float side = clamp(dot(normalize(vN), normalize(vE)), 0., 1.); c *= mix(.55, 1., side) * uOn;
  gl_FragColor = vec4(c * 1.35 + vec3(.0025, .003, .004), 1.);
}`

export class Screen {
  readonly material: T.ShaderMaterial
  readonly canvas = document.createElement('canvas')
  private words: T.CanvasTexture
  private touches = Array.from({ length: TOUCHES }, () => new T.Vector4(0, 0, 1, 0))
  private next = 0
  constructor() {
    this.canvas.width = 512; this.canvas.height = 1108; this.words = new T.CanvasTexture(this.canvas); this.words.colorSpace = T.SRGBColorSpace; this.words.premultiplyAlpha = true; this.words.anisotropy = 4
    this.material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uTime: { value: 40 }, uOn: { value: 1 }, uBlue: { value: 0 }, uDim: { value: 1 }, uShake: { value: 0 }, uWords: { value: this.words }, uTouch: { value: this.touches } } })
  }
  /** Redraws what stands on the picture. */
  draw(paint: (g: CanvasRenderingContext2D, w: number, h: number) => void) { const g = this.canvas.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 512, 1108); g.save(); paint(g, 512, 1108); g.restore(); this.words.needsUpdate = true }
  touch(x: number, y: number) { this.touches[this.next].set(x, y, 0, 1); this.next = (this.next + 1) % TOUCHES }
  step(delta: number) { this.material.uniforms.uTime.value += delta; for (const t of this.touches) if (t.w > 0) { t.z += delta * 0.9; if (t.z >= 1) t.w = 0 } }
  dispose() { this.material.dispose(); this.words.dispose() }
}

/** Glass only shows what it mirrors: light is added on top of whatever is behind it. */
export function glassCoat(env: T.Texture) {
  const m = new T.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, ior: 1.7, envMap: env, envMapIntensity: 1.25, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.FrontSide })
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'float edge = 1. - abs(normalize(vNormal).z); totalEmissiveRadiance += vec3(.45, .62, .66) * .012 + vec3(.5, .72, .75) * pow(clamp(edge, 0., 1.), 5.) * .35;') }
  return m
}
/** The film of indium tin oxide: a net of diamonds, coloured like oil on water when you look from the side. */
export const touchCoat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uOn: { value: 1 }, uGone: { value: 0 }, uTime: { value: 0 } }, vertexShader: 'varying vec3 vP, vN, vE; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vE = -p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: /* glsl */`
varying vec3 vP, vN, vE; uniform float uOn, uGone, uTime;
void main() {
  float c = abs(dot(normalize(vN), normalize(vE))), f = 1. - c; vec2 q = vec2(vP.x + vP.y, vP.x - vP.y) * 2.1; vec2 g = abs(fract(q) - .5); float w = fwidth(q.x) * 1.4, line = smoothstep(.045 + w, .045, .5 - max(g.x, g.y)), row = step(.5, fract((floor(q.x) + floor(q.y)) * .5));
  vec3 oil = .5 + .5 * cos(6.283 * (vec3(0., .33, .67) + c * 1.7 + vP.y * .035 + vP.x * .05)); vec3 col = oil * (.012 + .30 * pow(f, 2.2)) * (row > .5 ? 1. : .72) + oil.zxy * line * (.015 + .30 * f * f);
  float edge = smoothstep(.10, 0., min(3.37 - abs(vP.x), 7.27 - abs(vP.y))); col += vec3(.95, .7, .4) * edge * .25; if (uGone > 0.) { float n = fract(sin(dot(floor(vP.xy * 9.), vec2(12.99, 78.23))) * 43758.5); col *= step(uGone, n); }
  gl_FragColor = vec4(col * uOn, 1.); }` })
