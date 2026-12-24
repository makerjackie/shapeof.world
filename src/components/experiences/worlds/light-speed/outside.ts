/**
 * The ship from the side, drawn as it is measured: every point where it is at one and the same moment of the clocks of whoever measures.
 * Metres in, picture out. Lengths along the flight shrink by gamma; light covers the same distance in the same time for everyone.
 */
import * as T from 'three'
import sides from './art/sides.json'

export type SidePictures = Record<'shipFront' | 'shipSky' | 'shipOwn' | 'markFront' | 'markSky' | 'markOwn', string>
/** Half the size of the two pictures in metres, the ship's nose, and where its light clock stands. */
const HALF = { ship: [52, 12], mark: [4, 12] } as const
export const NOSE = 50, CLOCK = 22, LAMP = 47
/** Mirror to mirror, in metres. */
export const MIRRORS = 16
const f = (v: number) => v.toFixed(4)

/** A strip of the screen with its own scale: pixels per metre and the pixel where x = 0, y = 0. */
export type Lane = { scale: number; x: number; y: number }

const quadVertex = /* glsl */`
uniform vec4 uAt, uHalf; varying vec2 vUv, vM;
#ifdef MANY
attribute vec2 aSpot; varying float vLit;
#endif
void main() { vUv = uv; vM = uHalf.zw + position.xy * uHalf.xy; vec2 p = position.xy;
#ifdef MANY
  vLit = aSpot.y; gl_Position = vec4(uAt.x + aSpot.x + p.x * uAt.z, uAt.y + p.y * uAt.w, 0., 1.);
#else
  gl_Position = vec4(uAt.xy + p * uAt.zw, 0., 1.);
#endif
}`
const bodyFragment = (kind: 'ship' | 'mark') => /* glsl */`
uniform sampler2D uFront, uSky, uOwn; uniform vec3 uAhead, uAround, uSelf; uniform float uFade; varying vec2 vUv, vM;
#ifdef MANY
varying float vLit;
#endif
void main() {
  vec4 s = texture2D(uSky, vUv); vec3 a = texture2D(uFront, vUv).rgb, o = texture2D(uOwn, vUv).rgb; float lit = 0.;
#ifdef MANY
  lit = vLit;
#endif
  vec3 c = a * a * ${f(sides[`${kind}-front`])} * uAhead + s.rgb * s.rgb * ${f(sides[`${kind}-sky`])} * (uAround + lit * vec3(.75, .9, 1.2)) + o * o * ${f(sides[`${kind}-own`])} * uSelf;
  gl_FragColor = vec4(c, 1.) * s.a * uFade;
}`
/** Shared by everything that glows. */
const adding = { transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor } as const

