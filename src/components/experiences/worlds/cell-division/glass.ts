/**
 * The optics. Solid things (chromosomes) are drawn first, with their depth. The cell is a clear body: how far light
 * travels through it decides how milky it looks. Ropes are lines of light, spread out when they are out of focus,
 * as they would be under a microscope. Then everything is put together, with a soft glow around what is bright.
 */
import * as T from 'three'
import type { Body } from './shape'
import { SLICES } from './shape'

export const half = { type: T.HalfFloatType, generateMipmaps: false, stencilBuffer: false } as const
const vertex = /* glsl */`out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
export class Fill {
  readonly material: T.ShaderMaterial
  private scene = new T.Scene(); private camera = new T.Camera(); private geometry = new T.BufferGeometry()
  readonly uniforms: Record<string, T.IUniform>
  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
    this.uniforms = uniforms; this.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.material = new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vertex, fragmentShader: `out vec4 oColour; in vec2 vUv;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false })
    const mesh = new T.Mesh(this.geometry, this.material); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  draw(gl: T.WebGLRenderer, to: T.WebGLRenderTarget | null) { gl.setRenderTarget(to); gl.render(this.scene, this.camera) }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}

/** Shared by every shader: the time, the lens and the outline of the cell. */
export const lens = {
  uTime: { value: 0 }, uPixels: { value: new T.Vector2(1, 1) }, /** One micrometre at a distance of one, in pixels. */ uScale: { value: 1 }, uNear: { value: 1 }, uFar: { value: 200 },
  uFocus: { value: 45 }, /** How fast things blur away from the sharp plane. */ uBlur: { value: 0.35 }, uSolid: { value: null as T.Texture | null },
  uOutline: { value: null as T.Texture | null }, uReach: { value: 9.5 }, uFlat: { value: new T.Vector3(1, 1, 1) }, uStill: { value: 0 },
}
export const optics = /* glsl */`
uniform float uTime, uScale, uNear, uFar, uFocus, uBlur, uReach; uniform vec2 uPixels; uniform vec3 uFlat; uniform sampler2D uSolid, uOutline;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
/** Pixels of blur at this distance from the eye. */
float spread(float z) { return min(abs(1. - uFocus / z) * uBlur * uScale * .05, 60.); }
vec2 row(float at) { float k = clamp(at, 0., 1.) * ${SLICES - 1}.; float i = min(floor(k), ${SLICES - 2}.); return mix(texelFetch(uOutline, ivec2(int(i), 0), 0).xy, texelFetch(uOutline, ivec2(int(i) + 1, 0), 0).xy, k - i); }
float radiusAt(float x) { return abs(x) > uReach ? 0. : row((x / uReach + 1.) * .5).x; }
/** Where along the axis a given share of the cell's volume lies behind you. */
float placeAt(float share) { return row(share).y * uReach; }
float eye(float depth) { return uNear * uFar / (uFar - depth * (uFar - uNear)); }
`
/** Writes the outline of the cell where the shaders can read it. */
export class Outline {
  private data = new Float32Array(SLICES * 4); private texture = new T.DataTexture(this.data, SLICES, 1, T.RGBAFormat, T.FloatType)
  constructor() { lens.uOutline.value = this.texture }
  set(b: Body) {
    const { data } = this; let sum = 0; const heap = new Float32Array(SLICES); for (let i = 0; i < SLICES; i++) { data[i * 4] = b.rows[i]; sum += b.rows[i] ** 2; heap[i] = sum }
    for (let i = 0, k = 0; i < SLICES; i++) { const want = i / (SLICES - 1) * sum; while (k < SLICES - 1 && heap[k] < want) k++; const before = k ? heap[k - 1] : 0; data[i * 4 + 1] = ((k - 1 + (heap[k] > before ? (want - before) / (heap[k] - before) : 1)) / (SLICES - 1)) * 2 - 1 }
    lens.uReach.value = b.reach; this.texture.needsUpdate = true
  }
  dispose() { this.texture.dispose() }
}

export type Look = { deep: string; mid: string; glow: string; rim: string; body: string; lit: string }
export const looks = {
  day: { deep: '#0b1030', mid: '#27235c', glow: '#7a4a86', rim: '#a9dcf5', body: '#4d6fc4', lit: '#ffc79a' },
} satisfies Record<string, Look>
const colour = (hex: string) => new T.Color().setStyle(hex, T.SRGBColorSpace)

