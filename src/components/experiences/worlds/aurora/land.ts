/**
 * The fjord at Ersfjordbotn near Tromsø: real heights from the Norwegian mapping authority, 45 km in every direction.
 * Local frame in metres: x east, y up, z south; the eye stands above x = 0, z = 0.
 */
import * as T from 'three'
import { EARTH } from './place'
import { adding } from './stage'
import type { View } from './view'

export const EYE = 3
export const spot = { lat: 69.6959, lon: 18.62 }
const DIRECTIONS = 1024, RINGS = 256, NEAREST = 45, REACH = 1000

export const noiseGlsl = /* glsl */`
uniform sampler2D uNoise;
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 v = textureLod(uNoise, (i.xz + vec2(37., 17.) * i.y + f.xz + .5) / 256., 0.).rg; return mix(v.x, v.y, f.y); }
vec2 noise2(vec3 p) { return vec2(noise(p), noise(p + vec3(71.3, 9.7, 33.1))); }
float hash3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`
/** Light from the sky, looked up in the disc of the whole sky (zenith in the middle). Directions are local. */
export const lightGlsl = /* glsl */`
uniform sampler2D uSkyDisc; uniform vec3 uTint;
vec3 skyFrom(vec3 d, float blur) { return textureLod(uSkyDisc, vec2(d.x, -d.z) / (1. + max(d.y, 0.)) * .4925 + .5, blur).rgb; }
vec3 fallOn(vec3 n) {
  vec3 sum = skyFrom(vec3(0., 1., 0.), 5.) * max(0., n.y) * .34;
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; vec3 d = vec3(cos(a) * .82, .57, sin(a) * .82); sum += skyFrom(d, 4.) * pow(max(0., dot(n, d)), 1.6) * .62; }
  // Snow gives back every colour, and a camera set for the night leaves it a little blue.
  return mix(sum, vec3(dot(sum, vec3(.2, .7, .1))) * vec3(.62, .86, .92), .5) + uTint * (.55 + .45 * n.y);
}
vec3 paleAir(float up) { float h = max(up, 0.); return vec3(.0010, .0034, .0135) + vec3(.0034, .0088, .0205) * exp(-h * 4.6) + vec3(.0010, .0030, .0022) * exp(-h * 2.2); }`

const shared = /* glsl */`
uniform mat4 uClip; uniform float uEyeUp, uMirror; const float EARTH = ${(EARTH * 1000).toFixed(1)};
vec4 place(vec3 p) { p.y -= dot(p.xz, p.xz) / (2. * EARTH); if (uMirror > .5) p.y = -p.y; vec4 q = uClip * vec4(p - vec3(0., uEyeUp, 0.), 1.); q.z = 0.; return q; }`

export type LandFiles = { heights: ArrayBuffer; slopes: T.Texture }

/** Undoes tools/bake_land.py. */
export async function openHeights(data: ArrayBuffer) {
  // Some servers unpack .gz files on the way.
  const head = new Uint8Array(data, 0, 2), raw = head[0] === 0x1f && head[1] === 0x8b ? await new Response(new Response(data).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
  const b = new Uint8Array(raw), n = DIRECTIONS * RINGS, out = new Float32Array(n)
  for (let i = 0; i < n; i++) { const v = b[i] | (b[i + n] << 8); out[i] = (v >>> 1) ^ -(v & 1) }
  for (let i = RINGS; i < n; i++) out[i] += out[i - RINGS]
  for (let a = 0; a < DIRECTIONS; a++) for (let r = 1; r < RINGS; r++) out[a * RINGS + r] += out[a * RINGS + r - 1]
  for (let i = 0; i < n; i++) out[i] *= 2
  return out
}

/** Slopes of a small repeating patch of water. Its smaller copies average the slopes away, so far water does not sparkle. */
function ripples() {
  const n = 256, data = new Uint8Array(n * n * 2), waves: number[][] = []
  let s = 11; const roll = () => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647 }
  for (let i = 0; i < 44; i++) { const size = 2 + 26 * roll() ** 1.6, turn = (roll() - .5) * 2.6 + (roll() < .5 ? 0 : Math.PI), x = Math.round(Math.cos(turn) * size), y = Math.round(Math.sin(turn) * size), l = Math.hypot(x, y) || 1; waves.push([x, y, roll() * 6.283, 1 / l ** .35]) }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let gx = 0, gy = 0
    for (const [a, b, c, d] of waves) { const l = Math.hypot(a, b) || 1, v = Math.cos(((a * x + b * y) / n) * 2 * Math.PI + c) * d; gx += (v * a) / l; gy += (v * b) / l }
    data[(y * n + x) * 2] = Math.max(0, Math.min(255, 127.5 + gx * 26)); data[(y * n + x) * 2 + 1] = Math.max(0, Math.min(255, 127.5 + gy * 26))
  }
  const t = new T.DataTexture(data, n, n, T.RGFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}

