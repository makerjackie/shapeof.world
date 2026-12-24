/** Collects light in a high-range picture, adds the glow around bright things and turns it into screen colours. */
import * as T from 'three'

const screenVertex = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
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
const adding = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor } as const
export const target = (extra: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, ...extra })

const LEVELS = 6
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  exposure = 1
  /** 0 is black. */
  fade = 1
  /** How dark the corners are, 0 to 1. */
  edge = 0
  /** How much of the view before the last cut is still there: 1 all of it, 0 none. */
  keep = 0
  /** Brightness of the glow around bright things. */
  glowing = 1
  private glow = Array.from({ length: LEVELS }, () => target())
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst; varying vec2 vUv;
vec3 at(vec2 o) { return min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(60.)); }
void main() { vec3 c = at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625; float l = dot(c, vec3(.3, .6, .1)); gl_FragColor = vec4(c * mix(1., smoothstep(.1, 1.6, l), uFirst), 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uFirst: { value: 0 } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } }, adding)
  private finish: Fill
  private before?: T.WebGLRenderTarget
  private copy = new Fill('uniform sampler2D uFrom; varying vec2 vUv; void main() { gl_FragColor = texture2D(uFrom, vUv); }', { uFrom: { value: null } })

  constructor(canvas: HTMLCanvasElement, samples: number) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.light = target({ depthBuffer: true, samples })
    // AgX after Troy Sobotka, in the short form by Benjamin Wrensch, with a little more contrast and colour.
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow, uBefore; uniform float uKeep, uGain, uFade, uSeed, uGlowing, uEdge; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 agx(vec3 v) {
  v = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104) * v;
  v = clamp((log2(max(v, 1e-9)) + 12.47393) / 16.5, 0., 1.);
  vec3 a = v * v, b = a * a; v = 15.5 * b * a - 40.14 * b * v + 31.96 * b - 6.868 * a * v + .4298 * a + .1191 * v - .00232;
  v = pow(max(v, 0.), vec3(1.34)); float l = dot(v, vec3(.2126, .7152, .0722)); v = l + 1.4 * (v - l);
  return mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116) * v;
}
void main() {
  vec3 c = max(texture2D(uLight, vUv).rgb, 0.); if (uKeep > 0.) c = mix(c, texture2D(uBefore, vUv).rgb, uKeep); c += texture2D(uGlow, vUv).rgb * .026 * uGlowing;
  c *= 1. - uEdge * smoothstep(.22, .95, length((vUv - .5) * vec2(1.1, 1.3)));
  c = agx(min(c, vec3(400.)) * uGain) * uFade; gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 200., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.glow[0].texture }, uGain: { value: 1 }, uFade: { value: 1 }, uSeed: { value: 0 }, uBefore: { value: null }, uKeep: { value: 0 }, uGlowing: { value: 1 }, uEdge: { value: 0 } })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height
    this.light.setSize(w, h); this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }
  /** Holds on to the picture, so that the next view can take its place softly. */
  cut() {
    const b = this.before ??= target(), { gl } = this; b.setSize(this.light.width >> 1, this.light.height >> 1); this.copy.material.uniforms.uFrom.value = this.light.texture; gl.setRenderTarget(b); this.copy.draw(gl); this.finish.material.uniforms.uBefore.value = b.texture; this.keep = 1
  }
  show() {
    const { gl } = this, d = this.down.material.uniforms, u = this.up.material.uniforms, f = this.finish.material.uniforms
    let from = this.light; d.uFirst.value = 1
    for (const g of this.glow) { d.uFrom.value = from.texture; d.uStep.value.set(1 / from.width, 1 / from.height); gl.setRenderTarget(g); this.down.draw(gl); from = g; d.uFirst.value = 0 }
    for (let i = LEVELS - 1; i > 0; i--) { u.uFrom.value = this.glow[i].texture; u.uStep.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); gl.setRenderTarget(this.glow[i - 1]); this.up.draw(gl) }
    f.uGain.value = this.exposure; f.uFade.value = this.fade; f.uEdge.value = this.edge; f.uKeep.value = this.keep * this.keep * (3 - 2 * this.keep); f.uGlowing.value = this.glowing; f.uSeed.value = (f.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.before?.dispose(); this.glow.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.copy, this.finish]) f.dispose(); this.gl.dispose() }
}
