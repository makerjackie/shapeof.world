/**
 * A total eclipse of the Moon, from both ends of the shadow: standing on the Moon while
 * the Earth covers the Sun, and looking up from the Earth at the Moon in the shadow.
 *
 * The red is worked out, not picked. Sunlight that grazes the Earth is bent inwards by the
 * air, by up to about 1.2 degrees. The deeper it dips, the more it bends and the more of
 * its blue is scattered away. Only light that dipped deep, and came out red, bends far
 * enough to reach the middle of the shadow.
 */
import * as T from 'three'
import { R_EARTH_SHADOW, R_MOON, R_SUN } from './eclipses-model'
import { earthTurn, placeAt } from './ephemeris'
import { Fill, type Brush, type Painter } from './stage'

/** Largest bend, degrees: twice the 35 arcminutes that lift the setting Sun. */
const BEND = 1.17
/** Air crossed when grazing the ground, against looking straight up. */
const LONG = 75
/** What one vertical atmosphere takes from red, green and blue. */
const AIR = [0.045, 0.098, 0.235] as const, OZONE = [0.021, 0.02, 0.0022] as const

/** Colour and strength of light bent by `bend` degrees. */
export function bentLight(bend: number): [number, number, number] {
  const deep = Math.min(bend / BEND, 1.2), high = -8 * Math.log(Math.max(deep, 1e-4)), layer = 9 * Math.exp(-(((high - 22) / 11) ** 2)) + 6 * Math.min(1, deep * 2)
  const spread = 1 / (0.35 + 6 * deep) * (deep > 1 ? Math.max(0, 1 - (deep - 1) * 6) : 1)
  return [0, 1, 2].map(i => Math.exp(-LONG * AIR[i] * deep * 0.92 - layer * OZONE[i] * 2.4) * spread) as [number, number, number]
}

/** Light falling on the Moon, `off` Earth radii from the middle of the shadow: straight from the Sun, and bent through the air. */
export function shadowLight(off: number, sun: number): { straight: number; bent: [number, number, number] } {
  let seen = 0, all = 0
  for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
    const x = (i + 0.5) / 12 - 1, y = (j + 0.5) / 12 - 1; if (x * x + y * y > 1) continue
    all++; if (Math.hypot(off + x * sun, y * sun) > R_EARTH_SHADOW) seen++
  }
  const bent: [number, number, number] = [0, 0, 0], n = 48
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * Math.PI * 2, away = Math.hypot(Math.cos(a) - off, Math.sin(a)), c = bentLight(Math.max(0.04, away) * 0.95)
    for (let k = 0; k < 3; k++) bent[k] += c[k] / n
  }
  return { straight: seen / all, bent }
}

const COMMON = /* glsl */`precision highp float; varying vec2 vUv; uniform vec2 uLens, uAim;`

