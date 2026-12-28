/** Below the smallest picture: the clouds of electrons, the emptiness inside one, and the nucleus. */
import * as T from 'three'
import { hill, smooth } from './axis'
import { BOHR, column, nucleus } from './carbon'
import { Fill, over } from './stage'

/** The atoms around ours in the nucleosome 1KX5, in thousandths of a nanometre, and what they are: carbon, nitrogen, oxygen, phosphorus, sulphur. */
const NEAR: [number, number, number, number][] = [[0, 0, 0, 0], [-124, -23, -67, 2], [66, 125, -54, 0], [107, 104, -191, 2], [-24, 248, -56, 0], [-177, -172, -88, 3], [-48, -250, -142, 2], [-213, -229, 44, 2], [-71, 254, -200, 0], [56, 209, -271, 0], [56, 363, -31, 2], [-277, -171, -198, 2], [72, 338, 216, 2], [-64, -364, -226, 0], [40, 160, -409, 1], [46, 438, 110, 3], [-77, 103, -452, 0], [-69, -319, -371, 0], [62, -451, -221, 0], [79, -306, -403, 0], [-80, 516, 112, 2], [148, 174, -496, 0], [141, -415, -337, 2], [253, 226, -454, 2], [169, 540, 105, 2], [303, 491, 110, 0]]
const RADIUS = [1.7, 1.55, 1.52, 1.8, 1.8]
/** Seen close, the clouds are cool; where the skin is still there, they have its amber. */
const COOL = [[0.055, 0.25, 1], [0.20, 0.20, 1], [0.03, 0.40, 0.90], [0.34, 0.28, 1], [0.34, 0.34, 1]], WARM = [[1, 0.40, 0.09], [0.8, 0.5, 0.4], [1, 0.28, 0.07], [1, 0.50, 0.10], [1, 0.6, 0.2]]
const MANY = 26

