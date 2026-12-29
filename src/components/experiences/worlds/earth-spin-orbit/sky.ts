/**
 * Standing on the ground and looking up. The colour of the sky is worked out from
 * sunlight scattered on its way through the air; the field, the shore, the snow
 * and the person are drawn. The picture bends the view (stereographic), so the
 * Sun's daily path stays a clean arc of a circle even in a very wide view.
 */
import * as T from 'three'
import { CHAPMAN, FINISH, NOISE } from './glsl'
import { dayHours, DAY, figureEight, HOUR, lookAtSun, sunAt } from './model'
import type { Spot } from './places'
import { starMaterial } from './pieces'

const RAD = Math.PI / 180
export type GroundKind = 'field' | 'shore' | 'snow'
export type SkyView = { place: Spot; kind: GroundKind; /** Bearing the visitor faces to begin with. */ face: number; epoch: number; /** Midnight of the day shown. */ start: number; eight: boolean; dates: { jun: number; mar: number; dec: number } }
/** x east, y up, z south. */
export const skyDir = (az: number, alt: number, out: T.Vector3) => out.set(Math.sin(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD), -Math.cos(az * RAD) * Math.cos(alt * RAD))

const FULL = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
const AIR = /* glsl */`
const float R0 = 6371.; const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3), BO = vec3(.65e-3, 1.881e-3, .085e-3); const float BM = 3.6e-3;
${CHAPMAN}
vec3 sunThrough(float h, float c) { return exp(-BR * 8. * chapman(R0 / 8., h / 8., c) - BM * 1.1 * 1.2 * chapman(R0 / 1.2, h / 1.2, c) - BO * 15. * chapman(R0 / 10., max(h - 17., 0.) / 10., c)); }
`
const LUT = /* glsl */`
precision highp float; uniform float uAlt; varying vec2 vUv; ${AIR}
void main() {
  float az = vUv.x * 3.14159265, alt = vUv.y * vUv.y * 1.5707963;
  vec3 d = vec3(cos(az) * cos(alt), sin(alt), sin(az) * cos(alt)), s = vec3(cos(uAlt), sin(uAlt), 0.), o = vec3(0., R0 + .2, 0.);
  float b = dot(o, d), far = -b + sqrt(b * b - dot(o, o) + (R0 + 85.) * (R0 + 85.)), mu = dot(d, s), g = .76;
  vec3 depth = vec3(0.), R = vec3(0.), M = vec3(0.), again = vec3(0.); float last = 0.;
  for (int i = 0; i < 30; i++) {
    float k = (float(i) + 1.) / 30., t = far * k * k, w = t - last; vec3 p = o + d * (last + w * .5); last = t;
    float r = length(p), h = r - R0, c = dot(p, s) / r, dR = exp(-h / 8.) * w, dM = exp(-h / 1.2) * w, dO = max(0., 1. - abs(h - 25.) / 15.) * w;
    vec3 e = BR * dR + BM * 1.1 * dM + BO * dO, through = exp(-depth - e * .5), sun = through * sunThrough(h, c);
    depth += e; R += sun * dR; M += sun * dM; again += through * (dR * BR + dM * BM) * smoothstep(-.16, .35, c);
  }
  vec3 light = R * BR * 3. / 50.265 * (1. + mu * mu) + M * BM * 3. / 25.133 * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5)) + again * vec3(.62, .82, 1.) * .024;
  gl_FragColor = vec4(light, 1.);
}`
const VIEW = /* glsl */`
precision highp float;
uniform sampler2D uLut, uMilky; uniform vec3 uRight, uUp, uAhead, uSun, uPerson; uniform mat3 uToSky; uniform vec2 uSize, uCentre;
uniform float uFocal, uLight, uShow, uKind, uGreen, uTime, uNight, uMilkyOn, uEye;
${NOISE}${AIR}
vec3 skyAt(vec3 d) {
  vec2 a = normalize(d.xz + 1e-6), b = normalize(uSun.xz + 1e-6);
  return texture2D(uLut, vec2(acos(clamp(dot(a, b), -1., 1.)) / 3.14159265, sqrt(asin(clamp(d.y, 0., 1.)) / 1.5707963))).rgb;
}
float ridge(float az) { vec3 q = vec3(cos(az), sin(az), .3); return fbm(q * 3.1 + 4.) * .6 + fbm(q * 11.) * .26 + noise(q * 60.) * .035; }
// One person, 1.7 m tall, in a red coat.
float capsule(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 v = b - a; float h = clamp(dot(p - a, v) / dot(v, v), 0., 1.); return length(p - a - v * h) - mix(ra, rb, h); }
vec2 person(vec3 p) {
  vec3 m = vec3(abs(p.x), p.yz);
  float legs = capsule(m, vec3(.09, .04, 0.), vec3(.08, .80, 0.), .07, .085), coat = capsule(p, vec3(0., .72, 0.), vec3(0., 1.28, 0.), .215, .165), arms = capsule(m, vec3(.18, 1.29, 0.), vec3(.255, .82, .03), .065, .055);
  float body = -log(exp(-coat * 30.) + exp(-arms * 30.)) / 30.; body = -log(exp(-body * 26.) + exp(-capsule(p, vec3(0., 1.3, 0.), vec3(0., 1.42, 0.), .11, .07) * 26.)) / 26.;
  float head = length((p - vec3(0., 1.57, 0.)) * vec3(1.08, .95, 1.)) - .115;
  vec2 r = vec2(legs, 1.); if (body < r.x) r = vec2(body, 2.); if (head < r.x) r = vec2(head, 3.); return r;
}
float shadow(vec3 g) {
  if (uSun.y < .004) return 1.;
  vec2 to = -g.xz, s = uSun.xz; float t = max(dot(to, s) / max(dot(s, s), 1e-5), 0.);
  if (length(g.xz + s * t) > .6 && dot(s, s) > 1e-4) return 1.;
  float k = 1.; t = .02;
  for (int i = 0; i < 40; i++) { vec3 p = g + uSun * t; float d = person(p).x; k = min(k, 9. * d / t + .02); t += clamp(d, .03, .6); if (d < .004 || p.y > 1.8) break; }
  return clamp(k, 0., 1.);
}
/*
 * Grass. The visitor turns the head but never walks, so the tufts stand in rings round the feet, each
 * ring a little behind the last. A line of sight meets the tips of the near rings before the ground.
 */
vec4 meadow(vec3 d, float q, float lush, vec3 glow) {
  const float RING = .0125; float az = atan(d.x, -d.z) / 6.2831853 + .5, first = floor(log(q) / RING), high = mix(.045, .125, lush), hidden = 0.; vec3 c = vec3(0.);
  for (int i = 11; i > 0; i--) {
    float ring = first + float(i), root = exp(ring * RING), wide = max(.0078, 5.2 / uFocal) + .016 * root, x = az * floor(6.2831853 / wide), cell = floor(x);
    float r = hash(vec3(cell, ring, 3.)), s = hash(vec3(ring, cell, 8.)), t = (root * (1. + RING * (s - .5)) - q) / (root * high * (.42 + .58 * r));
    if (t <= 0. || t >= 1.) continue;
    float bend_ = (r - .5) * .62 + sin(uTime * 1.1 + az * 60. + ring * .05) * .07, off = abs(x - cell - .5 - (s - .5) * .46 - bend_ * t * t), w = .17 * pow(1. - t, .85) + .012, soft = 1.1 / (wide * uFocal);
    float on = (1. - smoothstep(w, w + soft, off)) * step(r, .35 + lush * 1.2) * (1. - hidden);
    vec3 leaf = mix(vec3(.052, .098, .020), vec3(.150, .200, .048), fract(s * 7.3)); leaf = mix(vec3(.27, .225, .085) * (.6 + .5 * s), leaf, step(.05 + .90 * (1. - lush), fract(r * 11.7)));
    c += on * leaf * (.30 + 1.05 * t) * (1. + glow * t); hidden += on; if (hidden > .97) break;
  }
  return vec4(c, hidden);
}
void main() {
  vec2 q = (gl_FragCoord.xy / uSize - .5) * uSize; q = (q - uCentre) / (2. * uFocal); float k = dot(q, q);
  vec3 d = (2. * q.x * uRight + 2. * q.y * uUp + (1. - k) * uAhead) / (1. + k);
  vec3 sunT = sunThrough(.05, uSun.y), sunlight = sunT * smoothstep(-.006, .01, uSun.y), overhead = skyAt(vec3(0., 1., 0.)) * .55 + skyAt(normalize(uSun + vec3(0., .5, 0.))) * .15 + skyAt(normalize(vec3(-uSun.x, .4, -uSun.z))) * .3;
  vec3 night = vec3(.0017, .0034, .0074) * uNight / max(uLight, 1e-3) * 8.;
  vec3 c;
  float az = atan(d.x, -d.z), hill = uKind < .5 ? .012 + .075 * ridge(az) : uKind < 1.5 ? max(0., .05 * ridge(az) - .012) * smoothstep(.2, .9, abs(dot(normalize(d.xz + 1e-6), normalize(uAhead.xz + 1e-6)) - 1.) * 1.4) : 0.;
  vec3 level = skyAt(normalize(vec3(d.x, .012, d.z)));
  if (d.y > 0.) {
    c = skyAt(d) + night * (.55 + 1.1 * (1. - d.y) * (1. - d.y));
    if (uNight > .01) {
      vec3 e = uToSky * d; vec2 at = vec2(fract(.5 - atan(-e.z, e.x) / 6.2831853), .5 - asin(clamp(e.y, -1., 1.)) / 3.14159265);
      vec3 m = textureLod(uMilky, at, 0.).rgb; m = mix(vec3(dot(m, vec3(.33))), m, .6); c += m * m * vec3(.10, .11, .15) * uNight * uMilkyOn / max(uLight, 1e-3) * 5. * smoothstep(0., .25, d.y);
    }
    float mu = dot(d, uSun), off = acos(clamp(mu, -1., 1.));
    vec3 disc = sunT * smoothstep(-.03, .0, uSun.y);
    c += disc * (smoothstep(.0108, .0088, off) * 26. + exp(-off * 46.) * .55 + exp(-off * 11.) * .055);
    if (d.y < hill) { // far hills, already half sky
      float in_ = smoothstep(0., .0025, hill - d.y); vec3 rock = mix(vec3(.052, .060, .058), vec3(.050, .070, .040), uGreen) * (sunlight * max(uSun.y + .15, 0.) * .32 + overhead * 1.0);
      c = mix(c, mix(rock + night * .22, level, .52 + .2 * smoothstep(0., .03, hill - d.y) * (1. - uGreen * .5)), in_);
    }
  } else {
    float far = uEye / max(-d.y, 1e-4); vec3 g = d * far; vec2 p = g.xz; float fade = exp(-far / 60.);
    float n1 = fbm(vec3(p * .35, 1.)), n2 = fbm(vec3(p * 2.3, 4.)), n3 = noise(vec3(p * 17., 2.)); float n4 = noise(vec3(p * 74., 7.)), fine = exp(-far / 7.), grit = mix(.5, n2 * .5 + n3 * .3 + n4 * .2, fade); grit += (n4 - .5) * .35 * fine;
    vec3 albedo, n = vec3(0., 1., 0.); float wet = 0.;
    if (uKind < .5 && uGreen > .03) {
      // Sown in winter, a meadow in summer. Beyond thirty metres only the colour is left.
      float broad = fbm(vec3(p * vec2(.045, .06), 3.)), close_ = exp(-pow(far / 30., 2.)), lush = smoothstep(0., .75, uGreen), into = max(dot(normalize(d.xz), normalize(uSun.xz + 1e-5)), 0.);
      vec3 sward = mix(mix(vec3(.19, .165, .085), vec3(.135, .125, .062), broad), mix(vec3(.066, .108, .026), vec3(.112, .142, .038), smoothstep(.25, .7, broad)), lush);
      vec4 grass = close_ > .02 ? meadow(d, -d.y / length(d.xz), lush, vec3(1.5, 1.3, .25) * pow(into, 4.) * (1.05 - uSun.y)) : vec4(0.);
      albedo = mix(sward, grass.rgb * (.72 + .7 * broad) + sward * .34 * (1. - grass.a), close_) * (.9 + .25 * grit * exp(-far / 40.));
      n = normalize(vec3((n2 - .47) * .35 * fade, 1., 0.));
    } else if (uKind < .5) {
      albedo = mix(mix(vec3(.30, .235, .125), vec3(.215, .165, .095), n1), mix(vec3(.085, .135, .032), vec3(.155, .185, .055), n1), uGreen) * (.62 + .85 * grit);
      float row = fract(dot(p, vec2(.94, .34)) * 1.25 + (n2 - .5) * .25), crop = smoothstep(.16, .30, row) * smoothstep(.84, .70, row) * exp(-far / 26.); // sown in rows
      albedo = mix(albedo * mix(1., .72, exp(-far / 26.)), mix(vec3(.20, .215, .075), vec3(.10, .175, .035), uGreen) * (.55 + .95 * grit), crop * mix(.55, .92, uGreen));
      n = normalize(vec3((n2 - .47) * .9 * fade + (row - .5) * crop * .5, 1., (n3 - .5) * .5 * fade + (n4 - .5) * .5 * fine));
    } else if (uKind < 1.5) {
      float out_ = dot(p, normalize(uAhead.xz * 0. + vec2(uPerson.x, uPerson.z))) - 15.5 - 3.2 * (n1 - .5) - .5 * sin(uTime * .55 + n1 * 5.);
      wet = smoothstep(0., .25, out_);
      albedo = vec3(.50, .40, .275) * (.74 + .5 * grit) * mix(1., .55, smoothstep(-2.4, -.1, out_)); n = normalize(vec3((n2 - .47) * .5 * fade, 1., (n3 - .5) * .25 * fade));
      albedo = mix(albedo, vec3(.82), smoothstep(.55, 0., abs(out_ - .12)) * smoothstep(.35, .65, n2 + .2));
    } else {
      float drift = fbm(vec3(p.x * .35 + p.y * .1, p.y * 1.3, 2.));
      albedo = vec3(.80, .845, .90) * (.93 + .12 * grit); n = normalize(vec3((drift - .47) * .62 * mix(.35, 1., fade), 1., (n2 - .47) * .30 * fade));
    }
    float dark = shadow(g - uPerson), facing = max(dot(n, uSun), 0.);
    c = albedo / 3.1416 * (sunlight * facing * dark + overhead * 2.9 * mix(.72, 1., dark)) + night * albedo * (uKind > 1.5 ? 1.7 * (1. + 2.2 * n.x + 1.4 * n.z) : 3.4);
    if (uKind > 1.5) c += sunlight * dark * step(.985, hash(floor(vec3(p * 46., 3.)))) * pow(max(dot(reflect(d, n), uSun), 0.), 6.) * fade * .5;
    if (wet > 0.) {
      vec2 w = p * vec2(.55, .9); float calm = 1. / (1. + far * .018);
      vec2 s = vec2(fbm(vec3(w * .8 + uTime * .16, uTime * .10)) - .47, fbm(vec3(w * .8 - uTime * .13 + 9., uTime * .12)) - .47) * .42 + vec2(noise(vec3(w * 4.6, uTime * .5)) - .5, noise(vec3(w * 4.6 + 5., uTime * .5)) - .5) * .20 * calm;
      vec3 wn = normalize(vec3(s.x * mix(.35, 1., calm), 1., s.y * mix(.35, 1., calm))), r = reflect(d, wn); r.y = abs(r.y) + .004; r = normalize(r);
      float f = .02 + .98 * pow(1. - max(dot(-d, wn), 0.), 5.); f = min(f, .82);
      vec3 sea = mix(vec3(.010, .075, .085), vec3(.004, .030, .055), smoothstep(8., 60., far)) * (sunlight * max(uSun.y, 0.) * .55 + overhead * 1.4) + skyAt(r) * f;
      float gl = pow(max(dot(r, uSun), 0.), mix(900., 260., calm)); sea += sunT * smoothstep(-.02, .01, uSun.y) * gl * 5.;
      c = mix(c, sea + night * .5, wet);
    }
    c = mix(level + night * 1.3, c, exp(-far / (uKind > 1.5 ? 900. : 620.)));
  }
  // The person, ray by ray, inside a small box.
  vec3 o = -uPerson; float flatD = dot(d.xz, d.xz), t = max(-dot(o.xz, d.xz) / max(flatD, 1e-4), 0.);
  if (length(o.xz + d.xz * t) < .42) {
    float at = max(t - .7, .05), hit = 0., mat = 0., edge = 1.;
    for (int i = 0; i < 44; i++) { vec3 p = o + d * at; vec2 r = person(p); edge = min(edge, r.x / at * uFocal * uSize.x / 1440.); if (r.x < .0015 * at * .4) { hit = 1.; mat = r.y; break; } at += r.x * .9; if (at > t + .9) break; }
    if (hit > .5) {
      vec3 p = o + d * at; const vec2 e = vec2(.004, 0.);
      vec3 n = normalize(vec3(person(p + e.xyy).x - person(p - e.xyy).x, person(p + e.yxy).x - person(p - e.yxy).x, person(p + e.yyx).x - person(p - e.yyx).x));
      vec3 cloth = mat < 1.5 ? vec3(.035, .040, .055) : mat < 2.5 ? vec3(.62, .062, .045) : p.y > 1.60 || dot(n, normalize(vec3(uAhead.x, 0., uAhead.z))) < .1 ? vec3(.030, .024, .022) : vec3(.55, .36, .26);
      vec3 lit = cloth / 3.1416 * (sunlight * max(dot(n, uSun), 0.) + overhead * (2.0 + 1.3 * n.y) + sunlight * max(uSun.y, 0.) * .10 * max(-n.y + .4, 0.)) + night * cloth * 4. + sunlight * pow(1. - max(dot(n, -d), 0.), 3.) * .05 * smoothstep(-.2, .6, dot(d, uSun));
      c = lit;
    }
  }
  gl_FragColor = vec4(c * uLight, uShow);
  ${FINISH}
  gl_FragColor.rgb += (grain(gl_FragCoord.xy) - .5) / 255.;
}`

