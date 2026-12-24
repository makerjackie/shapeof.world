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
    this.material = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'in vec3 position; out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `precision highp float; precision highp sampler2D; precision highp sampler3D; in vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, ...extra })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  get u() { return this.material.uniforms }
  /** Lets the driver build the shader before it is needed. */
  warm(gl: T.WebGLRenderer) { return gl.compileAsync(this.scene, this.camera) }
  draw(gl: T.WebGLRenderer, target?: T.WebGLRenderTarget | null, layer?: number) { if (target !== undefined) gl.setRenderTarget(target, layer); gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
/** Colour already multiplied by its cover. */
export const over = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, depthWrite: false } as const
export const adding = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthWrite: false } as const
export const lightTarget = (w: number, h: number, extra: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, ...extra })

const LEVELS = 5
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  /** 0 is nothing yet. */
  fade = 0
  /** Dark smoke over everything, 0 to 1, for moving from one view into another. */
  veil = 0
  glow = 0.05
  /** Brightness, contrast and strength of colour, for each view its own. */
  grade: [number, number, number] = [1, 1, 1]
  private glows = Array.from({ length: LEVELS }, () => lightTarget(2, 2))
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; out vec4 o;
vec3 at(vec2 k) { return min(max(texture(uFrom, vUv + k * uStep).rgb, 0.), vec3(24.)); }
void main() { o = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; out vec4 o;
vec3 at(vec2 k) { return texture(uFrom, vUv + k * uStep).rgb; }
void main() { o = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } }, adding)
  private finish: Fill

  private nothing = new T.Scene()
  private eye = new T.Camera()

  constructor(canvas: HTMLCanvasElement, private samples: number) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.light = lightTarget(2, 2, { depthBuffer: true, samples })
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uSeed, uFade, uVeil, uGlowing; uniform vec2 uShape; uniform vec3 uGrade; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = max(texture(uLight, vUv).rgb, 0.), g = max(texture(uGlow, vUv).rgb, 0.) / ${LEVELS}.;
  c = mix(c, g, uGlowing) * uGrade.x; c = max(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, uGrade.z), 0.); c = .42 * pow(c / .42, vec3(uGrade.y)); c = mix(c, vec3(.022, .019, .026), uVeil);
  // Soft shoulder: colours run into white slowly, as on film.
  float top = max(c.r, max(c.g, max(c.b, 1e-4))), shown = top < .55 ? top : .55 + .45 * (1. - exp(-(top - .55) / .45 * .86));
  c = mix(c / top * shown, min(c, vec3(1.)) , .0); c = mix(c, vec3(shown), smoothstep(1.6, 11., top) * .7);
  c *= 1. - .16 * smoothstep(.35, 1., length((vUv - .5) * uShape));
  c = mix(max(c, 0.) * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  o = vec4(mix(vec3(.035, .045, .085), c, uFade) + (hash(gl_FragCoord.xy + uSeed) - .5) / 160., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.glows[0].texture }, uFade: { value: 1 }, uVeil: { value: 0 }, uGlowing: { value: 0 }, uSeed: { value: 0 }, uShape: { value: new T.Vector2(1, 1) }, uGrade: { value: new T.Vector3(1, 1, 1) } })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height, long = Math.max(w, h)
    this.light.setSize(w, h); this.glows.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    this.finish.u.uShape.value.set((w / long) * 1.4, (h / long) * 1.4)
  }
  /** Smooth edges are worked out once, at the end. Until `show`, everything is drawn without choosing a target again. */
  begin() { this.gl.setRenderTarget(this.light); this.gl.clear(); this.light.samples = 0 }
  /** Everything drawn into `light` goes to the page. */
  show() {
    const { gl, down, up } = this
    if (this.samples) { this.light.samples = this.samples; gl.setRenderTarget(this.light); gl.render(this.nothing, this.eye) }
    let from = this.light
    for (const g of this.glows) { down.u.uFrom.value = from.texture; down.u.uStep.value.set(1 / from.width, 1 / from.height); down.draw(gl, g); from = g }
    for (let i = LEVELS - 1; i > 0; i--) { up.u.uFrom.value = this.glows[i].texture; up.u.uStep.value.set(1 / this.glows[i].width, 1 / this.glows[i].height); up.draw(gl, this.glows[i - 1]) }
    const u = this.finish.u; u.uFade.value = this.fade * this.fade * (3 - 2 * this.fade); u.uVeil.value = this.veil; u.uGrade.value.set(...this.grade); u.uGlowing.value = this.glow; u.uSeed.value = (u.uSeed.value + 1.37) % 97
    this.finish.draw(gl, null)
  }
  dispose() { this.light.dispose(); this.glows.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}
