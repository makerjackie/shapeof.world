/** Collects light in a high-range picture, adds the glow around bright things and turns it into screen colours. */
import * as T from 'three'

export class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}

export const target = (w = 2, h = 2, samples = 0, depthBuffer = false, mipmaps = false) =>
  new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: mipmaps ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: mipmaps, depthBuffer, samples })

const LEVELS = 5
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  /** 0 is black. */
  fade = 0
  private glow = Array.from({ length: LEVELS }, () => target())
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst; varying vec2 vUv;
vec3 at(vec2 o) { vec3 c = min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(24.)); return uFirst > .5 ? c * smoothstep(1., 3., max(c.r, max(c.g, c.b))) : c; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uFirst: { value: 0 } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uSeed, uFade, uAspect; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 q = (vUv - .5) * vec2(uAspect, 1.); float edge = 1. - .34 * smoothstep(.45, 1.15, length(q));
  vec3 c = (max(texture2D(uLight, vUv).rgb, 0.) + max(texture2D(uGlow, vUv).rgb, 0.) * .075) * uFade * edge;
  // Up to .6 light stays as it is. Above that it runs into white slowly, as on film.
  float top = max(c.r, max(c.g, max(c.b, 1e-4))), over = max(0., top - .6), shown = min(top, .6) + .4 * (1. - exp(-over / .4));
  c = mix(c / top * shown, vec3(1., .97, .9), .7 * (1. - exp(-max(0., top - 1.) * .32)));
  c = mix(c * 12.92, 1.055 * pow(clamp(c, vec3(1e-5), vec3(1.)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 90., 1.);
}`, { uLight: { value: null }, uGlow: { value: this.glow[0].texture }, uFade: { value: 0 }, uSeed: { value: 0 }, uAspect: { value: 1 } })

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    if (!this.gl.extensions.has('EXT_color_buffer_float') && !this.gl.extensions.has('EXT_color_buffer_half_float')) throw new Error('no light buffer')
    this.light = target(2, 2, 4, true); this.finish.material.uniforms.uLight.value = this.light.texture
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.finish.material.uniforms.uAspect.value = Math.min(1.7, w / h)
  }
  show(scene: T.Scene, camera: T.Camera) {
    const { gl } = this, { material: down } = this.down, { material: up } = this.up
    gl.setRenderTarget(this.light); gl.setClearColor(0, 1); gl.clear(); gl.render(scene, camera)
    let from = this.light; down.uniforms.uFirst.value = 1
    for (const g of this.glow) { down.uniforms.uFrom.value = from.texture; down.uniforms.uStep.value.set(1 / from.width, 1 / from.height); gl.setRenderTarget(g); this.down.draw(gl); from = g; down.uniforms.uFirst.value = 0 }
    up.blending = T.AdditiveBlending; up.transparent = true
    for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.uFrom.value = this.glow[i].texture; up.uniforms.uStep.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); gl.setRenderTarget(this.glow[i - 1]); this.up.draw(gl) }
    const u = this.finish.material.uniforms; u.uFade.value = this.fade * this.fade * (3 - 2 * this.fade); u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.glow.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}
