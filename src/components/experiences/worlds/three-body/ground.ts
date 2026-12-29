/**
 * Standing on the planet: sky, mountains, lake, beach, and someone with one shadow for every sun.
 * Metres, x east, y up, z south; the eye stands above x = 0, z = 0 and looks south across the lake. The lake is at y = 0.
 */
import * as T from 'three'
import { Air, GROUND, airGlsl, skyGlsl } from './air'
import { suns } from './course'
import { starColour } from './colour'
import { DIRECTIONS, NEAREST, REACH, RINGS, grain, ringAt, ripples, skyline, type Thing } from './files'
import { comesThrough, type Moment } from './moment'
import { visibleGrid } from './visible-grid'
import { Shades, shadeGlsl } from './shade'
import { starShape } from './space'
import { Fill, adding, lightTarget } from './stage'

const RAD = Math.PI / 180
const colours = suns.map(s => starColour(s.heat))
/** Where things stand on the beach: metres ahead of the eye (south) and to its right (west), height, turn. */
const rocks: Array<[id: string, ahead: number, right: number, tall: number, turn: number]> = [
  ['spire', 24, 9.6, 5.2, 0.4], ['block', 21.5, 13.4, 2.6, 1.9], ['crag', 26.5, 6.6, 1.5, 0.3], ['slab', 18.6, 11.2, 1.7, 2.6], ['lump', 16.4, 8.3, 0.62, 1.1], ['lump', 21.8, 8.2, 0.5, 4.1], ['block', 11.2, 6.9, 0.55, 3.3], ['slab', 12.8, -3.4, 0.9, 0.7],
  ['crag', 23.8, -7.5, 1.7, 2.2], ['lump', 22.4, -4.6, 0.7, 5.2], ['block', 26, -12.5, 2.2, 0.8], ['lump', 9.2, -1.7, 0.24, 2.2], ['lump', 8.1, 3.6, 0.2, 0.2], ['slab', 14.9, 5.3, 0.42, 5.5], ['lump', 11.7, 1.1, 0.16, 3.6], ['crag', 17.8, -9.6, 0.8, 4.4], ['lump', 19.4, 3.4, 0.35, 2.9], ['lump', 25.9, 3.6, 0.55, 0.9],
  ['block', -7, 6, 1.4, 0.6], ['crag', -12, -5, 2.4, 2.9], ['spire', -22, 11, 4.4, 2.2], ['slab', 2, -9, 1.5, 1.2], ['lump', -3, 4.4, 0.4, 0.5], ['crag', 4, 13, 1.9, 5.1], ['block', -19, -14, 3.1, 1.5], ['slab', -9, 16, 2.4, 4.0],
]
export const figure = { ahead: 25.2, right: 0.3, turn: 0.18 }
/** Middle of the part of the beach whose shadows are drawn. */
const MIDDLE = new T.Vector3(-4, 1.2, 14)

function dice(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const cells = (() => { const roll = dice(5); return new Float32Array(64 * 64).map(() => roll() * 2 - 1) })()
function bump(x: number, z: number) { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), at = (a: number, b: number) => cells[(((b % 64) + 64) % 64) * 64 + (((a % 64) + 64) % 64)]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w }
/** Height of the beach above the lake. */
export function beach(x: number, z: number) {
  const line = 29 + 2.6 * Math.sin(x * 0.13 + 1) + 1.4 * Math.sin(x * 0.31 + 0.4) - Math.max(0, Math.abs(x + 4) - 22) * 0.5, inland = line - z
  const rise = inland < 0 ? inland * 0.12 : 1.5 * (1 - Math.exp(-inland / 13)) + Math.max(0, inland - 30) * 0.01
  return rise + (0.2 * bump(x / 6.5, z / 6.5) + 0.06 * bump(x / 1.9 + 9, z / 1.9)) * Math.min(1, Math.max(0.15, inland / 9))
}
export const EYE = beach(0, 0) + 2.3

const noiseGlsl = /* glsl */`
uniform sampler2D uNoise;
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 v = textureLod(uNoise, (i.xz + vec2(37., 17.) * i.y + f.xz + .5) / 256., 0.).rg; return mix(v.y, v.x, f.y); }
/** Jumps from one layer to the next, like beds of rock. */
float beds(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 v = textureLod(uNoise, (i.xz + vec2(37., 17.) * i.y + f.xz + .5) / 256., 0.).rg; return mix(v.x, v.y, f.y); }
float flatNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / 256., 0.).b; }`
const lightGlsl = /* glsl */`${skyGlsl}
uniform sampler2D uAround; uniform vec3 uWay[3], uLight[3], uFall[3]; uniform float uFrost, uDry, uDark;
/** Light from the whole sky on a surface facing n, divided by pi. */
vec3 fallOn(vec3 n) { vec3 q = n * n; return texelFetch(uAround, ivec2(n.x > 0. ? 0 : 1, 0), 0).rgb * q.x + texelFetch(uAround, ivec2(n.y > 0. ? 2 : 3, 0), 0).rgb * q.y + texelFetch(uAround, ivec2(n.z > 0. ? 4 : 5, 0), 0).rgb * q.z + uDark * vec3(.085, .11, .175) * (.6 + .4 * n.y); }
/** Air between here and something this many metres away. */
vec3 haze(vec3 c, vec3 d, float far) { vec3 clear = exp(-far * vec3(1.5e-5, 2.2e-5, 3.6e-5)); return c * clear + skyAt(normalize(vec3(d.x, .03, d.z))) * (1. - clear); }`

