/**
 * Light of one colour running through a slice of the house, solved on the graphics card: the wave equation with loss,
 * step by step, on a grid of about eight cells to the wavelength (fourth order in space, second in time).
 * Three pictures take turns: the field now, one step ago and one step on. From the first two, strength and phase can be read off.
 */
import * as T from 'three'
import { screen, SCREEN } from './load'
import { C } from './physics'
import { EPSILON0, rasterise, tuned, type Shape } from './plan'

export const COURANT = 0.59
export type Lamp = { kind: 'point'; x: number; z: number; /** Strength against a home router. */ gain?: number } | { kind: 'far'; /** Direction the wave travels in, radians from +x, upwards positive. */ angle: number }
export type WaveOptions = { hz: number; box: readonly [number, number, number, number]; dx: number; shapes: readonly Shape[]; lamp: Lamp }

const step = `
precision highp float; precision highp int; uniform highp sampler2D uE, uOld, uM; uniform vec2 uLamp; uniform float uPush, uWide; uniform vec4 uFar; uniform float uTurn; uniform int uKind;
float at(ivec2 p) { return texelFetch(uE, p, 0).x; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec2 m = texelFetch(uM, p, 0).xy; if (m.x < 0.) { gl_FragColor = vec4(0.); return; }
  vec2 e = vec2(at(p), texelFetch(uOld, p, 0).x);
  float near = at(p + ivec2(1, 0)) + at(p - ivec2(1, 0)) + at(p + ivec2(0, 1)) + at(p - ivec2(0, 1)), far = at(p + ivec2(2, 0)) + at(p - ivec2(2, 0)) + at(p + ivec2(0, 2)) + at(p - ivec2(0, 2));
  float pull = (16. * near - far - 60. * e.x) / 12.; vec2 d = gl_FragCoord.xy - uLamp; float push;
  if (uKind == 0) push = uPush * exp(-dot(d, d) / (2. * uWide * uWide)) ;
  else { float along = dot(gl_FragCoord.xy, uFar.xy), side = dot(d, uFar.zw); push = uPush * exp(-side * side / 2.) * cos(uTurn - along); }
  gl_FragColor = vec4((2. * e.x - (1. - m.y) * e.y + m.x * pull + push) / (1. + m.y), 0., 0., 1.);
}`
const read = `
precision highp float; uniform highp sampler2D uE, uOld; uniform vec2 uGrid, uLamp, uSwing; uniform vec3 uBack; uniform float uCell; uniform int uKind;
void main() {
  // field now = A cos(wt + f), one step ago = A cos(wt + f - w dt)
  vec2 e = vec2(texelFetch(uE, ivec2(gl_FragCoord.xy), 0).x, texelFetch(uOld, ivec2(gl_FragCoord.xy), 0).x); float q = (e.y - e.x * uBack.x) / uBack.y; vec2 a = vec2(e.x * uSwing.x + q * uSwing.y, q * uSwing.x - e.x * uSwing.y);
  // The slice spreads its light over a line, a real lamp over a whole globe: one more factor of distance.
  if (uKind == 0) a *= inversesqrt(max(length(gl_FragCoord.xy - uLamp) * uCell, .06));
  gl_FragColor = vec4(clamp(a, -60., 60.), 0., 1.);
}`
const soften = `
precision highp float; uniform sampler2D uP; uniform vec2 uGrid; uniform float uK;
void main() {
  vec2 at = gl_FragCoord.xy * 4.; float s = 0.; vec2 flow = vec2(0.);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec2 q = at + vec2(float(i), float(j)) * 2. - 1.; vec2 a = texture2D(uP, q / uGrid).xy, x = texture2D(uP, (q + vec2(1., 0.)) / uGrid).xy - texture2D(uP, (q - vec2(1., 0.)) / uGrid).xy, z = texture2D(uP, (q + vec2(0., 1.)) / uGrid).xy - texture2D(uP, (q - vec2(0., 1.)) / uGrid).xy;
    s += dot(a, a); flow += vec2(a.x * x.y - a.y * x.x, a.x * z.y - a.y * z.x) * .5 / uK;
  }
  gl_FragColor = vec4(s * .25, -flow * .25, 1.);
}`
const plan = `
precision highp float; uniform highp sampler2D uBase; uniform vec4 uRect[10], uWhat[10]; uniform vec2 uGrid; uniform float uC, uD; uniform int uCount;
void main() {
  vec2 p = gl_FragCoord.xy - .5; vec4 b = texelFetch(uBase, ivec2(gl_FragCoord.xy), 0); float eps = b.x, sig = b.y; bool metal = sig < 0.;
  for (int i = 0; i < 10; i++) { if (i >= uCount) break; vec4 r = uRect[i]; float c = max(0., min(r.y, p.x + 1.) - max(r.x, p.x)) * max(0., min(r.w, p.y + 1.) - max(r.z, p.y)); if (uWhat[i].z > .5) { if (c > .32) metal = true; } else { eps += (uWhat[i].x - 1.) * c; sig += uWhat[i].y * c; } }
  // The outer rim swallows whatever arrives, as if the world went on.
  vec2 e = min(p, uGrid - 1. - p); float rim = clamp(1. - min(e.x, e.y) / 36., 0., 1.);
  gl_FragColor = metal ? vec4(-1., 0., 0., 1.) : vec4(uC / eps, max(0., sig) * uD / eps + .2 * rim * rim, 0., 1.);
}`