export class Atom {
  private fill: Fill; private table: T.DataTexture; private core = nucleus(); private order: number[]; private whole: number
  constructor(private gl: T.WebGLRenderer) {
    const n = 256, data = new Uint16Array(n), full = this.whole = column(1.7e-10 / BOHR) / Math.LN2
    for (let i = 0; i < n; i++) data[i] = T.DataUtils.toHalfFloat(Math.min(column(10 ** (-3 + (4.2 * i) / (n - 1))) / full, 6e4))
    this.table = new T.DataTexture(data, n, 1, T.RedFormat, T.HalfFloatType); this.table.minFilter = this.table.magFilter = T.LinearFilter; this.table.needsUpdate = true
    this.order = this.core.map((_, i) => i).sort((a, b) => this.core[a].p[2] - this.core[b].p[2])
    const atoms = NEAR.slice(0, MANY).sort((a, b) => a[2] - b[2])
    this.fill = new Fill(/* glsl */`uniform sampler2D uTable; uniform vec2 uReach, uTilt; uniform float uSink, uCell, uPeak, uBohr, uFm, uX, uTime, uCloud, uCore, uStar, uSpecks, uWarm, uShow; uniform vec4 uAtoms[${MANY}]; uniform vec3 uCool[${MANY}], uHot[${MANY}]; uniform vec4 uBits[12];
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
// Points that hang on real distances from the middle, so they stream outwards as one falls in. Rings of cells, twice as many each time there is room.
float specks(vec2 s, float d, float much) {
  float a = atan(s.y, s.x) / 6.2831853 + .5, l = log(d + 1e-6) + uX * 2.3025851, want = log2(max(6.2831853 * d / uCell, 8.)), sum = 0.;
  for (int k = 0; k < 2; k++) {
    float level = floor(want) + float(k), n = exp2(level), share = k == 0 ? 1. - fract(want) : fract(want); vec2 u = vec2(a * n, l * n / 6.2831853), g = floor(u), f = u - g; g.x = mod(g.x, n); g += level * 7.;
    float seed = hash(g), on = smoothstep(0., .10, much - seed) * (.55 + .45 * sin(uTime * (.5 + seed) + seed * 90.)); vec2 off = (f - .25 - .5 * vec2(hash(g + 5.3), hash(g + 11.7))) * 6.2831853 * d / n / uCell; sum += share * on * exp(-dot(off, off) * 150.);
  }
  return sum;
}
void main() {
  vec2 s = (vUv * 2. - 1.) * uReach + vec2(0., uSink); vec3 c = vec3(.0030, .0034, .0125); float d = length(s);
  if (uCloud > 0.) {
    // Brightest where an electron is likeliest to be met. The scale follows the view, so that there is always a middle and a rim.
    vec2 p = s * uBohr * .5; vec3 light = vec3(0.);
    for (int i = 0; i < ${MANY}; i++) { vec4 a = uAtoms[i]; float b = length(p - a.xy - uTilt * a.z) * a.w; float k = texture(uTable, vec2((log(max(b, .0011)) * .4342945 + 3.) / 4.2, .5)).r * smoothstep(9., 5., b); if (k < .002) continue;
      float v = k / uPeak; v = v / (1. + .42 * v); float t = 1. - exp(-k * .72), near = exp(min(a.z, 0.) * .24); light = light * (1. - t * .55) + (mix(uCool[i], uHot[i], uWarm) * (.36 * v + .030 * sqrt(v)) + vec3(.45, .70, 1.) * v * v * .040) * near; }
    c += light * uCloud;
  }
  if (uSpecks > 0.) c += (vec3(.045, .12, .36) + c * 2.2) * specks(s, d, clamp(dot(c, vec3(.5, .7, .5)) * .9, .11, .60)) * uSpecks;
  if (uCore > 0.) {
    vec2 p = s * uFm * .5; vec3 light = vec3(0.); float cover = 0.;
    for (int i = 0; i < 12; i++) {
      vec4 b = uBits[i]; float t0 = uTime * (.9 + .11 * float(i)) + float(i) * 2.4; vec2 at = b.xy + uTilt * b.z * 1.6 + vec2(sin(t0), cos(t0 * .83 + 1.)) * .12, q = p - at; float r = length(q) / .98; if (r > 1.5) continue;
      // Full in the middle and gone within a short way at the rim: no skin, no shine, yet one can count them. The lit side, the churning inside and the shade of those in front are a sketch.
      float r2 = r * r, body = 1. - exp(-4.2 * exp(-r2 * r2 * r2 * 1.35)), h = sqrt(max(1.12 - r2, .02)), side = .5 + .5 * dot(normalize(vec3(q, h)), vec3(-.55, .42, .72));
      vec2 w = q * 1.5 + vec2(sin(t0 * .6), cos(t0 * .5)) * .35; float churn = noise(w * 1.1 + float(i) * 9. + uTime * .25) * .62 + noise(mat2(.8, .6, -.6, .8) * w * 1.9 - uTime * .3 + float(i) * 5.) * .38;
      vec3 tint = b.w > .5 ? vec3(.86, .27, .085) : vec3(.10, .20, .56), e = tint * (.07 + 1.02 * side * side) * (.70 + .62 * churn) * (1. - .42 * smoothstep(.55, 1.15, r)) * clamp(.74 + .17 * b.z, .34, 1.2);
      e += (b.w > .5 ? vec3(1., .52, .22) : vec3(.30, .52, 1.)) * pow(churn, 4.) * exp(-r2 * 2.2) * .40;
      // Whoever is in front keeps the light off the one behind.
      light *= 1. - .62 * smoothstep(1.62, .75, r); light = light * (1. - body) + e * body; cover = 1. - (1. - cover) * (1. - body); }
    c = c * (1. - cover * uCore) + (light + vec3(.50, .20, .30) * exp(-dot(p, p) / 22.) * .035) * uCore;
  }
  if (uStar > 0.) { float r = max(5.4 / uFm, .0030); c += vec3(1., .76, .46) * uStar * (4. * exp(-d * d / (r * r)) + .00028 / (d * d + r * r * .6) + .0016 / (d + .05)); }
  o = vec4(c * uShow, uShow);
}`, { uTable: { value: this.table }, uReach: { value: new T.Vector2() }, uTilt: { value: new T.Vector2() }, uSink: { value: 0 }, uCell: { value: 0.05 }, uPeak: { value: 1 }, uBohr: { value: 1 }, uFm: { value: 1 }, uX: { value: 0 }, uTime: { value: 0 }, uCloud: { value: 0 }, uCore: { value: 0 }, uStar: { value: 0 }, uSpecks: { value: 0 }, uWarm: { value: 0 }, uShow: { value: 0 },
      uAtoms: { value: atoms.map(a => new T.Vector4(...(a.slice(0, 3).map(v => (v * 1e-12) / BOHR) as [number, number, number]), 1.7 / RADIUS[a[3]])) }, uCool: { value: atoms.map(a => new T.Vector3(...COOL[a[3]])) }, uHot: { value: atoms.map(a => new T.Vector3(...WARM[a[3]])) }, uBits: { value: this.order.map(i => new T.Vector4(...this.core[i].p, this.core[i].proton ? 1 : 0)) } }, over)
  }
  private lined(b: number) { return column(Math.max(b, 1e-3)) / this.whole }
  draw(l: { x: number; f: number; ax: number; ay: number; side: number; /** How far below the middle, in sides of the picture. */ sink: number; tilt: readonly [number, number]; time: number; calm: boolean }, show: number) {
    const { x, f } = l, u = this.fill.u
    u.uReach.value.set(l.ax, l.ay); u.uSink.value = l.sink * 2; u.uTilt.value.set(...l.tilt); u.uBohr.value = f / BOHR; u.uFm.value = f / 1e-15; u.uX.value = x; u.uCell.value = 88 / l.side; u.uTime.value = l.calm ? 3 : l.time; u.uShow.value = show
    // It grows dim on the way in: the same few electrons, over an emptiness that only gets larger.
    u.uCloud.value = 0.03 * smooth(-13.0, -12.0, x) + 0.17 * smooth(-12.3, -11.1, x) + 0.8 * smooth(-11.3, -9.8, x); u.uPeak.value = Math.max(this.lined((f / BOHR) * 0.13), 0.9); u.uWarm.value = smooth(-9.58, -9.24, x)
    u.uSpecks.value = hill(-13.9, -13.0, -10.0, -9.5, x); u.uStar.value = smooth(-13.45, -12.4, x) ** 2 * (1 - smooth(-10.5, -9.75, x)); u.uCore.value = 1 - smooth(-12.5, -12.15, x); this.fill.draw(this.gl)
  }
  dispose() { this.fill.dispose(); this.table.dispose() }
}
