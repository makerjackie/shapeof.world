/**
 * A column of ash, as a real volume: light goes into it, dies away, and comes from inside where something burns or flashes.
 * The outline is a cone that widens as it swallows air, with a cap where it stops rising and spreads. Its surface is billows that are
 * carried upwards by the flow and grow with the column. Kilometres; the vent stands at x = z = 0.
 */
import * as T from 'three'
import { skyGlsl } from './dusk'
import { Fill, lightTarget } from './stage'

export type Column = {
  /** Height of the vent; of the middle of the cap; half width and half height of the cap. */
  vent: number; cap: number; wide: number; high: number
  /** Radius at the vent and how much it widens for each kilometre. */
  neck: number; grow: number
  /** How thick the smoke is, 0 to 1; how much of it comes in separate bursts. */
  dense: number; gaps: number
  /** Sideways push of the wind. */
  wind: number
  /** Brightness of the fire at the foot. */
  fire: number
  /** How pale the ash is, 0 to 1. */
  pale: number
  /** How far the middle shoots past the cap before it falls back. */
  dome: number
}
export const PLINIAN: Column = { vent: 2.42, cap: 8.4, wide: 9.5, high: 1.15, neck: 0.2, grow: 0.27, dense: 1, gaps: 0, wind: 0.5, fire: 1, pale: 0.5, dome: 0 }

