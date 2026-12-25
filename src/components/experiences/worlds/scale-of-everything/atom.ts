/** Below the smallest picture: the clouds of electrons, the emptiness inside one, and the nucleus. */
import * as T from 'three'
import { hill, smooth } from './axis'
import { BOHR, column, nucleus } from './carbon'
import { Fill } from './stage'

/** The atoms around ours in the nucleosome 1KX5, in thousandths of a nanometre, and what they are: carbon, nitrogen, oxygen, phosphorus, sulphur. */
const NEAR: [number, number, number, number][] = [[0, 0, 0, 0], [-124, -23, -67, 2], [66, 125, -54, 0], [107, 104, -191, 2], [-24, 248, -56, 0], [-177, -172, -88, 3], [-48, -250, -142, 2], [-213, -229, 44, 2], [-71, 254, -200, 0], [56, 209, -271, 0], [56, 363, -31, 2], [-277, -171, -198, 2], [72, 338, 216, 2], [-64, -364, -226, 0], [40, 160, -409, 1], [46, 438, 110, 3], [-77, 103, -452, 0], [-69, -319, -371, 0], [62, -451, -221, 0], [79, -306, -403, 0], [-80, 516, 112, 2], [148, 174, -496, 0], [141, -415, -337, 2], [253, 226, -454, 2], [169, 540, 105, 2], [303, 491, 110, 0]]
const RADIUS = [1.7, 1.55, 1.52, 1.8, 1.8], TINT = [[0.13, 0.36, 1], [0.46, 0.20, 1], [1, 0.30, 0.09], [1, 0.60, 0.13], [1, 0.8, 0.2]]
const MANY = 26

