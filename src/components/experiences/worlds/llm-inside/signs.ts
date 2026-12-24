/** The words themselves: tall paper letters that stand in the water, always turned to the eye. */
import * as T from 'three'
import { skyGlsl, type Light } from './light'

const LAYERS = 9, TALL = 144
const quad = (() => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('aLayer', new T.InstancedBufferAttribute(Float32Array.from({ length: LAYERS }, (_, i) => i / (LAYERS - 1)), 1)); g.instanceCount = LAYERS; return g })
const vertexShader = /* glsl */`
attribute float aLayer; uniform vec3 uAt, uEye; uniform vec2 uSize; uniform float uGrow, uUpside, uDepth; varying vec2 vAt; varying float vLayer, vUp; varying vec3 vWorld;
void main() {
  vec3 look = uEye - uAt; float yaw = atan(look.x, look.z); vec3 right = vec3(cos(yaw), 0., -sin(yaw)), back = -vec3(sin(yaw), 0., cos(yaw));
  float lean = .10 + .35 * clamp(look.y / length(look), 0., 1.); vec3 up = normalize(vec3(0., 1., 0.) + back * lean);
  vec3 p = right * position.x * uSize.x + up * position.y * uSize.y * uGrow + (back * .8 + right * .35 * sign(uAt.x - uEye.x) - up * .12) * aLayer * uDepth; vUp = position.y;
  p.y = uAt.y + p.y; if (uUpside > .5) p.y = -p.y; vWorld = vec3(uAt.x + p.x, p.y, uAt.z + p.z);
  vAt = vec2(position.x + .5, position.y); vLayer = aLayer; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`
const fragmentShader = /* glsl */`
uniform sampler2D uWord, uRipple; uniform vec3 uPaper, uPaperSide, uLampAt, uTint; uniform vec2 uStep, uView; uniform float uUpside, uLamp, uLit, uSolid; uniform sampler2D uField; varying vec2 vAt; varying float vLayer, vUp; varying vec3 vWorld;
${skyGlsl}
void main() {
  vec2 at = vAt; if (uUpside > .5) at.x += (texture2D(uRipple, vWorld.xz * .35 + uTime * .02).r - .5) * .05 * (1. + 2. * vUp);
  vec4 s = texture2D(uWord, at); if (s.r < .1) discard;
  vec2 slope = vec2(texture2D(uWord, at - vec2(uStep.x, 0.)).g - texture2D(uWord, at + vec2(uStep.x, 0.)).g, texture2D(uWord, at - vec2(0., uStep.y)).g - texture2D(uWord, at + vec2(0., uStep.y)).g);
  float front = step(vLayer, .01); vec3 view = normalize(vWorld - uEye); float into = max(dot(view, uSun), 0.);
  vec3 face = uPaper * (.80 + .20 * vUp) * (1. + clamp(slope.y * .9 - slope.x * sign(uSun.x + .001) * .4, -.35, .35)), side = uPaperSide * (1. + 1.5 * into);
  vec3 c = mix(side, face, front) * uTint; vec3 away = vWorld - uLampAt; c += vec3(1., .62, .30) * uLamp * .9 / (1. + .55 * dot(away, away)) * mix(.3, 1., front);
  c += vec3(1., .66, .34) * uLit * mix(.35, 1., front) * (1. - .35 * vUp);
  float alpha = clamp((s.r - .1) * 1.35, 0., 1.) * uSolid;
  if (uUpside > .5) { float d = texture2D(uField, gl_FragCoord.xy / uView).r; c = c * .5 + air(vec3(view.x, .12, view.z)) * .12; alpha *= (1. - vUp * .75) * .62 * smoothstep(.03, -.12, d) * front; }
  gl_FragColor = vec4(far(c, vWorld), alpha);
}`

