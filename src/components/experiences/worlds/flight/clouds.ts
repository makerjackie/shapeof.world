/**
 * A sea of cloud seen from just above, with the furrow that a passing plane presses into it.
 *
 * The furrow is worked out, not drawn. Behind the wing trail two whirls, turning against each other, that push the air between
 * them down. For every point behind the plane we follow that flow back to where the air was before the plane came, and take the
 * cloud from there. Depth is stretched so that the furrow can be seen close behind the plane; see SOURCE.md.
 *
 * Metres. The plane stands still at the origin, facing -z; the clouds go by towards +z.
 */
import * as T from 'three'
import { Fill, lightTarget } from './stage'
import { SUN, skyGlsl } from './sky'

/** Height of the wing above the mean cloud top, distance between the whirls, how far they sink in the end and over what distance. */
export const WAKE = { height: 13, apart: 50, sink: 38, over: 230, core: 3.4 } as const
const AREA = { x: 80, low: -72, high: 40, long: 900 } as const, GRID = [72, 100, 56] as const

const flow = /* glsl */`
float whirlY(float z) { return ${(WAKE.height + 1.5).toFixed(2)} - ${WAKE.sink.toFixed(1)} * (1. - exp(-z / ${WAKE.over.toFixed(1)})); }
/** Sideways and up speed of the air behind the plane, per metre flown. */
vec2 wake(vec2 p, float z) {
  float push = ${(WAKE.apart * WAKE.sink / WAKE.over).toFixed(4)} * exp(-z / ${WAKE.over.toFixed(1)}) * (1. - .4 * exp(-z / 30.)), rc = ${WAKE.core.toFixed(1)} + z * .006;
  vec2 a = p - vec2(${(WAKE.apart / 2).toFixed(1)}, whirlY(z)), b = p - vec2(${(-WAKE.apart / 2).toFixed(1)}, whirlY(z));
  return push * (vec2(-a.y, a.x) / (dot(a, a) + rc * rc) - vec2(-b.y, b.x) / (dot(b, b) + rc * rc));
}`

export class Clouds {
  /** Metres that have gone by. */
  drift = 0
  readonly noise: T.WebGL3DRenderTarget
  readonly back: T.WebGL3DRenderTarget
  private raw: T.WebGLRenderTarget
  private old: T.WebGLRenderTarget
  private mixed: T.WebGLRenderTarget
  private march: Fill
  private settle: Fill
  private lay: Fill
  private was = new T.Matrix4()
  private wasDrift = 0
  private fresh = true
  private frame = 0

