/** Everything behind the curtains: the night sky, stars, the wide faint glow, and the planet once the eye has left it. */
import * as T from 'three'
import { glow } from './air'
import { EARTH, FOOT, toGeographic } from './place'
import { Fill } from './stage'
import { eyeGlsl, type EyeUniforms } from './view'

const RAD = Math.PI / 180
export const NORTH = { west: -25, east: 55, south: 45, north: 82 }

const back = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv; uniform sampler2D uNorthMap, uNoise; uniform float uGlobe, uTime, uFlip, uSoft, uCloud, uCity; uniform vec3 uBand, uLit; uniform vec4 uLayer[4]; uniform mat3 uGeo;
${eyeGlsl}
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }
float cloud(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * wave(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return v; }
/** Where the ray meets a shell of this height: the far side first, then the near side when the eye is outside. */
vec2 shell(float b, float height) {
  float r = EARTH + uHeight, c = (uHeight - height) * (r + EARTH + height), q = b * b - c; if (q < 0.) return vec2(-1.);
  q = sqrt(q); float s = b > 0. ? -b - q : -b + q, other = c / s; return vec2(max(s, other), c > 0. ? min(s, other) : -1.);
}
void main() {
  vec3 d = rayAt(vUv); if (uFlip > .5) d -= 2. * uUp * dot(d, uUp);
  float up = dot(d, uUp), r0 = EARTH + uHeight, b = up * r0, low = exp(-uHeight / 13.), h = max(up, 0.);
  float miss = sqrt(max(0., r0 * r0 - b * b)); bool soil = b < 0. && miss < EARTH;
  // Night air: deep blue, paler toward the horizon, plus the faint glow it always has.
  vec3 c = (vec3(.0010, .0034, .0135) + vec3(.0034, .0088, .0205) * exp(-h * 4.6) + vec3(.0010, .0030, .0022) * exp(-h * 2.2)) * low;
  c += vec3(.05, .024, .008) * uCity * exp(-h * 9.) * low;
  // The wide glow around the curtains, a flat layer seen from the side near the horizon.
  float hits = b < 0. ? -b - sqrt(max(0., EARTH * EARTH - miss * miss)) : 1e6;
  for (int i = 0; i < 4; i++) {
    vec2 s = shell(b, uLayer[i].w);
    for (int j = 0; j < 2; j++) {
      float t = j == 0 ? s.x : s.y; if (t <= 0. || (soil && t > hits)) continue;
      vec3 p = uUp * r0 + d * t; float r = length(p), lean = abs(dot(p, d)) / r, slant = lean / (lean * lean + .012);
      vec2 a = p.xy / r * sqrt(${(EARTH + FOOT).toFixed(1)} / r); float off = (length(a - uBand.xy) - uBand.z) * 6480., side = off / (off > 0. ? 260. : 420.);
      float patches = .55 + .9 * wave(a * 24. + uTime * .012) * wave(a * 61. - uTime * .02);
      c += uLayer[i].rgb * uSoft * exp(-side * side) * patches * slant * throughAir(abs(up));
    }
  }
  if (soil && uGlobe > 0.) {
    vec3 p = uUp * r0 + d * hits, n = p / EARTH, g = uGeo * n; vec2 ll = vec2(atan(g.y, g.x), asin(clamp(g.z, -1., 1.))) * 57.29578;
    vec2 at = vec2((ll.x - ${NORTH.west}.) / ${NORTH.east - NORTH.west}., (ll.y - ${NORTH.south}.) / ${NORTH.north - NORTH.south}.), in_ = smoothstep(vec2(0.), vec2(.03), at) * smoothstep(vec2(1.), vec2(.97), at);
    at.y = clamp(at.y, .003, .997) * .5; float inside = in_.x * in_.y;
    float ground = texture2D(uNorthMap, at + vec2(0., .5)).r * inside, town = texture2D(uNorthMap, at).r * inside; town *= town;
    float view = max(.03, -dot(n, d)), haze = pow(1. - view, 3.5);
    vec2 a = n.xy; float off = (length(a - uBand.xy) - uBand.z) * 6480.;
    vec3 lit = uLit * exp(-abs(off) / 330.) + vec3(.0045, .0078, .015) * .6;
    float near = 1. - smoothstep(60., 700., hits), fog = smoothstep(.50, .74, cloud(ll * vec2(.42, .9) + 3.7) + (cloud(ll * vec2(7., 17.)) - .5) * .5 * near) * uCloud;
    c = mix(ground * .85 + .02, .8, fog * .72) * lit + vec3(1.5, .86, .4) * town * (1. - fog * .7) * 1.7;
    c = mix(c, vec3(.0035, .0075, .0145) + uLit * .1 * exp(-abs(off) / 500.), haze * .8 * uGlobe) ;
  } else if (!soil && uHeight > 8.) {
    // The thin line of glowing air at the edge of the planet.
    float near = b < 0. ? miss - EARTH : uHeight, out_ = smoothstep(8., 60., uHeight);
    c += (vec3(.006, .014, .034) * exp(-near / 16.) + vec3(.016, .034, .014) * exp(-pow((near - 95.) / 8., 2.)) + vec3(.005, .0014, .0012) * exp(-pow((near - 240.) / 70., 2.))) * out_;
  }
  if (soil && uGlobe <= 0.) c = vec3(.003, .006, .011);
  gl_FragColor = vec4(c, 1.);
}`

const starVertex = /* glsl */`
attribute vec4 look; uniform mat3 uSky; uniform float uTime, uSize, uFlip; varying vec3 vColour;
${eyeGlsl}
void main() {
  vec3 d = position * uSky; float up = dot(d, uUp);
  gl_Position = onScreen(uFlip > .5 ? d - 2. * uUp * up : d);
  float low = exp(-uHeight / 8.), dip = uHeight < 1. ? 0. : -acos(EARTH / (EARTH + uHeight)), power = pow(2.512, 2.2 - look.w);
  // Low stars flicker, because their light crosses more moving air.
  float flicker = 1. + low * .35 * sin(uTime * (7. + 5. * fract(look.w * 91.7)) + look.w * 400.) * exp(-max(up, 0.) * 3.);
  gl_PointSize = uSize * clamp(1.5 + 1.1 * pow(power, .32), 1.9, 5.4);
  vColour = look.rgb * min(power * 1.6 + .05, 9.) * flicker * throughAir(up) * smoothstep(sin(dip), sin(dip) + .03, up);
  if (up < sin(dip)) gl_Position = vec4(4., 4., 0., 1.);
}`

export class Backdrop {
  readonly uniforms
  private fill: Fill
  private stars: T.Points | null = null
  private scene = new T.Scene()
  private camera = new T.Camera()
  private starMaterial: T.ShaderMaterial

  constructor(eye: EyeUniforms, grain: T.Texture) {
    const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true
    // What a gentle rain of 3 keV electrons lights up at four heights.
    const layers = [[104, 14], [122, 24], [165, 60], [250, 110]].map(([h, thick]) => { const a = glow(3.2, h), b = glow(0.5, h), k = thick / 9; return new T.Vector4((a.green * .1 + (a.red + b.red * .3) * 2.2 + a.pink * .5) * k, (a.green + b.green * .1) * k, (a.green * .24 + a.blue * .8) * k, h) })
    const top = Math.max(...layers.map(l => l.y)); layers.forEach(l => { l.x /= top; l.y /= top; l.z /= top })
    this.uniforms = { ...eye, uNoise: { value: grain }, uNorthMap: { value: blank as T.Texture }, uGlobe: { value: 0 }, uTime: { value: 0 }, uFlip: { value: 0 }, uSoft: { value: 0.01 }, uCloud: { value: 1 }, uCity: { value: 0 }, uBand: { value: new T.Vector3(0, 0, .4) }, uLit: { value: new T.Vector3(.02, .1, .04) }, uLayer: { value: layers }, uGeo: { value: new T.Matrix3().fromArray(toGeographic) }, uSky: { value: new T.Matrix3() }, uSize: { value: 1 } }
    this.fill = new Fill(back, this.uniforms)
    this.starMaterial = new T.ShaderMaterial({ vertexShader: starVertex, fragmentShader: 'varying vec3 vColour; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColour * exp(-r * r * 3.2) * step(r, 1.), 1.); }', uniforms: this.uniforms, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, depthTest: false, depthWrite: false })
  }

  /** Six bytes a star: right ascension, declination, brightness, colour (Yale Bright Star Catalogue). */
  plant(data: Uint8Array) {
    const at: number[] = [], look: number[] = []
    for (let o = 0; o + 6 <= data.length; o += 6) {
      const ra = ((data[o] * 256 + data[o + 1]) / 65535) * 2 * Math.PI, dec = ((data[o + 2] * 256 + data[o + 3]) / 65535 - 0.5) * Math.PI, warm = T.MathUtils.clamp(((data[o + 5] / 255) * 2.4 - 0.2) / 1.8, 0, 1)
      at.push(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)); look.push(0.78 + 0.3 * warm, 0.9, 1.12 - 0.5 * warm, (data[o + 4] / 255) * 7.5 - 1.5)
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('look', new T.Float32BufferAttribute(look, 4))
    this.stars = new T.Points(g, this.starMaterial); this.stars.frustumCulled = false; this.scene.add(this.stars)
  }
  /** The stars alone, for the view from space. */
  get starShape() { return this.stars?.geometry ?? null }
  /** `turn` is the Greenwich sidereal angle in degrees. */
  aim(turn: number) {
    const a = turn * RAD, spin = new T.Matrix3().set(Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1)
    this.uniforms.uSky.value.copy(spin).multiply(this.uniforms.uGeo.value)
  }
  draw(gl: T.WebGLRenderer, mirror = false) {
    this.uniforms.uFlip.value = mirror ? 1 : 0
    this.fill.draw(gl); if (this.stars) gl.render(this.scene, this.camera)
  }
  dispose() { this.fill.dispose(); this.starMaterial.dispose(); this.stars?.geometry.dispose() }
}
