/** Collects light in a high-range picture, adds the glow around bright things and turns it into screen colours. */
import * as T from 'three'

/** A shader that fills its target. */
export class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>, extra: Partial<T.ShaderMaterialParameters> = {}) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  compile(gl: T.WebGLRenderer) { gl.compile(this.scene, this.camera) }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
export const over = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } as const
const adding = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor } as const
const target = (w: number, h: number, extra: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, ...extra })

const LEVELS = 6
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  /** The pad can composite its volume at a lower resolution before bloom. */
  lit: T.WebGLRenderTarget
  exposure = 1
  glowing = 1
  /** 0 is black; used to pass from one view to the next. */
  fade = 1
  private glow = Array.from({ length: LEVELS }, () => target(2, 2))
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(60.)); }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } }, adding)
  private finish: Fill
  private plume = new T.Vector4()
  private flow = new T.Vector4()
  private source = new T.Vector3()

  constructor(canvas: HTMLCanvasElement, light: boolean) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFShadowMap
    this.light = target(2, 2, { depthBuffer: true, depthTexture: new T.DepthTexture(2, 2), samples: light ? 2 : 4 })
    this.lit = this.light
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow, uNoise; uniform vec4 uPlume, uFlow; uniform float uGain, uGlowing, uSeed, uFade; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  // A thin refracting layer of hot gas around the five nozzles. Sample in
  // projected vehicle coordinates so a paused view stays stable on zoom.
  if (uPlume.w > 0.) {
    vec2 local = (uv - uPlume.xy) * vec2(uFlow.x, 1.) / uPlume.z;
    float r = dot(local.xy, uFlow.yz);
    float down = dot(local.xy, vec2(-uFlow.z, uFlow.y));
    float weight = smoothstep(-.36, .23, down) * (1. - smoothstep(.4, 2.7, down));
    weight *= 1. - smoothstep(.47, 1.21, abs(r) / (1. + max(0.,down) * .37));
    if (weight > .001) {
      vec2 q = vec2(r * 26., down * 42. - uFlow.w * 33.);
      vec2 shear = textureLod(uNoise, q / 256., 0.).rg - .5;
      shear += .52 * (textureLod(uNoise, (q * 2.3 + uFlow.w * 11.) / 256., 0.).gb - .5);
      uv += shear * (uPlume.w * weight) / vec2(uFlow.x, 1.);
    }
  }
  vec3 c = (max(texture2D(uLight, uv).rgb, 0.) + texture2D(uGlow, uv).rgb * .022 * uGlowing) * uGain;
  // Very bright colours run into white, as on film.
  float top = max(c.r, max(c.g, c.b)); c = mix(c, vec3(top), smoothstep(2.5, 14., top) * .55);
  c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.) * uFade;
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 255., 1.);
}`, { uNoise: { value: null }, uPlume: { value: this.plume }, uFlow: { value: this.flow }, uLight: { value: this.light.texture }, uGlow: { value: this.glow[0].texture }, uGain: { value: 1 }, uGlowing: { value: 1 }, uFade: { value: 1 }, uSeed: { value: 0 } })
  }
  resize(width: number, height: number, ratio: number) {
    // setPixelRatio also resizes the drawing buffer. Set all three together
    // so a quality change never reallocates the canvas twice in one frame.
    this.gl.setDrawingBufferSize(width, height, ratio)
    const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }
  heat(camera: T.PerspectiveCamera, origin: T.Vector3, noise: T.Texture, time: number, power: number) {
    const p = this.source.copy(origin).applyMatrix4(camera.matrixWorldInverse)
    if (p.z >= -1) return
    const radius = 3.2 * camera.projectionMatrix.elements[5] / -p.z
    p.applyMatrix4(camera.projectionMatrix)
    this.plume.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, radius, Math.min(0.004, radius * 0.033) * power)
    // The camera is upright. Local down follows the projected direction of thrust.
    const a = camera.matrixWorldInverse.elements
    const x = -a[4], y = -a[5], length = Math.hypot(x, y) || 1
    this.flow.set(camera.aspect, y / length, -x / length, time)
    this.finish.material.uniforms.uNoise.value = noise
  }
  begin() { this.lit = this.light; this.plume.w = 0; const { gl } = this; gl.setRenderTarget(this.light); gl.setClearColor(0, 1); gl.clear() }
  /** Everything drawn into `light` goes to the screen. */
  show() {
    const { gl } = this, { material: down } = this.down, { material: up } = this.up
    let from = this.lit
    for (const g of this.glow) { down.uniforms.uFrom.value = from.texture; down.uniforms.uStep.value.set(1 / from.width, 1 / from.height); gl.setRenderTarget(g); this.down.draw(gl); from = g }
    for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.uFrom.value = this.glow[i].texture; up.uniforms.uStep.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); gl.setRenderTarget(this.glow[i - 1]); this.up.draw(gl) }
    const u = this.finish.material.uniforms; u.uLight.value = this.lit.texture; u.uGain.value = this.exposure; u.uGlowing.value = this.glowing; u.uFade.value = this.fade * this.fade; u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.glow.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}
