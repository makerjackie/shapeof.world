/** Collects light in a high-range picture, adds a little glow around bright things and turns it into screen colours. */
import * as T from 'three'

/** A shader that fills its target. */
export class Fill {
  readonly material: T.RawShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>, extra: Partial<T.ShaderMaterialParameters> = {}) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'in vec3 position; out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, ...extra })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  get u() { return this.material.uniforms }
  draw(gl: T.WebGLRenderer, target?: T.WebGLRenderTarget | null) { if (target !== undefined) gl.setRenderTarget(target); gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
/** One mesh that is drawn by itself, whenever asked. */
export class Single {
  private scene = new T.Scene()
  private camera = new T.Camera()
  constructor(readonly thing: T.Mesh | T.Points) { thing.frustumCulled = false; this.scene.add(thing) }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  dispose() { this.thing.geometry.dispose(); (this.thing.material as T.Material).dispose() }
}
/** Colour already multiplied by its cover. */
export const over = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false } as const
export const adding = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthTest: false, depthWrite: false } as const

const target = () => new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false })
const LEVELS = 5
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light = target()
  /** 0 is night, 1 is the picture. */
  fade = 0
  glow = 0.05
  /** Half sizes of the ten-times frames, in pixels, and how bright each is. */
  readonly frames = Array.from({ length: 4 }, () => new T.Vector2())
  flash = 0
  private glows = Array.from({ length: LEVELS }, target)
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep;
vec3 at(vec2 k) { return min(max(texture(uFrom, vUv + k * uStep).rgb, 0.), vec3(24.)); }
void main() { o = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep;
vec3 at(vec2 k) { return texture(uFrom, vUv + k * uStep).rgb; }
void main() { o = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } }, adding)
  private finish: Fill

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uSeed, uFade, uGlowing, uFlash; uniform vec2 uSize; uniform vec2 uFrames[4];
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = max(texture(uLight, vUv).rgb, 0.), g = max(texture(uGlow, vUv).rgb, 0.) / ${LEVELS}.;
  c += g * uGlowing;
  float top = max(c.r, max(c.g, max(c.b, 1e-4))), shown = top < .82 ? top : .82 + .18 * (1. - exp(-(top - .82) / .18));
  c = mix(c / top * shown, vec3(shown), smoothstep(1.3, 9., top) * .75);
  vec2 q = (vUv - .5) * uSize; float side = min(uSize.x, uSize.y);
  c *= 1. - .20 * smoothstep(.42, 1.05, length((vUv - .5) * uSize / max(uSize.x, uSize.y) * 1.25));
  c = mix(max(c, 0.) * 12.92, 1.055 * pow(clamp(c, 1e-5, 1.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  // Frames ten times apart, one inside the other. They pass by like doorways.
  float far = max(abs(q.x), abs(q.y));
  for (int i = 0; i < 4; i++) { float d = abs(far - uFrames[i].x), line = clamp(1.15 - d, 0., 1.); vec2 e = abs(q) / max(uFrames[i].x, 1.); float corner = smoothstep(.80, 1., min(e.x, e.y)); c = mix(c, vec3(1.), line * uFrames[i].y * (.34 + .66 * corner)); }
  c += vec3(1., .93, .82) * uFlash * .10 * smoothstep(.40, .5, far / side) * exp(-abs(far / side - .5) * 9.);
  o = vec4(mix(vec3(.012, .016, .03), c, uFade) + (hash(gl_FragCoord.xy + uSeed) - .5) / 190., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.glows[0].texture }, uFade: { value: 1 }, uGlowing: { value: 0 }, uSeed: { value: 0 }, uFlash: { value: 0 }, uSize: { value: new T.Vector2(1, 1) }, uFrames: { value: this.frames } })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.glows.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.finish.u.uSize.value.set(w, h)
  }
  begin() { this.gl.setRenderTarget(this.light); this.gl.setClearColor(0x000000, 1); this.gl.clear() }
  show() {
    const { gl, down, up } = this; let from = this.light
    for (const g of this.glows) { down.u.uFrom.value = from.texture; down.u.uStep.value.set(1 / from.width, 1 / from.height); down.draw(gl, g); from = g }
    for (let i = LEVELS - 1; i > 0; i--) { up.u.uFrom.value = this.glows[i].texture; up.u.uStep.value.set(1 / this.glows[i].width, 1 / this.glows[i].height); up.draw(gl, this.glows[i - 1]) }
    const u = this.finish.u; u.uFade.value = this.fade * this.fade * (3 - 2 * this.fade); u.uGlowing.value = this.glow; u.uFlash.value = this.flash; u.uSeed.value = (u.uSeed.value + 1.37) % 97
    this.finish.draw(gl, null)
  }
  dispose() { this.light.dispose(); this.glows.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}