/** Everything placed on the dome goes through the same bend as the picture. */
const BEND = /* glsl */`
uniform vec3 uRight, uUp, uAhead; uniform vec2 uSize, uCentre; uniform float uFocal;
vec4 bend(vec3 d) { float c = dot(d, uAhead); if (c < -.72) return vec4(9., 9., 0., 1.); vec2 p = vec2(dot(d, uRight), dot(d, uUp)) * 2. * uFocal / (1. + c) + uCentre; return vec4(p / uSize * 2., 0., 1.); }`

export class GroundView {
  readonly group = new T.Group()
  /** Degrees added by the visitor's own turning, and how wide the view is. */
  turn = 0; lift = 0; zoom = 1
  /** At the pole the Sun keeps its height all day. */
  level = false
  private lut: T.WebGLRenderTarget
  private lutScene = new T.Scene()
  private lutCamera = new T.Camera()
  private lutMaterial: T.ShaderMaterial
  private picture: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  private dots: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private stars: T.Points<T.BufferGeometry, T.ShaderMaterial> | null = null
  private bent: Record<string, T.IUniform>
  private built = ''
  private sun = new T.Vector3()
  private following = NaN
  private away = 10
  private aim = new T.Vector3()
  private steady = false
  constructor() {
    const u = (value: unknown) => ({ value })
    this.lut = new T.WebGLRenderTarget(160, 96, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter })
    this.lutMaterial = new T.ShaderMaterial({ vertexShader: FULL, fragmentShader: LUT, uniforms: { uAlt: u(.5) }, depthTest: false, depthWrite: false })
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.lutMaterial); quad.frustumCulled = false; this.lutScene.add(quad)
    this.bent = { uRight: u(new T.Vector3(1, 0, 0)), uUp: u(new T.Vector3(0, 1, 0)), uAhead: u(new T.Vector3(0, 0, -1)), uSize: u(new T.Vector2(1, 1)), uCentre: u(new T.Vector2()), uFocal: u(400) }
    this.picture = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      vertexShader: FULL, fragmentShader: VIEW, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { ...this.bent, uSize: u(new T.Vector2(1, 1)), uCentre: u(new T.Vector2()), uFocal: u(400), uLut: u(this.lut.texture), uMilky: u(null), uMilkyOn: u(0), uSun: u(this.sun), uPerson: u(new T.Vector3(0, -2, -8)), uToSky: u(new T.Matrix3()), uLight: u(1), uShow: u(0), uKind: u(0), uGreen: u(0), uTime: u(0), uNight: u(0), uEye: u(2) },
    }))
    this.dots = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { ...this.bent, uSun: u(this.sun), uRatio: u(1), uNow: u(0), uShow: u(0), uTitle: u(new T.Vector2(-.36, .2)) },
      vertexShader: /* glsl */`
attribute vec3 look; uniform vec2 uTitle; uniform vec3 uSun; uniform float uRatio, uNow, uShow; varying vec4 vColour; varying float vDisc; ${BEND}
void main() { // look: kind (0 other days, 1 today's path, 2 a Sun), when it happens, size
  float done = step(look.y, uNow), below = position.y < -.004 ? 1. : 0.;
  vDisc = step(1.5, look.x);
  float a = look.x < .5 ? .50 : look.x < 1.5 ? mix(.30, .95, done) : mix(.20, .98, done);
  vColour = vec4(look.x < .5 ? vec3(.86, .93, 1.) : vec3(1., .90, .62), a * uShow * (below > .5 ? (look.x > 2.5 ? .34 : 0.) : 1.));
  vColour.a *= mix(1., smoothstep(.9990, .9955, dot(normalize(position), uSun)), step(1.5, look.x) * step(look.x, 2.5)); // the real Sun is already there
  gl_PointSize = look.z * uRatio; gl_Position = bend(position);
  vColour.a *= 1. - .92 * (1. - smoothstep(uTitle.x, uTitle.x + .1, gl_Position.x)) * smoothstep(uTitle.y, uTitle.y + .1, gl_Position.y); // keep the title readable
}`,
      fragmentShader: /* glsl */`
varying vec4 vColour; varying float vDisc;
void main() { float d = length(gl_PointCoord - .5) * 2.; float a = vDisc > .5 ? smoothstep(.52, .42, d) + exp(-d * 3.4) * .5 * (1. - smoothstep(.8, 1., d)) : 1. - smoothstep(.45, 1., d);
  gl_FragColor = vec4(mix(vColour.rgb, vec3(1., .99, .93), vDisc * smoothstep(.5, .2, d)), vColour.a * clamp(a, 0., 1.)); }`,
    }))
    for (const m of [this.picture, this.dots]) m.frustumCulled = false
    this.picture.renderOrder = 20; this.dots.renderOrder = 22
    this.group.add(this.picture, this.dots); this.group.visible = false
  }
  setStars(geometry: T.BufferGeometry) {
    const material = starMaterial()
    Object.assign(material.uniforms, this.bent, { uFromSky: { value: new T.Matrix3() } }); material.transparent = true
    material.vertexShader = /* glsl */`
attribute vec4 look; attribute vec3 sky; uniform float uRatio, uPower; uniform mat3 uFromSky; varying vec3 vColour; ${BEND}
void main() {
  vec3 d = uFromSky * sky; float bright = pow(2.512, 2.2 - look.w);
  gl_PointSize = clamp(1.5 + 1.0 * sqrt(bright), 1.6, 5.6) * uRatio;
  vColour = look.rgb * clamp(.24 + .5 * bright, .16, 1.5) * uPower * smoothstep(.01, .16, d.y); gl_Position = d.y < .0 ? vec4(9., 9., 0., 1.) : bend(d);
}`
    this.stars = new T.Points(geometry, material); this.stars.frustumCulled = false; this.stars.renderOrder = 21; this.group.add(this.stars)
  }

  private build(v: SkyView) {
    const key = [v.place.lat, v.place.lon, v.start, v.eight].join()
    if (key === this.built) return
    this.built = key
    const at: number[] = [], look: number[] = [], p = new T.Vector3()
    const put = (az: number, alt: number, kind: number, when: number, size: number) => { skyDir(az, alt, p); at.push(p.x, p.y, p.z); look.push(kind, when, size) }
    const path = (start: number, n: number, each: (az: number, alt: number, k: number) => void) => { for (let i = 0; i < n; i++) { const { az, alt } = lookAtSun(v.place.lat, v.place.lon, sunAt(start + i / n * DAY)); each(az, alt, i / n) } }
    if (v.eight) {
      const hour = (v.epoch - Date.UTC(new Date(v.epoch).getUTCFullYear(), 0, 1)) % DAY / HOUR
      for (const s of figureEight(new Date(v.epoch).getUTCFullYear(), v.place, hour, 5)) put(s.az, s.alt, 3, s.day / 365, 30)
    } else {
      for (const start of [v.dates.jun, v.dates.mar, v.dates.dec]) if (Math.abs(start - v.start) > 4 * DAY) path(start, 260, (az, alt) => put(az, alt, 0, 0, 2.1))
      path(v.start, 420, (az, alt, k) => put(az, alt, 1, k, 2.8)); path(v.start, 24, (az, alt, k) => put(az, alt, 2, k, 34))
    }
    const g = this.dots.geometry; g.dispose()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('look', new T.Float32BufferAttribute(look, 3))
  }

  /** Where a direction lands on screen, in CSS pixels from the top left; null behind the visitor. */
  project(d: T.Vector3, width: number, height: number): { x: number; y: number } | null {
    const b = this.bent, c = d.dot(b.uAhead.value as T.Vector3)
    if (c < -.3) return null
    const k = 2 * b.uFocal.value / (1 + c), centre = b.uCentre.value as T.Vector2
    return { x: width / 2 + d.dot(b.uRight.value as T.Vector3) * k + centre.x, y: height / 2 - d.dot(b.uUp.value as T.Vector3) * k - centre.y }
  }

  update(gl: T.WebGLRenderer, v: SkyView, size: { width: number; height: number }, show: number, delta: number, seconds: number, milky: T.Texture | null, still: boolean, free: { top: number; bottom: number }) {
    this.group.visible = show > .002
    if (!this.group.visible) { this.following = NaN; return }
    this.build(v); this.level = v.kind === 'snow'
    const { width, height } = size, upright = (width <= 720 && height > 510) || width / height < .9, sun = sunAt(v.epoch), { alt, az } = lookAtSun(v.place.lat, v.place.lon, sun)
    // A year of single days goes by in small steps, so the Sun glides from one to the next.
    skyDir(az, alt, this.aim); if (v.eight && !still && this.steady) this.sun.lerp(this.aim, 1 - Math.exp(-delta * 16)).normalize(); else this.sun.copy(this.aim)
    this.steady = v.eight
    // At the pole the view turns with the Sun; elsewhere it leans a little towards it.
    const gap = ((az - v.face + 540) % 360) - 180, wanted = v.eight ? v.face : v.kind === 'snow' ? az - 26 : v.face + Math.max(-1, Math.min(1, gap / 100)) * (upright ? 76 : 30)
    if (Number.isNaN(this.following) || still) this.following = wanted
    const behind = ((wanted - this.following + 540) % 360) - 180
    this.following += behind * (1 - Math.exp(-delta * 2.2))
    const b = this.bent, high = v.kind === 'snow' ? (v.eight ? 12 : 23) : 90 - Math.abs(v.place.lat - (v.eight ? 23.4 * Math.sign(v.place.lat || 1) : sun.dec)), more = Math.max(0, high - 27)
    // The higher the Sun climbs that day, the more sky is shown.
    const low = !upright && height <= 510
    let wide = low ? 84 + more * .64 : v.eight ? 90 : 84 + more * .2, tip = low ? 17 + more * .4 : 22 + more * .22
    if (upright) {
      // On a phone the noon Sun belongs just under the title, with the ground still in sight.
      const above = height * .48 - free.top - 46, below = free.bottom - 95 - height * .48
      for (wide = 47; wide <= 68; wide++) { const f = width / 2 / Math.tan(wide / 2 * RAD); tip = Math.max(v.eight ? 0 : 30, high + 3 - 2 * Math.atan(above / f) / RAD); if (f * Math.tan(tip / 2 * RAD) < below) break }
    }
    wide *= Math.min(1.12, Math.max(.35, this.zoom))
    const pitch = Math.max(-8, Math.min(80, tip + this.lift)), look = this.following + this.turn
    b.uFocal.value = width / 2 / (2 * Math.tan(wide / 2 * RAD))
    skyDir(look, pitch, b.uAhead.value); skyDir(look + 90, 0, b.uRight.value); b.uUp.value.crossVectors(b.uRight.value, b.uAhead.value).normalize()
    b.uSize.value.set(width, height); b.uCentre.value.set(0, upright ? height * .02 : 0)

    const u = this.picture.material.uniforms, ratio = gl.getPixelRatio()
    u.uFocal.value = b.uFocal.value * ratio; u.uSize.value.set(width * ratio, height * ratio); u.uCentre.value.copy(b.uCentre.value).multiplyScalar(ratio)
    u.uShow.value = show; u.uKind.value = v.kind === 'field' ? 0 : v.kind === 'shore' ? 1 : 2; u.uTime.value = seconds
    u.uGreen.value = Math.min(1, Math.max(0, (dayHours(Math.abs(v.place.lat) > 60 ? 0 : v.place.lat, sun.dec) - 10.6) / 3.2)); u.uEye.value = 2.1
    // The person stands ahead and to the side, clear of the controls.
    const side = v.face + (upright ? 12 : v.eight ? 46 : 50), near = upright ? 10 : 11.5, feet = u.uPerson.value as T.Vector3
    if (upright || (v.kind === 'snow' && !v.eight)) skyDir(this.following + (upright ? 13 : 24), 0, u.uPerson.value); else skyDir(side, 0, u.uPerson.value)
    // Far enough off for the feet to stay above the controls; looking around does not move anyone.
    if (!this.turn && !this.lift && this.zoom === 1) for (this.away = near; this.away < (low ? 19 : 30); this.away += .25) { const foot = this.project(this.aim.copy(feet).multiplyScalar(this.away).setY(-2.1).normalize(), width, height); if (!foot || foot.y < free.bottom - 14) break }
    feet.multiplyScalar(this.away).setY(-2.1)
    // Eyes and cameras open up as it gets dark.
    const stops: [number, number][] = [[-16, 900], [-12, 420], [-7, 90], [-4, 38], [0, 17], [6, 13.5], [90, 12.5]]
    let i = 0; while (i < stops.length - 2 && alt > stops[i + 1][0]) i++
    const k = Math.min(1, Math.max(0, (alt - stops[i][0]) / (stops[i + 1][0] - stops[i][0])))
    u.uLight.value = stops[i][1] * (stops[i + 1][1] / stops[i][1]) ** k
    u.uNight.value = Math.min(1, Math.max(0, (-alt - 4) / 9))
    if (milky) { u.uMilky.value = milky; u.uMilkyOn.value = 1 }

    // From the plain equatorial frame (y to the pole, x to the equinox) to east, up, south.
    const p = v.place.lat * RAD, t = (sun.gst + v.place.lon) * RAD, m = fromSky.set(
      -Math.sin(t), 0, -Math.cos(t),
      Math.cos(p) * Math.cos(t), Math.sin(p), -Math.cos(p) * Math.sin(t),
      Math.sin(p) * Math.cos(t), -Math.cos(p), -Math.sin(p) * Math.sin(t))
    u.uToSky.value.copy(m).transpose()
    if (this.stars) { const s = this.stars.material.uniforms; s.uFromSky.value.copy(m); s.uPower.value = u.uNight.value * show * 1.15; s.uRatio.value = ratio; this.stars.visible = u.uNight.value > .01 }
    const dots = this.dots.material.uniforms
    dots.uTitle.value.set(upright ? 2 : -.36, .87 - 2 * free.top / height); dots.uRatio.value = ratio * (upright ? .82 : 1); dots.uShow.value = show
    dots.uNow.value = v.eight ? (v.epoch - Date.UTC(new Date(v.epoch).getUTCFullYear(), 0, 1)) / DAY / 365 : (v.epoch - v.start) / DAY

    this.lutMaterial.uniforms.uAlt.value = alt * RAD
    const target = gl.getRenderTarget(), tone = gl.toneMapping
    gl.toneMapping = T.NoToneMapping; gl.setRenderTarget(this.lut); gl.render(this.lutScene, this.lutCamera); gl.setRenderTarget(target); gl.toneMapping = tone
  }
  dispose() {
    this.lut.dispose(); this.lutMaterial.dispose(); this.picture.geometry.dispose(); this.picture.material.dispose(); this.dots.geometry.dispose(); this.dots.material.dispose(); this.stars?.material.dispose()
  }
}
const fromSky = new T.Matrix3()
