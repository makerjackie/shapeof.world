/**
 * Standing on the ground under the Moon's shadow.
 *
 * The sky is computed, not painted: sunlight is followed through the air, and every
 * bit of air is lit only by the part of the Sun it can see past the Moon. So the dark
 * comes over from the west, the horizon stays orange all round because the air out
 * there still has sunshine, and the edge of the shadow races over the ground.
 */
import * as T from 'three'
import { EARTH_KM, compass, shadowAt, viewFrom, type Elements, type Vec, type View } from './besselian'
import { NOISE, SUNLIGHT } from './glsl'
import { LIMB } from './limb'
import { Fill, type Brush, type Painter } from './stage'

export type Ground = 'sea' | 'desert' | 'land'
/** Which way the visitor looks, degrees. `ax`, `ay`: where on the pane that direction sits, 0 to 1 from the top left. */
export type Gaze = { azimuth: number; altitude: number; fov: number; ax: number; ay: number }
export type Spot = { lat: number; lon: number; ground: Ground; /** metres above the plain */ height: number }
/** Stars and planets: right ascension and declination in radians, magnitude, colour warmth 0..1. */
export type Star = { ra: number; dec: number; mag: number; warm: number }

const RAD = Math.PI / 180, SUN_RADIUS = 959.63 / 3600 * RAD
/** How far the eye can open: in full shadow the ground gets about 1/10,000 of daylight, but never looks that dark. */
const DIMMEST = 0.028
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const heights = (() => {
  let raw: Uint8Array | null = null
  return () => raw ??= Uint8Array.from(atob(LIMB), c => c.charCodeAt(0))
})()
/** Height of the Moon's edge in Moon radii, at an angle counterclockwise from celestial north. */
const limbAt = (turn: number) => { const h = heights(), i = ((turn % 1) + 1) % 1 * h.length; return ((h[Math.floor(i)] - 100) * 0.06) / 1737.4 }

/** What is left of the Sun around the Moon's rough edge: total light, and where its brightest bead shines. */
export function beads(view: View): { light: number; x: number; y: number; sharp: number } {
  if (view.gap > view.ratio + 1) return { light: 1, x: 0, y: 0, sharp: 0 }
  const n = 720, c = view.dx * view.dx + view.dy * view.dy - 1
  let sum = 0, sx = 0, sy = 0, peak = 0
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, ux = Math.sin(a), uy = Math.cos(a), b = view.dx * ux + view.dy * uy, root = b * b - c
    if (root <= 0) continue
    // Distance from the Moon's centre to the Sun's edge in this direction, less the Moon's own edge.
    const far = -b + Math.sqrt(root), near = Math.max(view.ratio * (1 + limbAt(i / n)), -b - Math.sqrt(root)), w = far - near
    if (w <= 0) continue
    const area = (far * far - near * near) / 2 * (2 * Math.PI / n)
    // Weight the brightest spot, not the average: the diamond sits on the widest gap.
    const k = area * area
    sum += area; peak += k; sx += (view.dx + ux * (near + far) / 2) * k; sy += (view.dy + uy * (near + far) / 2) * k
  }
  return peak ? { light: Math.min(1, sum / Math.PI), x: sx / peak, y: sy / peak, sharp: 1 } : { light: 0, x: 0, y: 0, sharp: 0 }
}

