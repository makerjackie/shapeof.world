/** What a person on Earth sees: the sky over a shallow lake with mountains, and the dry salt that is left of it later. */
import { fullVertex, program, target, use, type GL, type Program, type Target } from './gl'
import { cross, type Frame } from './stand'
import type { V3 } from './orbit'
import type { Painter, View } from './painter'

/** Highest mountain, in radians above the horizon. */
const TALL = 0.17
const noise = /* glsl */`
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`

/** Mountains all around, worked out once: how much sky each slope sees, how much air lies in between, snow, and where they are. */
const landFragment = /* glsl */`in vec2 vUv; out vec4 o; ${noise}
float ridge(vec2 p) { float s = 0., w = .5, last = 1.; for (int i = 0; i < 7; i++) { float n = 1. - abs(value(p) * 2. - 1.); n *= n; s += n * w * last; last = clamp(n * 1.6, 0., 1.); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 3.1; w *= .5; } return s; }
float land(vec2 p) { float r = length(p), a = atan(p.x, p.y), open = .30 + .70 * smoothstep(.25, 1.25, abs(a - .25)) ; float body = ridge(p * .135 + 5.3), far = smoothstep(7., 15., r) * (1. - smoothstep(40., 60., r));
  return far * (body * 3.7 - .95) * open * (.62 + .5 * value(p * .07 + 9.)); }
void main() {
  float a = (vUv.x - .5) * 6.2831853, e = vUv.y * ${TALL}; vec2 way = vec2(sin(a), cos(a)); float slope = tan(e), r = 6.5, last = 6.5; bool hit = false;
  for (int i = 0; i < 190; i++) { float h = land(way * r); if (h > slope * r + r * r * 7.8e-5) { hit = true; break; } last = r; r += .035 + (slope * r - h) * .22 + r * .004; if (r > 60.) break; }
  if (!hit) { o = vec4(0.); return; }
  for (int i = 0; i < 6; i++) { float m = (last + r) * .5; if (land(way * m) > slope * m + m * m * 7.8e-5) r = m; else last = m; }
  vec2 p = way * r; float d = .05, h = land(p); vec3 n = normalize(vec3(land(p - vec2(d, 0.)) - land(p + vec2(d, 0.)), 2. * d, land(p - vec2(0., d)) - land(p + vec2(0., d))));
  float shade = 0.; for (int i = 1; i < 5; i++) { float k = float(i) * .35; shade += clamp((land(p + way * k * -.5 + vec2(way.y, -way.x) * k * .8) - h) / k, 0., 1.) + clamp((land(p + way * k * -.5 - vec2(way.y, -way.x) * k * .8) - h) / k, 0., 1.); }
  float snow = smoothstep(.35, .85, h + (value(p * 3.) - .5) * .5) * smoothstep(.35, .7, n.y), facing = clamp(dot(n, normalize(vec3(-way.x * .7 + way.y * .5, .75, -way.y * .7 - way.x * .5))), 0., 1.);
  o = vec4(clamp((.25 + .85 * facing) * (1. - shade * .09), 0., 1.), clamp((r - 7.) / 45., 0., 1.), snow, 1.);
}`

