/** The lit picture of the phone: slices of agate that slowly grow, and whatever the phone wants to say on top. */
import * as T from 'three'

const TOUCHES = 20
const vertexShader = 'varying vec2 vUv; varying vec3 vN, vE; void main() { vUv = vec2(position.x / 6.70 + .5, position.y / 14.5 + .5); vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * vec3(0., 0., 1.); vE = -p.xyz; gl_Position = projectionMatrix * p; }'
const fragmentShader = /* glsl */`
varying vec2 vUv; varying vec3 vN, vE; uniform float uTime, uOn, uBlue, uDim, uLoupe, uFlat; uniform sampler2D uWords; uniform vec4 uTouch[${TOUCHES}];
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
float f2(vec2 p) { return n2(p) * .55 + n2(p * 2.1 + 7.) * .28 + n2(p * 4.3 + 3.) * .17; }
vec3 stone(float k) { float a = h2(vec2(k, 1.7)), b = h2(vec2(k, 9.1));
  vec3 c = mix(vec3(.010, .10, .17), vec3(.02, .36, .44), a); c = mix(c, vec3(.62, .82, .80), step(.72, b)); c = mix(c, vec3(.95, .47, .15), step(.86, a) * step(b, .72)); c = mix(c, vec3(.015, .035, .12), step(b, .20)); return c; }
vec3 agate(vec2 at) {
  vec2 p = (at - .5) * vec2(1., 2.164); float t = uTime * .012;
  vec2 w = vec2(f2(p * 2.3 + t), f2(p * 2.3 + 9. - t)) - .5; vec2 q = p + w * .42 - vec2(.10, -.20);
  float r = length(q * vec2(1., .74)) * 24. + f2(q * 5.) * 2.2 - uTime * .07, k = floor(r), f = fract(r);
  float soft = fwidth(r) * 1.2; vec3 c = mix(stone(k), stone(k + 1.), smoothstep(1. - max(soft, .10), 1., f)); float fineBand = n2(vec2(r * 7., 3. + p.x * .7)); c *= .58 + .62 * fineBand + .16 * n2(p * 70.); c = mix(c, vec3(.80, .93, .92), smoothstep(.80, .97, n2(vec2(r * 3.1 + 9., p.y * .6))) * .55); c *= mix(.55, 1.08, smoothstep(0., .34, f)) * mix(1., .82, smoothstep(.62, 1., f)); c += vec3(.9, .95, .9) * smoothstep(.05, 0., abs(f - .5) - .01) * .10;
  float core = smoothstep(3.6, 1.2, r + uTime * .07); vec2 g = p * 34.; float cr = abs(n2(g) - n2(g + 17.)); c = mix(c, mix(vec3(.05, .20, .36), vec3(.55, .85, 1.), pow(cr, 1.4) * 1.6), core);
  return c * mix(.70, 1., smoothstep(0., .5, at.y));
}
/** The little lamps behind the glass, as on most phones: green ovals in rows, red and blue between them. */
vec3 lamps(vec2 p, vec3 c, float gone) { vec2 g = p * 15., i = floor(g), f = fract(g) - .5, h = fract(g + .5) - .5, k = floor(g + .5); float odd = mod(k.x + k.y, 2.); float green = smoothstep(.22, .16, length(f * vec2(1.15, .9))), other = smoothstep(.36, .28, abs(h.x) + abs(h.y)); c = sqrt(clamp(c, 0., 1.)); return vec3(1., .045, .02) * other * (1. - odd) * (.30 + c.r * .9) * gone + vec3(.02, .72, .09) * green * (.22 + c.g * .75) * gone + vec3(.015, .06, 1.) * other * odd * (.45 + c.b * .75); }
void main() {
  vec3 c = agate(vUv) * uDim; c = mix(c, vec3(.012, .016, .022), uFlat);
  for (int i = 0; i < ${TOUCHES}; i++) { vec4 m = uTouch[i]; if (m.w <= 0.) continue; float d = length((vUv - m.xy) * vec2(1., 2.164)), a = 1. - m.z; c += vec3(1., .85, .55) * (smoothstep(.055, .0, d) * a * a * 1.6 + smoothstep(.02, 0., abs(d - m.z * .34)) * a * a * .9) * m.w; }
  vec4 words = texture2D(uWords, vec2(vUv.x, vUv.y)); c = mix(c, words.rgb / max(words.a, .001) * 1.7, words.a);
  c = mix(c, vec3(.004, .03, 1.) * (dot(c, vec3(.10, .24, .66)) * 1.35), uBlue);
  if (uLoupe > 0.) { vec2 q = (vUv - vec2(.5, .33)) * vec2(1., 2.164); float d = length(q), r = .33 * uLoupe; vec3 seen = agate(vec2(.5, .33) + q / vec2(1., 2.164) * .14); c = mix(c, lamps(q, seen, 1. - uBlue), smoothstep(r + .004, r - .004, d)); c = mix(c, vec3(.85, .92, 1.), smoothstep(.012, .004, abs(d - r)) * .9); c *= 1. - .55 * smoothstep(.09, 0., d - r) * step(r, d); }
  float side = clamp(dot(normalize(vN), normalize(vE)), 0., 1.); c *= mix(.55, 1., side) * uOn;
  gl_FragColor = vec4(c * 1.6 + vec3(.0025, .003, .004), 1.);
}`