const AIR = /* glsl */`
precision highp float;
uniform vec3 uSun, uEast, uNorth; uniform vec2 uOff; uniform vec4 uCone; varying vec2 vUv;
${SUNLIGHT}
const vec3 RAY = vec3(5.8, 13.56, 33.1) * 1e-3; const float HAZE = 5.5e-3; const vec3 OZONE = vec3(.65, 1.88, .085) * 1e-3;
float airmass(float s) { float a = max(degrees(asin(s)), -1.5); return 1. / (max(s, 0.) + .15 * pow(max(a + 3.885, .4), -1.253)); }
void main() {
  float turn = vUv.x * 6.2831853, lift = vUv.y * vUv.y * 1.5707963;
  vec3 d = vec3(cos(lift) * sin(turn), sin(lift), -cos(lift) * cos(turn));
  float mu = dot(d, uSun), rr = .0597 * (1. + mu * mu), g = .78, mie = .0796 * (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5), g2 = .3;
  mie = mix(mie, .0796 * (1. - g2 * g2) / pow(1. + g2 * g2 - 2. * g2 * mu, 1.5), .35);
  float reach = min(sqrt(d.y * d.y * 6371. * 6371. + 2. * 6371. * 62.) - d.y * 6371., 900.);
  float mass = airmass(uSun.y), before = 0.;
  vec3 light = vec3(0.), depth = vec3(0.);
  for (int i = 0; i < 34; i++) {
    float t = (float(i) + .5) / 34., s = reach * t * t, ds = reach * 2. * t / 34.;
    float h = max(sqrt(6371. * 6371. + 2. * 6371. * s * d.y + s * s) - 6371., 0.);
    float ray = exp(-h / 8.), haze = exp(-h / 1.25), oz = max(0., 1. - abs(h - 25.) / 15.);
    vec3 here = RAY * ray + HAZE * haze * 1.08 + OZONE * oz;
    vec3 p = d * s;
    vec2 off = uOff - vec2(dot(p, uEast), dot(p, uNorth)) / ${EARTH_KM.toFixed(1)};
    float miss = length(off), seen = sunShare(miss * uCone.x, uCone.y);
    vec3 sun = exp(-(RAY * 8. * ray + HAZE * 1.2 * haze + OZONE * 15. * (h < 25. ? 1. : .4)) * mass);
    float inside = max(uCone.z - miss, 0.) * ${EARTH_KM.toFixed(1)};
    // Light that has already bounced through the air, reaching in from the sunlit land around the shadow.
    float bounced = max(seen, uCone.w * (.0045 * exp(-inside / 40.) + .0018));
    vec3 mid = depth + here * ds * .5;
    light += exp(-mid) * ds * (seen * sun * (RAY * ray * rr + HAZE * haze * mie) + bounced * (RAY * ray + HAZE * haze) * vec3(.052, .07, .1));
    depth += here * ds;
  }
  gl_FragColor = vec4(light, 1.);
}`