export class Glass {
  readonly gl: T.WebGLRenderer
  /** Chromosomes, hooks and centrioles. */
  readonly solid = new T.WebGLRenderTarget(2, 2, { ...half, minFilter: T.NearestFilter, magFilter: T.NearestFilter, samples: 4, depthTexture: new T.DepthTexture(2, 2, T.FloatType) })
  /** Length of the way through the cell, its bright edge, and its wet shine. */
  readonly shell = new T.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false })
  readonly light = new T.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false })
  readonly far = new T.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false })
  private dressed = new T.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false }); private whole = new T.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false })
  private small = [0, 1, 2, 3].map(() => new T.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false }))
  private dress: Fill; private join: Fill; private shrink: Fill; private wash: Fill; private last: Fill
  readonly tint = { uDeep: { value: colour(looks.day.deep) }, uMid: { value: colour(looks.day.mid) }, uGlowing: { value: colour(looks.day.glow) }, uRim: { value: colour(looks.day.rim) }, uBody: { value: colour(looks.day.body) }, uLit: { value: colour(looks.day.lit) } }
  /** 1 while the cell is holding everything back. */
  readonly mood = { uWait: { value: 0 }, uFade: { value: 1 }, uClear: { value: 0 } }

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.gl.autoClear = false; this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.gl.toneMapping = T.NoToneMapping; this.gl.info.autoReset = true
    lens.uSolid.value = this.solid.depthTexture
    this.dress = new Fill(/* glsl */`${optics} uniform sampler2D uFrom;
void main() {
  float d = eye(texture(uSolid, vUv).r), turn = hash(gl_FragCoord.xy) * 6.2832, dark = 0.; vec4 sum = vec4(0.); float all = 0.;
  vec4 own = texture(uFrom, vUv);
  // Gaps between neighbours are darker.
  if (own.a > .5) { float r = clamp(uScale * .75 / d, 3., 60.); for (int i = 0; i < 10; i++) { float a = turn + float(i) * 2.39996, k = sqrt((float(i) + .5) / 10.); float n = eye(texture(uSolid, vUv + vec2(cos(a), sin(a)) * k * r / uPixels).r), gap = d - n; dark += smoothstep(.04, .5, gap) * smoothstep(3.2, .9, gap); } dark /= 10.; }
  // What lies in front of or behind the sharp plane is blurred.
  float widest = clamp(spread(d > uFar * .9 ? uFocus - 5. : d) + 1., 1., 9.);
  for (int i = 0; i < 14; i++) { float a = turn + float(i) * 2.39996, k = sqrt(float(i) / 14.) * widest; vec2 at = vUv + vec2(cos(a), sin(a)) * k / uPixels; vec4 c = texture(uFrom, at); float s = spread(eye(texture(uSolid, at).r)), w = i == 0 ? 1. : smoothstep(k - 1., k + .5, c.a > 0. ? s + .5 : widest); sum += c * w; all += w; }
  sum /= all; sum.rgb *= mix(vec3(1.), vec3(.30, .16, .30), clamp(dark * 1.25, 0., 1.)); oColour = sum;
}`, { ...lens, uFrom: { value: this.solid.texture } })
    this.join = new Fill(/* glsl */`${optics} uniform sampler2D uFrom, uShell, uLight, uFarOff, uHaze; uniform vec3 uDeep, uMid, uGlowing, uRim, uBody, uLit; uniform float uWait, uClear;
void main() {
  vec4 shell = texture(uShell, vUv) * (1. - uClear), solid = texture(uFrom, vUv), light = texture(uLight, vUv); float way = max(shell.r, 0.);
  // The cell bends the light of what is behind it, most at its edge.
  vec2 e = 3. / uPixels; vec2 slope = vec2(texture(uShell, vUv + vec2(e.x, 0.)).r - texture(uShell, vUv - vec2(e.x, 0.)).r, texture(uShell, vUv + vec2(0., e.y)).r - texture(uShell, vUv - vec2(0., e.y)).r);
  vec2 bend = clamp(slope, -3., 3.) * -.022 * (1. - solid.a);
  vec3 back = texture(uFarOff, vUv + bend).rgb, haze = texture(uHaze, vUv).rgb;
  float thick = 1. - exp(-way * .085); vec3 pass = exp(-way * vec3(.055, .035, .018));
  vec3 milk = uBody * mix(.16, .62, clamp(vUv.y * .8 + .15 + slope.y * -.25 + slope.x * -.12, 0., 1.)) * thick;
  milk = mix(milk, milk * vec3(1.35, .72, .8) + vec3(.03, .0, .01) * thick, uWait * .75);
  vec3 c = back * mix(vec3(1.), pass, .9);
  c = mix(c, solid.rgb / max(solid.a, .001), solid.a);
  c *= mix(1., mix(.30, 1., solid.a), uClear);
  c += milk * mix(1., .55, solid.a) + haze * (.05 + thick * .34);
  c = c * (1. - light.a) + light.rgb;
  c += uRim * shell.g * mix(1., .35, solid.a) + shell.b * mix(uRim, vec3(1.), .5) * (1. - solid.a * .7);
  oColour = vec4(max(c, 0.), 1.);
}`, { ...lens, ...this.tint, ...this.mood, uFrom: { value: this.dressed.texture }, uShell: { value: this.shell.texture }, uLight: { value: this.light.texture }, uFarOff: { value: this.far.texture }, uHaze: { value: this.small[2].texture } })
    this.shrink = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uLeast;