const skyFragment = /* glsl */`in vec2 vUv; out vec4 o; ${noise}
uniform sampler2D uSky, uBlur, uMean, uLand, uFolk; uniform vec3 uRight, uOver, uAhead, uUp, uFront, uSide, uThere; uniform vec4 uLens; uniform float uWet, uSnow, uDry, uPeople, uClock, uPixel; uniform vec4 uStand;
vec3 ray(vec2 uv) { vec2 n = (uv * 2. - 1. - uLens.zw) * uLens.xy; return normalize(uAhead + uRight * n.x + uOver * n.y); }
vec2 spot(vec3 d) { return (vec2(dot(d, uRight), dot(d, uOver)) / max(dot(d, uAhead), .05) / uLens.xy + uLens.zw) * .5 + .5; }
vec3 mean_, air_;
vec3 air(float up) { float h = max(up, 0.); return mix(vec3(.0062, .0118, .0235), vec3(.0095, .0080, .0076), uDry) * (.55 + 2.4 * exp(-h * 5.) + 2.2 * exp(-h * 22.)) + mean_ * .05 * exp(-h * 7.); }
vec3 thin(float up) { float m = 1. / (max(up, 0.) + .06); return exp(-m * mix(vec3(.035, .055, .095), vec3(.07, .095, .13), uDry)); }
vec4 hills(vec3 d) { float a = atan(dot(d, uSide), dot(d, uFront)), e = asin(clamp(dot(d, uUp), -1., 1.)); if (e < 0. || e > ${TALL}) return vec4(0.); return texture(uLand, vec2(a / 6.2831853 + .5, e / ${TALL})); }
/** Light arriving from direction d above the horizon. */
vec3 heaven(vec3 d, int kind) {
  float up = dot(d, uUp); vec2 at = kind == 0 ? vUv : spot(d); vec2 in_ = smoothstep(vec2(-.02), vec2(.03), at) * smoothstep(vec2(1.02), vec2(.97), at); float inside = kind == 0 ? 1. : max(in_.x * in_.y, 0.) * step(.05, dot(d, uAhead));
  vec3 c = mix(mean_ * .5, kind == 2 ? texture(uBlur, at).rgb : texture(uSky, at).rgb, inside) * thin(up) + air(up);
  vec4 h = hills(d); if (h.a > 0.) { float k = h.a; h /= k; vec3 rock = mix(mix(vec3(.075, .080, .088), vec3(.17, .125, .09), uDry), vec3(.72, .78, .86), h.b * uSnow); vec3 lit = rock * h.r * (mean_ * .5 + vec3(.0070, .0098, .0150)); c = mix(c, mix(lit, air(.02) * .9, 1. - exp(-h.g * 1.5)), k); }
  return c;
}
/** Dry salt breaks into plates with raised rims. Returns the height of the rim and a tint for the plate. */
vec2 plates(vec2 p) { vec2 i = floor(p), f = fract(p), best = vec2(0.), at = vec2(0.); float d = 8.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), q = g + hash2(i + g) * .86 + .07 - f; float l = dot(q, q); if (l < d) { d = l; best = q; at = g; } }
  float e = 8.; for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) { vec2 g = at + vec2(x, y), q = g + hash2(i + g) * .86 + .07 - f; if (dot(q - best, q - best) > 1e-4) e = min(e, dot(.5 * (q + best), normalize(q - best))); }
  return vec2(e, hash(i + at + 7.)); }
float crust(vec2 p, float wide) { vec2 q = p + (vec2(value(p * 1.7), value(p * 1.7 + 40.)) - .5) * .34; float e = plates(q * .62).x; return exp(-pow(e / wide, 2.)) * .8 + value(p * 9.) * .05 + value(p * 23.) * .025; }
void main() {
  vec3 d = ray(vUv); float up = dot(d, uUp); mean_ = texture(uMean, vec2(.5, .62)).rgb * .5 + texture(uMean, vec2(.25, .7)).rgb * .25 + texture(uMean, vec2(.8, .7)).rgb * .25; mean_ = min(mean_, vec3(.4)); vec3 c;
  if (up > 0.) c = heaven(d, 0);
  else {
    float down = max(-up, 1e-4), far = 1.6 / down, a1 = dot(d, uSide), a2 = dot(d, uFront); vec2 p = vec2(a1, a2) * 1.6 / down, face = normalize(vec2(a1, a2)); float foot = uPixel * far * far / 1.6; // How much ground one pixel covers, along the view.
    // Ripples: many small slopes, evened out where a pixel covers more than one of them.
    vec2 t = vec2(uClock * .35, uClock * .22), slope = vec2(0.); float k = 1.3, w = .016;
    for (int i = 0; i < 5; i++) { float keep = 1. / (1. + pow(foot * k * .9, 2.)); vec2 q = p * vec2(k, k * .8) + t * (1. + float(i) * .4) * (i % 2 == 0 ? 1. : -1.); slope += (vec2(value(q + 7.), value(q + 31.)) - .5) * w * keep; k *= 2.1; w *= .82; }
    float edge = 18.2 + 2.2 * sin(p.x * .21 + 1.) + 3. * (value(p * .16 + 3.) - .5) + .35 * value(p * 1.9), wet = smoothstep(edge - .25, edge + .25, p.y), pond = value(p * .021 + 5.) * .55 + value(p * .083) * .3 + value(p * .4) * .15; wet = uWet >= 1. ? wet : wet * smoothstep(0., .06, uWet * .9 - (1. - pond) * .7 - .06);
    // The ground itself, lit by the sky.
    float eps = max(.012, foot * .35), wide = .055 + min(foot * .12, .16), fade = 1. / (1. + pow(foot * 1.1, 2.)); vec3 n = uUp; vec3 soil; float shine;
    if (wet < .999) {
      float h0 = mix(value(p * 2.3) * .16 + value(p * 7.) * .07 + value(p * 19.) * .035, crust(p, wide) * .14, uDry), hx = mix(value((p + vec2(eps, 0.)) * 2.3) * .16 + value((p + vec2(eps, 0.)) * 7.) * .07 + value((p + vec2(eps, 0.)) * 19.) * .035, crust(p + vec2(eps, 0.), wide) * .14, uDry), hy = mix(value((p + vec2(0., eps)) * 2.3) * .16 + value((p + vec2(0., eps)) * 7.) * .07 + value((p + vec2(0., eps)) * 19.) * .035, crust(p + vec2(0., eps), wide) * .14, uDry);
      n = normalize(uUp - (uSide * (hx - h0) + uFront * (hy - h0)) / eps * fade * mix(.5, 1., uDry)); float patchy = value(p * .11) * .6 + value(p * .9) * .4;
      soil = mix(vec3(.10, .092, .085) * (.7 + .6 * patchy), vec3(.74, .72, .70) * (.62 + .45 * patchy) * (1. - .16 * crust(p, wide * 1.8)), uDry); float key = max(dot(n, normalize(uThere + uUp * .15)), 0.);
      soil *= mean_ * (.06 + .46 * key * key) + mix(vec3(.0062, .0082, .0125), vec3(.0125, .0118, .0128), uDry) * (.5 + key); shine = mix(.10, .34, uDry) * pow(1. - down, 7.);
      vec3 r = reflect(d, normalize(mix(uUp, n, .5))); r += uUp * max(0., .015 - dot(r, uUp)); soil += heaven(normalize(r + uUp * .05), 2) * shine;
      soil *= mix(1., .55 + .45 * smoothstep(0., 5., edge - p.y), (1. - uDry));
    } else { soil = vec3(0.); }
    c = soil;
    if (wet > .001) {
      vec3 m = normalize(uUp - uSide * slope.x - uFront * slope.y), r = reflect(d, m); float rough = .010 + .02 * (1. - 1. / (1. + foot * .4)); vec3 s = vec3(0.); float sum = 0.;
      for (int i = -2; i < 3; i++) { vec3 q = r + uUp * float(i) * rough * .8; q += uUp * max(0., .004 - dot(q, uUp)); float g = exp(-float(i * i) * .35); s += heaven(normalize(q), 1) * g; sum += g; }
      float grazing = pow(1. - clamp(-dot(d, m), 0., 1.), 5.); vec3 lake = s / sum * (.03 + .97 * grazing) + mean_ * vec3(.006, .011, .014); c = mix(c, lake, wet);
    }
    c = mix(c, air(.01), 1. - exp(-far * .00035));
  }
  if (uPeople > .01) { float a = atan(dot(d, uSide), dot(d, uFront)) - uStand.x; vec2 q = vec2(a * uStand.y / uStand.z + .5, (1.6 + up / max(sqrt(1. - up * up), .01) * uStand.y + .02) / uStand.z); if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { float k = texture(uFolk, q).a * uPeople; c = mix(c, mean_ * .035 + vec3(.0004, .0005, .0007), k); } }
  o = vec4(c, 1.);
}`