export class Screen {
  readonly material: T.ShaderMaterial
  readonly canvas = document.createElement('canvas')
  private words: T.CanvasTexture
  private touches = Array.from({ length: TOUCHES }, () => new T.Vector4(0, 0, 1, 0))
  private next = 0
  constructor() {
    this.canvas.width = 512; this.canvas.height = 1108; this.words = new T.CanvasTexture(this.canvas); this.words.colorSpace = T.SRGBColorSpace; this.words.premultiplyAlpha = true; this.words.anisotropy = 4
    this.material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uTime: { value: 40 }, uOn: { value: 1 }, uBlue: { value: 0 }, uDim: { value: 1 }, uLoupe: { value: 0 }, uFlat: { value: 0 }, uWords: { value: this.words }, uTouch: { value: this.touches } } })
  }
  /** Redraws what stands on the picture. */
  draw(paint: (g: CanvasRenderingContext2D, w: number, h: number) => void) { const g = this.canvas.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 512, 1108); g.save(); paint(g, 512, 1108); g.restore(); this.words.needsUpdate = true }
  touch(x: number, y: number) { this.touches[this.next].set(x, y, 0, 1); this.next = (this.next + 1) % TOUCHES }
  clearTouches() {
    for (const t of this.touches) t.w = 0
  }
  step(delta: number, still: boolean) { if (!still) this.material.uniforms.uTime.value += delta; for (const t of this.touches) if (t.w > 0) { t.z += delta * 0.9; if (t.z >= 1) t.w = 0 } }
  dispose() { this.material.dispose(); this.words.dispose() }
}

