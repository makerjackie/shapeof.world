/** Paints the house as one pair of eyes sees it, or two with a line of light between them. */
import * as T from 'three'
import { DENSE, EYES, isRadio, look, RADIO, type Eye, type RadioEye } from './eyes'
import facts from './facts.json'
import { AIR, AIR_VERTEX, CLEAR, DEVELOP, SOLID, SURFACE, SURFACE_VERTEX, XRAY, XRAY_VERTEX } from './ink'
import { Land, LAND_VERTEX } from './Land'
import { MATTER, screen, type Group, type Model } from './load'
import { HOUSE, movable, type Things } from './plan'
import { Waves, type Lamp } from './waves'

export type Size = { width: number; height: number; dpr: number; tall: boolean }
type U = Record<string, T.IUniform>
const u = <V>(value: V): T.IUniform<V> => ({ value })
const three = (p: ArrayLike<number>) => new T.Vector3(p[0], p[1], p[2])
/** Far walls first, so that what stands before them is laid over them. */
const ORDER = ['concrete', 'brick', 'cut', 'roof', 'plaster'], camera0 = new T.Camera()

type Set3 = { eye: Eye; land: Land; solid: T.Scene; clear: T.Scene; air: T.Scene; materials: T.Material[]; uniforms: U; sheets: T.Mesh[] }
const FINISH = `
precision highp float; precision highp sampler2D; in vec2 vAt; out vec4 o; uniform sampler2D uA, uB; uniform float uMix, uTime, uShape, uDown; uniform vec2 uSize;
void main() {
  vec3 a = texture(uA, vAt).rgb; if (uMix <= .0005) { o = vec4(a, 1.); return; } if (uMix >= .9995) { o = vec4(texture(uB, vAt).rgb, 1.); return; }
  // The line between two kinds of light: long lazy swings on one side of the scale, a fine shiver on the other.
  float y = vAt.y * uSize.y / uSize.x, swing = exp2(-uShape * 3.4), x = vAt.x + .030 * swing * sin(y * 26. / (swing + .12) + uTime * 2.) + .010 * sin(y * 9. - uTime), line = mix(-.09, 1.09, uMix), d = x - line, px = 1. / uSize.x;
  float w = smoothstep(px * 1.2, -px * 1.2, d); vec3 b = texture(uB, vAt).rgb, c = mix(a, b, w); float glow = exp(-abs(d) * 46.) * .35 + exp(-pow(d / (px * 1.6), 2.)) * 1.5; vec3 ink = mix(mix(a, b, .5) * 2.5, vec3(1., .94, .84), .55); o = vec4(c + glow * ink, 1.);
}`
const DOWN = `
precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uFrom; uniform vec2 uPx; uniform float uFirst;
vec3 t(vec2 d) { vec3 c = clamp(texture(uFrom, vAt + d * uPx).rgb, 0., 24.); return uFirst > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .12) : c; }
void main() { vec3 c = t(vec2(0.)) * 4. + (t(vec2(-1., -1.)) + t(vec2(1., -1.)) + t(vec2(-1., 1.)) + t(vec2(1., 1.))) * 2. + t(vec2(-2., 0.)) + t(vec2(2., 0.)) + t(vec2(0., -2.)) + t(vec2(0., 2.)); o = vec4(c / 16., 1.); }`
const UP = `
precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uFrom; uniform vec2 uPx; uniform float uWeight;
void main() { vec3 c = texture(uFrom, vAt).rgb * 4.; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) if (i != 0 || j != 0) c += texture(uFrom, vAt + vec2(float(i), float(j)) * uPx).rgb * (i == 0 || j == 0 ? 2. : 1.); o = vec4(c / 16. * uWeight, 1.); }`
const LAST = `
precision highp float; precision highp sampler2D; in vec2 vAt; out vec4 o; uniform sampler2D uWhole, uHalo; uniform float uGlow, uTime, uShut; uniform vec2 uSize; uniform vec4 uStar; uniform vec3 uStarInk;
float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
void main() {
  vec3 c = texture(uWhole, vAt).rgb + texture(uHalo, vAt).rgb * uGlow; vec2 d = (vAt - uStar.xy) * uSize / uSize.y; float r = length(d);
  if (uStar.z > .001) { float ray = exp(-abs(d.y) * 620. / uStar.w) * exp(-abs(d.x) * 11. / uStar.w) + .5 * exp(-abs(d.x) * 620. / uStar.w) * exp(-abs(d.y) * 24. / uStar.w); c += uStar.z * (uStarInk * (ray * .9 + .55 * exp(-r * 26. / uStar.w)) + vec3(1.2) * exp(-r * r * 26000. / (uStar.w * uStar.w))); }
  vec2 q = vAt - .5; c *= 1. - .42 * dot(q, q); float l = max(c.r, max(c.g, c.b)); c = c * (1. + l * .10) / (1. + l * .62); c = mix(c, vec3(dot(c, vec3(.3, .55, .15))), smoothstep(.9, 2.6, l) * .45);
  c = clamp(c * 1.12, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c * uShut + (hash(vAt * uSize + fract(uTime) * 61.) - .5) / 255., 1.);
}`