/** The Milky Way as we see it from here, turned so that its centre is where it is at that time. */
const bandFragment = /* glsl */`in vec2 vUv; out vec4 o; uniform sampler2D uBand; uniform vec3 uRight, uOver, uAhead; uniform vec4 uLens; uniform float uCentre, uGain, uAlone;
void main() { vec2 n = (vUv * 2. - 1. - uLens.zw) * uLens.xy; vec3 d = normalize(uAhead + uRight * n.x + uOver * n.y); float a = atan(d.y, d.x) - uCentre, b = atan(d.z, length(d.xy)) * .63662 * 2.2, v = .5 - .5 * asinh(b) / 1.528444; vec2 at = vec2(fract(.5 - a / 6.2831853), v);
  vec3 c = textureLod(uBand, at, 1.2).rgb; c = pow(c, vec3(1.9)) * mix(1., smoothstep(.50, .34, abs(d.z)), uAlone); float l = dot(c, vec3(.3, .55, .15)); c = max(mix(vec3(l) * vec3(1.06, 1., .93), c, .36), 0.) * uGain; o = vec4(c / (1. + 3.8 * max(c.r, max(c.g, c.b))), 1.); }`

const starVertex = /* glsl */`layout(location=0) in vec4 aPlace; layout(location=1) in vec4 aLook; uniform vec3 uRight, uOver, uAhead, uUp; uniform vec4 uLens; uniform float uPixel, uGain, uTurn, uClock, uTwinkle; flat out vec3 vTint;
void main() { vec3 d = aPlace.xyz; if (uTurn != 99.) { float c = cos(uTurn), s = sin(uTurn); d = vec3(d.x * c - d.y * s, d.x * s + d.y * c, d.z); } float z = dot(d, uAhead), up = dot(d, uUp), power = pow(2.512, 2.2 - aPlace.w);
  float life = uTurn < 90. ? smoothstep(0., .25, fract(aLook.w + uClock)) * smoothstep(1., .75, fract(aLook.w + uClock)) : 1., flicker = 1. + .3 * sin(uTwinkle * (6. + 5. * fract(aPlace.w * 91.7)) + aPlace.w * 400.) * exp(-max(up, 0.) * 3.);
  vTint = aLook.rgb * min(power * 1.5 + .04, 9.) * uGain * life * flicker; gl_Position = z > 0. ? vec4(dot(d, uRight) / uLens.x + uLens.z * z, dot(d, uOver) / uLens.y + uLens.w * z, 0., z) : vec4(2., 2., 0., 1.); gl_PointSize = uPixel * clamp(1.5 + 1.1 * pow(power, .32), 1.8, 5.); }`