export class Land {
  readonly uniforms
  private scene = new T.Scene()
  private sea = new T.Scene()
  private camera = new T.Camera()
  private things: Array<{ dispose(): void }> = []

  constructor(heights: Float32Array, slopes: T.Texture, disc: T.Texture, mirror: T.Texture, grain: T.Texture, light: boolean) {
    slopes.flipY = false; slopes.generateMipmaps = true; slopes.minFilter = T.LinearMipmapLinearFilter; slopes.colorSpace = T.NoColorSpace; slopes.anisotropy = 4; slopes.needsUpdate = true
    this.uniforms = { uClip: { value: new T.Matrix4() }, uEyeUp: { value: EYE }, uMirror: { value: 0 }, uSkyDisc: { value: disc }, uTint: { value: new T.Vector3(0.0115, 0.0195, 0.039) }, uSlopes: { value: slopes }, uNoise: { value: grain }, uRipples: { value: ripples() }, uTime: { value: 0 }, uMirrored: { value: mirror }, uShown: { value: 1 }, uDot: { value: 1 }, uSea: { value: 1 } }
    this.things.push(slopes, this.uniforms.uRipples.value)
    // Mountains: rings around the eye, drawn from far to near, so nearer ones cover farther ones.
    const skipA = light ? 2 : 1, skipR = light ? 2 : 1, cols = DIRECTIONS / skipA, rows = Math.floor((RINGS - 1) / skipR), at = new Float32Array((cols + 1) * (rows + 1) * 3), index = new Uint32Array(cols * rows * 6)
    for (let a = 0; a <= cols; a++) for (let r = 0; r <= rows; r++) {
      const ring = Math.min(RINGS - 1, r * skipR), angle = (a / cols) * 2 * Math.PI, d = NEAREST * REACH ** (ring / (RINGS - 1)); let h = heights[((a * skipA) % DIRECTIONS) * RINGS + ring]
      if (light) h = Math.max(h, heights[((a * skipA) % DIRECTIONS) * RINGS + Math.min(RINGS - 1, ring + 1)] * .96)
      at.set([Math.sin(angle) * d, h, -Math.cos(angle) * d], (a * (rows + 1) + r) * 3)
    }
    let k = 0
    for (let r = rows - 1; r >= 0; r--) for (let a = 0; a < cols; a++) { const i = a * (rows + 1) + r, j = i + rows + 1; index.set([i, j, i + 1, i + 1, j, j + 1], k); k += 6 }
    const ground = new T.BufferGeometry(); ground.setAttribute('position', new T.BufferAttribute(at, 3)); ground.setIndex(new T.BufferAttribute(index, 1))
    const over = { depthTest: false, depthWrite: false, side: T.DoubleSide, transparent: true, uniforms: this.uniforms }
    const rock = new T.ShaderMaterial({ ...over, vertexShader: `precision highp float; ${shared} varying vec3 vAt; void main() { vAt = position; gl_Position = place(position); }`, fragmentShader: `precision highp float; precision highp sampler2D; ${noiseGlsl} ${lightGlsl}
varying vec3 vAt; uniform sampler2D uSlopes; uniform float uEyeUp, uShown, uMirror;
vec3 slopeAt(vec2 p, float half_, float row) {
  vec2 at = clamp(p / half_ * .5 + .5, .002, .998); at.x /= 3.; at.y = (at.y + row) * .5;
  return vec3(texture2D(uSlopes, at).r, texture2D(uSlopes, at + vec2(1. / 3., 0.)).r, texture2D(uSlopes, at + vec2(2. / 3., 0.)).r) * 2. - 1.;
}
void main() {
  float flat_ = length(vAt.xz), dist = length(vec3(vAt.x, vAt.y - uEyeUp, vAt.z)), edge = max(abs(vAt.x), abs(vAt.z));
  vec3 k = mix(slopeAt(vAt.xz, 6500., 0.), slopeAt(vAt.xz, 45000., 1.), smoothstep(5600., 6300., edge)); vec2 s = k.xy;
  float shore = clamp(k.z / max(fwidth(k.z), .02) + .5, 0., 1.); if (shore <= 0.) discard;
  vec3 n = vec3(s.x, sqrt(max(.02, 1. - dot(s, s))), -s.y), p = vAt;
  float fine = smoothstep(7000., 1200., dist), mid = smoothstep(26000., 6000., dist);
  float a = noise(p / 240.), b = noise(p / 74.), c = noise(p / 23.), e = noise(p / 6.); vec2 m = noise2(p / 58. + 7.) - .5, o = noise2(p / 15. + 3.) - .5;
  n = normalize(n + vec3(m.x, 0., m.y) * .5 * mid + vec3(o.x, 0., o.y) * .5 * fine);
  // Snow stays where it is not too steep; bare rock shows on the walls; birch scrub darkens the lower slopes.
  float steep = 1. - sqrt(max(.02, 1. - dot(s, s))), snow = 1. - smoothstep(.17, .36, steep + (b - .5) * .16 * mid + (c - .5) * .24 * mid + (e - .5) * .14 * fine);
  float wood = smoothstep(230., 50., vAt.y + (a - .5) * 190.) * (1. - smoothstep(.12, .3, steep)) * smoothstep(.36, .62, c * .55 + e * .35 + b * .2) * mid;
  vec3 skin = mix(vec3(.045, .048, .056), vec3(.72, .76, .82), snow); skin = mix(skin, vec3(.07, .072, .078), wood * .85);
  vec3 light = fallOn(n);
  float up = (vAt.y - uEyeUp) / dist, air = 1. - exp(-dist / 30000.);
  vec3 col = mix(skin * light, paleAir(max(up, 0.)) + skyFrom(vec3(vAt.x / flat_, .12, vAt.z / flat_), 4.) * .06, air * exp(-uEyeUp / 9000.));
  gl_FragColor = vec4(col, uShown * shore * (1. - smoothstep(30000., 44000., flat_)));
}` })
    this.things.push(ground, rock)
    const g = new T.Mesh(ground, rock); g.frustumCulled = false; this.scene.add(g)
    this.water()
    this.lamps(heights)
  }

