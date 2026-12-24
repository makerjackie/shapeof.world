/** Collects light in a high-range picture, adds the glow around bright things and turns it into screen colours. */
import * as T from 'three'

const screenVertex = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }`
class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
const target = (samples = 0, depthBuffer = false) => new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer, samples })

const LEVELS = 5
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light = target(4, true)
  /** 0 is black. */
  fade = 0
  private glow = Array.from({ length: LEVELS }, () => target())
  private room = new Fill(/* glsl */`uniform vec2 uPool; uniform float uWide; varying vec2 vUv;
void main() {
  vec2 p = (vUv - uPool) * vec2(uWide, 1.); float d = length(p * vec2(.8, 1.));
  vec3 c = mix(vec3(.0125, .0185, .0300), vec3(.0016, .0022, .0038), smoothstep(0., .95, d));
  c += vec3(.010, .0072, .0050) * exp(-dot(p, p) * 5.);
  gl_FragColor = vec4(c, 1.);
}`, { uPool: { value: new T.Vector2(0.6, 0.55) }, uWide: { value: 1 } })
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst; varying vec2 vUv;
vec3 at(vec2 o) { vec3 c = min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(20.)); return uFirst > .5 ? c * smoothstep(.55, 1.6, max(c.r, max(c.g, c.b))) : c; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uFirst: { value: 0 } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uSeed, uFade; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = max(texture2D(uLight, vUv).rgb, 0.) + texture2D(uGlow, vUv).rgb * .085;
  c *= uFade;
  // Strong colours run into white slowly, as on film.
  float top = max(c.r, max(c.g, max(c.b, 1e-4))), shown = 1. - exp(-1.18 * top);
  c = mix(c / top * shown, 1. - exp(-1.18 * c), .45);
  c = mix(max(c, 0.) * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 255., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.glow[0].texture }, uFade: { value: 0 }, uSeed: { value: 0 } })

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.room.material.uniforms.uWide.value = w / h
  }
  show(scene: T.Scene, camera: T.Camera, pool: { x: number; y: number }) {
    const { gl } = this, { material: down } = this.down, { material: up } = this.up
    this.room.material.uniforms.uPool.value.set(pool.x, pool.y)
    gl.setRenderTarget(this.light); gl.clear(); this.room.draw(gl); gl.render(scene, camera)
    let from = this.light; down.uniforms.uFirst.value = 1
    for (const g of this.glow) { down.uniforms.uFrom.value = from.texture; down.uniforms.uStep.value.set(1 / from.width, 1 / from.height); gl.setRenderTarget(g); this.down.draw(gl); from = g; down.uniforms.uFirst.value = 0 }
    up.blending = T.AdditiveBlending; up.transparent = true
    for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.uFrom.value = this.glow[i].texture; up.uniforms.uStep.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); gl.setRenderTarget(this.glow[i - 1]); this.up.draw(gl) }
    const u = this.finish.material.uniforms; u.uFade.value = this.fade * this.fade * (3 - 2 * this.fade); u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.glow.forEach(g => g.dispose()); for (const f of [this.room, this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}
