/** Collects light in a high-range picture, adds the glow around bright things and brings it to the screen. */
import * as T from 'three'

const vertex = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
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

/** What lies out of focus: every bright point spreads into a disc, as behind a close-up lens. */
export class Soft {
  readonly target = lightTarget(2, 2, { depthBuffer: true, samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  private spread = lightTarget(2, 2)
  private blur = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
void main() {
  vec3 sum = vec3(0.); float total = 0.;
  for (int i = 0; i < 72; i++) { float k = float(i) + .5, r = sqrt(k / 72.), a = k * 2.39996323; vec3 c = min(max(textureLod(uFrom, vUv + vec2(cos(a), sin(a)) * r * uStep, 1.6).rgb, 0.), vec3(4.)); float w = 1. + 5. * max(c.r, max(c.g, c.b)) + .25 * r; sum += c * w; total += w; }
  gl_FragColor = vec4(sum / total, 1.);
}`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private copy = new Fill('uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv; vec3 at(float x, float y) { return texture2D(uFrom, vUv + vec2(x, y) * uStep).rgb; } void main() { gl_FragColor = vec4((at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) * .25, 1.); }', { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  /** Make ready for drawing; half the size of the picture is plenty. */
  begin(gl: T.WebGLRenderer, light: T.WebGLRenderTarget) { const w = Math.max(2, light.width >> 1), h = Math.max(2, light.height >> 1); if (this.target.width !== w || this.target.height !== h) { this.target.setSize(w, h); this.spread.setSize(w, h) } gl.setRenderTarget(this.target); gl.clear() }
  /** `radius` in heights of the picture. */
  end(gl: T.WebGLRenderer, light: T.WebGLRenderTarget, radius: number) {
    const { width, height } = this.target, u = this.blur.material.uniforms, c = this.copy.material.uniforms; u.uFrom.value = this.target.texture; u.uStep.value.set(radius * height / width, radius); gl.setRenderTarget(this.spread); this.blur.draw(gl)
    c.uFrom.value = this.spread.texture; c.uStep.value.set(.6 / width, .6 / height); gl.setRenderTarget(light); gl.clear(); this.copy.draw(gl)
  }
  dispose() { this.target.dispose(); this.spread.dispose(); this.blur.dispose(); this.copy.dispose() }
}

const LEVELS = 6
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  glow = 1
  /** 0 is black; used to pass from one view to the next. */
  fade = 1
  gain = 1
  private levels = Array.from({ length: LEVELS }, () => lightTarget(2, 2))
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uCut; varying vec2 vUv;
vec3 at(vec2 o) { vec3 c = min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(24.)); return uCut > 0. ? c * smoothstep(uCut, uCut * 2.4, max(c.r, max(c.g, c.b))) : c; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uCut: { value: 0 } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uGain; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4((at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625) * uGain, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uGain: { value: 1 } }, adding)
  private finish: Fill

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.light = lightTarget(2, 2, { depthBuffer: true, samples: 4 })
    // Colours stay as painted up to two thirds of full light, then bend gently into white.
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uGain, uGlowing, uFade, uSeed; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = (max(texture2D(uLight, vUv).rgb, 0.) + max(texture2D(uGlow, vUv).rgb, 0.) * .05 * uGlowing) * uGain;
  float top = max(c.r, max(c.g, c.b)); c = mix(c, vec3(top), smoothstep(1.2, 9., top) * .6);
  c = mix(c, .66 + .34 * (1. - exp(-(c - .66) / .34)), step(.66, c)) * uFade;
  c = mix(max(c, 0.) * 12.92, 1.055 * pow(clamp(c, 1e-5, 1.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 200., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.levels[0].texture }, uGain: { value: 1 }, uGlowing: { value: 1 }, uFade: { value: 1 }, uSeed: { value: 0 } })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.levels.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }
  show() {
    const { gl } = this, down = this.down.material.uniforms, up = this.up.material.uniforms
    let from = this.light
    this.levels.forEach((g, i) => { down.uFrom.value = from.texture; down.uStep.value.set(1 / from.width, 1 / from.height); down.uCut.value = i ? 0 : .72; gl.setRenderTarget(g); this.down.draw(gl); from = g })
    for (let i = LEVELS - 1; i > 0; i--) { const l = this.levels[i]; up.uFrom.value = l.texture; up.uStep.value.set(1 / l.width, 1 / l.height); up.uGain.value = 1.1; gl.setRenderTarget(this.levels[i - 1]); this.up.draw(gl) }
    const u = this.finish.material.uniforms; u.uGain.value = this.gain; u.uGlowing.value = this.glow; u.uFade.value = this.fade * this.fade; u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.levels.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}

/** Pictures by address. Missing ones stay null and the planet keeps its plain colour. */
export class Pictures {
  private got = new Map<string, T.Texture | null>()
  private closed = false
  constructor(private gl: T.WebGLRenderer) {}
  get(url: string, data = false): T.Texture | null {
    const had = this.got.get(url)
    if (had !== undefined) return had
    this.got.set(url, null)
    fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.blob() }).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(bitmap => {
      if (this.closed) return bitmap.close()
      const t = new T.Texture(bitmap); t.flipY = false; t.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = Math.min(8, this.gl.capabilities.getMaxAnisotropy())
      t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; t.onUpdate = () => { bitmap.close(); t.onUpdate = null }
      this.gl.initTexture(t); this.got.set(url, t)
    }).catch(() => {})
    return null
  }
  dispose() { this.closed = true; for (const t of this.got.values()) t?.dispose(); this.got.clear() }
}