const VIEW = /* glsl */`
precision highp float;
uniform sampler2D uAir, uCorona, uLimb;
uniform vec3 uSun, uEast, uNorth, uRight, uUp, uAhead; uniform vec2 uLens, uAim, uOff, uMoon; uniform vec4 uCone;
uniform vec2 uPane; uniform float uSize, uRatio, uPixel, uOpen, uOpenSun, uDark, uLight, uFilter, uTilt, uTime, uHeight, uGround, uStreak, uRise; uniform vec4 uBead;
varying vec2 vUv;
${SUNLIGHT}${NOISE}
const float TAU = 6.2831853;
vec3 air(vec3 d) { float e = max(d.y, 0.); return texture2D(uAir, vec2(fract(atan(d.x, -d.z) / TAU), sqrt(asin(min(e, 1.)) / 1.5707963))).rgb; }
float limb(float turn) { return (texture2D(uLimb, vec2(turn, .5)).r * 255. - 100.) * .06 / 1737.4; }
float coronaTone(vec2 q, float r) {
  float turn = fract(atan(q.x, q.y) / TAU - uTilt), v = clamp(log(max(r, 1.)) / log(6.), 0., 1.);
  // Threads tremble a little: two readings, slightly apart.
  float t = textureGrad(uCorona, vec2(turn, 1. - v * .875), vec2(fwidth(r) * .1, 0.), vec2(0., fwidth(r) * .2)).r;
  return -log(1. / clamp(t, .02, .98) - 1.) / 1.25 * (1. - smoothstep(3.2, 5.6, r));
}
vec3 sunAndMoon(vec3 d, out float moon) {
  float z = dot(d, uSun); moon = 0.;
  if (z < .2) return vec3(0.);
  vec2 q = vec2(dot(d, uEast), dot(d, uNorth)) / z / uSize; float px = uPixel, r = length(q);
  vec2 c = q - uMoon; float cr = length(c), turn = fract(atan(c.x, c.y) / TAU);
  float edge = uRatio * (1. + limb(turn));
  moon = clamp((edge - cr) / px + .5, 0., 1.);
  // Width of sunlight left in this direction, and how much of the pixel it fills.
  vec2 u = cr > 1e-4 ? c / cr : vec2(0., 1.); float b = dot(uMoon, u), root = b * b - dot(uMoon, uMoon) + 1.;
  float share = 0.;
  if (root > 0.) { float f = -b + sqrt(root), n = max(edge, -b - sqrt(root)); share = clamp(min(f, cr + px * .5) - max(n, cr - px * .5), 0., px) / px; }
  float mu = sqrt(max(1. - r * r, 0.)); vec3 dark = pow(vec3(max(mu, .06)), vec3(.36, .48, .64));
  vec3 disc = dark * mix(vec3(260., 246., 220.), vec3(1.55, 1.18, .62), uFilter);
  if (uFilter > .01) disc *= 1. - uFilter * .55 * (smoothstep(.030, .012, length(q - vec2(.31, .22))) + .7 * smoothstep(.022, .008, length(q - vec2(.37, .19))) + .8 * smoothstep(.024, .010, length(q - vec2(-.42, -.24))));
  vec3 light = disc * share * uOpenSun;
  // Corona and prominences: far too faint to see until the Sun is almost gone.
  if (uDark > .001 && r < 9.) {
    float tone = coronaTone(q, r), far = max(r, 1.);
    float fall = .60 * pow(far, -8.) + .46 * pow(far, -2.75);
    vec3 pearl = fall * exp(tone * .95) * vec3(.97, .985, 1.03) * (1. - smoothstep(5., 8.5, r));
    float h = (r - 1.) / .12, pt = fract(atan(q.x, q.y) / TAU - uTilt);
    float flame = r > .99 && h < 1. ? textureLod(uCorona, vec2(pt, .125 - clamp(h, .004, .996) * .123), 0.).r : 0.;
    light += (pearl * 1.5 + flame * vec3(3.2, .55, 1.15)) * (1. - moon) * step(.97, r) * uDark;
  }
  // Glare of the last sliver, and the last bead: a small fierce star with soft rays.
  if (uBead.z > 0. || uBead.w > 0.) {
    vec2 g = q - uBead.xy; float a = atan(g.y, g.x), l = length(g) + px * .4;
    float rays = .55 + .45 * pow(abs(cos(a * 3. + .4)), 26.) + .3 * pow(abs(cos(a * 7. + 1.1)), 40.);
    light += vec3(1., .96, .88) * (uBead.z * (.020 / (l * l + .002) * rays + .16 / (l + .12)) * exp(-l * .5) + uBead.w * .06 / (l * l + .0012) * rays * exp(-l * 1.9));
  }
  return light;
}
float ridge(float a, float seed, float scale) { return fbm(vec2(a * scale + seed, seed * 3.1)) + .35 * fbm(vec2(a * scale * 5. + seed, 9.)) ; }
vec3 lit(vec2 at, out float seen) {
  vec2 off = uOff - vec2(at.x * uEast.x - at.y * uEast.z, at.x * uNorth.x - at.y * uNorth.z) / ${EARTH_KM.toFixed(1)};
  float miss = length(off); seen = sunShare(miss * uCone.x, uCone.y);
  return vec3(1., .93, .82) * seen * max(uSun.y, .02) * exp(-.25 / max(uSun.y, .05)) * .32;
}
void main() {
  vec2 s = (vUv - uAim) * uLens; vec3 d = normalize(uAhead + uRight * s.x + uUp * s.y);
  float e = asin(clamp(d.y, -1., 1.)), a = atan(d.x, -d.z), moon;
  // A wide lens stretches round things near its edge, so the Sun is drawn as if looked at straight on.
  vec3 at0 = d; float straight = dot(uSun, uAhead);
  if (straight > .2) { vec3 side = normalize(uRight - uSun * dot(uRight, uSun)); vec2 off = (s - vec2(dot(uSun, uRight), dot(uSun, uUp)) / straight) * pow(straight, 1.5); at0 = uSun + side * off.x + cross(side, uSun) * off.y; }
  float dip = sqrt(2. * uHeight / 6371.); // horizon seen from a height, radians
  vec3 zenith = air(vec3(0., 1., 0.)), around = (air(normalize(vec3(1., .25, 0.))) + air(normalize(vec3(-1., .25, 0.))) + air(normalize(vec3(0., .25, 1.))) + air(normalize(vec3(0., .25, -1.)))) * .25, ambient = (zenith * .5 + around * .5) * .9;
  vec3 c;
  // Far hills, drawn as outlines; the sea has them on one side only.
  float line = -1., near = -1.;
  if (uGround < .5) { float w = smoothstep(1.80, 2.1, a) * (1. - smoothstep(3.0, 3.14, a)); if (w > 0.) line = w * (.004 + .062 * pow(ridge(a, 3.7, 5.) / 1.1, 1.6)) - dip; }
  else if (uGround < 1.5) line = .004 + .028 * ridge(a, 1.3, 3.) * smoothstep(-.2, .6, sin(a * 1.0 + 2.6)) ;
  else { line = .012 + .030 * ridge(a, 5.1, 2.6); near = .002 + .012 * ridge(a, 8.2, 9.); }
  float above = e + dip;
  if (e > max(line, max(near, -dip))) {
    c = air(d) * uOpen; c = max(mix(vec3(dot(c, vec3(.25, .6, .15))), c, 1. + .4 * uDark), 0.);
    float dusk = .5 + .5 * smoothstep(0., .02, e);
    c = c * dusk + (1. - dusk) * c + sunAndMoon(at0, moon) * smoothstep(0., .004, e - max(line, -dip));
    c = mix(c, air(d) * uOpen * mix(1., .30, uDark), moon * .95);
  } else if (e > max(near, -dip) || (e > near && near > 0.)) {
    // A hill: its own dark, plus the bright air in front of it.
    float seen; vec3 sun = lit(vec2(sin(a), cos(a)) * 16., seen); vec3 rock = vec3(.16, .135, .105) * (.7 + .6 * fbm(vec2(a * 60., e * 130.)));
    float veil = uGround < .5 ? .26 : .30; vec3 behind = air(normalize(vec3(d.x, .012, d.z)));
    c = (rock * (sun * .8 + ambient) * (1. - veil) + behind * veil) * uOpen;
  } else {
    float tall = uHeight, down = max(-d.y, 1e-4), far = min(tall / max(down - dip * .5 * smoothstep(3. * dip, dip, down), 1e-4), 220.); vec2 at = vec2(d.x, -d.z) / max(length(d.xz), 1e-4) * far; float seen; vec3 sun = lit(at, seen);
    vec3 behind = air(normalize(vec3(d.x, .006, d.z)));
    if (uGround < .5) {
      // Sea from a hillside: rough mirror of the sky, deep blue where it looks down.
      // Each size of wave is drawn only while it is wider than a pixel; the rest blurs the mirror.
      float grain = far * uLens.y / uPane.y / clamp(down, .02, 1.); vec2 n = vec2(0.); float lost = 0., wave = .16, steep = .055; vec2 w = at;
      for (int i = 0; i < 5; i++) {
        float keep = smoothstep(.7, 2.6, wave / grain); vec2 q = w / wave + vec2(uTime * .012, uTime * .02) * sqrt(.16 / wave) * 3.; float k = noise2(q), kx = noise2(q + vec2(.35, 0.)), ky = noise2(q + vec2(0., .35));
        n += vec2(kx - k, ky - k) * steep * 4. * keep; lost += steep * (1. - keep); w = mat2(.8, .6, -.6, .8) * w; wave *= .42; steep *= 1.12;
      }
      vec3 m = reflect(d, normalize(vec3(n.x, 1., n.y))); m.y = abs(m.y) + .02 + lost * .30;
      float fres = .02 + .98 * pow(1. - clamp(dot(-d, normalize(vec3(n.x, 1., n.y))) + lost * .35, 0., 1.), 5.);
      vec3 water = vec3(.010, .034, .048) * (sun * 2.4 + ambient * 1.4);
      c = mix(water, air(normalize(m)), fres);
      vec3 half_ = normalize(uSun - d); float slope = length(half_.xz) / max(half_.y, .05);
      float glint = exp(-pow(length(half_.xz / max(half_.y, .05) - n * 1.6), 2.) / (.012 + lost * .12)) * .8; glint *= step(0., slope);
      c += vec3(1., .93, .8) * seen * glint * .55;
      c = mix(c, behind, 1. - exp(-far / 60.));
    } else {
      vec2 p = at * (uGround < 1.5 ? 3. : 5.);
      float rough = fbm(p * 14.) * .6 + fbm(p * 2.) * .4, waves = uGround < 1.5 ? .5 + .5 * sin(p.x * 26. + 6. * fbm(p * 3.)) : 0.;
      vec3 soil = uGround < 1.5 ? mix(vec3(.43, .31, .19), vec3(.56, .42, .27), rough) * (.92 + .08 * waves) : mix(vec3(.10, .105, .05), vec3(.21, .185, .10), rough);
      if (near > 0. && e > -.004) soil = vec3(.055, .06, .035);
      c = soil * (sun + ambient * 1.15);
      // The hills stand in front of anything farther than this.
      c = mix(c, behind, 1. - exp(-min(far, 13.) / (uGround < 1.5 ? 40. : 30.)));
    }
    c *= uOpen;
  }
  // Rising into space: the ground falls away into blackness.
  c = mix(c, vec3(.0015, .002, .004), uRise);
  // Through a filter only the Sun itself is left.
  if (uFilter > .001) { float m2; vec3 only = sunAndMoon(at0, m2); c = mix(c, only + vec3(.0025, .003, .005), uFilter); }
  gl_FragColor = vec4(min(c, vec3(400.)), 1.);
}`