const FROM_MOON = /* glsl */`
${COMMON}
uniform sampler2D uNight, uGround, uRing; uniform vec2 uSun; uniform vec3 uRight, uUp, uFace, uLight; uniform float uSunSize, uPixel, uOpen, uGroundOn, uNightOn, uPan, uStars, uGrain; uniform vec2 uEarth;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  // Degrees from the pane's own centre, then Earth radii from the Earth's centre.
  vec2 deg = (vUv - uAim) * uLens, q = (deg - uEarth) / .95; float r = length(q), px = uPixel, turn = fract(atan(q.x, q.y) / 6.2831853);
  vec3 c = vec3(0.);
  // Stars, only once the Sun is gone.
  vec2 cell = floor((deg + vec2(uPan, 0.)) * 3.2), at = fract((deg + vec2(uPan, 0.)) * 3.2) - .5; float pick = hash(cell);
  if (pick > .80) { vec2 o = (vec2(hash(cell + 3.), hash(cell + 7.)) - .5) * .8; float s = length(at - o) / 3.2 / (px * .95); c += mix(vec3(.75, .85, 1.), vec3(1., .86, .7), hash(cell + 11.)) * exp(-s * s * 1.1) * pow(hash(cell + 5.), 5.) * 2.6 * uStars; }
  // The Sun, wherever the Earth leaves it uncovered.
  float sd = length(q - uSun), sun = clamp((uSunSize - sd) / px + .5, 0., 1.), earth = clamp((1. - r) / px + .5, 0., 1.);
  float mu = sqrt(max(1. - pow(sd / uSunSize, 2.), 0.));
  c += vec3(230., 220., 200.) * (.4 + .6 * mu) * sun * (1. - earth);
  c *= 1. - earth;
  // Night side: city lights where people are awake or asleep.
  if (r < 1. && uNightOn > 0.) {
    vec3 n = q.x * uRight + q.y * uUp + sqrt(max(1. - r * r, 0.)) * uFace; vec2 uv = vec2(atan(n.y, n.x) / 6.2831853 + .5, asin(clamp(n.z, -1., 1.)) / 3.14159265 + .5), gx = dFdx(uv), gy = dFdy(uv); gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5);
    vec3 night = pow(textureGrad(uNight, uv, gx, gy).rgb, vec3(2.0)); float lights = max(night.r - night.b * .55, 0.);
    c += earth * (vec3(.0035, .005, .009) + night * vec3(.03, .045, .08) + lights * vec3(2.2, 1.35, .55)) * mix(.12, 1., uStars) * smoothstep(1., .93, r);
  }
  // The ring: every sunrise and sunset on Earth at once.
  vec3 ring = texture2D(uRing, vec2(turn, .5)).rgb; float edge = r - 1., thick = max(.0085, px * 1.1);
  c += ring * uOpen * (edge > 0. ? exp(-edge / thick) : exp(edge / (thick * .55)) ) * 1.15;
  // Ground, lifted a little so that its craters show above the controls.
  if (uGroundOn > 0.) {
    vec2 g = vec2((deg.x + uPan) / 24. * uGrain + .5, (deg.y * uGrain + 5.6 - 2. / sqrt(uGrain)) / 7.6); vec4 t = texture2D(uGround, vec2(1. - abs(mod(g.x, 2.) - 1.), min(abs(g.y), .998))); t.a *= smoothstep(1., .97, g.y);
    // The light comes in low from the ring ahead: far slopes catch it, the ground at your feet stays dark.
    c = mix(c, pow(t.rgb, vec3(2.2)) * mix(1.6, .75, smoothstep(.66, .06, g.y)) * uLight, t.a * uGroundOn);
  }
  gl_FragColor = vec4(min(c, vec3(300.)), 1.);
}`

const FROM_EARTH = /* glsl */`
${COMMON}
uniform sampler2D uMap, uShade; uniform vec2 uCentre; uniform float uPixel, uStraight, uBent, uMapOn, uEdge, uStars, uUmbra;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  // One unit is the Moon's radius.
  vec2 q = (vUv - uAim) * uLens; float r = length(q), px = uPixel; vec3 c = vec3(.0016, .0022, .0042);
  vec2 cell = floor(q * 2.2), at = fract(q * 2.2) - .5; float pick = hash(cell);
  if (pick > .7) { vec2 o = (vec2(hash(cell + 3.), hash(cell + 7.)) - .5) * .8; float s = length(at - o) / 2.2 / px; c += mix(vec3(.75, .85, 1.), vec3(1., .86, .7), hash(cell + 11.)) * exp(-s * s * .9) * pow(hash(cell + 5.), 4.) * 2. * uStars; }
  float disc = clamp((1. - r) / px + .5, 0., 1.), off = length(q - uCentre) * ${R_MOON.toFixed(5)};
  if (disc > 0.) {
    vec3 n = vec3(q, sqrt(max(1. - r * r, 0.))); vec2 uv = vec2(atan(n.x, n.z) / 6.2831853 + .5, asin(clamp(n.y, -1., 1.)) / 3.14159265 + .5);
    vec3 rock = mix(vec3(.3), pow(textureLod(uMap, uv, 0.).rgb, vec3(2.2)), uMapOn) * 1.9;
    vec4 shade = texture2D(uShade, vec2(off / 1.6, .5)); float limb = .72 + .28 * sqrt(n.z);
    c = mix(c, rock * limb * (vec3(1., .97, .92) * shade.a * uStraight + shade.rgb * uBent), disc);
  }
  // A thin line where the full shadow of the Earth ends.
  float line = abs(length(q - uCentre) - uUmbra) / px; c += vec3(.55, .32, .22) * exp(-line * line * .6) * uEdge * mix(1., .35, disc);
  gl_FragColor = vec4(c, 1.);
}`