/** Glass only shows what it mirrors: light is added on top of whatever is behind it. A blow at uHit spreads cracks, and every splinter then mirrors its own piece of sky. */
export function glassCoat(env: T.Texture | null) {
  const m = new T.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, ior: 1.7, envMap: env, envMapIntensity: 1.25, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.FrontSide }), marks = { uCrack: { value: 0 }, uHit: { value: new T.Vector2(0.9, 2.4) } }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, marks); s.vertexShader = `varying vec3 vHere;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHere = position;')}`
    s.fragmentShader = `varying vec3 vHere; uniform float uCrack; uniform vec2 uHit; float crackLine = 0.;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
/** x: how near a crack is, yz: which way this splinter leans. */
vec3 crackAt(vec2 p) { vec2 q = p - uHit; float d = length(q), a = atan(q.y, q.x) / 6.28318 + .5, lines = 0., w = max(fwidth(d), .004); vec2 lean = vec2(0.);
  for (int k = 0; k < 2; k++) { float n = k == 0 ? 13. : 7., s = a * n + (h1(floor(a * n + .5) + 4. * float(k)) - .5) * .55 + sin(d * 1.3 + a * 40.) * .10 + sin(d * 5.3 + a * 90.) * .03, i = floor(s), f = s - i, wide = d * 6.28318 / n; float born = k == 0 ? 0. : 2.2; if (d < born) continue; float side = min(f, 1. - f) * wide; lines += smoothstep(w * 1.2 + .005, .001, side) * (k == 0 ? 1. : .6) * (.35 + .65 * h1(i * 5. + floor(d * 1.7)));
    float ringAt = pow(d, .8) * (k == 0 ? .92 : .60) + h1(i + 3. * float(k)) * 1.7 + (f - .5) * (h1(i * 7. + 1.) - .5) * 1.8, j = floor(ringAt), g = ringAt - j; if (h1(i * 13. + j * 5.) < .5) lines += smoothstep(w * 1.2 + .006, .001, min(g, 1. - g) * .85) * (.25 + .55 * h1(j * 3.3 + i)); lean += vec2(h1(i * 3.1 + j * 17.7) - .5, h1(i * 9.7 + j * 4.3) - .5); }
  lines += smoothstep(.34, .0, d) * (.6 + .6 * h1(floor(a * 40.) + floor(d * 26.) * 9.)); return vec3(clamp(lines, 0., 1.4), lean); }
${s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (uCrack > 0.) { vec3 k = crackAt(vHere.xy) * smoothstep(uCrack, uCrack - 1.2, length(vHere.xy - uHit)); crackLine = k.x; normal = normalize(normal + vec3(k.yz * .30, 0.)); }').replace('#include <emissivemap_fragment>', 'float edge = 1. - abs(dot(normalize(vNormal),normalize(vViewPosition))); vec2 q=abs(vHere.xy) - vec2(2.72,6.60); float bevel = 1.-smoothstep(.018,.082,abs(length(max(q,0.))-.83)); float streak=dot(vHere.xy,vec2(.82,-.37))+vNormal.x*5.3+vNormal.y*2.4; float line=exp(-18.*abs(streak-3.04))*.15+exp(-1.4*abs(streak-2.37))*.044; totalEmissiveRadiance += vec3(.32, .65, .89) * (.012+line)+vec3(.42,.79,1.1)*bevel*.21+vec3(.5, .72, .75)*pow(clamp(edge, 0., 1.), 4.5)*.79+vec3(.92, .97, 1.)*crackLine*.75;')}`
  }
  return Object.assign(m, { marks })
}
/** The film of indium tin oxide: a net of diamonds, coloured like oil on water when you look from the side. */
export const touchCoat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uOn: { value: 1 }, uGone: { value: 0 }, uTime: { value: 0 }, uAt: { value: new T.Vector2() }, uHit: { value: 0 } }, vertexShader: 'varying vec3 vP, vN, vE; void main() { vP = position; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vE = -p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: /* glsl */`
varying vec3 vP, vN, vE; uniform float uOn, uGone, uTime, uHit; uniform vec2 uAt;
void main() {
  float c = abs(dot(normalize(vN), normalize(vE))), f = clamp(1. - c, 0., 1.); vec2 q = vec2(vP.x + vP.y, vP.x - vP.y) * 2.1; vec2 g = abs(fract(q) - .5); float w = fwidth(q.x) * 1.4, line = smoothstep(.045 + w, .045, .5 - max(g.x, g.y)), row = step(.5, fract((floor(q.x) + floor(q.y)) * .5));
  vec3 oil = .5 + .5 * cos(6.283 * (vec3(0., .33, .67) + c * 1.7 + vP.y * .035 + vP.x * .05)); vec3 col = oil * (.012 + .30 * pow(f, 2.2)) * (row > .5 ? 1. : .72) + oil.zxy * line * (.015 + .30 * f * f);
  float train = sin(uTime * 1.75 + vP.x * .8 + vP.y * .3) * .5 + .5;
  col += vec3(.09, .74, 1.) * (.2 + line*.66) * smoothstep(1.1, 1.65, uOn) * (.12 + train * .32);
  // The chain of diamonds across and the chain of diamonds up and down that cross under the finger.
  if (uHit > 0.) { vec2 mid = floor(q) + .5, at = vec2(mid.x + mid.y, mid.x - mid.y) / 4.2; float across = row > .5 ? smoothstep(.27, .2, abs(at.y - uAt.y)) : 0., up = row > .5 ? 0. : smoothstep(.27, .2, abs(at.x - uAt.x)); float body = .55 + .45 * line; col += (vec3(1.7, .82, .22) * across + vec3(.35, 1.5, 1.75) * up) * body * uHit; float d = length(vP.xy - uAt); col += vec3(1.8, 1.5, 1.1) * (exp(-d * d * 5.) * .8 + smoothstep(.07, 0., abs(d - .62)) * .9) * uHit; }
  float edge = smoothstep(.10, 0., min(3.37 - abs(vP.x), 7.27 - abs(vP.y))); col += vec3(.95, .7, .4) * edge * .25; if (uGone > 0.) { float n = fract(sin(dot(floor(vP.xy * 9.), vec2(12.99, 78.23))) * 43758.5); col *= step(uGone, n); }
  gl_FragColor = vec4(col * uOn, 1.); }` })