export class Plume {
  readonly column: Column = { ...PLINIAN }
  /** Two flashes inside: place, then strength. */
  readonly flash = [new T.Vector4(0, 6, 0, 0), new T.Vector4(0, 6, 0, 0)]
  /** Seconds the smoke has been moving. */
  clock = 0
  private raw = lightTarget(2, 2, { count: 2 })
  private old = lightTarget(2, 2)
  private mixed = lightTarget(2, 2)
  private march: Fill
  private settle: Fill
  private lay: Fill
  private was = new T.Matrix4()
  private fresh = true
  private frame = 0
  constructor(private gl: T.WebGLRenderer, noise: T.Texture, steps: number) {
    this.march = new Fill(/* glsl */`uniform sampler3D uNoise; uniform vec3 uEye; uniform mat4 uUnproject; uniform float uFrame, uTime; uniform vec4 uA, uB, uC; uniform vec4 uFlash[2]; uniform float uRim; layout(location = 0) out vec4 o; layout(location = 1) out vec4 depth;
${skyGlsl}
#define VENT uA.x
#define CAP uA.y
#define WIDE uA.z
#define HIGH uA.w
#define NECK uB.x
#define GROW uB.y
#define DENSE uB.z
#define GAPS uB.w
#define WIND uC.x
#define FIRE uC.y
#define PALE uC.z
#define DOME uC.w
vec2 lean(float h) { return vec2(.95, -.3) * WIND * pow(max(h, 0.) * .16, 1.7); }
float ball(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / max(b, 1e-3); }
/** Smooth outline: distance, radius of the billows here, how much this is cap rather than column. */
vec3 outline(vec3 p) {
  float h = p.y - VENT, R = NECK + GROW * max(h, 0.) * (1. - .30 * smoothstep(0., CAP - VENT, h)); R += .10 * exp(-abs(h - .5) * 2.) * DENSE; vec2 q = p.xz - lean(h); float side = (length(q) - R) * .97; side = max(side, h - (CAP - VENT + DOME * .5)); side = max(side, -h - .1);
  vec3 c = vec3(p.xz - lean(CAP - VENT), p.y - CAP).xzy; float far = length(c.xz) / WIDE; c.y -= HIGH * .35 * far * far; float cap = ball(c, vec3(WIDE, HIGH, WIDE)); if (DOME > .01) { float top = ball(vec3(p.xz - lean(CAP - VENT), p.y - CAP - DOME * .38).xzy, vec3(DOME * .62 + R * .5, DOME * .62, DOME * .62 + R * .5)), b = DOME * .5, f = clamp(.5 + .5 * (cap - top) / b, 0., 1.); cap = mix(cap, top, f) - b * f * (1. - f); } float k = R * .8, m = clamp(.5 + .5 * (side - cap) / k, 0., 1.);
  float flat_ = smoothstep(1.6, 4., WIDE); return vec3(mix(side, cap, m) - k * m * (1. - m), mix(R, mix(max(R, min(WIDE, HIGH) * .85), max(R * .9, HIGH * .9), flat_), m), m * flat_);
}
/** Where this bit of smoke sits in the pattern that rides upwards with it. */
vec3 carried(vec3 p, float R) { float h = max(p.y - VENT, 0.), a = NECK + .02; vec2 q = (p.xz - lean(h)) / R; float s = 2. / GROW * (sqrt(a + GROW * h) - sqrt(a)); return vec3(q.x, s * 1.35 - uTime * .36 + dot(q, q) * .35, q.y); }
vec3 spread(vec3 p) { vec2 q = p.xz - lean(CAP - VENT); float far = length(q), a = atan(q.y, q.x); return vec3(log(max(far, .12)) * 1.55 - uTime * .035, a / 6.2831853 * 9.6, (p.y - CAP) / max(HIGH, .2) * .55); }
/** Kilometres inside the billowing surface; negative outside. fine: 0 leaves out the small billows. */
float inside(vec3 p, vec3 s, float fine) {
  float d = -s.x, R = s.y; if (d < -R * .95) return d + R * .30;
  float bump = 0.;
  if (s.z < .98) { vec3 q = carried(p, R); vec2 a = texture(uNoise, q * .27).rg, b = texture(uNoise, q * .71 + .3).rg; float e = (a.g - .52) * .95 + (a.r - .5) * .7 + (b.g - .5) * .40; if (fine > 0.) e += (texture(uNoise, q * 1.9 + .6).g - .5) * .17 * fine + (texture(uNoise, q * 5.1).g - .5) * .06 * fine; bump += e * (1. - s.z); }
  if (s.z > .02) { vec3 q = spread(p); vec2 a = texture(uNoise, q * vec3(.40, .416667, .40)).rg, b = texture(uNoise, q * vec3(1.02, 1.0416667, 1.02) + .3).rg; float e = (a.g - .5) * .95 + (a.r - .5) * .8 + (b.g - .5) * .42; if (fine > 0.) e += (texture(uNoise, q * vec3(2.6, 2.604167, 2.6) + .6).g - .5) * .19 * fine + (texture(uNoise, q * vec3(6.4, 6.458333, 6.4)).g - .5) * .07 * fine; bump += e * s.z; }
  d += bump * R * .92;
  if (GAPS > 0.) { float h = p.y - VENT, beat = texture(uNoise, vec3(.31, (2. / GROW * (sqrt(NECK + .02 + GROW * max(h, 0.)) - sqrt(NECK + .02))) * .10 - uTime * .036, .7)).r; d -= R * 2.2 * GAPS * smoothstep(.56, .44, beat); }
  return d;
}
float lit(float g, float m) { float k = 1. + g * g - 2. * g * m; return (1. - g * g) / (k * sqrt(k)) * .0796; }
void main() {
  vec4 far = uUnproject * vec4(vUv * 2. - 1., 1., 1.); vec3 dir = normalize(far.xyz / far.w - uEye); float m = dot(dir, SUN);
  float low = VENT - .06, top = CAP + HIGH * 2.3 + .4 + DOME * 1.3, t = 0., end = 60.; if (abs(dir.y) > 1e-4) { float a = (low - uEye.y) / dir.y, b = (top - uEye.y) / dir.y; t = max(0., min(a, b)); end = min(end, max(a, b)); }
  { vec2 c = lean(CAP - VENT); float w = WIDE * 1.18 + 1.2, b = dot(uEye.xz - c, dir.xz), a = dot(dir.xz, dir.xz), q = dot(uEye.xz - c, uEye.xz - c) - w * w, k = b * b - a * q; if (k < 0.) end = -1.; else { k = sqrt(k); t = max(t, (-b - k) / a); end = min(end, (-b + k) / a); } }
  // While the mountain is whole, the near side of the crater hides the foot of the smoke.
  if (uRim > 0.) { float b = dot(uEye.xz, dir.xz), a = dot(dir.xz, dir.xz), k = b * b - a * (dot(uEye.xz, uEye.xz) - .1156); if (k > 0.) { float near = (-b - sqrt(k)) / a, far_ = (-b + sqrt(k)) / a; if (near > 0. && uEye.y + dir.y * near < uRim) end = min(end, near); else if (uEye.y + dir.y * far_ < uRim - .06 && far_ > 0.) end = min(end, far_ + .02); } }
  vec3 light = vec3(0.); float clear = 1., where = 0., weight = 0.;
  if (t < end && DENSE > .01) {
    float jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uFrame, 32.) * 5.588238, vec2(.06711056, .00583715)))); bool first = true; float litTo = -1.; vec3 sun = vec3(0.), sky = vec3(0.);
    float phase = mix(lit(.55, m), lit(-.15, m), .55) * 12.6;
    for (int k = 0; k < ${steps}; k++) {
      vec3 p = uEye + dir * t, s = outline(p); float R = s.y, least = max(R * .05, t * .0028), d = inside(p, s, smoothstep(R * .7, R * .2, abs(s.x)) );
      if (first && d > -R * .3) { t -= least * jump; first = false; }
      if (d > 0.) {
        float soft_ = smoothstep(0., R * .10, d), h = p.y - VENT, thick = soft_ * DENSE * (2.6 / max(R, .12));
        if (t > litTo) {
          // How deep in shadow: along the light, and straight up.
          float deep = 0., hop = R * .20; vec3 l = p; for (int j = 0; j < 3; j++) { l += SUN * hop; float e = inside(l, outline(l), 0.); deep += clamp(e / (R * .16), 0., 1.) * hop * (2.6 / R); hop *= 2.1; }
          vec3 u = p + vec3(0., R * .28, 0.); float roof = clamp(inside(u, outline(u), 0.) / (R * .22), 0., 1.), under = clamp(inside(p - vec3(.0, R * .28, .0) + dir * 0., outline(p - vec3(0., R * .28, 0.)), 0.) / (R * .25), 0., 1.);
          sun = SUNLIGHT * sunHeight(p.y) * (exp(-deep * 1.25) * phase + .22 * exp(-deep * .32));
          sky = mix(vec3(.010, .013, .032), vec3(.070, .105, .235), 1. - roof) + vec3(.050, .026, .028) * (1. - under) + vec3(.15, .062, .045) * (1. - roof) * smoothstep(0., .9, dot(normalize(vec3(p.x, 0., p.z) + 1e-4), normalize(vec3(SUN.x, 0., SUN.z)))); litTo = t + least * 2.2; }
        vec3 ash = mix(vec3(.21, .175, .165), vec3(.56, .51, .50), clamp(PALE + h * .07 - .25, 0., 1.)); vec3 c = ash * (sun + sky);
        // Fire at the foot, seen through the smoke, and thrown up on its underside.
        float v2 = dot(p - vec3(0., VENT + .15, 0.), p - vec3(0., VENT + .15, 0.)); float core = smoothstep(R * .15, R * .75, d) * exp(-max(h, 0.) * 1.5); c += FIRE * (vec3(3.4, .86, .13) * core * 2.4 + ash * vec3(2.9, .70, .13) * .55 / (v2 * 2.6 + .16) * exp(-sqrt(v2) * .75));
        for (int j = 0; j < 2; j++) if (uFlash[j].w > .001) { vec3 f = uFlash[j].xyz - p; float g = dot(f, f); c += ash * vec3(.66, .62, 1.) * uFlash[j].w * (1. / (g * 1.6 + .05)) * exp(-sqrt(g) * .55) * (.55 + .45 * soft_); }
        float part = 1. - exp(-thick * least * 4.2); light += c * part * clear; where += t * part * clear; weight += part * clear; clear *= 1. - part; if (clear < .015) { clear = 0.; break; }
        t += least * (1. + .8 * clamp(1. - d / (R * .3), 0., 1.));
      } else t += max(least * .8, -d * .55);
      if (t > end) break;
    }
  }
  float dist = weight > 0. ? where / weight : 40.; float fog = 1. - exp(-pow(max(dist - 7., 0.) / 34., 1.3)); light = mix(light, skyClear(normalize(vec3(dir.x, max(dir.y, .02), dir.z))) * (1. - clear), fog);
  o = vec4(max(light, 0.), clear); depth = vec4(dist, 0., 0., 1.);
}`, { uNoise: { value: noise }, uEye: { value: new T.Vector3() }, uUnproject: { value: new T.Matrix4() }, uFrame: { value: 0 }, uTime: { value: 0 }, uA: { value: new T.Vector4() }, uB: { value: new T.Vector4() }, uC: { value: new T.Vector4() }, uRim: { value: 0 }, uFlash: { value: this.flash } })
    this.settle = new Fill(/* glsl */`uniform sampler2D uNew, uDepth, uOld; uniform mat4 uUnproject, uWas; uniform vec3 uEye; uniform vec2 uTexel; uniform float uKeep; out vec4 o;
void main() {
  vec4 c = texture(uNew, vUv), sum = vec4(0.), sq = vec4(0.); for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec4 s = texture(uNew, vUv + vec2(a, b) * uTexel); sum += s; sq += s * s; }
  sum /= 9.; vec4 dev = sqrt(max(sq / 9. - sum * sum, 0.)) * 1.35 + .003, low = sum - dev, high = sum + dev; vec4 far = uUnproject * vec4(vUv * 2. - 1., 1., 1.); vec3 p = uEye + normalize(far.xyz / far.w - uEye) * texture(uDepth, vUv).r;
  vec4 w = uWas * vec4(p, 1.); vec2 uv = w.xy / w.w * .5 + .5; bool gone = w.w <= 0. || any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.))); o = gone ? sum : mix(c, clamp(texture(uOld, uv), low, high), uKeep);
}`, { uNew: { value: null }, uDepth: { value: null }, uOld: { value: null }, uUnproject: { value: new T.Matrix4() }, uWas: { value: new T.Matrix4() }, uEye: { value: new T.Vector3() }, uTexel: { value: new T.Vector2() }, uKeep: { value: 0 } })
    this.lay = new Fill(/* glsl */`uniform sampler2D uCloud; uniform vec2 uTexel; out vec4 o; void main() { vec4 c = texture(uCloud, vUv); vec4 b = (texture(uCloud, vUv + uTexel * vec2(1., 0.)) + texture(uCloud, vUv - uTexel * vec2(1., 0.)) + texture(uCloud, vUv + uTexel * vec2(0., 1.)) + texture(uCloud, vUv - uTexel * vec2(0., 1.))) * .25; c = max(c + (c - b) * .55, 0.); o = vec4(c.rgb, 1. - clamp(c.a, 0., 1.)); }`, { uCloud: { value: null }, uTexel: { value: new T.Vector2() } }, { transparent: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })
  }
  /** Height of the rim in front, or 0 when it has been cut away. */
  set rim(v: number) { this.march.u.uRim.value = v }
  resize(w: number, h: number) { for (const t of [this.raw, this.old, this.mixed]) t.setSize(Math.max(8, Math.round(w)), Math.max(8, Math.round(h))); this.fresh = true }
  get size() { return [this.raw.width, this.raw.height] }
  warm() { return Promise.all([this.march, this.settle, this.lay].map(f => f.warm(this.gl))) }
  cut() { this.fresh = true }
  /** Works the smoke out, into pictures of its own. Call before drawing anything else of this frame. */
  think(camera: T.PerspectiveCamera) {
    const { gl, march, settle } = this, c = this.column, away = new T.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse), u = march.u, s = settle.u; for (const f of [march, settle]) { f.u.uEye.value.copy(camera.position); f.u.uUnproject.value.copy(away) }
    u.uA.value.set(c.vent, c.cap, c.wide, c.high); u.uB.value.set(c.neck, c.grow, c.dense, c.gaps); u.uC.value.set(c.wind, c.fire, c.pale, c.dome); u.uTime.value = this.clock; u.uFrame.value = this.frame++; march.draw(gl, this.raw)
    s.uNew.value = this.raw.textures[0]; s.uDepth.value = this.raw.textures[1]; s.uOld.value = this.old.texture; s.uTexel.value.set(1 / this.raw.width, 1 / this.raw.height); s.uWas.value.copy(this.was); s.uKeep.value = this.fresh ? 0 : 0.88; settle.draw(gl, this.mixed); const t = this.old; this.old = this.mixed; this.mixed = t
    this.was.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fresh = false
  }
  /** Lays the smoke over what is there. */
  draw() { this.lay.u.uCloud.value = this.old.texture; this.lay.u.uTexel.value.set(1 / this.old.width, 1 / this.old.height); this.lay.draw(this.gl) }
  dispose() { for (const t of [this.raw, this.old, this.mixed]) t.dispose(); for (const f of [this.march, this.settle, this.lay]) f.dispose() }
}
