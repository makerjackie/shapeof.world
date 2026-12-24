/** Collects light in a high-range picture, adds the glow around bright things and turns it into screen colours. */
import * as T from 'three'

export const screenVertex = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`

/** A shader that fills its target. */
export class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>, extra: Partial<T.ShaderMaterialParameters> = {}) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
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
  readonly light = lightTarget(2, 2, { depthBuffer: true })
  /** 0 is a camera with a long exposure, 1 is the naked eye. */
  eye = 0
  gain = 1
  glowing = 1
  /** 0 is black; used to pass from one view to the next. */
  fade = 1
  private glow = Array.from({ length: LEVELS }, () => lightTarget(2, 2))
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(40.)); }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uGain; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4((at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625) * uGain, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uGain: { value: 1 } }, adding)
  private finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uEye, uGain, uGlowing, uSeed, uFade; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = max(texture2D(uLight, vUv).rgb, 0.) * .9 + texture2D(uGlow, vUv).rgb * .034 * uGlowing;
  // In the dark the eye works with rods, which see light but no colour and hardly any red. Only bright parts look green.
  float rods = dot(c, vec3(.03, .5, .34)), cones = dot(c, vec3(.15, .8, .05)), awake = smoothstep(.25, 2.4, cones);
  vec3 eye = mix(rods * vec3(.8, .98, .96), mix(vec3(cones) * vec3(.9, 1., .92), c, .75), awake) * .62;
  c = mix(c, eye, uEye) * uGain * uFade;
  // Each colour runs into white slowly; the strongest one first, as on film.
  float top = max(c.r, max(c.g, max(c.b, 1e-4))), shown = 1. - exp(-1.25 * top);
  vec3 kept = c / top * shown, bent = 1. - exp(-1.25 * c);
  c = mix(kept, bent, .4); c = max(mix(vec3(dot(c, vec3(.25, .6, .15))), c, 1.14), 0.);
  c += (vec3(1., 1., .93) - c) * smoothstep(1.6, 9., top) * .55;
  c = mix(max(c, 0.) * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 255., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.glow[0].texture }, uEye: { value: 0 }, uGain: { value: 1 }, uGlowing: { value: 1 }, uFade: { value: 1 }, uSeed: { value: 0 } })

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }
  /** Everything drawn into `light` goes to the screen. */
  show() {
    const { gl } = this, { material: down } = this.down, { material: up } = this.up
    let from = this.light
    for (const g of this.glow) { down.uniforms.uFrom.value = from.texture; down.uniforms.uStep.value.set(1 / from.width, 1 / from.height); gl.setRenderTarget(g); this.down.draw(gl); from = g }
    for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.uFrom.value = this.glow[i].texture; up.uniforms.uStep.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); up.uniforms.uGain.value = i > 3 ? 1.25 : 1; gl.setRenderTarget(this.glow[i - 1]); this.up.draw(gl) }
    const u = this.finish.material.uniforms; u.uEye.value = this.eye; u.uGain.value = this.gain; u.uGlowing.value = this.glowing; u.uFade.value = this.fade * this.fade; u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.glow.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}