export class Ground {
  readonly air = new Air()
  readonly shades: Shades
  readonly camera = new T.PerspectiveCamera(50, 1.6, 0.2, 400)
  readonly uniforms
  private far = new T.Scene()
  private near = new T.Scene()
  private stars = new T.Scene()
  private farCamera = new T.PerspectiveCamera(50, 1.6, 8, 90000)
  private mirror = lightTarget(2, 2, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  private mirrorScene = new T.Scene()
  private landInView!: ReturnType<typeof visibleGrid>
  private shoreInView!: ReturnType<typeof visibleGrid>
  private backdrop: Fill
  private glare: Fill
  private line: Float32Array
  private things: Array<{ dispose(): void }> = []

  constructor(heights: Float32Array, kinds: Map<string, Thing>, pictures: { slopes: T.Texture; sand: T.Texture; crust: T.Texture }, light: boolean) {
    this.line = skyline(heights, EYE)
    this.shades = new Shades(light ? 1024 : 2048, light ? 7 : 14)
    for (const p of [pictures.sand, pictures.crust]) { p.wrapS = p.wrapT = T.ClampToEdgeWrapping; p.minFilter = T.LinearFilter; p.generateMipmaps = false; p.flipY = false; p.colorSpace = T.NoColorSpace; p.needsUpdate = true }
    pictures.slopes.flipY = false; pictures.slopes.minFilter = T.LinearMipmapLinearFilter; pictures.slopes.anisotropy = 4; pictures.slopes.colorSpace = T.NoColorSpace; pictures.slopes.needsUpdate = true
    const sand = quarters(pictures.sand), crust = quarters(pictures.crust); this.things.push(sand, crust, pictures.slopes)
    const three = () => [new T.Vector3(), new T.Vector3(), new T.Vector3()]
    this.uniforms = {
      ...this.air.uniforms, ...this.shades.uniforms, uNoise: { value: grain() }, uRipples: { value: ripples() }, uSand: { value: sand }, uCrust: { value: crust }, uSlopes: { value: pictures.slopes }, uMirror: { value: this.mirror.texture }, uFall: { value: three() }, uSeen: { value: new T.Vector3() },
      uFrost: { value: 0 }, uDry: { value: 0 }, uTime: { value: 0 }, uClouds: { value: 0.6 }, uDark: { value: 0 }, uRay: { value: new T.Matrix4() }, uTurn: { value: new T.Matrix3() }, uClip: { value: new T.Matrix4() }, uFlip: { value: 1 }, uGlare: { value: new T.Vector3() }, uPixel: { value: 1 },
    }
    this.backdrop = this.paintSky(); this.glare = this.paintGlare()
    this.mountains(heights, light); this.lake(); this.shore(kinds, light); this.night()
  }

  /** Share of the sun's disc above the skyline, 0 to 1. */
  clearOf(lift: number, azimuth: number, wide: number) {
    const x = (azimuth / 360) * DIRECTIONS, i = Math.floor(x), f = x - i, edge = this.line[((i % DIRECTIONS) + DIRECTIONS) % DIRECTIONS] * (1 - f) + this.line[(i + 1) % DIRECTIONS] * f
    const s = T.MathUtils.clamp((lift - edge) / Math.max(wide, 0.05) + 0.5, 0, 1); return s * s * (3 - 2 * s)
  }

  /** Light on the beach, as a share of a clear Earth noon. Sets how long the shutter stays open. */
  brightness(m: Moment) {
    let sum = 0; for (const s of m.suns) { const e = s.light / 1361, c = colours[m.suns.indexOf(s)]; sum += e * c[1] * (Math.max(0, s.way[2]) * comesThrough(s.lift) * this.clearOf(s.lift, s.azimuth, s.wide) + 0.13 * Math.max(0, s.way[2]) ** 0.7 + 0.014 * Math.exp(Math.min(0, s.lift) * 1.02 - Math.max(0, -s.lift - 6) * 0.35)) }
    return sum
  }

  resize(width: number, height: number, detail: number) { this.mirror.setSize(Math.max(2, Math.round(width * detail)), Math.max(2, Math.round(height * detail))); this.uniforms.uPixel.value = height }

  /** Hands a moment to every shader. `open` is how long the shutter is open. */
  set(m: Moment, open: number, height: number) {
    const u = this.uniforms, { frame } = m
    m.suns.forEach((s, k) => {
      const [r, g, b] = colours[k], e = (s.light / 1361) * open; u.uWay.value[k].set(s.way[0], s.way[2], -s.way[1]); u.uLight.value[k].set(r * e, g * e, b * e)
      const seen = this.clearOf(s.lift, s.azimuth, s.wide); u.uSeen.value.setComponent(k, seen); u.uHalf.value.setComponent(k, (s.wide / 2) * RAD)
      // The same loss in the air as in air.ts, without the picture: thickness of the air towards the sun.
      const h = Math.max(s.lift, -0.5), thick = 1 / (Math.sin(Math.max(h, 0) * RAD) + 0.50572 * (h + 6.07995) ** -1.6364), low = T.MathUtils.smoothstep(s.lift, -0.9, 0.3), lost = [0.0545, 0.117, 0.2735].map(x => Math.exp(-x * thick) * low)
      u.uFall.value[k].set(r * e * lost[0], g * e * lost[1], b * e * lost[2]).multiplyScalar(seen)
    })
    // From directions in space to directions at our feet: rows are east, up and south.
    u.uTurn.value.set(...frame.east, ...frame.up, ...(frame.north.map(v => -v) as [number, number, number]))
    this.height = height
  }
  private height = 0.002

  draw(gl: T.WebGLRenderer, target: T.WebGLRenderTarget, before?: () => void) {
    const u = this.uniforms, { camera, farCamera, mirror } = this
    this.air.draw(gl, Math.max(this.height, 0.002)); this.shades.draw(gl, u.uWay.value, MIDDLE)
    farCamera.position.copy(camera.position); farCamera.quaternion.copy(camera.quaternion); farCamera.fov = camera.fov; farCamera.aspect = camera.aspect; farCamera.view = camera.view; farCamera.near = 8 + this.height * 60; farCamera.far = 90000 + this.height * 5000; farCamera.updateProjectionMatrix(); farCamera.updateMatrixWorld()
    const turnOnly = new T.Matrix4().extractRotation(farCamera.matrixWorldInverse); u.uClip.value.copy(farCamera.projectionMatrix).multiply(turnOnly); u.uRay.value.copy(u.uClip.value).invert()
    this.landInView(farCamera)
    this.shoreInView(camera)
    gl.setClearColor(0, 0)
    u.uFlip.value = -1; gl.setRenderTarget(mirror); gl.clear(true, false, false); gl.render(this.mirrorScene, farCamera); u.uFlip.value = 1
    gl.setRenderTarget(target); before?.(); this.backdrop.draw(gl)
    if (u.uDark.value > 0.01) gl.render(this.stars, farCamera)
    gl.render(this.far, farCamera); gl.clearDepth(); gl.render(this.near, camera); this.glare.draw(gl)
  }

  /** The whole sky with the suns in it and thin cloud ten kilometres up. */
  private paintSky() {
    return new Fill(/* glsl */`${airGlsl}${noiseGlsl}${skyGlsl} varying vec2 vUv; uniform mat4 uRay; uniform mat3 uTurn; uniform sampler2D uThrough, uAgain; uniform vec3 uWay[3], uLight[3], uHalf; uniform float uTime, uClouds, uDark, uUp;
vec3 through(float r, float mu) { return texture2D(uThrough, vec2(mu * .5 / (.18 + abs(mu)) * 1.18 + .5, sqrt(clamp((r - GROUND) / (TOP - GROUND), 0., 1.)))).rgb; }
float cloudAt(vec2 p) {
  p += vec2(uTime * .02, uTime * .006); vec2 q = mat2(.88, .47, -.47, .88) * p; float bend = flatNoise(q * .035), sum = 0., size = .5; vec2 s = vec2(q.x * .05, q.y * .17) + bend * 1.6;
  for (int i = 0; i < 5; i++) { sum += size * flatNoise(s); s = mat2(.8, -.6, .6, .8) * s * 2.13 + 3.1; size *= .53; }
  return smoothstep(.47, .86, sum + (flatNoise(p * .012 + 4.) - .5) * .42);
}
void main() {
  vec4 q = uRay * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz), c = skyAt(d); float r = GROUND + max(uUp, .002);
  if (uDark > .01) {
    // The glow of a galaxy seen from inside, with dark dust across its middle.
    vec3 s = d * uTurn; float away = dot(s, normalize(vec3(.62, -.31, .72))) + (noise(s * 3.1) - .5) * .16, band = exp(-pow(away * 4.6, 2.)), wisps = noise(s * 6. + 3.) * .45 + noise(s.yzx * 14.) * .3 + noise(s.zxy * 31.) * .25, dust = exp(-pow((away + (noise(s * 5.) - .5) * .2) * 11., 2.)) * smoothstep(.3, .7, noise(s * 8. + 7.) * .6 + noise(s * 21.) * .4);
    vec3 t = through(r, d.y); t = mix(vec3(dot(t, vec3(.3, .4, .3))), t, .35);
    c += uDark * t * (mix(vec3(.55, .68, 1.), vec3(1., .86, .74), smoothstep(.45, .75, band * wisps)) * band * smoothstep(.18, .8, wisps) * .42 * (1. - .82 * dust) + vec3(.026, .036, .062) + vec3(.02, .034, .04) * exp(-max(d.y, 0.) * 7.));
  }
  vec3 discs = vec3(0.);
  for (int k = 0; k < 3; k++) {
    float off = atan(length(cross(d, uWay[k])), dot(d, uWay[k])), half_ = uHalf[k], soft = max(fwidth(off), 1e-5); if (off > half_ + soft * 2.) continue;
    float x = clamp(off / half_, 0., 1.), rim = sqrt(max(0., 1. - x * x)), body = 1.;
    // Slow boiling on a disc big enough to see it.
    if (half_ > .02) { vec3 a = normalize(cross(uWay[k], vec3(0., 1., .01))), b = cross(a, uWay[k]); vec2 g = vec2(dot(d, a), dot(d, b)) / half_; vec3 at = vec3(g, rim) * 9.; body = .82 + .5 * noise(at * 1.9 + uTime * .2) * noise(at * .6 + 4.) + .1 * noise(at * 5.); }
    // Every disc is shown through a dark filter, or it would only be white.
    vec3 tint = uLight[k] / max(uLight[k].r, 1e-9), bright = min(uLight[k] / (PI * half_ * half_), vec3(4e3)); bright = min(bright, mix(tint * 60., tint * tint * 4.4, smoothstep(.018, .05, half_))); discs = mix(discs, bright * (.42 + .58 * rim) * body * through(r, d.y), smoothstep(half_ + soft, half_ - soft, off));
  }
  float up = d.y, veil = 0.; if (uClouds > .01 && up > .012 && uUp < 9.) {
    float t = toBall(r, up, GROUND + 9.5); vec2 p = d.xz * t; float dense = cloudAt(p) * uClouds * smoothstep(210., 60., t); veil = dense * .62;
    vec3 lit = vec3(0.); for (int k = 0; k < 3; k++) { float cs = dot(d, uWay[k]), g = .62, fwd = (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * cs, 1.5)); lit += uLight[k] * (through(GROUND + 9.5, uWay[k].y) * (fwd * 1.25 + .07) + texture2D(uAgain, vec2(clamp(uWay[k].y * .5 + .5, .016, .984), .1)).rgb * 1.6); }
    vec3 clear = exp(-t * vec3(.0022, .0042, .0088)); c = mix(c, c * (1. - clear) + lit * clear, veil);
  }
  gl_FragColor = vec4(c + min(discs, vec3(60.)) * (1. - veil * .8), 1.);
}`, this.uniforms)
  }

  /** Light spread inside the eye or the lens: every sun lays a veil over the whole picture, over the dark land too. */
  private paintGlare() {
    return new Fill(/* glsl */`varying vec2 vUv; uniform mat4 uRay; uniform vec3 uWay[3], uFall[3], uHalf, uGlare;
void main() {
  vec4 q = uRay * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz), sum = vec3(0.);
  for (int k = 0; k < 3; k++) { if (uFall[k].r <= 0.) continue; float off = degrees(atan(length(cross(d, uWay[k])), dot(d, uWay[k]))), x = max(0., off - degrees(uHalf[k]) * .8);
    // The usual fall of glare with the square of the angle, and a tight halo close in.
    sum += uFall[k] * (.62 / (x * x + 1.1) + .05 * exp(-x * .11)); }
  gl_FragColor = vec4(sum * uGlare.x, 1.);
}`, this.uniforms, adding)
  }

  private mountains(heights: Float32Array, light: boolean) {
    const skip = light ? 2 : 1, cols = DIRECTIONS / skip, rows = Math.floor((RINGS - 1) / skip), at = new Float32Array((cols + 1) * (rows + 1) * 3), index = new Uint32Array(cols * rows * 6)
    for (let a = 0; a <= cols; a++) for (let r = 0; r <= rows; r++) {
      const ring = Math.min(RINGS - 1, r * skip), angle = (a / cols) * 2 * Math.PI, d = ringAt(ring), h = heights[((a * skip) % DIRECTIONS) * RINGS + ring]
      at.set([Math.sin(angle) * d, h - (d * d) / 1.2742e7, -Math.cos(angle) * d], (a * (rows + 1) + r) * 3)
    }
    let k = 0; for (let a = 0; a < cols; a++) for (let r = 0; r < rows; r++) { const i = a * (rows + 1) + r, j = i + rows + 1; index.set([i, i + 1, j, i + 1, j + 1, j], k); k += 6 }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setIndex(new T.BufferAttribute(index, 1))
    const make = (mirrored: boolean) => new T.ShaderMaterial({ uniforms: this.uniforms, side: T.DoubleSide, vertexShader: `varying vec3 vAt; uniform float uFlip; void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position.x, position.y * uFlip, position.z, 1.); }`, fragmentShader: `precision highp float; precision highp sampler2D; ${noiseGlsl}${lightGlsl}
varying vec3 vAt; uniform sampler2D uSlopes;
vec2 slopeAt(vec2 p, float half_, float row) { vec2 at = clamp(p / half_ * .5 + .5, .002, .998); at.x *= .5; at.y = (at.y + row) * .5; return vec2(texture2D(uSlopes, at).r, texture2D(uSlopes, at + vec2(.5, 0.)).r) * 2. - 1.; }
void main() {
  ${mirrored ? 'if (vAt.y < 0.) discard;' : ''}
  float edge = max(abs(vAt.x), abs(vAt.z)), far = length(vAt); vec2 s = mix(slopeAt(vAt.xz, 11000., 0.), slopeAt(vAt.xz, 45000., 1.), smoothstep(9500., 10800., edge)); vec3 p = vAt;
  float a = noise(p / 310.), b = noise(p / 83.), c = noise(p / 24.), fine = smoothstep(14000., 3000., far);
  vec3 n = normalize(vec3(s.x, sqrt(max(.03, 1. - dot(s, s))), -s.y) * vec3(1.25, 1., 1.25) + (vec3(b, .5, noise(p / 83. + 9.)) - .5) * .55 + (vec3(c, .5, noise(p / 24. + 5.)) - .5) * .4 * fine);
  float steep = 1. - n.y, layer = beds(vec3(p.x / 900., (p.y + a * 60.) / 34., p.z / 900.));
  vec3 skin = mix(vec3(.30, .235, .185), vec3(.17, .145, .13), smoothstep(.12, .5, steep + (b - .5) * .3)); skin *= .72 + .5 * layer; skin = mix(skin, vec3(.33, .29, .25), smoothstep(1500., 2300., p.y + a * 500.) * .5);
  // Old snow stays high up in the gullies; a cold spell covers everything that is not a wall.
  float white = smoothstep(.62, .3, steep + (c - .5) * .25 + (b - .5) * .2) * clamp(smoothstep(1250., 2150., p.y + (a - .5) * 900.) * .85 * (1. - uDry) + uFrost * 1.2, 0., 1.); skin = mix(skin, vec3(.78, .8, .84), white);
  vec3 lit = fallOn(n); for (int k = 0; k < 3; k++) lit += uFall[k] * max(0., dot(n, uWay[k])) * .3183;
  gl_FragColor = vec4(haze(skin * lit, vAt / far, far * 1.15), 1.);
}` })
    const near = make(false), far = make(true); this.things.push(g, near, far)
    this.landInView = visibleGrid(g, cols, rows, cols / 32, 8, true)
    const m = new T.Mesh(g, [near]), n = new T.Mesh(g, [far]); m.frustumCulled = n.frustumCulled = false; this.far.add(m); this.mirrorScene.add(n)
  }

  /** Water, ice when it is cold for long, a crust of salt when it has boiled away. */
  private lake() {
    const g = new T.RingGeometry(0.5, 1, 128, 60); g.rotateX(-Math.PI / 2); const p = g.attributes.position as T.BufferAttribute
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), d = 14 + 40000 * ((r - 0.5) * 2) ** 5; p.setXYZ(i, (p.getX(i) / r) * d, (-d * d) / 1.2742e7, (p.getZ(i) / r) * d) }
    const m = new T.ShaderMaterial({ uniforms: this.uniforms, side: T.DoubleSide, vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `precision highp float; precision highp sampler2D; ${noiseGlsl}${lightGlsl}${shadeGlsl}
varying vec3 vAt; uniform sampler2D uRipples, uMirror, uCrust; uniform mat4 uClip; uniform float uTime;
vec2 ripple(vec2 p, float calm) {
  float t = uTime; mat2 turn = mat2(.8, .6, -.6, .8); vec2 g = (texture2D(uRipples, p / 37. + t * vec2(.008, -.004)).rg - .5) * 1.1; p = turn * p;
  g += (texture2D(uRipples, p / 14. - t * vec2(.018, .009)).rg - .5) * .9; p = turn * p; g += (texture2D(uRipples, p / 5.1 + t * vec2(-.04, .035)).rg - .5) * .7; p = turn * p;
  return (g + (texture2D(uRipples, p / 1.7 + t * vec2(.09, .08)).rg - .5) * .5) * .03 * calm;
}
vec3 mirrored(vec3 r, float blur) { vec4 q = uClip * vec4(r.x, -r.y, r.z, 0.); vec2 at = q.xy / q.w * .5 + .5; vec4 land = textureLod(uMirror, clamp(at, .002, .998), blur); return mix(skyAt(normalize(vec3(r.x, max(r.y, .012), r.z))) + uDark * vec3(.03, .042, .068), land.rgb / max(land.a, .001), land.a); }
void main() {
  vec3 v = vAt - cameraPosition; float far = length(v); v /= far; float patches = flatNoise(vAt.xz * .021) * .6 + flatNoise(vAt.xz * .13) * .4;
  float ice = smoothstep(.02, .12, uFrost - patches * .5 * (1. - uFrost)), salt = smoothstep(.02, .14, uDry - patches * .55 * (1. - uDry)), wind = .55 + .9 * smoothstep(.35, .75, flatNoise(vAt.xz * vec2(.004, .012) + uTime * .004));
  vec2 g = ripple(vAt.xz, wind * (1. - ice * .93)); vec3 n = normalize(vec3(-g.x, 1., -g.y)), r = reflect(v, n); r.y = abs(r.y);
  float cosv = clamp(-dot(v, n), .02, 1.), fresnel = .02 + .98 * pow(1. - cosv, 5.) * mix(1., .55, ice), rough = smoothstep(200., 4000., far);
  vec3 c = mirrored(r, 1. + 1.6 * rough + ice * 2.5) * fresnel + fallOn(vec3(0., 1., 0.)) * vec3(.012, .03, .034) * (1. - fresnel);
  // Each sun lays a path of sparks towards us: ripples that happen to tilt the right way.
  for (int k = 0; k < 3; k++) {
    if (uFall[k].r <= 0.) continue; vec3 h = normalize(uWay[k] - v); vec2 tilt = h.xz / h.y + g; float spread = (.0011 + .0042 * wind * mix(.4, 1., rough)) * mix(1., .5, ice) + uHalf[k] * uHalf[k] * .25, p = exp(-dot(tilt, tilt) / (2. * spread)) / (6.2832 * spread), f = .02 + .98 * pow(1. - clamp(dot(h, uWay[k]), 0., 1.), 5.);
    c += min(uFall[k] * p * f / (4. * max(-v.y, .012) * pow(h.y, 4.)), vec3(14.) * (uFall[k] / max(uFall[k].r, 1e-4)));
  }
  if (ice + salt > .001) {
    float sh[3]; float turn = speckle(gl_FragCoord.xy) * 6.283; vec3 lit = fallOn(vec3(0., 1., 0.)); for (int k = 0; k < 3; k++) lit += uFall[k] * max(0., uWay[k].y) * .3183 * (far < 40. ? shadeOf(k, vAt, turn) : 1.);
    vec4 k1 = texture2D(uCrust, fract(vAt.xz / 5.5)), k2 = texture2D(uCrust, fract(mat2(.8, .6, -.6, .8) * vAt.xz / 23.)); float cracks = smoothstep(.3, .75, mix(k2.b, k1.b, smoothstep(60., 10., far))), snow = smoothstep(.42, .62, flatNoise(vAt.xz * .05 + 3.) * .6 + flatNoise(vAt.xz * .33) * .4);
    vec3 icy = mix(vec3(.3, .42, .5), vec3(.8, .83, .86), max(snow, (1. - cracks) * .5)) * lit; c = mix(c, icy + c * .6 * (1. - snow), ice * .93);
    c = mix(c, vec3(.62, .53, .45) * (.55 + .5 * cracks) * lit, salt);
  }
  gl_FragColor = vec4(haze(c, v, far), 1.);
}` })
    this.things.push(g, m); const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; this.far.add(mesh)
  }

  private shore(kinds: Map<string, Thing>, light: boolean) {
    const solid = 'varying vec3 vAt, vFace; varying float vSkin, vNear; attribute float skin, near; void main() { vAt = position; vFace = normal; vSkin = skin; vNear = near; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }'
    const head = `precision highp float; precision highp sampler2D; ${noiseGlsl}${lightGlsl}${shadeGlsl}
varying vec3 vAt, vFace; varying float vSkin, vNear; uniform sampler2D uSand;
vec3 suns(vec3 n, vec3 at) { vec3 sum = vec3(0.); float turn = speckle(gl_FragCoord.xy) * 6.283; for (int k = 0; k < 3; k++) { float c = dot(n, uWay[k]); if (c > 0. && uFall[k].r > 0.) sum += uFall[k] * c * .3183 * shadeOf(k, at, turn); } return sum; }`
    // The beach, finer near the eye and around the figure.
    const n = light ? 150 : 260, spread = (t: number) => Math.sign(t) * (Math.abs(t) * 26 + Math.abs(t) ** 4 * 74), points: number[] = [], faces: number[] = [], close: number[] = []
    const stands = rocks.map(([, ahead, right, tall]) => [-right, ahead, tall] as const)
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = spread((i / n) * 2 - 1) - 3, z = spread((j / n) * 2 - 1) + 9; points.push(x, beach(x, z), z)
      let c = 0; for (const [a, b, tall] of stands) { const d = Math.hypot(x - a, z - b) / tall; if (d < 1.6) c = Math.max(c, 1 - T.MathUtils.smoothstep(d, 0.25, 1.1)) } close.push(c * 0.75)
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; faces.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1) }
    const sand = new T.BufferGeometry(); sand.setAttribute('position', new T.Float32BufferAttribute(points, 3)); sand.setIndex(faces); sand.computeVertexNormals(); sand.setAttribute('near', new T.Float32BufferAttribute(close, 1)); sand.setAttribute('skin', new T.Float32BufferAttribute(new Float32Array(points.length / 3), 1))
    const ground = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: solid, fragmentShader: `${head}
void main() {
  float d = length(vAt - cameraPosition), soft = flatNoise(vAt.xz * .9), broad = flatNoise(vAt.xz * .17 + 2.);
  // Two sizes of the same material, turned against each other, so it never shows as tiles.
  vec4 a = texture2D(uSand, vAt.xz / 2.4), b = texture2D(uSand, mat2(.76, .65, -.65, .76) * vAt.xz / 7.3); float close = smoothstep(22., 5., d);
  vec2 g = ((a.rg - .5) * 1.5 * mix(.35, 1., close) + (b.rg - .5) * 1.7 + (vec2(soft, flatNoise(vAt.xz * .9 + 7.)) - .5) * .35); vec3 n = normalize(normalize(vFace) + vec3(g.x, 0., -g.y));
  float grain_ = mix(1., a.a * 2., .75 * mix(.5, 1., close)) * mix(1., b.a * 2., .6), wet = smoothstep(.2, .03, vAt.y + (soft - .5) * .1) * (1. - uDry) * (1. - uFrost);
  vec3 skin = mix(vec3(.50, .395, .295), vec3(.60, .515, .425), broad) * grain_; skin *= mix(1., .42, wet);
  float white = smoothstep(.1, .75, uFrost * 1.35 - .35 * soft - .25 * a.b + (n.y - .9)); skin = mix(skin, vec3(.8, .82, .86), white * .92);
  vec3 lit = fallOn(n) * (1. - vNear * .75) + suns(n, vAt), c = skin * lit, v = normalize(vAt - cameraPosition);
  if (wet > .01) { vec3 r = reflect(v, normalize(mix(vec3(0., 1., 0.), n, .25))); r.y = abs(r.y); float f = .03 + .97 * pow(1. - clamp(-v.y, 0., 1.), 5.); c += wet * skyAt(r) * f * .8; for (int k = 0; k < 3; k++) { vec3 h = normalize(uWay[k] - v); c += wet * uFall[k] * pow(max(0., dot(h, n)), 90.) * .35; } }
  gl_FragColor = vec4(c, 1.);
}` })
    this.shoreInView = visibleGrid(sand, n, n, 20, 20)
    const mesh = new T.Mesh(sand, [ground]); mesh.frustumCulled = false; this.near.add(mesh); this.things.push(sand, ground)

    const stone = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: solid, fragmentShader: `${head}
void main() {
  vec3 f = normalize(vFace), q = abs(f); q = q * q * q; q /= q.x + q.y + q.z;
  vec4 tx = texture2D(uSand, vAt.zy / 1.7), ty = texture2D(uSand, vAt.xz / 1.7), tz = texture2D(uSand, vAt.xy / 1.7), t = tx * q.x + ty * q.y + tz * q.z;
  vec3 e = vec3(.03, 0., 0.); float bed = beds(vec3(vAt.x * .5, vAt.y * 7. + noise(vAt * 1.1) * 2.6, vAt.z * .5)), bed2 = beds(vec3(vAt.x * .5, (vAt.y + .05) * 7. + noise(vAt * 1.1) * 2.6, vAt.z * .5)), chip = noise(vAt * 6.); vec3 dent = vec3(noise(vAt * 6. + e.xyy * 6.) - chip, noise(vAt * 6. + e.yxy * 6.) - chip, noise(vAt * 6. + e.yyx * 6.) - chip) * 3.;
  vec3 n = normalize(f + vec3(t.r - .5, 0., t.g - .5) * 1.7 - dent * .9 + vec3(0., (bed - bed2) * 2.2, 0.));
  float layers = beds(vec3(vAt.x * .6, vAt.y * 5. + noise(vAt * .9) * 3., vAt.z * .6)); vec3 skin = mix(vec3(.25, .19, .15), vec3(.52, .4, .3), layers * .45 + bed * .35 + noise(vAt * 1.4) * .3) * (.35 + 1.3 * t.a);
  float white = smoothstep(.25, .8, uFrost * 1.3 * smoothstep(.1, .7, n.y) - .25 * noise(vAt * 7.)); skin = mix(skin, vec3(.8, .82, .86), white * .9);
  float low = mix(.35, 1., smoothstep(0., .5, vNear)); gl_FragColor = vec4(skin * (fallOn(n) * low + suns(n, vAt)), 1.);
}` }), suit = new T.ShaderMaterial({ uniforms: this.uniforms, vertexShader: solid, fragmentShader: `${head}
void main() {
  vec3 n = normalize(normalize(vFace) + (vec3(noise(vAt * 34.), noise(vAt * 34. + 8.), noise(vAt * 34. + 17.)) - .5) * .22), v = normalize(vAt - cameraPosition); int k = int(vSkin + .5);
  vec3 skin = k == 0 ? vec3(.68, .66, .62) : k == 1 ? vec3(.24, .22, .21) : k == 2 ? vec3(.2, .19, .185) : k == 3 ? vec3(.58, .57, .55) : k == 4 ? vec3(.74, .73, .71) : vec3(.02);
  if (k == 0 && vNear > 1.44 && vNear < 1.475) skin = vec3(.72, .2, .06);
  vec3 c = skin * (fallOn(n) * mix(.5, 1., smoothstep(0., 1.2, vNear)) + suns(n, vAt)); if (k >= 4) { vec3 r = reflect(v, n); c += skyAt(normalize(vec3(r.x, abs(r.y), r.z))) * (.04 + .5 * pow(1. - abs(dot(n, v)), 4.)); }
  gl_FragColor = vec4(c, 1.);
}` })
    this.things.push(stone, suit)
    const place = (kind: Thing, x: number, z: number, y: number, size: number, turn: number, flat = 1) => {
      const m = kind.points.length / 3, at = new Float32Array(m * 3), nor = new Float32Array(m * 3), up = new Float32Array(m), c = Math.cos(turn), s = Math.sin(turn)
      for (let i = 0; i < m; i++) { const [px, py, pz] = kind.points.subarray(i * 3, i * 3 + 3), [nx, ny, nz] = kind.normals.subarray(i * 3, i * 3 + 3); at.set([x + (px * c + pz * s) * size, y + py * size * flat, z + (pz * c - px * s) * size], i * 3); nor.set([nx * c + nz * s, ny / flat, nz * c - nx * s], i * 3); up[i] = py * size * flat }
      return { at, nor, up, skins: kind.skins, corners: kind.corners }
    }
    // Everything made of one material goes to the graphics chip as one piece.
    const both = (placed: ReturnType<typeof place>[], m: T.Material) => {
      const count = placed.reduce((n, p) => n + p.up.length, 0), at = new Float32Array(count * 3), nor = new Float32Array(count * 3), up = new Float32Array(count), skins = new Float32Array(count), corners = new Uint32Array(placed.reduce((n, p) => n + p.corners.length, 0)); let v = 0, k = 0
      for (const p of placed) { at.set(p.at, v * 3); nor.set(p.nor, v * 3); up.set(p.up, v); skins.set(p.skins, v); for (const i of p.corners) corners[k++] = v + i; v += p.up.length }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('skin', new T.BufferAttribute(skins, 1)); g.setAttribute('near', new T.BufferAttribute(up, 1)); g.setIndex(new T.BufferAttribute(corners, 1)); this.things.push(g)
      const a = new T.Mesh(g, m), b = new T.Mesh(g, this.shades.caster); a.frustumCulled = b.frustumCulled = false; this.near.add(a); this.shades.scene.add(b)
    }
    const stones = rocks.map(([id, ahead, right, tall, turn]) => { const kind = kinds.get(id)!, high = kind.points.reduce((top, v, i) => (i % 3 === 1 ? Math.max(top, v) : top), 0), size = tall / high; return place(kind, -right, ahead, beach(-right, ahead) - tall * 0.09, size, turn) })
    // Small stones, the same few shapes again and again.
    const roll = dice(21), many = light ? 90 : 170, lumps = ['lump', 'slab', 'block'].map(id => kinds.get(id)!)
    for (let i = 0; i < many; i++) { const z = 3 + roll() * 27, x = -4 + (roll() - 0.5) * (14 + z * 1.5), size = 0.05 + roll() ** 3 * 0.28; if (Math.hypot(x + figure.right, z - figure.ahead) < 0.6) continue; stones.push(place(lumps[i % 3], x, z, beach(x, z) - size * 0.12, size, roll() * 6.28, 0.8)) }
    both(stones, stone)
    // Turned to face the lake; the head was made looking along −z.
    both([place(kinds.get('figure')!, -figure.right, figure.ahead, beach(-figure.right, figure.ahead) + 0.01, 1, Math.PI + figure.turn)], suit)
  }

  /** Stars of the night. Their places are made up: nobody knows where this planet would be. */
  private night() {
    const g = starShape(9000), m = new T.ShaderMaterial({ ...adding, depthTest: false, depthWrite: false, uniforms: this.uniforms, vertexShader: 'attribute vec2 look; varying vec3 vLight; uniform mat3 uTurn; uniform float uDark, uPixel, uUp; void main() { vec3 d = uTurn * position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * d, 1.); gl_Position.z = 0.; gl_PointSize = clamp(uPixel / 900., .8, 2.4) * (2.5 + 1.1 * sqrt(look.x)); vLight = mix(vec3(1., .72, .5), vec3(.7, .82, 1.), look.y) * look.x * 2.4 * uDark * exp(-.12 / max(.03, d.y) * exp(-uUp / 8.)) * smoothstep(-.02, .01, d.y + uUp * .01); }', fragmentShader: 'varying vec3 vLight; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vLight * exp(-r * r * 5.) * step(r, 1.), 1.); }' })
    this.things.push(g, m); const p = new T.Points(g, m); p.frustumCulled = false; this.stars.add(p)
  }

  dispose() { this.things.forEach(t => t.dispose()); this.uniforms.uNoise.value.dispose(); this.uniforms.uRipples.value.dispose(); this.mirror.dispose(); this.air.dispose(); this.shades.dispose(); this.backdrop.dispose(); this.glare.dispose() }
}

/** The four grey quarters of a material picture (slope east, slope north, height, brightness) become the four channels of one texture. */
function quarters(picture: T.Texture) {
  const image = picture.image as CanvasImageSource & { width: number; height: number }, size = image.width / 2, canvas = document.createElement('canvas'); canvas.width = canvas.height = size * 2
  const pen = canvas.getContext('2d', { willReadFrequently: true })!; pen.drawImage(image, 0, 0); const from = pen.getImageData(0, 0, size * 2, size * 2).data, out = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; out[i] = from[(y * size * 2 + x) * 4]; out[i + 1] = from[(y * size * 2 + x + size) * 4]; out[i + 2] = from[((y + size) * size * 2 + x) * 4]; out[i + 3] = from[((y + size) * size * 2 + x + size) * 4] }
  const t = new T.DataTexture(out, size, size); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; picture.dispose()
  return t
}