/** A flash leaving the lamp: a thin shell of light, as wide as the beam, at the distance light has covered. */
const flashFragment = /* glsl */`
uniform vec2 uFlash, uEdge; uniform float uPower; varying vec2 vM;
void main() {
  // vM: metres from where the flash was lit. uFlash: distance covered, half-width of the beam (radians).
  float r = length(vM), far = uFlash.x, off = abs(atan(vM.y, max(vM.x, .001))), wide = max(uFlash.y, 2.2 / max(far, 3.)), in_ = exp(-pow(off / wide, 2.) * 1.6) * step(0., vM.x), d = r - far;
  float shell = exp(-d * d / 1.1) * 9. + exp(-d * d / 26.) * 1.6, tail = d < 0. ? exp(d / 15.) * .55 + .035 : 0.;
  vec2 q = vM - vec2(far, 0.); float core = 7. * exp(-dot(q, q) / 5.) + .55 * exp(-length(q) / 7.);
  gl_FragColor = vec4(vec3(.80, .92, 1.) * ((shell + tail) * in_ + core) * uPower * smoothstep(56., 34., abs(vM.y)) * smoothstep(-38., -10., vM.x), 1.);
}`
/** Light going up and down between two mirrors, and the line it leaves in space when the mirrors move. */
const zigzagFragment = /* glsl */`
uniform vec4 uRun; uniform float uPower, uPixel; varying vec2 vM;
float tri(float p) { p = fract(p * .5) * 2.; return ${f(MIRRORS)} * (p < 1. ? p - .5 : 1.5 - p); }
void main() {
  // vM.x: metres from the clock (behind is negative). uRun: light-metres gone by, speed, gamma, metres of line shown.
  float back = -vM.x, b = uRun.y, leg = ${f(MIRRORS)} * uRun.z, now = tri(uRun.x / leg); vec3 c = vec3(0.);
  if (b > .004 && back > 0. && back < uRun.w && back / b < uRun.x) {
    float d = abs(vM.y - tri((uRun.x - back / b) / leg)) * b, fade = exp(-back / uRun.w * 2.2) * smoothstep(uRun.w, uRun.w * .6, back);
    c += vec3(.52, .80, 1.) * (exp(-d * d / (uPixel * uPixel * 1.6)) * 1.5 + exp(-d / (uPixel * 4.)) * .20) * fade;
  }
  vec2 q = vM - vec2(0., now); float r = length(q); c += vec3(.86, .95, 1.) * (9. * exp(-r * r / (uPixel * uPixel * 9.)) + .8 * exp(-r / (uPixel * 9.)));
  // The line inside the clock itself.
  c += vec3(.4, .7, 1.) * .22 * exp(-vM.x * vM.x / (uPixel * uPixel * 1.2)) * step(abs(vM.y), ${f(MIRRORS / 2)});
  gl_FragColor = vec4(c * uPower * smoothstep(14., 8.5, abs(vM.y)) * smoothstep(8., 2., vM.x), 1.);
}`
const bounceFragment = /* glsl */`
uniform vec4 uRun; uniform float uPower, uPixel; varying vec2 vM; varying float vLit;
float tri(float p) { p = fract(p * .5) * 2.; return ${f(MIRRORS)} * (p < 1. ? p - .5 : 1.5 - p); }
void main() {
  vec2 q = vM - vec2(0., tri(uRun.x / ${f(MIRRORS)})); float r = length(q);
  vec3 c = vec3(1., .90, .74) * (7. * exp(-r * r / (uPixel * uPixel * 7.)) + .6 * exp(-r / (uPixel * 8.))) + vec3(1., .72, .42) * .30 * exp(-vM.x * vM.x / (uPixel * uPixel * 1.4)) * step(abs(vM.y), ${f(MIRRORS / 2)});
  gl_FragColor = vec4(c * uPower * smoothstep(12., 8.5, abs(vM.y)) * smoothstep(8., 2., abs(vM.x)), 1.);
}`