export type LunarState = { time: number; from: 'moon' | 'earth'; /** Pane height in degrees (Moon) or Moon radii (Earth). */ span: number; ax: number; ay: number; pan: number; /** Degrees from the horizon up to the Earth. */ lift: number; /** Larger numbers push the ground farther away. */ grain: number }

export class Lunar implements Painter {
  readonly state: LunarState
  /** 0 full Moon, 1 fully red. For words and sound. */
  depth = 0
  private near: Fill
  private far: Fill
  private ring: T.DataTexture
  private shade: T.DataTexture
  private opened = -1
  private turn = new T.Matrix4()

  constructor(state: LunarState) {
    this.state = state
    const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true
    this.ring = new T.DataTexture(new Uint16Array(256 * 4), 256, 1, T.RGBAFormat, T.HalfFloatType); this.ring.wrapS = T.RepeatWrapping; this.ring.minFilter = this.ring.magFilter = T.LinearFilter
    this.shade = new T.DataTexture(new Uint16Array(256 * 4), 256, 1, T.RGBAFormat, T.HalfFloatType); this.shade.minFilter = this.shade.magFilter = T.LinearFilter
    const v2 = () => ({ value: new T.Vector2() }), v3 = () => ({ value: new T.Vector3() }), f = (value = 0) => ({ value })
    this.near = new Fill(FROM_MOON, { uLens: v2(), uAim: v2(), uNight: { value: blank }, uGround: { value: blank }, uRing: { value: this.ring }, uSun: v2(), uRight: v3(), uUp: v3(), uFace: v3(), uLight: v3(), uSunSize: f(), uPixel: f(), uOpen: f(1), uGroundOn: f(), uNightOn: f(), uPan: f(), uStars: f(), uGrain: f(1), uEarth: v2() })
    this.far = new Fill(FROM_EARTH, { uLens: v2(), uAim: v2(), uMap: { value: blank }, uShade: { value: this.shade }, uCentre: v2(), uPixel: f(), uStraight: f(1), uBent: f(), uMapOn: f(), uEdge: f(), uStars: f(), uUmbra: f() })
    // One table of shadow colours, for the distances of an average eclipse.
    const size = R_SUN / 23481 * 60.3, data = this.shade.image.data as Uint16Array
    for (let i = 0; i < 256; i++) { const l = shadowLight((i + 0.5) / 256 * 1.6, size); [...l.bent, l.straight].forEach((v, k) => { data[i * 4 + k] = T.DataUtils.toHalfFloat(v) }) }
    this.shade.needsUpdate = true
  }

  picture(name: 'night' | 'ground' | 'moon', map: T.Texture) {
    map.colorSpace = T.NoColorSpace; map.anisotropy = 4
    if (name === 'night') { map.wrapS = T.RepeatWrapping; this.near.material.uniforms.uNight.value = map; this.near.material.uniforms.uNightOn.value = 1 }
    if (name === 'ground') { map.premultiplyAlpha = false; this.near.material.uniforms.uGround.value = map; this.near.material.uniforms.uGroundOn.value = 1 }
    if (name === 'moon') { map.wrapS = T.RepeatWrapping; this.far.material.uniforms.uMap.value = map; this.far.material.uniforms.uMapOn.value = 1 }
  }
  blink() { this.opened = -1 }