const STAR_SHADER = {
  vertexShader: /* glsl */`
attribute vec4 look; uniform vec3 uRight, uUp, uAhead; uniform vec2 uLens, uAim; uniform float uSky, uRatio, uDisc; uniform vec3 uSun; varying vec3 vColour;
void main() {
  float z = dot(position, uAhead); vec2 s = vec2(dot(position, uRight), dot(position, uUp)) / max(z, 1e-4) / uLens + uAim;
  gl_Position = z > .05 ? vec4(s * 2. - 1., 0., 1.) : vec4(9., 9., 0., 1.);
  float bright = pow(2.512, 1.2 - look.w) * uSky * smoothstep(.015, .07, position.y) * step(dot(position, uSun), uDisc);
  gl_PointSize = clamp(1.6 + 1.1 * sqrt(bright), 1.6, 6.) * uRatio;
  vColour = look.rgb * min(bright * 1.6, 5.) * step(.012, bright);
}`,
  fragmentShader: 'varying vec3 vColour; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColour * exp(-d * d * 4.) * (1. - smoothstep(.8, 1., d)), 1.); }',
}

export type SkyState = {
  eclipse: Elements
  spot: Spot
  time: number
  gaze: Gaze
  /** Sun and Moon drawn this many times larger than they look. */
  zoom: number
  /** 0 naked eye, 1 through a dark filter while any Sun is left. */
  filter: number
  /** 0 on the ground, 1 gone into space. */
  rise: number
  seconds: number
}