const MANY = 420
type Quad = { mesh: T.Mesh; u: Record<string, T.IUniform> }
/** Everything in one strip: a ship, a row of road marks, light. */
export class Scene {
  readonly group = new T.Group()
  private ship: Quad
  private marks: Quad
  private flash: Quad
  private zigzag: Quad
  private bounce: Quad
  private spots: T.InstancedBufferAttribute
  private wide = 1
  private tall = 1
  constructor(textures: Record<keyof SidePictures, T.IUniform>, order: number) {
    const plane = new T.PlaneGeometry(2, 2), many = new T.InstancedBufferGeometry(); many.index = plane.index; many.setAttribute('position', plane.getAttribute('position')); many.setAttribute('uv', plane.getAttribute('uv'))
    this.spots = new T.InstancedBufferAttribute(new Float32Array(MANY * 2), 2); this.spots.setUsage(T.DynamicDrawUsage); many.setAttribute('aSpot', this.spots); many.instanceCount = 0
    const make = (fragmentShader: string, uniforms: Record<string, T.IUniform>, glow: boolean, row: boolean, z: number): Quad => {
      const u = { uAt: { value: new T.Vector4() }, uHalf: { value: new T.Vector4(1, 1, 0, 0) }, ...uniforms }, m = new T.ShaderMaterial({ uniforms: u, vertexShader: quadVertex, fragmentShader, defines: row ? { MANY: 1 } : {}, ...(glow ? adding : { transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }) })
      const mesh = new T.Mesh(row ? many : plane, m); mesh.frustumCulled = false; mesh.renderOrder = order + z; this.group.add(mesh); return { mesh, u }
    }
    const paint = (kind: 'ship' | 'mark') => ({ uFront: textures[`${kind}Front`], uSky: textures[`${kind}Sky`], uOwn: textures[`${kind}Own`], uAhead: { value: new T.Vector3() }, uAround: { value: new T.Vector3() }, uSelf: { value: new T.Vector3(1, 1, 1) }, uFade: { value: 1 } })
    this.marks = make(bodyFragment('mark'), paint('mark'), false, true, 1); this.bounce = make(bounceFragment, { uRun: { value: new T.Vector4() }, uPower: { value: 1 }, uPixel: { value: 1 } }, true, true, 2)
    this.flash = make(flashFragment, { uFlash: { value: new T.Vector2() }, uPower: { value: 1 } }, true, false, 4); this.zigzag = make(zigzagFragment, { uRun: { value: new T.Vector4() }, uPower: { value: 1 }, uPixel: { value: 1 } }, true, false, 5); this.ship = make(bodyFragment('ship'), paint('ship'), false, false, 3)
  }
  size(wide: number, tall: number) { this.wide = wide; this.tall = tall }
  /** Places a quad: its middle and half-size in metres; `m` is the half-size and middle that the shader counts in, if different. */
  private at(q: Quad, lane: Lane, x: number, y: number, hx: number, hy: number, m: readonly [number, number, number, number] = [hx, hy, 0, 0]) {
    q.u.uAt.value.set((lane.x + x * lane.scale) / this.wide * 2 - 1, 1 - (lane.y - y * lane.scale) / this.tall * 2, hx * lane.scale / this.wide * 2, hy * lane.scale / this.tall * 2); q.u.uHalf.value.set(...m)
  }
  light(ahead: T.Vector3, around: T.Vector3) { for (const q of [this.ship, this.marks]) { q.u.uAhead.value.copy(ahead); q.u.uAround.value.copy(around) } }
  /** The ship with its nose (or its clock) at x, shortened by gamma. */
  putShip(lane: Lane, x: number, gamma: number, fixed: number = NOSE) { this.at(this.ship, lane, x - fixed / gamma, 0, HALF.ship[0] / gamma, HALF.ship[1]) }
  /** Road marks every `gap` metres; `lit` says how brightly each one shines. */
  putMarks(lane: Lane, first: number, gap: number, gamma: number, from: number, to: number, lit: (x: number) => number, y = 0, size = 1) {
    const list = this.spots.array as Float32Array; let n = 0
    for (let k = Math.ceil((from - first) / gap); n < MANY; k++) { const x = first + k * gap; if (x > to) break; list[n * 2] = x * lane.scale / this.wide * 2; list[n * 2 + 1] = lit(x); n++ }
    // Marks rushing past closer than a few pixels apart run together and are left out.
    this.marks.u.uFade.value = Math.min(1, Math.max(0, (gap * lane.scale - 3.5) / 7)); this.spots.needsUpdate = true; (this.marks.mesh.geometry as T.InstancedBufferGeometry).instanceCount = n
    this.at(this.marks, lane, 0, y, Math.max(HALF.mark[0] / gamma, 0.8 / lane.scale) * size, HALF.mark[1] * size); this.at(this.bounce, lane, 0, y, 8 * size, 12 * size, [8, 12, 0, 0])
  }
  /** A flash that has gone `far` metres from x. */
  putFlash(lane: Lane, x: number, far: number, beam: number, power: number) {
    this.flash.mesh.visible = power > 0 && far >= 0; if (!this.flash.mesh.visible) return
    this.flash.u.uFlash.value.set(far, beam); this.flash.u.uPower.value = power; const hx = far / 2 + 44, mid = far / 2 + 6; this.at(this.flash, lane, x + mid, 0, hx, 56, [hx, 56, mid, 0])
  }
  /** The ship's light clock at x and the zigzag behind it; the marks' clocks run by the same light. */
  putClocks(lane: Lane, x: number, run: number, beta: number, gamma: number, trail: number, power: number) {
    this.zigzag.mesh.visible = this.bounce.mesh.visible = power > 0; if (power <= 0) return
    const hx = trail / 2 + 8, mid = -trail / 2; this.at(this.zigzag, lane, x + mid, 0, hx, 14, [hx, 14, mid, 0])
    for (const q of [this.zigzag, this.bounce]) { q.u.uRun.value.set(run, beta, gamma, trail); q.u.uPower.value = power; q.u.uPixel.value = 1.1 / lane.scale }
  }
  dispose() { for (const q of [this.ship, this.marks, this.flash, this.zigzag, this.bounce]) { q.mesh.geometry.dispose(); (q.mesh.material as T.Material).dispose() } }
}