export class Atom {
  private fill: Fill; private table: T.DataTexture; private core = nucleus(); private order: number[]; private whole: number
  constructor(private gl: T.WebGLRenderer) {
    const n = 256, data = new Uint16Array(n), full = this.whole = column(1.7e-10 / BOHR) / Math.LN2
    for (let i = 0; i < n; i++) data[i] = T.DataUtils.toHalfFloat(Math.min(column(10 ** (-3 + (4.2 * i) / (n - 1))) / full, 6e4))
    this.table = new T.DataTexture(data, n, 1, T.RedFormat, T.HalfFloatType); this.table.minFilter = this.table.magFilter = T.LinearFilter; this.table.needsUpdate = true
    this.order = this.core.map((_, i) => i).sort((a, b) => this.core[a].p[2] - this.core[b].p[2])
    const atoms = NEAR.slice(0, MANY).sort((a, b) => a[2] - b[2])
    this.fill = new Fill(/* glsl */`uniform sampler2D uTable; uniform vec2 uReach, uTilt; uniform float uGrain, uPeak, uBohr, uFm, uX, uTime, uCloud, uCore, uStar, uField, uShow; uniform vec4 uAtoms[${MANY}]; uniform vec3 uTints[${MANY}]; uniform vec4 uBits[12];
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
float ring(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 j = vec2(mod(i.x + 1., n), i.y); i.x = mod(i.x, n); return mix(mix(hash(i), hash(j), f.x), mix(hash(i + vec2(0., 1.)), hash(j + vec2(0., 1.)), f.x), f.y); }
void main() {
  vec2 s = (vUv * 2. - 1.) * uReach; vec3 c = vec3(.0035, .0040, .013); float d = length(s);
  if (uCloud > 0.) {
    // Brightest where an electron is likeliest to be met. The scale follows the view, so that there is always a middle and a rim.
    vec2 p = s * uBohr * .5; vec3 light = vec3(0.); float whole = 0.;
    for (int i = 0; i < ${MANY}; i++) { vec4 a = uAtoms[i]; float b = length(p - a.xy - uTilt * a.z) * a.w; float k = texture(uTable, vec2((log(max(b, .0011)) * .4342945 + 3.) / 4.2, .5)).r * smoothstep(9., 5., b); if (k < .002) continue;
      float v = pow(k / uPeak, .74); v = v / (1. + .26 * v); float t = 1. - exp(-k * .72), near = exp(min(a.z, 0.) * .20); light = light * (1. - t * .45) + (uTints[i] * (.46 * v + .10 * sqrt(v)) + vec3(1., .95, .88) * v * v * .13) * near; whole = 1. - (1. - whole) * (1. - t); }
    // A mist of points: each one is a place where an electron might be met. They come and go.
    vec2 cell = gl_FragCoord.xy / uGrain, g = floor(cell); float seed = hash(g), beat = uTime * 1.6 + seed * 9., turnN = floor(beat), part = fract(beat); vec2 spot = vec2(hash(g + turnN * 3.1 + 5.), hash(g + turnN * 1.7 + 11.)) * .6 + .2; float much = dot(light, vec3(.30, .40, .30)); float on = step(1. - clamp(much * 1.15, 0., .72), hash(g + turnN * 5.3)) * smoothstep(0., .2, part) * smoothstep(1., .6, part); vec2 off = fract(cell) - spot; float dotted = on * exp(-dot(off, off) * 26.);
    light = light * .50 + (light * 1.6 + vec3(.10, .11, .14)) * dotted * 1.5;
    float shells = .93 + .07 * noise(p * 26. / max(uBohr, .02) + uTime * .15); c += light * uCloud * shells;
  }
  if (uField > 0.) {
    // The pull of the nucleus: drawn as rays. They hang on real distances, so they stream past as one falls in.
    float a = atan(s.y, s.x) / 6.2831853 + .5, l = log(d + 1e-5) * .4342945 + uX; float rays = pow(ring(vec2(a * 90., l * 1.6), 90.), 3.) * 1.1 + pow(ring(vec2(a * 260., l * 2.6 + 3.), 260.), 4.) * 1. + .045; float waves = .62 + .38 * sin(l * 6.2831853 * 2. - uTime * .5);
    float fall = .036 / (d + .035); c += mix(vec3(.26, .24, 1.), vec3(1., .56, .28), smoothstep(.42, .02, d)) * rays * waves * fall * 1.25 * uField;
  }
  if (uStar > 0.) { float r = max(5.4 / uFm, .0034); c += vec3(1., .80, .52) * uStar * (4. * exp(-d * d / (r * r)) + .00050 / (d * d + r * r * .6) + .0030 / (d + .05)); }
  if (uCore > 0.) {
    vec2 p = s * uFm * .5; vec3 light = vec3(0.); float cover = 0.;
    for (int i = 0; i < 12; i++) {
      vec4 b = uBits[i]; float t0 = uTime * (1.1 + .13 * float(i)) + float(i) * 2.4; vec2 at = b.xy + uTilt * b.z * 1.6 + vec2(sin(t0), cos(t0 * .83 + 1.)) * .13; vec2 q = p - at; float r = length(q) / 1.02; if (r > 1.12) continue;
      float body = 1. - smoothstep(.84, 1.05, r), h = sqrt(max(1. - r * r * .8, 0.)); vec3 tone = b.w > .5 ? vec3(1., .30, .07) : vec3(.10, .36, 1.); float side = .5 + .5 * dot(normalize(vec3(q, h + .2)), vec3(-.55, .45, .70));
      // A soft ball of force: darker towards the rim, streaked inside, with three quarks that are never still.
      float flow = noise(q * 4.2 + vec2(uTime * .5, float(i) * 9.) + 1.4 * noise(q * 2.6 - uTime * .3)); vec3 e = tone * (.10 + .95 * side * side) * (.55 + .75 * flow) + tone * .28 * smoothstep(.45, 1., r) * side;
      vec2 z0 = vec2(0.); for (int k = 0; k < 3; k++) { float w = uTime * (1.7 + .31 * float(k)) + float(i) * 1.7 + float(k) * 2.094; vec2 z = vec2(cos(w) * .42 + .10 * sin(w * 2.3), sin(w * 1.09) * .42), n = q - z; float along = clamp(dot(q, z) / max(dot(z, z), 1e-3), 0., 1.), string = length(q - z * along); e += mix(tone, vec3(1., .85, .6), .6) * exp(-string * string * 420.) * .42 + mix(tone, vec3(1., .96, .88), .85) * (exp(-dot(n, n) * 260.) * 1.9 + exp(-dot(n, n) * 34.) * .32); }
      float a = body * .97; light = light * (1. - a) + e * a; cover = 1. - (1. - cover) * (1. - a); }
    float glow = exp(-dot(p, p) / 26.) * .10; c = c * (1. - cover * uCore) + (light + vec3(.80, .22, .34) * glow * .55) * uCore;
  }
  o = vec4(c * uShow, uShow);
}`, { uTable: { value: this.table }, uReach: { value: new T.Vector2() }, uTilt: { value: new T.Vector2() }, uGrain: { value: 3 }, uPeak: { value: 1 }, uBohr: { value: 1 }, uFm: { value: 1 }, uX: { value: 0 }, uTime: { value: 0 }, uCloud: { value: 0 }, uCore: { value: 0 }, uStar: { value: 0 }, uField: { value: 0 }, uShow: { value: 0 },
      uAtoms: { value: atoms.map(a => new T.Vector4(...(a.slice(0, 3).map(v => (v * 1e-12) / BOHR) as [number, number, number]), 1.7 / RADIUS[a[3]])) }, uTints: { value: atoms.map(a => new T.Vector3(...(TINT[a[3]] as [number, number, number]))) }, uBits: { value: this.order.map(i => new T.Vector4(...this.core[i].p, this.core[i].proton ? 1 : 0)) } })
  }
  private lined(b: number) { return column(Math.max(b, 1e-3)) / this.whole }
  draw(l: { x: number; f: number; ax: number; ay: number; px: number; tilt: readonly [number, number]; time: number; calm: boolean }) {
    const { x, f } = l; if (x > -8.95) return; const u = this.fill.u
    u.uReach.value.set(l.ax, l.ay); u.uTilt.value.set(...l.tilt); u.uBohr.value = f / BOHR; u.uFm.value = f / 1e-15; u.uX.value = x; u.uGrain.value = 2.7 * l.px; u.uTime.value = l.calm ? 3 : l.time; u.uShow.value = 1
    u.uCloud.value = 0.05 * smooth(-12.2, -11.4, x) + 0.95 * smooth(-11.0, -10.1, x); u.uPeak.value = Math.max(this.lined((f / BOHR) * 0.13), 0.9)
    u.uField.value = hill(-13.6, -13.0, -10.6, -9.8, x); u.uStar.value = hill(-13.25, -12.55, -10.2, -9.5, x) ; u.uCore.value = 1 - smooth(-12.95, -12.35, x); this.fill.draw(this.gl)
  }
  dispose() { this.fill.dispose(); this.table.dispose() }
}
