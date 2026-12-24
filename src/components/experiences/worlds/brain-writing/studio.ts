/** The room everything stands in: a warm wall, a big soft window to the upper left, a strip of light to the right. Shiny things mirror it. */
import * as T from 'three'

export const room = /* glsl */`
uniform float uAmber;
float softBox(vec3 r, vec3 at, vec3 side, vec2 half_, float edge) { float f = dot(r, at); if (f <= 0.02) return 0.; vec3 up = cross(at, side); vec2 p = abs(vec2(dot(r, side), dot(r, up)) / f) - half_; return (1. - smoothstep(-edge, edge, p.x)) * (1. - smoothstep(-edge, edge, p.y)); }
const vec3 KEY = vec3(-.5012, .6782, .5371);
// What a mirror would show in this direction. Seen from the camera: x right, y up, z towards us. rough widens every edge.
vec3 around(vec3 r, float rough) {
  vec3 wall = mix(vec3(.052, .024, .019), vec3(.20, .098, .07), smoothstep(-.5, .8, r.y - r.x * .35)); vec3 floor_ = vec3(.03, .014, .012);
  vec3 c = mix(floor_, wall, smoothstep(-.35, .25, r.y)); float e = .05 + rough * .9;
  float win = softBox(r, KEY, normalize(vec3(.7311, .0, .6823)), vec2(.42, .56), e); float bar = 1. - (1. - smoothstep(.02, .035 + rough * .3, abs(dot(r, normalize(vec3(.7311, 0., .6823))) / max(.05, dot(r, KEY))))) * (1. - smoothstep(.0, .5, rough)) * .8;
  c += vec3(1., .93, .82) * win * bar * 5.2 / (1. + rough * 5.);
  c += vec3(1., .72, .5) * softBox(r, normalize(vec3(.93, .18, -.12)), vec3(0., 0., 1.), vec2(.34, 1.3), e + .1) * 1.5 / (1. + rough * 3.);
  return c;
}`

/** Collects light in a high-range picture, adds a little glow around bright things and turns it into screen colours. */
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
  dispose() { this.geometry.dispose(); this.material.dispose() }
}
const adding = { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthWrite: false } as const
const target = (w: number, h: number, extra: T.RenderTargetOptions = {}) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, ...extra })
const LEVELS = 6
export class Studio {
  readonly gl: T.WebGLRenderer
  readonly light: T.WebGLRenderTarget
  /** 0 is black; used while the picture comes up. */
  fade = 0
  private glow = Array.from({ length: LEVELS }, () => target(2, 2))
  private down = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return min(max(texture2D(uFrom, vUv + o * uStep).rgb, 0.), vec3(16.)); }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
  private up = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv;
vec3 at(vec2 o) { return texture2D(uFrom, vUv + o * uStep).rgb; }
void main() { gl_FragColor = vec4(at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } }, adding)
  private finish: Fill
  private nothing = new T.Scene()
  private eye = new T.Camera()
  constructor(canvas: HTMLCanvasElement, private samples: number) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping
    this.light = target(2, 2, { depthBuffer: true, samples, resolveDepthBuffer: false })
    this.finish = new Fill(/* glsl */`uniform sampler2D uLight, uGlow; uniform float uSeed, uFade; uniform vec2 uShape; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = max(texture2D(uLight, vUv).rgb, 0.) + max(texture2D(uGlow, vUv).rgb, 0.) * .012; c *= uFade * (1. - .34 * smoothstep(.35, 1., length((vUv - .5) * uShape)));
  // Each colour runs into white slowly, the strongest one first, as on film.
  float top = max(c.r, max(c.g, max(c.b, 1e-4))), shown = 1. - exp(-1.35 * top); c = mix(c / top * shown, 1. - exp(-1.35 * c), .5); c += (vec3(1., .985, .955) - c) * smoothstep(1.4, 8., top) * .6;
  c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy + uSeed) - .5) / 110., 1.);
}`, { uLight: { value: this.light.texture }, uGlow: { value: this.glow[0].texture }, uFade: { value: 1 }, uSeed: { value: 0 }, uShape: { value: new T.Vector2(1, 1) } })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false)
    const w = this.gl.domElement.width, h = this.gl.domElement.height, long = Math.max(w, h)
    this.light.setSize(w, h); this.glow.forEach((g, i) => g.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.finish.material.uniforms.uShape.value.set(w / long, h / long)
  }
  /** Everything until `show` is drawn into `light`. three.js would merge the four samples of every pixel after each layer; once, at the end, is enough. */
  begin() { this.gl.setRenderTarget(this.light); this.gl.clear(); this.light.samples = 0 }
  /** Everything drawn into `light` goes to the page. */
  show() {
    this.light.samples = this.samples; this.gl.render(this.nothing, this.eye); const { gl } = this, { material: down } = this.down, { material: up } = this.up; let from = this.light
    for (const g of this.glow) { down.uniforms.uFrom.value = from.texture; down.uniforms.uStep.value.set(1 / from.width, 1 / from.height); gl.setRenderTarget(g); this.down.draw(gl); from = g }
    for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.uFrom.value = this.glow[i].texture; up.uniforms.uStep.value.set(1 / this.glow[i].width, 1 / this.glow[i].height); gl.setRenderTarget(this.glow[i - 1]); this.up.draw(gl) }
    const u = this.finish.material.uniforms; u.uFade.value = this.fade * this.fade; u.uSeed.value = (u.uSeed.value + 1.37) % 97; gl.setRenderTarget(null); this.finish.draw(gl)
  }
  dispose() { this.light.dispose(); this.glow.forEach(g => g.dispose()); for (const f of [this.down, this.up, this.finish]) f.dispose(); this.gl.dispose() }
}

/** The wall behind, with the light of the window lying across it. */
export class Wall {
  readonly uniforms: Record<string, T.IUniform> = { uAspect: { value: 1.6 }, uSpot: { value: new T.Vector3(0.3, 0, 0.6) }, uNear: { value: 0 }, uAmber: { value: 0 } }
  private fill = new Fill(/* glsl */`uniform float uAspect, uNear, uAmber; uniform vec3 uSpot; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
void main() {
  vec2 p = (vUv * 2. - 1.) * vec2(uAspect, 1.); float trowel = noise(p * vec2(2.1, 3.4) + noise(p * 5.) * .7) * .6 + noise(p * vec2(9., 14.)) * .25 + noise(p * 60.) * .15;
  vec2 q = p - vec2(uSpot.x * uAspect, uSpot.y); float pool = exp(-dot(q * vec2(.62, .8), q * vec2(.62, .8)) * .75);
  // Light falls in from the upper left and dies away towards the lower right.
  float slant = smoothstep(-2.4, 1.6, -p.x * .5 + p.y * .9);
  vec3 c = mix(vec3(.022, .0085, .0085), vec3(.27, .098, .066), pool * (.3 + .7 * slant) + .07 * slant); c *= .82 + .32 * trowel;
  // The shadow the brain throws on the wall, far behind it.
  vec2 s = (q - vec2(.52, -.36) * uSpot.z) / uSpot.z; c *= 1. - .5 * (1. - uNear) * exp(-dot(s * vec2(.95, 1.25), s * vec2(.95, 1.25)) * 1.3);
  c = mix(c, c * .62 + vec3(.012, .006, .006), uNear);
  gl_FragColor = vec4(c, 1.);
}`, this.uniforms)
  draw(gl: T.WebGLRenderer) { this.fill.draw(gl) }
  dispose() { this.fill.dispose() }
}