export class Sky implements Painter {
  readonly state: SkyState
  view: View
  /** Share of sunlight left at the spot, for sound and words. */
  light = 1
  private opened = -1
  /** The moment painted last. */
  private before = 0
  private air: T.WebGLRenderTarget
  private sky: Fill
  private scene: Fill
  private stars: T.Points | null = null
  private starScene = new T.Scene()
  private starCamera = new T.Camera()
  private starAt = ''
  private list: Star[] = []
  private limb: T.DataTexture

  constructor(corona: T.Texture, state: SkyState) {
    this.state = state
    this.view = viewFrom(shadowAt(state.eclipse, state.time), state.spot.lat, state.spot.lon)
    this.air = new T.WebGLRenderTarget(256, 128, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, depthBuffer: false })
    this.limb = new T.DataTexture(heights(), heights().length, 1, T.RedFormat, T.UnsignedByteType)
    this.limb.wrapS = T.RepeatWrapping; this.limb.minFilter = this.limb.magFilter = T.LinearFilter; this.limb.unpackAlignment = 1; this.limb.needsUpdate = true
    corona.wrapS = T.RepeatWrapping; corona.colorSpace = T.NoColorSpace; corona.minFilter = corona.magFilter = T.LinearFilter; corona.generateMipmaps = false
    const v3 = () => ({ value: new T.Vector3() }), v2 = () => ({ value: new T.Vector2() }), f = (value = 0) => ({ value })
    const shared = { uSun: v3(), uEast: v3(), uNorth: v3(), uOff: v2(), uCone: { value: new T.Vector4() } }
    const camera = { uRight: v3(), uUp: v3(), uAhead: v3(), uLens: v2(), uAim: v2() }
    this.sky = new Fill(AIR, shared)
    this.scene = new Fill(VIEW, { ...shared, ...camera, uAir: { value: this.air.texture }, uCorona: { value: corona }, uLimb: { value: this.limb }, uMoon: v2(), uPane: v2(), uSize: f(), uRatio: f(), uPixel: f(), uOpen: f(), uOpenSun: f(1), uDark: f(), uLight: f(), uFilter: f(), uTilt: f(), uTime: f(), uHeight: f(), uGround: f(), uStreak: f(), uRise: f(), uBead: { value: new T.Vector4() } })
    this.starMaterial = new T.ShaderMaterial({ ...STAR_SHADER, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, transparent: true, uniforms: { ...camera, uSun: shared.uSun, uSky: f(), uRatio: f(1), uDisc: f(1) } })
  }
  private starMaterial: T.ShaderMaterial

  /** Stars in right ascension and declination, and the sidereal angle that turns them. */
  setStars(list: Star[]) { this.list = list; this.starAt = ''; if (this.stars) { this.starScene.remove(this.stars); this.stars.geometry.dispose(); this.stars = null } }
  sidereal: (time: number) => number = () => 0

  private placeStars() {
    const { spot, time } = this.state, key = `${spot.lat},${spot.lon},${Math.round(time / 60_000)}`
    if (key === this.starAt || !this.list.length) return
    this.starAt = key
    if (!this.stars) {
      const g = new T.BufferGeometry(), look = new Float32Array(this.list.length * 4)
      this.list.forEach((s, i) => look.set([1 - .1 * (1 - s.warm), .9 + .05 * s.warm, 1 - .4 * s.warm, s.mag], i * 4))
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.list.length * 3), 3)); g.setAttribute('look', new T.BufferAttribute(look, 4))
      this.stars = new T.Points(g, this.starMaterial); this.stars.frustumCulled = false; this.starScene.add(this.stars)
    }
    const at = this.stars.geometry.getAttribute('position') as T.BufferAttribute, turn = this.sidereal(time) + spot.lon * RAD, sl = Math.sin(spot.lat * RAD), cl = Math.cos(spot.lat * RAD)
    this.list.forEach((s, i) => {
      const h = turn - s.ra, x = Math.cos(s.dec) * Math.cos(h), y = -Math.cos(s.dec) * Math.sin(h), z = Math.sin(s.dec)
      at.setXYZ(i, y, cl * x + sl * z, -(-sl * x + cl * z))
    })
    at.needsUpdate = true
  }

  paint({ gl, target, width, height, ratio }: Brush, delta: number) {
    const { eclipse, spot, time, gaze, zoom, filter, rise, seconds } = this.state, s = shadowAt(eclipse, time), view = this.view = viewFrom(s, spot.lat, spot.lon)
    const u = this.scene.material.uniforms, { up, e, n } = compass(spot.lat, spot.lon)
    // Local axes for three: x east, y up, z south.
    const local = (v: Vec, into: T.Vector3) => into.set(dot(v, e), dot(v, up), -dot(v, n))
    local(s.axis, u.uSun.value); local(s.east, u.uEast.value); local(s.north, u.uNorth.value)
    const scale = 2 / (view.l1 + view.l2)
    u.uOff.value.set(view.dx / scale, view.dy / scale); u.uCone.value.set(scale, view.ratio, Math.abs(view.l2), view.l2 < 0 ? 1 : .25)
    const left = beads(view); this.light = left.light
    // The eye opens slowly in the dark and closes fast in the light. Where the show, or a hand on the slider, runs
    // through minutes of the eclipse in a moment, the eye has had those minutes too, so the sky does not sink and recover.
    const want = 1 / (Math.pow(left.light, .92) + DIMMEST), had = delta + Math.max(0, Math.abs(time - this.before) / 1000 - 4 * delta); this.before = time
    this.opened = this.opened < 0 || delta > .4 ? want : T.MathUtils.damp(Math.log(this.opened), Math.log(want), want > this.opened ? 2.2 : 7, had)
    if (this.opened !== want) this.opened = Math.exp(this.opened)
    const low = Math.max(view.altitude, 3), day = 5.6 * Math.pow(38 / low, .35)
    u.uOpen.value = this.opened * day; u.uOpenSun.value = T.MathUtils.lerp(Math.min(this.opened, 30), 1, filter)
    // The corona only comes through in the last few seconds, once the sliver of Sun no longer drowns it.
    const dark = T.MathUtils.smoothstep(this.opened * DIMMEST, .82, .99) * (1 - T.MathUtils.smoothstep(Math.log10(left.light + 1e-9), -4.35, -3.2)); u.uDark.value = dark; u.uLight.value = left.light
    // One last bead still shines as bright as a full Moon squeezed into a point: that is the diamond on the ring.
    const last = Math.log10(left.light + 1e-9), awake = left.sharp ? T.MathUtils.smoothstep(Math.log10(this.opened), .6, 1.35) : 0
    u.uBead.value.set(left.x, left.y, Math.min(3.2, Math.pow(left.light, .42) * 7) * awake, 3.4 * awake * T.MathUtils.smoothstep(last, -6.7, -5.2) * (1 - T.MathUtils.smoothstep(last, -3.5, -2.6)))
    u.uFilter.value = filter * (1 - T.MathUtils.smoothstep(this.opened * DIMMEST, .72, .95)); const open = 1 - u.uFilter.value; u.uBead.value.z *= open; u.uBead.value.w *= open * (1 - .68 * filter); u.uTilt.value = 11.1 / 360; u.uTime.value = seconds % 1000; u.uHeight.value = spot.height / 1000
    u.uGround.value = spot.ground === 'sea' ? 0 : spot.ground === 'desert' ? 1 : 2; u.uRise.value = rise
    u.uMoon.value.set(view.dx, view.dy); u.uRatio.value = view.ratio; u.uSize.value = Math.tan(SUN_RADIUS) * zoom
    const az = gaze.azimuth * RAD, al = gaze.altitude * RAD, half = Math.tan(gaze.fov * RAD / 2)
    u.uAhead.value.set(Math.sin(az) * Math.cos(al), Math.sin(al), -Math.cos(az) * Math.cos(al)); u.uRight.value.set(Math.cos(az), 0, Math.sin(az)); u.uUp.value.crossVectors(u.uRight.value, u.uAhead.value)
    u.uLens.value.set(2 * half * width / height, 2 * half); u.uAim.value.set(gaze.ax, 1 - gaze.ay)
    u.uPane.value.set(width, height); const straight = Math.max(.2, u.uAhead.value.dot(u.uSun.value)); u.uPixel.value = 2 * half / height / u.uSize.value * Math.pow(straight, 1.5)
    const at = target.viewport.clone(), cut = target.scissor.clone()
    gl.setRenderTarget(this.air); this.sky.draw(gl)
    target.viewport.copy(at); target.scissor.copy(cut); gl.setRenderTarget(target); this.scene.draw(gl)
    if (dark > .02 && this.list.length && filter < .5) {
      this.placeStars()
      this.starMaterial.uniforms.uSky.value = dark * .5 * (1 - rise); this.starMaterial.uniforms.uRatio.value = ratio
      // The Moon is drawn larger than life, so it hides more sky than it really would.
      this.starMaterial.uniforms.uDisc.value = Math.cos(Math.atan(u.uSize.value * 1.07 / Math.sqrt(straight)))
      gl.render(this.starScene, this.starCamera)
    }
  }

  /** Forget how wide the eye was, after a jump in time or place. */
  blink() { this.opened = -1 }

  dispose() { this.air.dispose(); this.limb.dispose(); this.sky.dispose(); this.scene.dispose(); this.starMaterial.dispose(); this.stars?.geometry.dispose() }
}