  /** Houses along the shore. Where they stand is made up; that people live along this shore is not. */
  private lamps(heights: Float32Array) {
    const at: number[] = [], look: number[] = []; let s = 7; const roll = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    for (let i = 0; i < 5000 && at.length < 62 * 3; i++) {
      const a = Math.floor((0.60 + 0.34 * roll()) * DIRECTIONS), r = 118 + Math.floor(72 * roll() ** 0.8), h = heights[a * RINGS + r]; if (h < 4 || h > 34 || heights[a * RINGS + r - 2] > 3) continue
      const angle = (a / DIRECTIONS) * 2 * Math.PI, d = NEAREST * REACH ** (r / (RINGS - 1)); at.push(Math.sin(angle) * d, h + 4, -Math.cos(angle) * d); look.push(0.4 + roll() ** 2 * 1.6, roll())
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('look', new T.Float32BufferAttribute(look, 2))
    const m = new T.ShaderMaterial({ ...adding, depthTest: false, depthWrite: false, uniforms: this.uniforms, vertexShader: `precision highp float; ${shared} attribute vec2 look; varying vec3 vColour; uniform float uShown, uDot; void main() { gl_Position = place(position); float far = length(position - vec3(0., uEyeUp, 0.)), near = clamp(1600. / far, .25, 1.8); gl_PointSize = uDot * (2.2 + 2.6 * near * look.x); vColour = mix(vec3(1., .52, .2), vec3(1., .8, .52), look.y) * look.x * near * 2.2 * uShown; }`, fragmentShader: 'varying vec3 vColour; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColour * exp(-r * r * 4.) * step(r, 1.), 1.); }' })
    this.things.push(g, m); const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 2; this.scene.add(p)
  }

  private water() {
    const g = new T.RingGeometry(0.5, 1, 128, 48); g.rotateX(-Math.PI / 2)
    const p = g.attributes.position as T.BufferAttribute
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), d = 60000 ** ((r - 0.5) * 2) - 1; p.setXYZ(i, (p.getX(i) / r) * d, 0, (p.getZ(i) / r) * d) }
    const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, side: T.DoubleSide, transparent: true, uniforms: this.uniforms, vertexShader: `precision highp float; ${shared} varying vec3 vAt; void main() { vAt = position; gl_Position = place(position); }`, fragmentShader: `precision highp float; precision highp sampler2D; ${noiseGlsl} ${lightGlsl}
varying vec3 vAt; uniform sampler2D uMirrored, uRipples; uniform float uEyeUp, uTime, uShown, uSea; uniform mat4 uClip;
vec2 ripple(vec2 p) {
  float t = uTime; mat2 turn = mat2(.8, .6, -.6, .8); vec2 g = (texture2D(uRipples, p / 41. + t * vec2(.012, -.005)).rg - .5) * 1.; p = turn * p;
  g += (texture2D(uRipples, p / 17. - t * vec2(.026, .012)).rg - .5) * .95; p = turn * p;
  g += (texture2D(uRipples, p / 6.3 + t * vec2(-.05, .04)).rg - .5) * .85; p = turn * p;
  return (g + (texture2D(uRipples, p / 2.1 + t * vec2(.10, .09)).rg - .5) * .6) * .024;
}
vec3 mirrored(vec3 r, float blur) { vec4 q = uClip * vec4(r.x, -r.y, r.z, 0.); vec2 at = q.xy / q.w * .5 + .5; return textureLod(uMirrored, clamp(at, .002, .998), blur).rgb; }
void main() {
  vec3 v = vec3(vAt.x, -uEyeUp, vAt.z); float dist = length(v); v /= dist;
  float breeze = smoothstep(.3, .75, noise(vec3(vAt.xz / vec2(240., 80.), uTime * .012)));
  vec2 g = ripple(vAt.xz) * mix(.6, 1.7, breeze) * uSea;
  vec3 n = normalize(vec3(-g.x, 1., -g.y)), r = reflect(v, n); r.y = abs(r.y) + .002;
  // Waves too small to draw smear the picture up and down.
  float rough = mix(.010, .034, breeze) * uSea * smoothstep(2., 90., dist), grain = (hash3(vec3(gl_FragCoord.xy, 3.)) - .5) * .7, blur = 1.7 * smoothstep(20., 300., dist); vec3 c = vec3(0.); float sum = 0.;
  if (uEyeUp < 900.) for (int i = 0; i < 9; i++) { float k = (float(i) + grain) / 4. - 1., w = exp(-2.2 * k * k); vec3 q = r; q.y = abs(q.y + k * rough * 3.2) + .001; q.x += k * rough * .22 * (fract(float(i) * .5) > .2 ? 1. : -1.); c += w * mirrored(normalize(q), blur); sum += w; }
  else { c = skyFrom(r, 2.5) + paleAir(r.y); sum = 1.; }
  c /= sum;
  float glance = clamp(dot(n, -v), 0., 1.), mirror = .02 + .98 * pow(1. - glance, 5.); mirror = mix(mirror, min(mirror * 1.35 + .05, 1.), .6);
  c = c * mirror * .94 + (vec3(.0009, .0024, .0036) + fallOn(vec3(0., 1., 0.)) * vec3(.004, .013, .015)) * (1. - mirror);
  gl_FragColor = vec4(c, uShown * (1. - smoothstep(30000., 44000., length(vAt.xz))));
}` })
    this.things.push(g, m)
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; this.sea.add(mesh)
  }

  /** `east`, `up` and `north` are the axes of the local frame, seen from the magnetic one. */
  aim(v: View, east: T.Vector3, north: T.Vector3) {
    const local = (a: T.Vector3) => new T.Vector3(a.dot(east), a.dot(v.up), -a.dot(north)), r = local(v.right), o = local(v.over), a = local(v.ahead), sx = 1 / (v.slope * v.aspect), sy = 1 / v.slope, n = 0.25, f = 4000
    // x, y as in view.ts; depth for the things close by.
    this.uniforms.uClip.value.set(r.x * sx + a.x * v.shift.x, r.y * sx + a.y * v.shift.x, r.z * sx + a.z * v.shift.x, 0, o.x * sy + a.x * v.shift.y, o.y * sy + a.y * v.shift.y, o.z * sy + a.z * v.shift.y, 0,
      (a.x * (f + n)) / (f - n), (a.y * (f + n)) / (f - n), (a.z * (f + n)) / (f - n), (-2 * f * n) / (f - n), a.x, a.y, a.z, 0)
    this.uniforms.uEyeUp.value = Math.max(EYE, v.height * 1000)
  }
  draw(gl: T.WebGLRenderer, mirror = false) {
    this.uniforms.uMirror.value = mirror ? 1 : 0
    if (!mirror) gl.render(this.sea, this.camera)
    gl.render(this.scene, this.camera)
  }
  dispose() { this.things.forEach(t => t.dispose()) }
}
