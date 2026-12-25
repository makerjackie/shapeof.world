/**
 * One canvas for every act. Each act is a painter that draws light into a high-range
 * picture; the stage adds the glow around bright things, turns light into screen
 * colours and fades from one act to the next.
 */
import * as T from 'three'
import { Fine } from '~/lib/fine-screen'

/** A painter's piece of the screen, in shares of the canvas measured from the top left. */
export type Pane = { x: number; y: number; w: number; h: number }
export const WHOLE: Pane = { x: 0, y: 0, w: 1, h: 1 }

export type Brush = { gl: T.WebGLRenderer; target: T.WebGLRenderTarget; /** Pixels of the pane. */ width: number; height: number; ratio: number }
export interface Painter {
  /** `pane` is already set as viewport and scissor on the target. */
  paint(brush: Brush, delta: number): void
  dispose(): void
}
export type Shot = { painter: Painter; pane: Pane }[]

const full = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
const triangle = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g }

/** A shader that fills its pane. */
export class Fill {
  readonly material: T.ShaderMaterial
  private readonly scene = new T.Scene()
  private readonly camera = new T.Camera()
  private readonly geometry = triangle()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>, extra: Partial<T.ShaderMaterialParameters> = {}) {
    this.material = new T.ShaderMaterial({ vertexShader: full, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
    const mesh = new T.Mesh(this.geometry, this.material)
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}

const LEVELS = 6
/** One broken pixel would spread through the glow as a black block, so anything that is not a plain positive number becomes black. */
const SOUND = 'vec3 sound(vec3 c) { return vec3(c.r > 0. ? c.r : 0., c.g > 0. ? c.g : 0., c.b > 0. ? c.b : 0.); }'

export class Stage {
  readonly gl: T.WebGLRenderer
  private target: T.WebGLRenderTarget
  private glow: T.WebGLRenderTarget[] = []
  private kept: T.WebGLRenderTarget
  private shown: T.WebGLRenderTarget
  private down: Fill
  private up: Fill
  private finish: Fill
  private copy: Fill
  private width = 1
  private height = 1
  private fade = 1
  private fadeSeconds = 1
  private hold = false

  readonly fine = new Fine()

  constructor(canvas: HTMLCanvasElement, private ratioCap: number) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false
    this.gl.outputColorSpace = T.LinearSRGBColorSpace
    this.gl.toneMapping = T.NoToneMapping
    const light = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }
    this.target = new T.WebGLRenderTarget(1, 1, { ...light, samples: 4 })
    for (let i = 0; i < LEVELS; i++) this.glow.push(new T.WebGLRenderTarget(1, 1, { ...light, depthBuffer: false }))
    this.kept = new T.WebGLRenderTarget(1, 1, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false })
    this.shown = new T.WebGLRenderTarget(1, 1, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false })
    this.down = new Fill(/* glsl */`
uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst; varying vec2 vUv;
${SOUND}
vec3 at(vec2 o) { vec3 c = sound(texture2D(uFrom, vUv + o * uStep).rgb); return mix(c, min(c, vec3(400.)) / (1. + max(c.r, max(c.g, c.b)) * .012), uFirst); }
void main() {
  vec3 c = at(vec2(0.)) * .25;
  c += (at(vec2(-1., -1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1., 1.))) * .125;
  c += (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625;
  gl_FragColor = vec4(c, 1.);
}`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uFirst: { value: 0 } })
    this.up = new Fill(/* glsl */`
uniform sampler2D uFrom; uniform vec2 uStep; uniform float uGain; varying vec2 vUv;
void main() {
  vec3 c = texture2D(uFrom, vUv).rgb * .25;
  c += (texture2D(uFrom, vUv + vec2(uStep.x, 0.)).rgb + texture2D(uFrom, vUv - vec2(uStep.x, 0.)).rgb + texture2D(uFrom, vUv + vec2(0., uStep.y)).rgb + texture2D(uFrom, vUv - vec2(0., uStep.y)).rgb) * .125;
  c += (texture2D(uFrom, vUv + uStep).rgb + texture2D(uFrom, vUv - uStep).rgb + texture2D(uFrom, vUv + vec2(uStep.x, -uStep.y)).rgb + texture2D(uFrom, vUv + vec2(-uStep.x, uStep.y)).rgb) * .0625;
  gl_FragColor = vec4(c * uGain, 1.);
}`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uGain: { value: 1 } }, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true })
    this.finish = new Fill(/* glsl */`
uniform sampler2D uLight, uGlow; uniform float uAmount, uSeed; varying vec2 vUv;
${SOUND}
vec3 curve(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
// Half of the way each colour bends by itself, half of the way all bend together, so sunset light stays orange when bright.
vec3 film(vec3 x) { float m = max(x.r, max(x.g, max(x.b, 1e-4))); vec3 kept = x / m * curve(vec3(m)); return mix(curve(x), kept, .55 * (1. - smoothstep(2., 14., m))); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = sound(texture2D(uLight, vUv).rgb) + texture2D(uGlow, vUv).rgb * uAmount;
  c = film(max(c, 0.) * .72);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 255., 1.);
}`, { uLight: { value: this.target.texture }, uGlow: { value: this.glow[0].texture }, uAmount: { value: .055 }, uSeed: { value: 0 } })
    this.copy = new Fill(/* glsl */`
uniform sampler2D uNew, uOld; uniform float uMix; varying vec2 vUv;
void main() { gl_FragColor = vec4(mix(texture2D(uOld, vUv).rgb, texture2D(uNew, vUv).rgb, uMix), 1.); }`, { uNew: { value: this.shown.texture }, uOld: { value: this.kept.texture }, uMix: { value: 1 } })
  }

  get ratio() { return this.gl.getPixelRatio() }
  set cap(value: number) { this.ratioCap = value; this.resize(this.width, this.height) }

  resize(width: number, height: number) {
    this.width = Math.max(1, width); this.height = Math.max(1, height)
    this.gl.setPixelRatio(this.fine.ratio(this.width, this.height, Math.min(window.devicePixelRatio || 1, this.ratioCap)))
    this.gl.setSize(this.width, this.height, false)
    const size = this.gl.getDrawingBufferSize(new T.Vector2())
    this.target.setSize(size.x, size.y); this.kept.setSize(size.x, size.y); this.shown.setSize(size.x, size.y)
    this.glow.forEach((g, i) => g.setSize(Math.max(2, size.x >> (i + 1)), Math.max(2, size.y >> (i + 1))))
    this.fade = 1
  }

  /** Keep what is on screen now and dissolve from it into whatever is painted next. */
  dissolve(seconds: number) { this.hold = true; this.fadeSeconds = seconds }

  frame(shot: Shot, delta: number, glow = 1) {
    const { gl } = this, size = gl.getDrawingBufferSize(new T.Vector2())
    if (this.hold) { this.blit(this.shown.texture, this.shown.texture, 1, this.kept); this.hold = false; this.fade = 0 }
    gl.setRenderTarget(this.target)
    this.target.scissorTest = false; this.target.viewport.set(0, 0, size.x, size.y); gl.setRenderTarget(this.target)
    gl.setClearColor(0x000000, 1); gl.clear(true, true, false)
    for (const { painter, pane } of shot) {
      const x = Math.round(pane.x * size.x), w = Math.round(pane.w * size.x), h = Math.round(pane.h * size.y), y = size.y - Math.round(pane.y * size.y) - h
      if (w < 2 || h < 2) continue
      this.target.viewport.set(x, y, w, h); this.target.scissor.set(x, y, w, h); this.target.scissorTest = true
      gl.setRenderTarget(this.target)
      painter.paint({ gl, target: this.target, width: w, height: h, ratio: this.ratio }, delta)
    }
    this.target.scissorTest = false; this.target.viewport.set(0, 0, size.x, size.y)
    let from = this.target.texture, fw = size.x, fh = size.y
    this.glow.forEach((g, i) => {
      this.down.material.uniforms.uFrom.value = from; this.down.material.uniforms.uStep.value.set(1 / fw, 1 / fh); this.down.material.uniforms.uFirst.value = i ? 0 : 1
      gl.setRenderTarget(g); this.down.draw(gl); from = g.texture; fw = g.width; fh = g.height
    })
    for (let i = LEVELS - 1; i > 0; i--) {
      this.up.material.uniforms.uFrom.value = this.glow[i].texture; this.up.material.uniforms.uStep.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); this.up.material.uniforms.uGain.value = 1.05
      gl.setRenderTarget(this.glow[i - 1]); this.up.draw(gl)
    }
    this.finish.material.uniforms.uAmount.value = .055 * glow
    this.finish.material.uniforms.uSeed.value = (this.finish.material.uniforms.uSeed.value + 1.37) % 97
    this.fade = Math.min(1, this.fade + delta / this.fadeSeconds)
    gl.setRenderTarget(this.shown); this.finish.draw(gl)
    const mix = this.fade * this.fade * (3 - 2 * this.fade)
    this.blit(this.shown.texture, this.kept.texture, mix, null)
  }

  private blit(now: T.Texture, old: T.Texture, mix: number, to: T.WebGLRenderTarget | null) {
    const u = this.copy.material.uniforms
    u.uNew.value = now; u.uOld.value = old; u.uMix.value = mix
    this.gl.setRenderTarget(to); this.copy.draw(this.gl); this.gl.setRenderTarget(null)
  }

  dispose() {
    for (const t of [this.target, this.kept, this.shown, ...this.glow]) t.dispose()
    for (const f of [this.down, this.up, this.finish, this.copy]) f.dispose()
    this.gl.dispose()
  }
}
