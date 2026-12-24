/** Collects light in a high-range picture, adds the glow around bright things and turns it into screen colours. */
import * as T from 'three'

/** A shader that fills its target. */
export class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  readonly geometry = new T.BufferGeometry()
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>, extra: Partial<T.ShaderMaterialParameters> = {}) {
    this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer) { gl.render(this.scene, this.camera) }
  /** Hands the shader over early, so that it is ready when first needed. */
  warm(gl: T.WebGLRenderer) { gl.compile(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
export const adding = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthWrite: false } as const
/** Colour already multiplied by its cover. */
export const over = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, depthWrite: false } as const
export const lightTarget = (w: number, h: number, extra: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, ...extra })

const LEVELS = 6
export class Stage {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  /** 0 is black; used while the picture comes up. */
  fade = 0
  private glow = Array.from({ length: LEVELS }, () => lightTarget(2, 2))
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(24.)); }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } }, adding)
  private finish: Fill

  constructor(canvas: HTMLCanvasElement, samples: number) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.light = lightTarget(2, 2, { depthBuffer: true, samples })
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uSeed, uFade; uniform vec2 uShape, uTexel; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 glow; float dim;
vec3 film(vec2 uv) {
  vec3 c = (max(texture2D(uLight, uv).rgb, 0.) + glow) * dim;
  // Each colour runs into white slowly, the strongest one first, as on film.
  float top = max(c.r, max(c.g, max(c.b, 1e-4))), shown = 1. - exp(-1.3 * top);
  c = mix(c / top * shown, 1. - exp(-1.3 * c), .55);
  c += (vec3(1., .995, .985) - c) * smoothstep(1.7, 9., top) * .7;
  return mix(max(c, 0.) * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
}
float grey(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
void main() {
  glow = max(texture2D(uGlow, vUv).rgb, 0.) * .02; dim = uFade * (1. - .3 * smoothstep(.3, .98, length((vUv - .5) * uShape)));
  // Steps along slanted outlines are smoothed by looking along the outline (after Timothy Lottes, FXAA).
  vec3 m = film(vUv); float a = grey(film(vUv + vec2(-1., -1.) * uTexel)), b = grey(film(vUv + vec2(1., -1.) * uTexel)), c = grey(film(vUv + vec2(-1., 1.) * uTexel)), d = grey(film(vUv + vec2(1., 1.) * uTexel)), g = grey(m), low = min(g, min(min(a, b), min(c, d))), high = max(g, max(max(a, b), max(c, d)));
  if (high - low > max(.035, high * .08)) {
    vec2 way = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); way = clamp(way / (min(abs(way.x), abs(way.y)) + max((a + b + c + d) * .03125, .0078)), -8., 8.) * uTexel;
    vec3 near = .5 * (film(vUv - way / 6.) + film(vUv + way / 6.)), wide = near * .5 + .25 * (film(vUv - way * .5) + film(vUv + way * .5)); float w = grey(wide); m = w < low || w > high ? near : wide;
  }
  gl_FragColor = vec4(m + (hash(gl_FragCoord.xy + uSeed) - .5) / 170., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.glow[0].texture }, uFade: { value: 1 }, uSeed: { value: 0 }, uShape: { value: new T.Vector2(1, 1) }, uTexel: { value: new T.Vector2(1, 1) } })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height, long = Math.max(w, h)
    this.light.setSize(w, h); this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    this.finish.material.uniforms.uShape.value.set(w / long, h / long); this.finish.material.uniforms.uTexel.value.set(1 / w, 1 / h)
  }
  /** Everything drawn into `light` goes to the page. */
  show() {
    const { gl } = this, { material: down } = this.down, { material: up } = this.up
    let from = this.light
    for (const g of this.glow) { down.uniforms.uFrom.value = from.texture; down.uniforms.uStep.value.set(1 / from.width, 1 / from.height); gl.setRenderTarget(g); this.down.draw(gl); from = g }
    for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.uFrom.value = this.glow[i].texture; up.uniforms.uStep.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); gl.setRenderTarget(this.glow[i - 1]); this.up.draw(gl) }
    const u = this.finish.material.uniforms; u.uFade.value = this.fade * this.fade; u.uSeed.value = (u.uSeed.value + 1.37) % 97
    gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.glow.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}