/** Words are drawn once and kept while they are in use. */
export class Printer {
  private kept = new Map<string, { texture: T.Texture; ratio: number; step: T.Vector2; used: number }>()
  constructor(private font: string) {}
  get(word: string) {
    const had = this.kept.get(word); if (had) { had.used = performance.now(); return had }
    const c = document.createElement('canvas'), p = c.getContext('2d', { willReadFrequently: true })!, font = `800 ${TALL * .74}px ${this.font}`; p.font = font; const wide = Math.ceil(p.measureText(word).width) + 36, off = 4000
    c.width = wide; c.height = TALL; const draw = (soft: boolean) => { p.font = font; p.fillStyle = '#fff'; p.textAlign = 'center'; p.textBaseline = 'alphabetic'; p.shadowColor = '#fff'; p.shadowBlur = soft ? 9 : 0; p.shadowOffsetX = soft ? off : 0; p.clearRect(0, 0, wide, TALL); p.fillText(word, wide / 2 - (soft ? off : 0), TALL * .80); return p.getImageData(0, 0, wide, TALL).data }
    const a = draw(false), b = draw(true), data = new Uint8Array(wide * TALL * 4); for (let y = 0; y < TALL; y++) for (let x = 0; x < wide; x++) { const from = ((TALL - 1 - y) * wide + x) * 4 + 3, to = (y * wide + x) * 4; data[to] = a[from]; data[to + 1] = b[from]; data[to + 3] = 255 }
    const texture = new T.DataTexture(data, wide, TALL, T.RGBAFormat); texture.magFilter = T.LinearFilter; texture.minFilter = T.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.anisotropy = 4; texture.needsUpdate = true
    const made = { texture, ratio: wide / TALL, step: new T.Vector2(2.5 / wide, 2.5 / TALL), used: performance.now() }; this.kept.set(word, made)
    if (this.kept.size > 260) { const old = [...this.kept].sort((x, y) => x[1].used - y[1].used).slice(0, 60); for (const [k, v] of old) { v.texture.dispose(); this.kept.delete(k) } }
    return made
  }
  dispose() { for (const v of this.kept.values()) v.texture.dispose(); this.kept.clear() }
}
export type Sign = { word: string; x: number; y: number; z: number; /** Height of the letters. */ tall: number; grow: number; tint: readonly [number, number, number]; /** Lamplight falling on it, 0 to 1. */ lit: number; solid: number }

/** A pool of standing words; hand over the list for this moment. */
export class Signs {
  readonly up = new T.Group()
  readonly down = new T.Group()
  private pool: { up: T.Mesh; down: T.Mesh; u: Record<string, T.IUniform> }[] = []
  private geometry = quad()
  private flat = (() => { const g = quad(); g.instanceCount = 1; return g })()
  constructor(private light: Light, private field: T.Texture, private printer: Printer, readonly view: T.Vector2) {}
  private make() {
    const own = { uWord: { value: null }, uStep: { value: null }, uAt: { value: new T.Vector3() }, uSize: { value: new T.Vector2() }, uGrow: { value: 1 }, uDepth: { value: .3 }, uTint: { value: new T.Vector3(1, 1, 1) }, uLit: { value: 0 }, uSolid: { value: 1 } }, all = { ...this.light.uniforms, ...own, uField: { value: this.field }, uView: { value: this.view } }
    const up = new T.Mesh(this.geometry, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...all, uUpside: { value: 0 } }, side: T.DoubleSide, alphaToCoverage: true })), down = new T.Mesh(this.flat, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...all, uUpside: { value: 1 } }, side: T.DoubleSide, transparent: true, depthTest: false, depthWrite: false }))
    up.frustumCulled = down.frustumCulled = false; this.up.add(up); this.down.add(down); const made = { up, down, u: own as Record<string, T.IUniform> }; this.pool.push(made); return made
  }
  show(signs: readonly Sign[]) {
    signs.forEach((s, i) => { const p = this.pool[i] ?? this.make(), print = this.printer.get(s.word), u = p.u; p.up.visible = p.down.visible = true; u.uWord.value = print.texture; u.uStep.value = print.step; u.uAt.value.set(s.x, s.y - s.tall * .16, s.z); u.uSize.value.set(s.tall * print.ratio, s.tall); u.uGrow.value = s.grow; u.uDepth.value = s.tall * .20; u.uTint.value.set(...s.tint); u.uLit.value = s.lit; u.uSolid.value = s.solid; p.down.visible = s.y < 1.4 })
    for (let i = signs.length; i < this.pool.length; i++) this.pool[i].up.visible = this.pool[i].down.visible = false
  }
  /** Width of a word standing `tall` high. */
  wide(word: string, tall: number) { return this.printer.get(word).ratio * tall }
  dispose() { this.geometry.dispose(); this.flat.dispose(); for (const p of this.pool) { (p.up.material as T.Material).dispose(); (p.down.material as T.Material).dispose() } }
}