  constructor(private gl: T.WebGLRenderer, steps: number) {
    const [w, h, d] = GRID
    this.noise = new T.WebGL3DRenderTarget(96, 96, 96, { format: T.RGFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false, generateMipmaps: false }); this.noise.texture.wrapR = T.RepeatWrapping
    this.back = new T.WebGL3DRenderTarget(w, h, d, { format: T.RGBAFormat, type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false })
    const first = this.back.clone()
    const make = new Fill(/* glsl */`uniform float uLayer; out vec4 o;
vec3 hash3(vec3 p) { uvec3 v = uvec3(ivec3(p) + 4096) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v) / 4294967295.; }
float puffs(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i; float best = 9.; for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) for (int c = -1; c < 2; c++) { vec3 k = vec3(a, b, c), q = k + hash3(mod(i + k, n) + n * 13.) - f; best = min(best, dot(q, q)); } return 1. - min(sqrt(best), 1.); }
float slope(vec3 i, vec3 f, vec3 k, float n) { vec3 g = hash3(mod(i + k, n) + n * 7.) * 2. - 1.; return dot(g, f - k); }
float soft(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 e = vec2(0., 1.);
  return mix(mix(mix(slope(i, f, e.xxx, n), slope(i, f, e.yxx, n), u.x), mix(slope(i, f, e.xyx, n), slope(i, f, e.yyx, n), u.x), u.y), mix(mix(slope(i, f, e.xxy, n), slope(i, f, e.yxy, n), u.x), mix(slope(i, f, e.xyy, n), slope(i, f, e.yyy, n), u.x), u.y), u.z); }
void main() { vec3 p = vec3(vUv, (uLayer + .5) / 96.);
  float a = soft(p, 4.) + soft(p, 8.) * .5 + soft(p, 16.) * .25, b = puffs(p, 4.) * .6 + puffs(p, 8.) * .28 + puffs(p, 16.) * .12, c = puffs(p, 6.) * .56 + puffs(p, 12.) * .29 + puffs(p, 24.) * .15;
  o = vec4(clamp(.5 + a * .42 + (b - .45) * .9, 0., 1.), clamp((c - .12) * 1.35, 0., 1.), 0., 1.); }`, { uLayer: { value: 0 } })
    for (let k = 0; k < 96; k++) { make.u.uLayer.value = k; make.draw(gl, this.noise as unknown as T.WebGLRenderTarget, k) }
    make.dispose()
    const trace = new Fill(/* glsl */`uniform float uLayer; out vec4 o; ${flow}
void main() { float s = uLayer / ${(d - 1).toFixed(1)}, z = s * s * ${AREA.long.toFixed(1)}; vec2 p = vec2((vUv.x * ${w.toFixed(1)} - .5) / ${(w - 1).toFixed(1)} * ${AREA.x.toFixed(1)}, mix(${AREA.low.toFixed(1)}, ${AREA.high.toFixed(1)}, vUv.y)), q = p;
  int n = 4 + int(z * .45); n = min(n, 300); float dz = z / float(n);
  for (int k = 0; k < n; k++) { vec2 m = q - wake(q, z) * dz * .5; q -= wake(m, z - dz * .5) * dz; z -= dz; }
  // How far neighbouring air has been pulled apart: where that is a lot, fine detail would turn to specks.
  vec2 e = fwidth(p), a = dFdx(q) / e.x, b = dFdy(q) / e.y; o = vec4(q - p, min(sqrt(max(dot(a, a), dot(b, b))), 60.), 1.); }`, { uLayer: { value: 0 } })
    for (let k = 0; k < d; k++) { trace.u.uLayer.value = k; trace.draw(gl, first as unknown as T.WebGLRenderTarget, k) }
    trace.dispose()
    // Where the whirls have wound the air up tighter than this grid can show, it is taken as mixed.
    const blend = new Fill(/* glsl */`uniform sampler3D uFirst; uniform float uLayer; out vec4 o;
void main() { ivec3 at = ivec3(ivec2(gl_FragCoord.xy), int(uLayer)); vec4 c = texelFetch(uFirst, at, 0), sum = vec4(0.); float all = 0., most = 0.;
  for (int a = -3; a < 4; a++) for (int b = -3; b < 4; b++) { ivec2 q = at.xy + ivec2(a, b); bool over = q.x < 0; q = clamp(ivec2(abs(q.x), q.y), ivec2(0), ivec2(${w - 1}, ${h - 1})); vec4 v = texelFetch(uFirst, ivec3(q, at.z), 0); if (over) v.x = -v.x; float k = exp(-float(a * a + b * b) * .16); sum += v * k; all += k; most = max(most, v.z * step(float(a * a + b * b), 4.5)); }
  sum /= all; o = vec4(mix(c.xy, sum.xy, smoothstep(2.5, 7., most)), max(c.z, sum.z), 1.); }`, { uFirst: { value: first.texture }, uLayer: { value: 0 } })
    for (let k = 0; k < d; k++) { blend.u.uLayer.value = k; blend.draw(gl, this.back as unknown as T.WebGLRenderTarget, k) }
    blend.dispose(); first.dispose()
    this.raw = lightTarget(2, 2, { count: 2 }); this.old = lightTarget(2, 2); this.mixed = lightTarget(2, 2)

    this.march = new Fill(/* glsl */`uniform sampler3D uNoise, uBack; uniform vec3 uEye, uSun; uniform mat4 uUnproject; uniform float uDrift, uFrame, uTime, uShadow, uOpen; layout(location = 0) out vec4 o; layout(location = 1) out vec4 depth;
${skyGlsl}
/** How strongly the air here has been stirred: 1 is not at all. */
float pulled = 1.;
/** Where this air was before the plane came by. */
vec3 before(vec3 p) {
  pulled = 1.;
  float s = sqrt(clamp(p.z / ${AREA.long.toFixed(1)}, 0., 1.)), x = abs(p.x);
  if (p.z <= 0. || x > ${AREA.x.toFixed(1)}) return p;
  vec3 d = texture(uBack, vec3((x / ${AREA.x.toFixed(1)} * ${(w - 1).toFixed(1)} + .5) / ${w.toFixed(1)}, clamp((p.y - ${AREA.low.toFixed(1)}) / ${(AREA.high - AREA.low).toFixed(1)}, .005, .995), (s * ${(d - 1).toFixed(1)} + .5) / ${d.toFixed(1)})).xyz; float side = smoothstep(${AREA.x.toFixed(1)}, ${(AREA.x - 14).toFixed(1)}, x); pulled = mix(1., d.z, side); d *= side;
  return vec3(p.x + d.x * sign(p.x), p.y + d.y, p.z);
}
/** Roughly how many metres below the cloud top. */
float under(vec3 q, float fine) {
  q.z -= uDrift; vec2 h = mat2(.8, .6, -.6, .8) * q.xz;
  float n = texture(uNoise, vec3(q.x, q.y * .8, q.z) / 640.).r * .62 + texture(uNoise, vec3(h.x, q.y + 90., h.y) / 211.).r * .38, d = (n - .5) * 46. - q.y;
  if (d < -16. || d > 24.) return d;
  float tame = max(pulled - 1.5, 0.); d += (texture(uNoise, vec3(h.y, q.y + 31., h.x) / 83.).g - .5) * 19. / (1. + tame * tame * .09); fine /= 1. + tame * tame * .8;
  if (fine > .02) d += ((texture(uNoise, vec3(q.z, q.x, q.y) / 24.).g - .5) * 5.4 + (texture(uNoise, vec3(q.y, h.x, h.y) / 8.3).g - .5) * 1.7) * fine;
  return d;
}
float thick(float d) { return clamp(d * .16, 0., 1.) * .13; }
float lit(float g, float m) { float k = 1. + g * g - 2. * g * m; return (1. - g * g) / (k * sqrt(k)) * .0796; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, w = p - a; return length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.)); }
/** Shadow of the plane, straight along the light. */
float shade(vec3 p) {
  vec3 q = p + uSun * (${WAKE.height.toFixed(1)} - p.y) / uSun.y; float x = abs(q.x);
  float d = min(seg(q.xz, vec2(0., -27.), vec2(0., 30.)) - 3., seg(vec2(x, q.z), vec2(2., -2.), vec2(31., 13.)) - mix(5.4, 1.2, clamp(x / 31., 0., 1.)));
  d = min(d, seg(vec2(x, q.z), vec2(1., 28.), vec2(10.5, 33.)) - 2.2);
  return mix(1., smoothstep(-1.5, 2.5, d), uShadow * step(p.y, ${WAKE.height.toFixed(1)}));
}
void main() {
  vec4 far = uUnproject * vec4(vUv * 2. - 1., 1., 1.); vec3 dir = normalize(far.xyz / far.w - uEye); float m = dot(dir, uSun);
  const float TOP = 27.; float t = uEye.y > TOP ? (dir.y < 0. ? (uEye.y - TOP) / -dir.y : 1e9) : 0., end = dir.y > 0. ? min(8500., max(0., (TOP - uEye.y) / dir.y)) : 8500.;
  vec3 light = vec3(0.), sun = vec3(0.), sky = vec3(0.); float litTo = -1., clear = 1., where = 0., weight = 0.;
  float phase0 = mix(lit(.62, m), lit(-.12, m), .4), phase1 = mix(lit(.32, m), lit(-.06, m), .45), phase2 = lit(.08, m);
  if (t < end) {
    // Another starting point for each pixel and frame; the pictures are averaged afterwards.
    float jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uFrame, 32.) * 5.588238, vec2(.06711056, .00583715))));
    float last = max(1.4, t * .015); t += last * jump;
    for (int k = 0; k < ${steps}; k++) {
      vec3 p = uEye + dir * t, q = before(p); float fine = smoothstep(1500., 200., t), d = under(q, fine) - max(15. - t, 0.) * 1.6 * uOpen, least = max(1.35, t * .016);
      if (d > 0.) {
        float s = thick(d);
        // Light changes slowly inside a cloud, so it is worked out at every other step.
        if (t > litTo) { float deep = 0.; vec3 l = p; float hop = 3.2;
        for (int j = 0; j < 4; j++) { l += uSun * hop; deep += thick(under(before(l), 0.)) * hop * (j < 3 ? 1.55 : 2.6); if (deep > 7. || l.y > TOP) break; hop *= 2.1; }
        deep *= 1.05; float open = exp(-thick(under(before(p + vec3(0., 9., 0.)), 0.)) * 16.), sunny = shade(p);
        sun = SUNLIGHT * 20. * sunny * (exp(-deep) * phase0 + .55 * exp(-deep * .34) * phase1 + .32 * exp(-deep * .1) * phase2);
        sky = mix(vec3(.045, .075, .185), vec3(.165, .235, .45), open) * (.72 + .28 * clamp(q.y * .03 + .5, 0., 1.)); litTo = t + least * 1.6; }
        float part = 1. - exp(-s * least); vec3 c = (sun + sky) * part * clear;
        light += c; where += t * part * clear; weight += part * clear; clear *= 1. - part;
        if (clear < .02) { clear = 0.; break; }
        t += least * (1. + .5 * clamp(1. - d * .2, 0., 1.));
      } else t += max(least, -d * .62);
      if (t > end) break;
    }
  }
  float dist = weight > 0. ? where / weight : 9000.;
  vec3 haze = skyClear(normalize(vec3(dir.x, max(dir.y, .004) + .012, dir.z)), uSun) * .97;
  float fog = 1. - exp(-pow(dist / 3300., 1.25)); light = mix(light, haze * (1. - clear), fog);
  // Whatever is left below the horizon is haze.
  if (dir.y < 0. && t >= end) { light += haze * clear; clear = 0.; }
  o = vec4(max(light, 0.), clear); depth = vec4(dist, 0., 0., 1.);
}`, { uNoise: { value: this.noise.texture }, uBack: { value: this.back.texture }, uEye: { value: new T.Vector3() }, uSun: { value: SUN }, uUnproject: { value: new T.Matrix4() }, uDrift: { value: 0 }, uFrame: { value: 0 }, uTime: { value: 0 }, uShadow: { value: 1 }, uOpen: { value: 1 } })

    this.settle = new Fill(/* glsl */`uniform sampler2D uNew, uDepth, uOld; uniform mat4 uUnproject, uWas; uniform vec3 uEye; uniform vec2 uTexel; uniform float uMoved, uKeep; out vec4 o;
void main() {
  vec4 c = texture(uNew, vUv), low = c, high = c, sum = vec4(0.), sq = vec4(0.);
  for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec4 s = texture(uNew, vUv + vec2(a, b) * uTexel); sum += s; sq += s * s; }
  sum /= 9.; vec4 dev = sqrt(max(sq / 9. - sum * sum, 0.)) * 1.5 + .004; low = sum - dev; high = sum + dev;
  vec4 far = uUnproject * vec4(vUv * 2. - 1., 1., 1.); vec3 p = uEye + normalize(far.xyz / far.w - uEye) * texture(uDepth, vUv).r - vec3(0., 0., uMoved);
  vec4 w = uWas * vec4(p, 1.); vec2 uv = w.xy / w.w * .5 + .5; bool gone = w.w <= 0. || any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)));
  o = gone ? sum : mix(c, clamp(texture(uOld, uv), low, high), uKeep);
}`, { uNew: { value: null }, uDepth: { value: null }, uOld: { value: null }, uUnproject: { value: new T.Matrix4() }, uWas: { value: new T.Matrix4() }, uEye: { value: new T.Vector3() }, uTexel: { value: new T.Vector2() }, uMoved: { value: 0 }, uKeep: { value: 0 } })

    this.lay = new Fill(/* glsl */`uniform sampler2D uCloud; uniform vec3 uEye, uSun; uniform mat4 uUnproject; uniform float uTime; out vec4 o; ${skyGlsl}
void main() { vec4 far = uUnproject * vec4(vUv * 2. - 1., 1., 1.), c = texture(uCloud, vUv); vec3 dir = normalize(far.xyz / far.w - uEye); o = vec4(c.rgb + (c.a > .003 ? skyFull(dir, uSun, uTime) * c.a : vec3(0.)), 1.); }`, { uCloud: { value: null }, uEye: { value: new T.Vector3() }, uSun: { value: SUN }, uUnproject: { value: new T.Matrix4() }, uTime: { value: 0 } })
  }
  resize(w: number, h: number) { for (const t of [this.raw, this.old, this.mixed]) t.setSize(Math.max(8, Math.round(w)), Math.max(8, Math.round(h))); this.fresh = true }
  warm() { return Promise.all([this.march, this.settle, this.lay].map(f => f.warm(this.gl))) }
  /** How far away the cloud is at each spot of the picture. */
  get depth() { return this.raw.textures[1] }
  /** Forget earlier pictures, after a jump. */
  cut() { this.fresh = true }
  set shadow(v: number) { this.march.u.uShadow.value = v }
  /** 1 keeps cloud away from the eye, 0 lets the eye dive in. */
  set open(v: number) { this.march.u.uOpen.value = v }
  /** Paints sky and cloud over the whole target. */
  draw(target: T.WebGLRenderTarget, camera: T.PerspectiveCamera, time: number) {
    const { gl, march, settle, lay } = this, eye = camera.position, away = new T.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    for (const f of [march, settle, lay]) { f.u.uEye.value.copy(eye); f.u.uUnproject.value.copy(away) }
    march.u.uDrift.value = this.drift; march.u.uFrame.value = this.frame++; march.u.uTime.value = time; march.draw(gl, this.raw)
    const s = settle.u; s.uNew.value = this.raw.textures[0]; s.uDepth.value = this.raw.textures[1]; s.uOld.value = this.old.texture; s.uTexel.value.set(1 / this.raw.width, 1 / this.raw.height); s.uWas.value.copy(this.was); s.uMoved.value = this.drift - this.wasDrift; s.uKeep.value = this.fresh ? 0 : 0.9
    settle.draw(gl, this.mixed); const t = this.old; this.old = this.mixed; this.mixed = t
    this.was.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.wasDrift = this.drift; this.fresh = false
    lay.u.uCloud.value = this.old.texture; lay.u.uTime.value = time; lay.draw(gl, target)
  }
  dispose() { for (const t of [this.noise, this.back, this.raw, this.old, this.mixed]) t.dispose(); for (const f of [this.march, this.settle, this.lay]) f.dispose() }
}