void main() { vec3 c = vec3(0.); for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) c += min(texture(uFrom, vUv + (vec2(x, y) * 2. - 1.) * uStep).rgb, vec3(6.)); c *= .25; float l = max(c.r, max(c.g, c.b)); oColour = vec4(c * smoothstep(uLeast, uLeast + .5, l + .0001), 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() }, uLeast: { value: 0 } })
    this.wash = new Fill(/* glsl */`uniform sampler2D uFrom; uniform vec2 uStep; void main() { vec3 c = texture(uFrom, vUv).rgb * .2; for (int i = 1; i < 6; i++) { float w = exp(-float(i * i) / 9.) * .235; c += (texture(uFrom, vUv + uStep * float(i)).rgb + texture(uFrom, vUv - uStep * float(i)).rgb) * w; } oColour = vec4(c * .92, 1.); }`, { uFrom: { value: null }, uStep: { value: new T.Vector2() } })
    this.last = new Fill(/* glsl */`uniform sampler2D uFrom, uNearGlow, uWideGlow; uniform float uFade, uTime; uniform vec2 uPixels; uniform vec3 uDeep;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 film(vec3 x) { x *= .92; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  vec3 c = texture(uFrom, vUv).rgb + texture(uNearGlow, vUv).rgb * .22 + texture(uWideGlow, vUv).rgb * .16; vec2 m = vUv - .5;
  c *= 1. - dot(m, m) * .7; c = mix(uDeep, c, uFade); c = film(c); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, 1.07);
  oColour = vec4(c + (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 70., 1.);
}`, { uFrom: { value: this.whole.texture }, uNearGlow: { value: this.small[0].texture }, uWideGlow: { value: this.small[2].texture }, uFade: this.mood.uFade, uTime: lens.uTime, uPixels: lens.uPixels, uDeep: this.tint.uDeep })
  }
  resize(width: number, height: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(width, height, false); const w = Math.round(width * ratio), h = Math.round(height * ratio)
    for (const t of [this.solid, this.shell, this.light, this.dressed, this.whole]) t.setSize(w, h); this.far.setSize(Math.ceil(w / 3), Math.ceil(h / 3))
    this.small.forEach((t, i) => t.setSize(Math.ceil(w / (i < 2 ? 4 : 14)), Math.ceil(h / (i < 2 ? 4 : 14)))); lens.uPixels.value.set(w, h)
  }
  /** `scenes`: far-off neighbours, solid things, the clear body, and lines of light. */
  print(scenes: { far: T.Scene; solid: T.Scene; shell: T.Scene; light: T.Scene }, camera: T.PerspectiveCamera) {
    const { gl } = this, { deep } = looks.day; lens.uNear.value = camera.near; lens.uFar.value = camera.far; lens.uScale.value = lens.uPixels.value.y / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)))
    const lay = (scene: T.Scene, to: T.WebGLRenderTarget, clear: string | null) => { gl.setRenderTarget(to); gl.setClearColor(clear ?? '#000', clear ? 1 : 0); gl.clear(); gl.render(scene, camera) }
    lay(scenes.solid, this.solid, null); lay(scenes.far, this.far, deep); lay(scenes.shell, this.shell, null); lay(scenes.light, this.light, null)
    this.dress.draw(gl, this.dressed); this.join.draw(gl, this.whole)
    const { shrink, wash, small } = this, cut = (from: T.WebGLRenderTarget, to: T.WebGLRenderTarget, least: number) => { shrink.uniforms.uFrom.value = from.texture; shrink.uniforms.uStep.value.set(0.5 / to.width, 0.5 / to.height).multiplyScalar(0.5); shrink.uniforms.uLeast.value = least; shrink.draw(gl, to) }
    const blur = (a: T.WebGLRenderTarget, b: T.WebGLRenderTarget) => { for (const [from, to, x, y] of [[a, b, 1, 0], [b, a, 0, 1]] as const) { wash.uniforms.uFrom.value = from.texture; wash.uniforms.uStep.value.set(x / from.width, y / from.height); wash.draw(gl, to) } }
    cut(this.whole, small[0], 0.55); blur(small[0], small[1]); cut(small[0], small[2], 0); blur(small[2], small[3])
    this.last.draw(gl, null)
  }
  dispose() { [this.solid, this.shell, this.light, this.far, this.dressed, this.whole, ...this.small].forEach(t => t.dispose()); [this.dress, this.join, this.shrink, this.wash, this.last].forEach(f => f.dispose()); this.gl.dispose() }
}