const starFragment = 'flat in vec3 vTint; out vec4 o; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; o = vec4(vTint * exp(-r * r * 3.2), 1.); }'

export type Air = {
  time: number
  /** Turning of the sky by hand, and time for ripples and twinkling. */
  clock: number
  /** 1 while the panorama stands for our own galaxy, 0 when its stars are drawn one by one. */
  band: number
  /** Direction of the centre of our galaxy, radians. */
  centre: number
  /** Story progress, for stars that come and go. */
  drift: number
}
/** When the seas dry up, in billions of years. */
export const wetAt = (t: number) => Math.max(0, Math.min(1, (1.35 - t) / 0.45))
export const dryAt = (t: number) => Math.max(0, Math.min(1, (t - 0.95) / 0.5))

export class Earth {
  scene!: Target
  private gl: GL
  private land: Target
  private P: Record<'sky' | 'band' | 'star', Program>
  private folk: WebGLTexture
  private band: WebGLTexture | null = null
  private today: { v: WebGLVertexArrayObject; n: number } | null = null
  private faint: { v: WebGLVertexArrayObject; n: number }
  private later: { v: WebGLVertexArrayObject; n: number }
  constructor(private painter: Painter, light: boolean) {
    const gl = this.gl = painter.gl, P = (f: string, v = fullVertex) => program(gl, v, f), bake = P(landFragment)
    this.land = target(gl, Math.min(light ? 3072 : 6144, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number), light ? 144 : 256, gl.RGBA8, 5); painter.fill(this.land, bake, {}); gl.bindTexture(gl.TEXTURE_2D, this.land.t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.deleteProgram(bake.program)
    this.P = { sky: P(skyFragment), band: P(bandFragment), star: P(starFragment, starVertex) }
    this.folk = this.picture(folk(), true)
    // Stars of other times: nobody knows them, so these are drawn by lot, crowded along the band like ours.
    let s = 9; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647 }, at: number[] = []
    for (let i = 0; i < 3400; i++) { const a = rnd() * 6.2831853, z = rnd() < 0.45 ? (rnd() * 2 - 1) : Math.max(-1, Math.min(1, Math.log(rnd() / Math.max(1e-3, rnd())) * 0.11)), r = Math.sqrt(1 - z * z), warm = rnd() ** 1.4; at.push(r * Math.cos(a), r * Math.sin(a), z, 5.7 + Math.log10(Math.max(2e-4, rnd())) / 0.5, 0.78 + 0.3 * warm, 0.9, 1.12 - 0.5 * warm, rnd()) }
    this.later = this.points(at); at.length = 0
    for (let i = 0; i < (light ? 9000 : 22000); i++) { const a = rnd() * 6.2831853, core = 1 + 2.2 * Math.exp(-((Math.min(a, 6.2831853 - a) / 0.6) ** 2)), z = Math.max(-1, Math.min(1, Math.log(rnd() / Math.max(1e-3, rnd())) * 0.055)), r = Math.sqrt(1 - z * z), warm = rnd(); if (rnd() * 3.2 > core) continue; at.push(r * Math.cos(a), r * Math.sin(a), z, 5.6 + 2 * rnd(), 0.85 + 0.3 * warm, 0.9, 1.1 - 0.5 * warm, 0) }
    this.faint = this.points(at)
  }
  private points(data: number[]) { const { gl } = this, v = gl.createVertexArray()!; gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16) } gl.bindVertexArray(null); return { v, n: data.length / 8 } }
  private picture(from: TexImageSource, mips = false) { const { gl } = this, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, mips); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (mips) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mips ? gl.CLAMP_TO_EDGE : gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t }
  /** The panorama of our galaxy, made smaller for a device that takes no picture this wide. */
  hang(image: HTMLImageElement) {
    const limit = this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number, { naturalWidth: w, naturalHeight: h } = image
    if (w <= limit) { this.band = this.picture(image); return }
    const less = document.createElement('canvas'); less.width = limit; less.height = Math.round(h * limit / w); less.getContext('2d')!.drawImage(image, 0, 0, less.width, less.height); this.band = this.picture(less)
  }
  get hung() { return !!this.band }
  /** Today's stars: right ascension, declination, brightness and colour, six bytes each. `turn` brings them into the frame of the galaxy. */
  plant(data: Uint8Array, turn: (v: V3) => V3) {
    const at: number[] = []
    for (let o = 0; o + 6 <= data.length; o += 6) { const ra = (data[o] * 256 + data[o + 1]) / 65535 * 6.2831853, dec = ((data[o + 2] * 256 + data[o + 3]) / 65535 - 0.5) * Math.PI, warm = Math.max(0, Math.min(1, (data[o + 5] / 255 * 2.4 - 0.2) / 1.8)); at.push(...turn([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]), data[o + 4] / 255 * 7.5 - 1.5, 0.78 + 0.3 * warm, 0.9, 1.12 - 0.5 * warm, 0) }
    this.today = this.points(at)
  }
  resize() { const { gl, painter: p } = this; if (this.scene?.w === p.W && this.scene.h === p.H) return; if (this.scene) { gl.deleteTexture(this.scene.t); gl.deleteFramebuffer(this.scene.f) } this.scene = target(gl, p.W, p.H) }
  private seeing(v: View) { return { uRight: v.right, uOver: v.over, uAhead: v.ahead, uLens: [v.slope[0], v.slope[1], v.shift[0], v.shift[1]] } }
  /** The band and the stars, before the galaxies are painted on top. */
  heaven(view: View, up: V3, a: Air, pixel: number) {
    const { gl, painter: p } = this; if (this.band && a.band > 0.002) p.fill(p.light, this.P.band, { ...this.seeing(view), uBand: this.band, uCentre: a.centre, uAlone: Math.max(0, Math.min(1, (a.time - 0.9) / 0.5)), uGain: 3.6 * a.band })
    gl.bindFramebuffer(gl.FRAMEBUFFER, p.light.f); gl.viewport(0, 0, p.W, p.H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const now = Math.max(0, 1 - a.time / 0.05)
    const draw = (set: { v: WebGLVertexArrayObject; n: number } | null, gain: number, turn: number) => { if (!set || gain < 0.003) return; use(gl, this.P.star, { ...this.seeing(view), uUp: up, uPixel: pixel, uGain: gain * 5, uTurn: turn > 99.5 ? a.centre + 31.41592654 * 4 : turn, uClock: a.drift, uTwinkle: a.clock }); gl.bindVertexArray(set.v); gl.drawArrays(gl.POINTS, 0, set.n) }
    draw(this.today, now, 99); draw(this.later, 1 - now, a.centre); draw(this.faint, a.band * 0.9, a.centre + 100); gl.bindVertexArray(null); gl.disable(gl.BLEND)
  }
  /** Ground, water, mountains and air, from the finished sky. */
  ground(view: View, f: Frame, a: Air, stand: [number, number, number]) {
    const p = this.painter, today = Math.max(0, 1 - a.time / 0.12); p.spread(p.light)
    p.fill(this.scene, this.P.sky, { ...this.seeing(view), uSky: p.light.t, uBlur: p.haze[2].t, uMean: p.haze[5].t, uLand: this.land.t, uFolk: this.folk, uUp: f.up, uFront: f.front, uSide: cross(f.front, f.up), uThere: f.there, uWet: wetAt(a.time), uDry: dryAt(a.time), uSnow: Math.max(0, 1 - a.time / 0.7), uPeople: today, uClock: a.clock, uPixel: 2 * view.slope[1] / p.H, uStand: [...stand, 0] })
    return this.scene
  }
}

