/** Collects light in a high-range picture, adds the glow around bright things and brings it to the screen. */
import * as T from 'three'

const vertex = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
/** One triangle over the whole picture. */
export class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>, extra: Partial<T.ShaderMaterialParameters> = {}) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
export const adding = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor } as const
export const lightTarget = (w: number, h: number, extra: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, ...extra })

const LEVELS = 6
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  /** 0 is black; used to pass from one view to the next. */
  fade = 1
  glow = 1
  private levels = Array.from({ length: LEVELS }, () => lightTarget(2, 2))
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uCut; varying vec2 vUv;
vec3 at(vec2 o) { vec3 c = min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(16.)); return uCut > 0. ? c * smoothstep(uCut, uCut * 2.6, max(c.r, max(c.g, c.b))) : c; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uCut: { value: 0 } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4((at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625) * 1.1, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } }, adding)
  private finish: Fill

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.light = lightTarget(2, 2, { depthBuffer: true, samples: 4 })
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uGlowing, uFade, uSeed; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = max(texture2D(uLight, vUv).rgb, 0.) + max(texture2D(uGlow, vUv).rgb, 0.) * .055 * uGlowing;
  vec2 q = vUv - .5; c *= 1. - .34 * smoothstep(.18, .75, dot(q, q) * 1.5);
  float top = max(c.r, max(c.g, c.b)); c = mix(c, vec3(top), smoothstep(1.3, 9., top) * .55);
  c = mix(c, .62 + .38 * (1. - exp(-(c - .62) / .38)), step(.62, c)) * uFade;
  c = mix(max(c, 0.) * 12.92, 1.055 * pow(clamp(c, 1e-5, 1.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 160., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.levels[0].texture }, uGlowing: { value: 1 }, uFade: { value: 1 }, uSeed: { value: 0 } })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false); const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.levels.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }
  show() {
    const { gl } = this, down = this.down.material.uniforms, up = this.up.material.uniforms; let from = this.light
    this.levels.forEach((g, i) => { down.uFrom.value = from.texture; down.uStep.value.set(1 / from.width, 1 / from.height); down.uCut.value = i ? 0 : .8; gl.setRenderTarget(g); this.down.draw(gl); from = g })
    for (let i = LEVELS - 1; i > 0; i--) { const l = this.levels[i]; up.uFrom.value = l.texture; up.uStep.value.set(1 / l.width, 1 / l.height); gl.setRenderTarget(this.levels[i - 1]); this.up.draw(gl) }
    const u = this.finish.material.uniforms; u.uGlowing.value = this.glow; u.uFade.value = this.fade * this.fade; u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.levels.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}