let floats: T.TextureDataType | null = null
function numberType(gl: T.WebGLRenderer) { return floats ??= gl.getContext().getExtension('EXT_color_buffer_float') ? T.FloatType : T.HalfFloatType }
const camera = new T.Camera()

export class Waves {
  readonly w: number; readonly h: number; readonly k: number; readonly dt: number
  /** The wave itself, and its strength with the way it flows (coarser, with smaller copies). */
  readonly phase: T.WebGLRenderTarget; readonly soft: T.WebGLRenderTarget
  /** Steps since something last changed. */
  age = 0; steps = 0
  private a: T.WebGLRenderTarget; private b: T.WebGLRenderTarget; private c: T.WebGLRenderTarget; private map: T.WebGLRenderTarget; private base: T.DataTexture; private turn = 0; private lamp: Lamp; private scene = new T.Scene(); private mesh: T.Mesh
  private mStep: T.ShaderMaterial; private mRead: T.ShaderMaterial; private mSoft: T.ShaderMaterial; private mPlan: T.ShaderMaterial; private fresh = true; private push: number; private moved: Shape[] = []
  constructor(gl: T.WebGLRenderer, readonly o: WaveOptions) {
    const [x0, x1, z0, z1] = o.box, w = this.w = Math.round((x1 - x0) / o.dx), h = this.h = Math.round((z1 - z0) / o.dx), dt = this.dt = COURANT * o.dx / C, type = numberType(gl); this.k = 2 * Math.PI * o.hz / C; this.lamp = o.lamp
    const state = (format: T.PixelFormat = T.RedFormat) => new T.WebGLRenderTarget(w, h, { type, format, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false, generateMipmaps: false })
    this.a = state(); this.b = state(); this.c = state(); this.map = state(T.RGFormat); this.phase = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, format: T.RGFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false })
    this.soft = new T.WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: true })
    const { eps, sig } = rasterise(o.shapes, o.hz, x0, z0, o.dx, w, h, COURANT), data = new Float32Array(w * h * 2); for (let i = 0; i < w * h; i++) { data[i * 2] = eps[i]; data[i * 2 + 1] = sig[i] }
    this.base = new T.DataTexture(data, w, h, T.RGFormat, T.FloatType); this.base.needsUpdate = true
    const make = (fragmentShader: string, uniforms: Record<string, unknown>) => new T.ShaderMaterial({ vertexShader: SCREEN, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])) })
    const grid = new T.Vector2(w, h), wdt = 2 * Math.PI * o.hz * dt, wide = 1.3
    // So that the strength is 1 at one metre in the open: the field of a line source is (Q/4)|H0(kr)|, with the spread of the push taken back. The last few hundredths are measured on the grid itself.
    const spread = Math.exp(-((this.k * o.dx * wide) ** 2) / 2), q = 1.065 * 4 * Math.sqrt(Math.PI * this.k / 2) / spread; this.push = q * COURANT * COURANT / (2 * Math.PI * wide * wide)
    this.mStep = make(step, { uE: null, uOld: null, uM: this.map.texture, uLamp: new T.Vector2(), uPush: 0, uWide: wide, uFar: new T.Vector4(), uTurn: 0, uKind: 0 })
    this.mRead = make(read, { uE: null, uOld: null, uGrid: grid, uLamp: new T.Vector2(), uSwing: new T.Vector2(), uBack: new T.Vector3(Math.cos(wdt), Math.sin(wdt), 0), uCell: o.dx, uKind: 0 })
    this.mSoft = make(soften, { uP: this.phase.texture, uGrid: grid, uK: this.k * o.dx })
    this.mPlan = make(plan, { uBase: this.base, uRect: Array.from({ length: 10 }, () => new T.Vector4()), uWhat: Array.from({ length: 10 }, () => new T.Vector4()), uGrid: grid, uC: COURANT * COURANT, uD: dt / (2 * EPSILON0), uCount: 0 })
    this.mesh = screen(this.mStep); this.scene.add(this.mesh); this.place(o.lamp)
  }
  private cell(x: number, z: number): [number, number] { return [(x - this.o.box[0]) / this.o.dx, (z - this.o.box[2]) / this.o.dx] }
  /** Moves the lamp. */
  place(lamp: Lamp) {
    const u = this.mStep.uniforms, old = this.lamp; if (this.steps && old.kind === 'point' && lamp.kind === 'point' && old.x === lamp.x && old.z === lamp.z && old.gain === lamp.gain) return; this.age = 0; this.lamp = lamp
    if (lamp.kind === 'point') { const [x, z] = this.cell(lamp.x, lamp.z); u.uKind.value = this.mRead.uniforms.uKind.value = 0; u.uLamp.value.set(x, z); this.mRead.uniforms.uLamp.value.set(x, z); return }
    // A wave from far away starts along a line in the corner it comes from.
    const c = Math.cos(lamp.angle), s = Math.sin(lamp.angle), k = this.k * this.o.dx; u.uKind.value = this.mRead.uniforms.uKind.value = 1
    u.uFar.value.set(c * k, s * k, c, s); u.uLamp.value.set(this.w / 2 - c * (this.w / 2 - 44), this.h / 2 - s * (this.h / 2 - 44)); this.push2 = 2 * k * COURANT * COURANT / (Math.sqrt(2 * Math.PI) * Math.exp(-k * k / 2))
  }
  private push2 = 0
  /** Doors, mirrors, tanks. */
  furnish(shapes: Shape[]) {
    const same = shapes.length === this.moved.length && shapes.every((s, i) => s.matter === this.moved[i].matter && s.rect!.every((v, k) => v === this.moved[i].rect![k])); if (same) return
    this.moved = shapes; this.age = 0; this.fresh = true; const u = this.mPlan.uniforms; u.uCount.value = shapes.length
    shapes.slice(0, 10).forEach((s, i) => { const [x0, x1, z0, z1] = s.rect!, a = this.cell(x0, z0), b = this.cell(x1, z1), g = tuned(s.matter, this.o.hz, COURANT, this.o.dx), air = tuned('air', this.o.hz, COURANT, this.o.dx).epsilon, thin = s.matter === 'metal' ? Math.max(0, 1.05 - (b[0] - a[0])) / 2 : 0, flat = s.matter === 'metal' ? Math.max(0, 1.05 - (b[1] - a[1])) / 2 : 0; u.uRect.value[i].set(a[0] - thin, b[0] + thin, a[1] - flat, b[1] + flat); u.uWhat.value[i].set(g.epsilon - air + 1, g.sigma, s.matter === 'metal' ? 1 : 0, 0) })
  }
  private draw(gl: T.WebGLRenderer, m: T.ShaderMaterial, to: T.WebGLRenderTarget) { this.mesh.material = m; gl.setRenderTarget(to); gl.render(this.scene, camera) }
  run(gl: T.WebGLRenderer, n: number) {
    const kept = gl.autoClear, was = gl.getRenderTarget(); gl.autoClear = false
    if (this.fresh) { this.draw(gl, this.mPlan, this.map); this.fresh = false }
    if (this.steps === 0) { const c = gl.getClearColor(new T.Color()), a = gl.getClearAlpha(); gl.setClearColor(0, 0); for (const t of [this.a, this.b, this.c]) { gl.setRenderTarget(t); gl.clear(true, false, false) } gl.setClearColor(c, a) }
    const u = this.mStep.uniforms, wdt = 2 * Math.PI * this.o.hz * this.dt
    for (let i = 0; i < n; i++) {
      this.turn = (this.turn + wdt) % (2 * Math.PI); const ramp = Math.min(1, this.steps / 60); u.uE.value = this.a.texture; u.uOld.value = this.b.texture; u.uTurn.value = this.turn
      u.uPush.value = this.lamp.kind === 'point' ? this.push * Math.cos(this.turn) * ramp * Math.sqrt(this.lamp.gain ?? 1) : this.push2 * ramp; this.draw(gl, this.mStep, this.c); const t = this.c; this.c = this.b; this.b = this.a; this.a = t; this.steps++; this.age++
    }
    // Take the fast turning out, so that what is left stands still.
    const r = this.mRead.uniforms; r.uE.value = this.a.texture; r.uOld.value = this.b.texture; r.uSwing.value.set(Math.cos(this.turn), Math.sin(this.turn)); this.draw(gl, this.mRead, this.phase); this.draw(gl, this.mSoft, this.soft)
    gl.setRenderTarget(was); gl.autoClear = kept
  }
  /** Crossings of the grid since the last change: after a few, nothing new happens. */
  get settled() { return this.age * COURANT / Math.hypot(this.w, this.h) }
  dispose() { for (const t of [this.a, this.b, this.c, this.map, this.phase, this.soft]) t.dispose(); this.base.dispose(); for (const m of [this.mStep, this.mRead, this.mSoft, this.mPlan]) m.dispose(); this.mesh.geometry.dispose() }
}