/** An adult and a child, seen from behind, looking up. */
function folk() {
  const c = document.createElement('canvas'), S = 512; c.width = c.height = S; const g = c.getContext('2d')!; g.fillStyle = '#000'
  // One unit is a metre; the ground is at the bottom edge and the picture is two metres wide.
  const k = S / 2, one = (x: number, tall: number, lean: number, hood: boolean) => {
    g.save(); g.translate(x * k, S); g.scale(k * tall, -k * tall)
    const shape = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 6) g.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]); g.closePath(); g.fill() }
    // Legs with a little gap, boots pointing out.
    shape(-.092, .50, -.105, .34, -.098, .18, -.088, .045, -.112, .03, -.115, 0, -.098, 0, -.07, 0, -.045, 0, -.036, .004, -.034, .10, -.026, .28, -.006, .46, .02, .52, -.05, .54, -.092, .50)
    shape(.092, .50, .108, .34, .096, .18, .09, .045, .118, .03, .118, 0, .10, 0, .072, 0, .05, 0, .040, .004, .036, .10, .026, .28, .004, .46, -.02, .52, .05, .54, .092, .50)
    // Coat.
    shape(-.112, .44, -.122, .56, -.112, .66, -.124, .765, -.112, .815, -.06, .832, -.034, .842, -.01, .850, .01, .850, .034, .842, .06, .832, .112, .815, .124, .765, .112, .66, .122, .56, .112, .44, .05, .425, -.05, .425, -.112, .44)
    // Arms: hands in the pockets.
    shape(-.112, .81, -.152, .79, -.166, .70, -.160, .60, -.156, .54, -.135, .50, -.108, .50, -.095, .56, -.10, .70, -.112, .81)
    shape(.112, .81, .152, .79, .166, .70, .160, .60, .156, .54, .135, .50, .108, .50, .095, .56, .10, .70, .112, .81)
    // Head, tipped back.
    g.beginPath(); g.ellipse(lean, .918, .050, .064, -lean * 6, 0, 7); g.fill(); g.fillRect(-.026, .82, .052, .06)
    if (hood) { g.beginPath(); g.ellipse(lean * .7, .955, .056, .040, 0, 0, 7); g.fill(); g.beginPath(); g.arc(lean * .7, 1.0, .018, 0, 7); g.fill() }
    g.restore()
  }
  one(0.72, 1.72, 0.010, false); one(1.24, 1.12, -0.012, true)
  return c
}