export type Glance = { a: Eye; b: Eye; k: number; /** 0…1 along the scale, for the shape of the line. */ along: number; camera: T.PerspectiveCamera; time: number; /** Fine pattern on the cut, 0…1. */ fine: number; /** How much of the long and the short wave is shown. */ show: readonly [number, number]; star: number; lamps: number; bloom: number; shut: number }
export class Paint {
  readonly shared: U; private sets = new Map<Eye, Set3>(); private waves = new Map<RadioEye, [Waves, Waves]>(); private used: RadioEye[] = []; private lamp: Lamp = { kind: 'point', x: 4.1, z: 0.89 }
  private rtA: T.WebGLRenderTarget; private rtB: T.WebGLRenderTarget; private sum: T.WebGLRenderTarget | null = null; private back: T.WebGLRenderTarget | null = null; private whole: T.WebGLRenderTarget; private steps: T.WebGLRenderTarget[]; private flat = new T.Scene(); private mesh: T.Mesh; private pens: Record<'mix' | 'down' | 'up' | 'last' | 'develop', T.RawShaderMaterial>
  private places: Record<Group, T.Matrix4>; private shown: Record<Group, boolean>; private meshes: { mesh: T.Mesh; group: Group }[] = []; private xray: { scene: T.Scene; material: T.RawShaderMaterial } | null = null; private things: Things; private dark = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  /** Steps of the solver in each frame, adjusted to the machine. */
  pace = 10
  constructor(private gl: T.WebGLRenderer, readonly model: Model, readonly small: boolean, things: Things) {
    this.things = things; this.dark.needsUpdate = true
    const warm = facts.warm.map(w => new T.Vector4(w[0], w[1], w[2], Math.floor(w[4]) + Math.min(0.99, w[3] / 2))); while (warm.length < 8) warm.push(new T.Vector4())
    this.shared = { uLow: u(model.low), uStep: u(model.step), uMids: u(model.mids), uLight: u(model.light), uExtra: u(model.extra), uEye: u(new T.Vector3()), uTime: u(0), uTurn: u(0), uPower: u(1), uBackTo: u(new T.Matrix4()), uTower: u(new T.Vector4(-0.2, 0.024, 0.15, 0)), uMast: u(new T.Vector4(0.26, -0.03, 0.17, -0.33)), uShow: u(new T.Vector2(1, 1)), uLamp: u(new T.Vector3(4.1, 3.24, 0.89)), uWarm: u(warm), uFlower: u(facts.flowers.map(f => new T.Vector4(f[0], f[1], f[2], 0))), uFaceAt: u(three(facts.face[0])), uFaceFrom: u(three(facts.face[1])) }
    const type = T.HalfFloatType, rt = (samples: number, depth: boolean) => new T.WebGLRenderTarget(4, 4, { type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: depth, samples, generateMipmaps: false })
    this.rtA = rt(4, true); this.rtB = rt(small ? 2 : 4, true); this.whole = rt(0, false); this.steps = Array.from({ length: 6 }, () => rt(0, false))
    const pen = (fragmentShader: string, uniforms: U, extra: Partial<T.ShaderMaterialParameters> = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: LAND_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra })
    this.pens = { mix: pen(FINISH, { uA: u(null), uB: u(null), uMix: u(0), uTime: this.shared.uTime, uShape: u(0), uDown: u(0), uSize: u(new T.Vector2()) }), down: pen(DOWN, { uFrom: u(null), uPx: u(new T.Vector2()), uFirst: u(0) }), up: pen(UP, { uFrom: u(null), uPx: u(new T.Vector2()), uWeight: u(1) }, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor }), last: pen(LAST, { uWhole: u(null), uHalo: u(null), uGlow: u(0.1), uTime: this.shared.uTime, uShut: u(1), uSize: u(new T.Vector2()), uStar: u(new T.Vector4()), uStarInk: u(new T.Vector3(1, 0.7, 0.45)) }), develop: pen(DEVELOP, { uSum: u(null), uBack: u(null), uTime: this.shared.uTime }) }
    this.mesh = screen(this.pens.mix as unknown as T.ShaderMaterial); this.flat.add(this.mesh)
    const all: Group[] = ['house', 'cut', 'router', 'mirror', 'tank', 'door', 'plate', 'lid', 'phone']; this.places = Object.fromEntries(all.map(g => [g, new T.Matrix4()])) as Record<Group, T.Matrix4>; this.shown = Object.fromEntries(all.map(g => [g, g !== 'mirror'])) as Record<Group, boolean>
    this.furnish(things)
  }
  // ---------- the light in the rooms
  field(eye: RadioEye): [Waves, Waves] {
    const had = this.waves.get(eye); if (had) return had
    const r = RADIO[eye], coarse = this.small ? 1.34 : 1, at = (i: 0 | 1) => new Waves(this.gl, { hz: r.hz[i], box: r.box, dx: r.dx[i] * (eye === 'radio' ? 1 : i ? coarse : 1), shapes: HOUSE, lamp: this.lampOf(eye) }), pair: [Waves, Waves] = [at(0), at(1)]
    for (const w of pair) w.furnish(movable(this.things)); this.waves.set(eye, pair); return pair
  }
  private lampOf(eye: RadioEye): Lamp { return eye === 'radio' ? { kind: 'far', angle: -0.10 } : eye === 'cell' ? { kind: 'far', angle: Math.PI + 0.24 } : this.lamp }
  furnish(t: Things) {
    this.things = t; const [x, z] = t.router, spot = facts.spots.router, set = (g: Group, dx: number, dy: number, dz: number) => this.places[g].makeTranslation(dx, dz, -dy)
    this.lamp = { kind: 'point', x, z }; const back = t.boxed ? 0.15 : 0; set('router', x - spot[0], back, z - spot[2] - 0.15); if (t.boxed) this.places.router.multiply(new T.Matrix4().makeTranslation(spot[0], spot[2], -spot[1])).multiply(new T.Matrix4().makeScale(0.8, 0.8, 0.8)).multiply(new T.Matrix4().makeTranslation(-spot[0], -spot[2], spot[1]))
    ;(this.shared.uLamp.value as T.Vector3).set(x, spot[1] + back, z); set('mirror', (t.mirror ?? 8) - facts.spots.mirror[0], 0, 0); set('tank', t.tank - facts.spots.tank[0], 0, 0); set('door', 0, t.door ? 0 : 0.86, 0)
    this.shown.mirror = t.mirror !== null; this.shown.lid = t.boxed; for (const m of this.meshes) m.mesh.visible = this.shown[m.group]
    const solid = movable(t); for (const [eye, pair] of this.waves) for (const w of pair) { w.furnish(solid); if (eye === 'wifi') w.place(this.lamp) }
  }
  /** Moves one thing by hand: the phone, the turning plate. */
  put(g: Group, m: T.Matrix4) { this.places[g].copy(m) }
  // ---------- one eye
  private set(eye: Eye): Set3 {
    const had = this.sets.get(eye); if (had) return had
    const code = EYES.indexOf(eye), looks = MATTER.map((_, i) => new T.Vector4(...look(eye, i))), spots = eye === 'heat' ? facts.feet.map((f, i) => new T.Vector4(f[0], f[1], f[2], Math.PI + (i > 1 ? 1.4 - i * 0.2 : 0.4 + i * 0.4))) : [three(facts.spots.camera), three(facts.spots.uvlamp), three(facts.spots.remote), three(facts.spots.tablet)].map(p => new T.Vector4(p.x, p.y, p.z, 1))
    const r = isRadio(eye) ? RADIO[eye] : null, uniforms: U = { ...this.shared, uLook: u(looks), uSpots: u(spots), uSoft0: u(this.dark), uSoft1: u(this.dark), uWave0: u(this.dark), uWave1: u(this.dark), uBox: u(r ? new T.Vector4(r.box[0], r.box[2], 1 / (r.box[1] - r.box[0]), 1 / (r.box[3] - r.box[2])) : new T.Vector4(0, 0, 1, 1)), uInk0: u(r ? three(r.ink[0]) : new T.Vector3()), uInk1: u(r ? three(r.ink[1]) : new T.Vector3()), uTone: u(r ? new T.Vector4(r.floor, r.span, r.bend, r.gain) : new T.Vector4(0, 1, 1, 0)), uFar: u(eye === 'wifi' ? 0 : 1), uFine: u(0) }
    const make = (vertexShader: string, fragmentShader: string, more: Partial<T.ShaderMaterialParameters> = {}, own: U = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader, fragmentShader, defines: { EYE: code }, uniforms: { ...uniforms, ...own }, toneMapped: false, ...more })
    const over = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor } as const, plus = { ...over, blendDst: T.OneFactor } as const
    const land = new Land(code, uniforms), solid = new T.Scene(), clear = new T.Scene(), air = new T.Scene(), materials: T.Material[] = [], sheets: T.Mesh[] = []; for (const s of [solid, clear, air]) s.matrixWorldAutoUpdate = false
    if (eye !== 'xray') {
      const hard = make(SURFACE_VERTEX, SURFACE + SOLID), ghost = make(SURFACE_VERTEX, SURFACE + CLEAR, over); materials.push(hard, ghost)
      const rank = (m: number) => { const i = ORDER.indexOf(MATTER[m]); return i < 0 ? 9 : i }
      for (const p of [...this.model.pieces].sort((a, b) => rank(a.matter) - rank(b.matter))) { const k = look(eye, p.matter); if (k[0] > 1) continue; const mesh = new T.Mesh(p.geometry, k[0] === 0 ? hard : ghost); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrixWorld = this.places[p.group]; mesh.visible = this.shown[p.group]; mesh.renderOrder = rank(p.matter); (k[0] === 0 ? solid : clear).add(mesh); this.meshes.push({ mesh, group: p.group }) }
    }
    if (r) {
      const plane = new T.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), n = eye === 'wifi' ? 6 : 4
      for (let i = 0; i <= n; i++) { const m = make(AIR_VERTEX, AIR, plus, { uFine: u(i === n ? 1 : 0), uDepth: u(i === n ? 0.012 : 3.3 - (i / n) * 3), uGlow: u(1) }); m.side = T.DoubleSide; materials.push(m); const mesh = new T.Mesh(plane, m); mesh.frustumCulled = false; mesh.renderOrder = 20 + i; air.add(mesh); sheets.push(mesh) }
    }
    const made: Set3 = { eye, land, solid, clear, air, materials, uniforms, sheets }; this.sets.set(eye, made); return made
  }
  /** Prepares an eye while nothing else is happening. */
  warm(eye: Eye) { const s = this.set(eye); if (isRadio(eye)) this.field(eye); this.gl.compile(s.solid, camera0) }
  has(eye: Eye) { return this.sets.has(eye) }
  private eye(eye: Eye, to: T.WebGLRenderTarget, g: Glance) {
    const { gl } = this, s = this.set(eye)
    if (isRadio(eye)) { const [lo, hi] = this.field(eye), un = s.uniforms; un.uSoft0.value = lo.soft.texture; un.uSoft1.value = hi.soft.texture; un.uWave0.value = lo.phase.texture; un.uWave1.value = hi.phase.texture; s.sheets.forEach((m, i) => { const last = i === s.sheets.length - 1, mu = (m.material as T.RawShaderMaterial).uniforms; for (const k of ['uSoft0', 'uSoft1', 'uWave0', 'uWave1']) mu[k].value = un[k].value; mu.uGlow.value = last ? g.fine * (eye === 'radio' ? 0.34 : 0.55) : (eye === 'radio' ? 0.05 : 0.075) }); for (const m of s.materials) { const mu = (m as T.RawShaderMaterial).uniforms; for (const k of ['uSoft0', 'uSoft1', 'uWave0', 'uWave1']) mu[k].value = un[k].value } }
    if (eye === 'xray') { this.shadows(to, g, s); return }
    gl.setRenderTarget(to); gl.clear(true, true, false); gl.render(s.land.scene, camera0); gl.render(s.solid, g.camera); gl.render(s.clear, g.camera); if (isRadio(eye)) gl.render(s.air, g.camera)
  }
  private shadows(to: T.WebGLRenderTarget, g: Glance, s: Set3) {
    const { gl } = this, type = T.HalfFloatType, options = { type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false } as const
    if (!this.xray) { const material = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: XRAY_VERTEX, fragmentShader: XRAY, uniforms: { ...this.shared, uDense: u(MATTER.map(m => DENSE[m])) }, side: T.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, toneMapped: false, forceSinglePass: true }), scene = new T.Scene(); scene.matrixWorldAutoUpdate = false; for (const p of this.model.pieces) { if (DENSE[MATTER[p.matter]] <= 0) continue; const mesh = new T.Mesh(p.geometry, material); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrixWorld = this.places[p.group]; mesh.visible = this.shown[p.group]; scene.add(mesh); this.meshes.push({ mesh, group: p.group }) } this.xray = { scene, material }; this.sum = new T.WebGLRenderTarget(4, 4, { ...options, samples: 4 }); this.back = new T.WebGLRenderTarget(4, 4, options) }
    this.sum!.setSize(to.width, to.height); this.back!.setSize(to.width, to.height); gl.setRenderTarget(this.back); gl.render(s.land.scene, camera0); gl.setRenderTarget(this.sum); gl.clear(true, false, false); gl.render(this.xray.scene, g.camera); const p = this.pens.develop; p.uniforms.uSum.value = this.sum!.texture; p.uniforms.uBack.value = this.back!.texture; this.pass(p, to)
  }
  private pass(m: T.RawShaderMaterial, to: T.WebGLRenderTarget | null) { this.mesh.material = m; this.gl.setRenderTarget(to); this.gl.render(this.flat, camera0) }
  frame(size: Size, g: Glance, running: boolean) {
    const { gl, shared: s, pens } = this, w = Math.max(2, Math.round(size.width * size.dpr)), h = Math.max(2, Math.round(size.height * size.dpr)), kept = gl.autoClear; gl.autoClear = false; gl.setClearColor(0, 0)
    if (this.whole.width !== w || this.whole.height !== h) { this.whole.setSize(w, h); this.rtA.setSize(w, h); this.steps.forEach((t, i) => t.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))) }
    const c = g.camera; c.updateMatrixWorld(); s.uBackTo.value.copy(c.matrixWorld).multiply(c.projectionMatrixInverse); s.uEye.value.set(c.position.x, -c.position.z, c.position.y); s.uTime.value = g.time; s.uTurn.value = g.time * 3.1 % (Math.PI * 2000); s.uPower.value = g.lamps; s.uShow.value.set(...g.show)
    const two = g.k > 0.0005 && g.k < 0.9995, main = g.k >= 0.9995 ? g.b : g.a, active = [...new Set(two ? [g.a, g.b] : [main])]
    for (const e of active) if (isRadio(e)) { const pair = this.field(e); this.used = [...this.used.filter(x => x !== e), e]; const goal = e === 'wifi' ? 5 : 3; pair.forEach((q, i) => { if (q.steps === 0 || running && q.settled < goal) { const slow = pair[1].o.dx / q.o.dx, n = q.steps === 0 && !running ? 8 : Math.max(1, Math.round(this.pace * (i ? 1 : slow) * (e === 'radio' ? 0.35 : 1) * (two ? 0.6 : 1))); q.run(gl, n) } }) }
    if (this.used.length > 2) { const old = this.used.shift()!; this.waves.get(old)?.forEach(q => q.dispose()); this.waves.delete(old) }
    this.eye(two ? g.a : main, this.rtA, g); if (two) { this.rtB.setSize(w, h); this.eye(g.b, this.rtB, g) }
    pens.mix.uniforms.uA.value = this.rtA.texture; pens.mix.uniforms.uB.value = two ? this.rtB.texture : this.rtA.texture; pens.mix.uniforms.uMix.value = two ? g.k : 0; pens.mix.uniforms.uShape.value = g.along; pens.mix.uniforms.uSize.value.set(w, h); this.pass(pens.mix, this.whole)
    let from = this.whole; this.steps.forEach((t, i) => { pens.down.uniforms.uFrom.value = from.texture; pens.down.uniforms.uPx.value.set(1 / from.width, 1 / from.height); pens.down.uniforms.uFirst.value = i ? 0 : 1; this.pass(pens.down, t); from = t })
    for (let i = this.steps.length - 1; i > 0; i--) { pens.up.uniforms.uFrom.value = this.steps[i].texture; pens.up.uniforms.uPx.value.set(1 / this.steps[i].width, 1 / this.steps[i].height); pens.up.uniforms.uWeight.value = 0.86; this.pass(pens.up, this.steps[i - 1]) }
    const at = new T.Vector3(s.uLamp.value.x, s.uLamp.value.z, -s.uLamp.value.y).project(c), last = pens.last.uniforms; last.uWhole.value = this.whole.texture; last.uHalo.value = this.steps[0].texture; last.uGlow.value = g.bloom; last.uSize.value.set(w, h); last.uStar.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5, g.star * (two ? (g.a === 'wifi' ? 1 - g.k : g.b === 'wifi' ? g.k : 0) : main === 'wifi' ? 1 : 0), 1); last.uShut.value = g.shut
    const ink = RADIO.wifi.ink; last.uStarInk.value.set(...[0, 1, 2].map(i => 0.25 + ink[0][i] * g.show[0] * 0.7 + ink[1][i] * g.show[1] * 0.7) as [number, number, number]); this.pass(pens.last, null); gl.autoClear = kept
  }
  dispose() {
    for (const s of this.sets.values()) { s.land.dispose(); s.materials.forEach(m => m.dispose()); s.sheets.forEach(m => m.geometry.dispose()) } for (const pair of this.waves.values()) pair.forEach(w => w.dispose())
    this.xray?.material.dispose(); for (const t of [this.rtA, this.rtB, this.whole, this.sum, this.back, ...this.steps]) t?.dispose(); Object.values(this.pens).forEach(p => p.dispose()); this.dark.dispose(); this.mesh.geometry.dispose()
  }
}