  paint({ gl, width, height }: Brush, delta: number) {
    const { time, from, span, ax, ay, pan, lift, grain } = this.state, { moon, sun } = placeAt(time), long = moon.length(), size = R_SUN / (sun + long) * long
    const off = Math.hypot(moon.y, moon.z), here = shadowLight(off, size)
    const inside = 1 - T.MathUtils.smoothstep(off, 0.72 - R_MOON * 1.02, 0.72 + R_MOON * 0.5); this.depth = inside
    if (from === 'moon') {
      const u = this.near.material.uniforms, face = moon.clone().normalize(), ahead = face.clone().negate(), right = ahead.clone().cross(new T.Vector3(0, 1, 0)).normalize(), up = right.clone().cross(ahead)
      const away = new T.Vector3(-sun, 0, 0).sub(moon).normalize()
      u.uSun.value.set(away.dot(right) * long, away.dot(up) * long); u.uSunSize.value = size
      const want = 1 / (Math.pow(here.straight, .9) + .0045)
      this.opened = this.opened < 0 || delta > .4 ? want : Math.exp(T.MathUtils.damp(Math.log(this.opened), Math.log(want), want > this.opened ? 1.8 : 6, delta))
      const dark = T.MathUtils.smoothstep(this.opened, 12, 190), data = this.ring.image.data as Uint16Array
      for (let i = 0; i < 256; i++) {
        const a = (i + .5) / 256 * Math.PI * 2, gap = Math.max(Math.hypot(Math.sin(a) - u.uSun.value.x, Math.cos(a) - u.uSun.value.y) - size * .35, 0.03), c = bentLight(gap * .95)
        for (let k = 0; k < 3; k++) data[i * 4 + k] = T.DataUtils.toHalfFloat(c[k])
        data[i * 4 + 3] = T.DataUtils.toHalfFloat(1)
      }
      this.ring.needsUpdate = true
      u.uOpen.value = 3 + 60 * dark; u.uStars.value = dark
      const lit = here.straight * Math.min(this.opened, 40) * .55, glow = here.bent
      u.uLight.value.set(lit + glow[0] * 10 * dark, lit * .97 + glow[1] * 10 * dark, lit * .92 + glow[2] * 10 * dark)
      earthTurn(time, this.turn); const back = this.turn.clone().invert()
      u.uRight.value.copy(right).transformDirection(back); u.uUp.value.copy(up).transformDirection(back); u.uFace.value.copy(face).transformDirection(back)
      u.uLens.value.set(span * width / height, span); u.uAim.value.set(ax, 1 - ay); u.uPixel.value = span / height / .95; u.uPan.value = pan; u.uEarth.value.set(-pan, lift); u.uGrain.value = grain
      this.near.draw(gl)
    } else {
      const u = this.far.material.uniforms, total = 1 - T.MathUtils.smoothstep(off, 0.72 - R_MOON, 0.72 - R_MOON * .7)
      this.opened = this.opened < 0 || delta > .4 ? total : T.MathUtils.damp(this.opened, total, 1.6, delta)
      u.uCentre.value.set(-moon.z / R_MOON, -moon.y / R_MOON); u.uUmbra.value = (R_EARTH_SHADOW - size) / R_MOON
      u.uStraight.value = 1.05 + this.opened * 2; u.uBent.value = .55 + this.opened * 7.5; u.uEdge.value = .5 * (1 - this.opened * .8); u.uStars.value = .15 + .85 * this.opened
      u.uLens.value.set(span * width / height, span); u.uAim.value.set(ax, 1 - ay); u.uPixel.value = span / height
      this.far.draw(gl)
    }
  }
  dispose() { this.near.dispose(); this.far.dispose(); this.ring.dispose(); this.shade.dispose() }
}
