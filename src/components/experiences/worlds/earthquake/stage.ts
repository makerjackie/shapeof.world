/** Collects light in a high-range picture, softens what is out of focus, adds the glow around bright things and turns it into screen colours. */
import * as T from 'three'

/** A shader that fills its target. */
export class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  readonly geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>, extra: Partial<T.ShaderMaterialParameters> = {}) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  /** The same shader as the far end of a scene: drawn after the solid things, only where none of them is. */
  behind() { const m = this.material; m.depthTest = true; m.depthFunc = T.LessEqualDepth; const mesh = new T.Mesh(this.geometry, m); mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
/** Added light. The fourth channel holds how blurred a point is and is left alone. */
export const adding = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, depthWrite: false } as const
export const lightTarget = (w: number, h: number, extra: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, ...extra })

const LEVELS = 6
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  /** 0 is black; used while the picture comes up. */
  fade = 0
  private glow = Array.from({ length: LEVELS }, () => lightTarget(2, 2))
  private haze = [lightTarget(2, 2), lightTarget(2, 2)]
  private soften = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
void main() { vec4 s = vec4(0.); float n = 0.; for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + .5) / 12.) * 3.4, a = float(i) * 2.39996; vec4 c = texture2D(uFrom, vUv + vec2(cos(a), sin(a)) * r * uStep); float w = .08 + c.a; s += vec4(min(max(c.rgb, 0.), vec3(16.)), c.a) * w; n += w; } gl_FragColor = s / n; }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(24.)); }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } }, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor })
  private finish: Fill

  constructor(canvas: HTMLCanvasElement, samples: number) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.light = lightTarget(2, 2, { depthBuffer: true, samples })
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow, uHaze; uniform float uSeed, uFade, uBloom; uniform vec2 uShape; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec4 l = texture2D(uLight, vUv), h = texture2D(uHaze, vUv); float far = max(clamp(l.a, 0., 1.), clamp(h.a, 0., 1.) * .85);
  vec3 c = mix(max(l.rgb, 0.), max(h.rgb, 0.), smoothstep(.06, .5, far)) + max(texture2D(uGlow, vUv).rgb, 0.) * uBloom;
  c *= uFade * (1. - .34 * smoothstep(.35, 1.02, length((vUv - .5) * uShape)));
  // Each colour runs into white slowly, the strongest one first, as on film.
  float top = max(c.r, max(c.g, max(c.b, 1e-4))), shown = 1. - exp(-1.25 * top);
  c = mix(c / top * shown, 1. - exp(-1.25 * c), .5);
  c += (vec3(1., .99, .96) - c) * smoothstep(2.2, 11., top) * .6;
  c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), .22);
  gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)) + (hash(gl_FragCoord.xy + uSeed) - .5) / 150., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.glow[0].texture }, uHaze: { value: this.haze[1].texture }, uFade: { value: 1 }, uBloom: { value: 0.02 }, uSeed: { value: 0 }, uShape: { value: new T.Vector2(1, 1) } })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height, long = Math.max(w, h)
    this.light.setSize(w, h); this.haze.forEach(t => t.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1))); this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    this.finish.material.uniforms.uShape.value.set(w / long, h / long)
  }
  /** Everything drawn into `light` goes to the page. */
  show(bloom = 0.02) {
    const { gl } = this, pass = (f: Fill, from: T.WebGLRenderTarget, to: T.WebGLRenderTarget) => { f.material.uniforms.uFrom.value = from.texture; f.material.uniforms.uStep.value.set(1 / from.width, 1 / from.height); gl.setRenderTarget(to); f.draw(gl) }
    pass(this.soften, this.light, this.haze[0]); pass(this.soften, this.haze[0], this.haze[1])
    let from = this.light; for (const g of this.glow) { pass(this.down, from, g); from = g }
    for (let i = LEVELS - 1; i > 0; i--) pass(this.up, this.glow[i], this.glow[i - 1])
    const u = this.finish.material.uniforms; u.uFade.value = this.fade * this.fade; u.uBloom.value = bloom; u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); for (const g of [...this.glow, ...this.haze]) g.dispose(); for (const f of [this.down, this.up, this.soften, this.finish]) f.dispose(); this.gl.dispose() }
}
