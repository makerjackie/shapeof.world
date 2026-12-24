/**
 * The country between the dam and the town, at dusk. The hills come from noise when the page asks for them, so there is
 * nothing to download. Metres; x runs from the dam (0) to the town (9 km here, 1048.6 km in life), y is up.
 */
import * as T from 'three'
import { ease, FINISH, HASH, type Place, type Size } from './load'
import { lineLoss } from './model'

// ---------- ground
const mix = (a: number, b: number, t: number) => a + (b - a) * t, step = (a: number, b: number, x: number) => ease((x - a) / (b - a))
const hash = (x: number, y: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
function noise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b) }
function ridged(x: number, y: number, octaves: number) { let sum = 0, amp = 0.52, weight = 1; for (let i = 0; i < octaves; i++) { let n = 1 - Math.abs(noise(x, y) * 2 - 1); n *= n * weight; weight = Math.min(1, n * 1.9); sum += n * amp; amp *= 0.47; const t = x * 1.62 + y * 1.21; y = y * 1.62 - x * 1.21 + 5.3; x = t } return sum }
const riverAt = (x: number) => 620 * Math.sin(x / 2300 + 0.35) * step(-400, 1500, Math.abs(x - 200)) - 260 * step(4000, 7600, x)
const riverHalf = (x: number) => x < 0 ? 760 : mix(560, mix(230, 340, step(4300, 7000, x)), step(0, 1500, x))
export function groundAt(x: number, z: number, octaves = 7) {
  const off = Math.abs(z - riverAt(x)), half = riverHalf(x), plain = step(4100, 6000, x + 0.22 * Math.abs(z)), bank = Math.max(0, off - half), up = 1 - Math.exp(-bank / mix(560, 900, plain))
  const warp = 420 * (noise(x / 1500 + 3, z / 1500) - 0.5), hills = ridged((x + warp) / 2350 + 11.3, (z + warp) / 2350 + 4.1, octaves)
  const tall = mix(900, 40, plain) * (1 + 0.32 * step(1800, 4200, Math.abs(z)))
  return (off < half ? -14 * (1 - (off / half) ** 4) : 0) + up * (hills * tall + mix(26, 12, plain)) + (off >= half ? 1.5 : 0)
}
/** The line keeps to the north bank, then crosses open country to the town. */
const lineZ = (x: number) => riverAt(x) + mix(1020, 760, step(500, 5200, x)) + 160 * Math.sin(x / 900)
const SPAN = 430, FIRST = 260, COUNT = 16
const TOWN = { x: 7150, z: riverAt(7150) + 640 }

const AIR = `
uniform vec3 uEye; uniform float uTime;
/** The sky a while after sunset. It glows behind the town and is deep blue behind the dam. */
vec3 sky(vec3 d) {
  float h = max(d.y, 0.), glow = clamp(dot(normalize(d.xz + 1e-5), vec2(.985, -.17)) * .5 + .5, 0., 1.); glow = glow * glow;
  vec3 zenith = vec3(.012, .032, .105), middle = mix(vec3(.055, .085, .20), vec3(.15, .17, .30), glow), low = mix(vec3(.20, .16, .26), vec3(.95, .40, .20), glow), rim = mix(vec3(.10, .12, .22), vec3(1.05, .52, .25), glow);
  vec3 c = mix(rim, low, smoothstep(0., .05, h)); c = mix(c, middle, smoothstep(.03, .24, h)); return mix(c, zenith, smoothstep(.18, .75, h));
}
vec3 air(vec3 c, vec3 at) {
  vec3 v = at - uEye; float d = length(v); v /= max(d, 1e-3);
  float level = max(at.y, 0.), thin = 1. - exp(-d * .000078 * (.55 + 1.35 * exp(-level / 120.))), glow = clamp(dot(normalize(v.xz + 1e-5), vec2(.985, -.17)) * .5 + .5, 0., 1.); glow *= glow;
  // The air stays darker than the sky behind it, so every ridge keeps its outline.
  return mix(c, mix(vec3(.040, .055, .135), vec3(.235, .150, .235), glow), clamp(thin, 0., 1.));
}`
const OUT = 'gl_FragColor = vec4(finish(c, gl_FragCoord.xy), 1.);'

const skyPaint = `varying vec3 vWay; ${AIR}${FINISH}${HASH}
/** Noise all the way round the horizon, without a seam where the angle starts again. */
float ring(float a, float k, float o, float y) { return mix(cloud(vec2(a * k + o, y)), cloud(vec2((a - 6.2831853) * k + o, y)), smoothstep(2.1, 3.14159, a)); }
void main() { vec3 d = normalize(vWay), c = sky(d); float a = atan(d.z, d.x);
  float veil = ring(a, 3.2, uTime * .002, d.y * 26.); c = mix(c, c * 1.0 + sky(vec3(d.x, .02, d.z)) * .30, smoothstep(.45, .85, veil) * smoothstep(.02, .10, d.y) * smoothstep(.55, .16, d.y));
  // Hills beyond the edge of the map.
  for (int i = 0; i < 2; i++) { float f = float(i), top = (.034 - .013 * f) + (.030 - .008 * f) * ring(a, 5. + 4. * f, 13. * f, 2. + f) - .012; c = mix(c, sky(vec3(d.x, .03, d.z)) * mix(vec3(.42, .45, .60), vec3(.24, .27, .40), f), smoothstep(top + .0008, top - .0008, d.y)); }
  vec2 s = vec2(a * 140., d.y * 170.); vec2 k = floor(s); float star = step(.986, hash(k)) * smoothstep(.16, .02, length(fract(s) - .5)); c += vec3(.7, .8, 1.) * star * smoothstep(.16, .5, d.y) * .6;
  ${OUT} }`

const groundPaint = `varying vec3 vAt; varying float vOpen, vWet; varying vec3 vUp; ${AIR}${FINISH}${HASH}
/** The nearest tree crown of a closed wood: which way it leans off its centre, and its own number. */
vec3 crown(vec2 p) { vec2 k = floor(p), f = p - k; float best = 9.; vec3 r = vec3(0.); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), q = f - o - .15 - .7 * vec2(hash(k + o), hash(k + o + 17.3)); float m = dot(q, q); if (m < best) { best = m; r = vec3(q, hash(k + o + 5.1)); } } return r; }
void main() {
  vec3 v = vAt - uEye; float d = length(v); v /= d; vec3 c;
  if (vWet > 0.) {
    float far = smoothstep(1500., 120., d); vec2 w = vAt.xz; vec3 n = normalize(vec3((noise(w / 7. + uTime * .35) - .5) * .10 * far + (noise(w / 60. - uTime * .05) - .5) * .05, 1., (noise(w / 5. - uTime * .3) - .5) * .16 * far + (noise(w / 45. + uTime * .06) - .5) * .06));
    vec3 r = reflect(v, n); r.y = abs(r.y); float f = .04 + .96 * pow(clamp(1. - abs(dot(n, v)), 0., 1.), 5.); vec3 seen = sky(r); seen = mix(seen * .42, seen, smoothstep(.02, .16, r.y + .05)); c = mix(vec3(.010, .020, .028), seen, clamp(f * 1.15 + .06, 0., 1.));
  } else {
    vec3 n = normalize(vUp); float near = smoothstep(2600., 200., d), trees = cloud(vAt.xz / 26.), leaf = noise(vAt.xz / 5.5), field = smoothstep(90., 22., vAt.y) * smoothstep(.88, .985, n.y);
    n = normalize(n + (vec3(noise(vAt.xz / 11.), 0., noise(vAt.xz / 11. + 40.)) - vec3(.5, 0., .5)) * mix(.5, .7, near) * (1. - field * .8));
    float close = smoothstep(1900., 500., d) * (1. - field) * smoothstep(.46, .64, vUp.y + trees * .16); float fine = smoothstep(900., 260., d) * close; vec2 leafy = vec2(noise(vAt.xz / 2.1), noise(vAt.xz / 2.1 + 31.)) - .5, twig = vec2(noise(vAt.xz / .8), noise(vAt.xz / .8 + 11.)) - .5; vec3 crowns = close > 0. ? crown(vAt.xz / 9. + (leafy * .62 + twig * .20) * fine) : vec3(0.); float dome = clamp(1. - 1.6 * dot(crowns.xy, crowns.xy), 0., 1.); n = normalize(n + vec3(crowns.x, 0., crowns.y) * 1.7 * close * (1. - .45 * fine) + vec3(leafy.x + twig.x, 0., leafy.y + twig.y) * 1.1 * fine);
    vec3 wood = mix(vec3(.013, .023, .018), vec3(.036, .046, .026), trees) * mix(1., .75 + .5 * leaf, near) * 1.55 * mix(1., mix(.16 + 1.05 * dome * dome, .34 + .70 * dome, fine) * (.65 + .8 * crowns.z) * (1. + (leafy.x + twig.y) * .9 * fine), close), rock = vec3(.085, .078, .072), soil = mix(vec3(.030, .044, .022), vec3(.115, .092, .046), hash(floor(mat2(.94, .34, -.34, .94) * vAt.xz / vec2(74., 46.) + .10 * noise(vAt.xz / 30.)))); vec2 plot = abs(fract(mat2(.94, .34, -.34, .94) * vAt.xz / vec2(74., 46.) + .10 * noise(vAt.xz / 30.)) - .5); soil *= mix(1., .66, smoothstep(.470, .488, max(plot.x, plot.y)) * smoothstep(3000., 900., d));
    c = mix(mix(rock, wood, smoothstep(.50, .74, vUp.y + trees * .16)), soil, field);
    float west = clamp(dot(n, normalize(vec3(.94, .16, -.16))), 0., 1.), top = .5 + .5 * n.y; c *= (sky(vec3(0., 1., 0.)) * 9. * top + vec3(1., .42, .20) * 2.6 * west + vec3(.10, .13, .22)) * mix(.35, 1.15, vOpen);
  }
  c = air(c, vAt); ${OUT} }`

const strutVertex = `attribute vec3 iA, iB; attribute vec2 iR; varying vec3 vAt; varying float vSide, vThin, vKind; uniform vec2 uPixels;
void main() {
  vec4 a = viewMatrix * vec4(iA, 1.), b = viewMatrix * vec4(iB, 1.); float n = -.5; if (a.z > n && b.z > n) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (a.z > n) a = mix(b, a, (b.z - n) / (b.z - a.z)); if (b.z > n) b = mix(a, b, (a.z - n) / (a.z - b.z));
  vec4 p = projectionMatrix * a, q = projectionMatrix * b; vec2 s = (q.xy / q.w - p.xy / p.w) * uPixels; s = length(s) < 1e-3 ? vec2(1., 0.) : normalize(s); vec2 across = vec2(-s.y, s.x);
  vec4 at = position.x < .5 ? p : q; float real = iR.x * projectionMatrix[1][1] * uPixels.y * .5 / at.w, wide = max(real, .75); vThin = clamp(real / .75, 0., 1.); vThin = mix(sqrt(vThin), vThin, .35);
  at.xy += across * position.y * (wide + .5) / (uPixels * .5) * at.w; gl_Position = at; vSide = position.y * (wide + .5) / wide; vAt = mix(iA, iB, position.x); vKind = iR.y;
}`
const strutPaint = `varying vec3 vAt; varying float vSide, vThin, vKind; uniform float uHeat; ${AIR}${FINISH}
void main() { float x = clamp(vSide, -1., 1.); vec3 c = vKind < .5 ? mix(vec3(.030, .036, .050), vec3(.20, .135, .11), clamp(x * .5 + .5, 0., 1.)) : vKind < 1.5 ? vec3(.018, .02, .026) : vKind < 2.5 ? vec3(.20, .16, .15) : vec3(.10, .085, .07) * (.5 + .5 * x + .3);
  if (vKind > .5 && vKind < 1.5) c = mix(c, vec3(1.9, .26, .035), uHeat * uHeat);
  c = air(c, vAt); if (vKind > .5 && vKind < 1.5) c += vec3(.8, .10, .01) * uHeat * uHeat; gl_FragColor = vec4(finish(c, gl_FragCoord.xy), vThin * smoothstep(1.02, .72, abs(vSide)) * exp(-length(vAt - uEye) * .00013)); }`

const lightVertex = `attribute vec4 iLight; varying vec3 vTint; varying float vOn; uniform float uShare, uTime; uniform vec2 uPixels; uniform vec3 uEye;
void main() {
  float own = fract(iLight.x * 7.31), on = smoothstep(iLight.x - .02, iLight.x + .02, uShare * 1.04 - .02) * (.86 + .14 * sin(uTime * (1. + own * 3.) + own * 40.));
  vec4 p = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; float d = -p.z, size = iLight.y * projectionMatrix[1][1] * uPixels.y * .5 / d; gl_PointSize = clamp(size * 7., 3.2, 90.); vOn = on * clamp(size * 7. / 3.2, .45, 1.) * 1.5 * iLight.w * exp(-length(position - uEye) * .00004); vTint = mix(mix(vec3(1., .47, .15), vec3(1., .70, .38), fract(iLight.z * 3.)), vec3(.72, .86, 1.), step(.86, iLight.z));
}`
const lightPaint = `varying vec3 vTint; varying float vOn; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); float a = exp(-r * 11.) + .16 * exp(-r * 3.2) * (1. - r); if (r > 1.) discard; vec3 c = vTint * a * vOn * 1.9; gl_FragColor = vec4(1. - exp(-c * 1.6), 1.); }`

const blockPaint = `varying vec3 vAt, vUp; varying float vSeed; uniform float uShare; ${AIR}${FINISH}${HASH}
void main() { vec3 n = normalize(vUp); float west = max(0., dot(n, normalize(vec3(.94, .1, -.16)))), d = length(vAt - uEye); vec3 c = vec3(.05, .055, .07) * (.5 + .7 * n.y) + vec3(.55, .24, .13) * west * .28;
  if (vSeed < 2.) { vec2 w = vec2(abs(n.x) > .5 ? vAt.z : vAt.x, vAt.y) / vec2(4.2, 3.4), k = floor(w), f = fract(w), K = floor(w / vec2(4., 5.)); float pane = step(.2, f.x) * step(f.x, .8) * step(.25, f.y) * step(f.y, .8), lit = step(hash(k + vSeed * 57.), .40) * step(hash(k * 1.7 + vSeed * 13.), uShare), sharp = smoothstep(1500., 500., d);
    // From far away single windows would only flicker, so whole blocks of them share one glow.
    float far = smoothstep(.25, 1., hash(K + vSeed * 31.)) * .30 * uShare; if (abs(n.y) < .5) c += mix(vec3(1., .55, .22), vec3(.8, .88, 1.), step(.85, hash(mix(K, k, step(.5, sharp)) + 3.))) * mix(far, lit * pane, sharp) * 1.1; }
  c = air(c, vAt); ${OUT} }`

const damPaint = `varying vec3 vAt, vUp; varying float vSeed; uniform float uLit; ${AIR}${FINISH}${HASH}
void main() { vec3 n = normalize(vUp); vec3 c = mix(vec3(.17, .165, .16), vec3(.24, .225, .21), cloud(vAt.zy / vec2(30., 9.))) * (.75 + .25 * noise(vec2(vAt.z / 3., vAt.y / 40.)));
  float joint = smoothstep(.6, .1, abs(fract(vAt.z / 21.) - .5) * 21. - 9.9); c *= 1. - .35 * joint * step(.3, n.x);
  vec3 light = sky(vec3(0., 1., 0.)) * 7. * (.5 + .5 * n.y) + vec3(1., .5, .28) * .55 * max(0., n.x * .8);
  // Floodlights at the foot of the wall, one row for each half of the station.
  float lamp = 0.; for (int i = -1; i <= 1; i++) { float z = (floor(vAt.z / 46.) + float(i) + .5) * 46.; vec2 q = vec2((vAt.z - z) / 17., (vAt.y - 58.) / 46.); lamp += exp(-q.x * q.x * (1. + 2. * max(0., .6 - q.y))) * smoothstep(-.1, .06, q.y) * exp(-max(q.y, 0.) * 1.5); }
  light += vec3(1.25, .70, .32) * lamp * 1.5 * uLit * step(230., abs(vAt.z)) * smoothstep(1010., 960., abs(vAt.z)); c *= light;
  if (vSeed > .5) { vec2 w = vec2(vAt.z / 9.5, (vAt.y - 30.) / 26.), f = fract(w); float pane = step(.14, f.x) * step(f.x, .86) * step(.30, f.y) * step(f.y, .82) * step(0., w.y) * step(w.y, 1.); float bar = step(.06, abs(fract(f.x * 4.) - .5)) * step(.05, abs(fract(f.y * 5.) - .5)); if (n.x > .5) c = mix(c, vec3(1.5, .86, .42) * (.7 + .5 * noise(vec2(vAt.z / 4., vAt.y / 6.))), pane * bar * uLit); }
  c = air(c, vAt); ${OUT} }`
const solidVertex = 'attribute float aSeed; varying vec3 vAt, vUp; varying float vSeed; void main() { vAt = position; vUp = normal; vSeed = aSeed; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }'
const treeVertex = 'attribute vec4 iTree; varying vec3 vAt, vUp; varying float vSeed; void main() { vec3 p = position; vSeed = fract(iTree.x * .37); float w = sin(p.x * 5. + iTree.x) * cos(p.z * 6. + iTree.z) * .17 + sin(p.y * 7. + iTree.z * 3.) * sin(p.x * 9. + p.z * 8.) * .10; vUp = normal; p *= 1. + w; p.xz *= 1. - .30 * vSeed * p.y; float high = .46 + .52 * vSeed * vSeed; vAt = iTree.xyz + p * vec3(.46 - .14 * vSeed, high, .46 - .14 * vSeed) * iTree.w + vec3(0., iTree.w * high * .7, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }'
const treePaint = `varying vec3 vAt, vUp; varying float vSeed; ${AIR}${FINISH}${HASH}
void main() { vec3 n = normalize(vUp + .9 * (vec3(noise(vAt.xy * 1.3), noise(vAt.yz * 1.3), noise(vAt.zx * 1.3)) - .5)); vec3 c = mix(vec3(.012, .022, .016), vec3(.040, .050, .024), vSeed * .6 + .4 * noise(vAt.xy * 2.)); c *= sky(vec3(0., 1., 0.)) * 9. * (.45 + .55 * n.y) + vec3(1., .42, .2) * 2.4 * clamp(dot(n, normalize(vec3(.94, .16, -.16))), 0., 1.) + .05; c = air(c, vAt); ${OUT} }`

// ---------- towers
/** Height of a tower for a voltage between the two wires. Shape and size are typical, not those of one line. */
export const towerHeight = (volts: number) => mix(11, 80, Math.min(1, Math.max(0, Math.log10(volts / 1e4) / Math.log10(220))) ** 1.25)
const LEVELS = [[0, .112], [.19, .086], [.35, .066], [.48, .051], [.59, .040], [.70, .034], [.80, .031], [.90, .024], [1, .010]]
class Struts {
  data: Float32Array; r: Float32Array; n = 0
  constructor(readonly most: number) { this.data = new Float32Array(most * 6); this.r = new Float32Array(most * 2) }
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number, kind = 0) { if (this.n >= this.most) return; this.data.set([ax, ay, az, bx, by, bz], this.n * 6); this.r.set([radius, kind], this.n * 2); this.n++ }
}
type Tip = [x: number, y: number, z: number]
/** One tower at `at`, its arms along (cx, cz); returns where the four wires hang. */
function tower(s: Struts, at: Tip, cx: number, cz: number, h: number, lattice: number): Tip[] {
  const P = (u: number, v: number, w: number): Tip => [at[0] + (cx * u - cz * w) * h, at[1] + v * h, at[2] + (cz * u + cx * w) * h], add = (a: Tip, b: Tip, r: number, kind = 0) => s.add(...a, ...b, r, kind)
  if (lattice < 0.5) { add(P(0, 0, 0), P(0, 1, 0), 0.17, 3); add(P(-0.11, 0.9, 0), P(0.11, 0.9, 0), 0.09, 3); return [P(-0.10, 0.93, 0), P(0.10, 0.93, 0), P(-0.10, 0.93, 0), P(0.10, 0.93, 0)] }
  const thick = 0.0036 * h, thin = 0.0019 * h, corner = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
  for (let i = 0; i + 1 < LEVELS.length; i++) { const [y0, w0] = LEVELS[i], [y1, w1] = LEVELS[i + 1]
    for (let k = 0; k < 4; k++) { const [a, b] = corner[k], [c, d] = corner[(k + 1) % 4]; add(P(a * w0, y0, b * w0), P(a * w1, y1, b * w1), thick); add(P(a * w0, y0, b * w0), P(c * w1, y1, d * w1), thin); add(P(c * w0, y0, d * w0), P(a * w1, y1, b * w1), thin); add(P(a * w1, y1, b * w1), P(c * w1, y1, d * w1), thin) } }
  const wires: Tip[] = []
  for (const side of [-1, 1]) { const tip = P(side * 0.265, 0.815, 0)
    for (const z of [-1, 1]) { const low = P(side * 0.031, 0.80, z * 0.031), high = P(side * 0.024, 0.90, z * 0.024); add(low, tip, thick * 0.9); add(high, tip, thick * 0.8); for (const k of [0.3, 0.6]) { const a: Tip = [mix(low[0], tip[0], k), mix(low[1], tip[1], k), mix(low[2], tip[2], k)], b: Tip = [mix(high[0], tip[0], k), mix(high[1], tip[1], k), mix(high[2], tip[2], k)]; add(a, b, thin); add(b, [mix(low[0], tip[0], k + 0.3), mix(low[1], tip[1], k + 0.3), mix(low[2], tip[2], k + 0.3)], thin) } }
    const hang = P(side * 0.262, 0.695, 0); add(tip, hang, 0.0042 * h, 2); wires.push(hang) }
  for (const side of [-1, 1]) { const p = P(side * 0.13, 1.0, 0); add(P(0, 0.96, 0), p, thin); add(P(0, 1, 0), p, thin); wires.push(p) }
  return wires
}

// ---------- the two ways of looking
type Shot = { eye: T.Vector3; to: T.Vector3 }
const v3 = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

export class Land implements Place {
  readonly camera = new T.PerspectiveCamera(38, 1, 2, 60000); volts = 1e5; mode: 'line' | 'fly' = 'line'; flown = 0
  private scene = new T.Scene(); private built = 0; private time = 0; private shared = { uEye: { value: new T.Vector3() }, uTime: { value: 0 }, uShare: { value: 0 }, uHeat: { value: 0 }, uLit: { value: 1 }, uPixels: { value: new T.Vector2(1, 1) } }
  private struts!: { made: Struts; mesh: T.Mesh; at: T.InstancedInterleavedBuffer; r: T.InstancedBufferAttribute }; private tall = 0; private kind = -1; private feet: Tip[] = []; private dirs: [number, number][] = []
  private look = new T.Vector2(); private lean = new T.Vector2(); private yaw = 0; private pitch = 0; private near = 1; private junk: { dispose(): void }[] = []; private path!: T.CatmullRomCurve3; private aim!: T.CatmullRomCurve3; private share = 0; private heat = 0
  /** Where one stands to look along the line: metres from tower number `at`. */
  stand = { wide: { at: 8, back: 235, side: -58, up: 46, ahead: 1800, aside: 70, drop: 24, fov: 38 }, tall: { at: 8, back: 235, side: -24, up: 44, ahead: 1800, aside: 40, drop: 60, fov: 56 } }
  constructor(private readonly light: boolean) {}
  private paint(vertexShader: string, fragmentShader: string, more: T.ShaderMaterialParameters = {}) { const m = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.shared, toneMapped: false, ...more }); this.junk.push(m); return m }
  private own<G extends { dispose(): void }>(g: G) { this.junk.push(g); return g }

  /** Built in three goes, so no single frame has to wait for all of it. */
  private build() {
    if (this.built === 0) {
      const X0 = -3600, X1 = 10800, Z0 = -4300, Z1 = 4700, s = this.light ? 42 : 27, nx = Math.round((X1 - X0) / s), nz = Math.round((Z1 - Z0) / s), n = (nx + 1) * (nz + 1), pos = new Float32Array(n * 3), wet = new Float32Array(n), up = new Float32Array(n * 3), open = new Float32Array(n), h = new Float32Array(n)
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = mix(X0, X1, i / nx), z = mix(Z0, Z1, j / nz), k = j * (nx + 1) + i, level = x < 0 ? 109 : 0; let y = groundAt(x, z, this.light ? 6 : 7); wet[k] = level - y; if (y < level) y = level; h[k] = y; pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z }
      const H = (i: number, j: number) => h[Math.min(nz, Math.max(0, j)) * (nx + 1) + Math.min(nx, Math.max(0, i))]
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i, a = (H(i - 1, j) - H(i + 1, j)) / (2 * s), b = (H(i, j - 1) - H(i, j + 1)) / (2 * s), l = Math.hypot(a, 1, b); up[k * 3] = a / l; up[k * 3 + 1] = 1 / l; up[k * 3 + 2] = b / l
        // How much sky a place sees: lower than what is around it means darker.
        let around = 0; for (const r of [4, 11]) around += (H(i - r, j) + H(i + r, j) + H(i, j - r) + H(i, j + r)) / 4 - h[k]; open[k] = Math.max(0, Math.min(1, 0.62 - around / 260)) }
      const index = new Uint32Array(nx * nz * 6); let at = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if (Math.abs(h[a] - h[d]) < Math.abs(h[b] - h[c])) index.set([a, c, d, a, d, b], at); else index.set([a, c, b, b, c, d], at); at += 6 }
      const g = this.own(new T.BufferGeometry()); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aUp', new T.BufferAttribute(up, 3)); g.setAttribute('aOpen', new T.BufferAttribute(open, 1)); g.setAttribute('aWet', new T.BufferAttribute(wet, 1)); g.setIndex(new T.BufferAttribute(index, 1)); g.computeBoundingSphere()
      const land = new T.Mesh(g, this.paint('attribute vec3 aUp; attribute float aOpen, aWet; varying vec3 vAt, vUp; varying float vOpen, vWet; void main() { vAt = position; vUp = aUp; vOpen = aOpen; vWet = aWet; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', groundPaint)); land.frustumCulled = false; this.scene.add(land)
      const dome = new T.Mesh(this.own(new T.SphereGeometry(1, 32, 24)), this.paint('varying vec3 vWay; void main() { vWay = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', skyPaint, { side: T.BackSide, depthWrite: false })); dome.frustumCulled = false; dome.renderOrder = -1; this.scene.add(dome)
    } else if (this.built === 1) {
      for (let i = 0; i < COUNT; i++) { const x = FIRST + i * SPAN, z = lineZ(x), dx = 2, dz = lineZ(x + 1) - lineZ(x - 1), l = Math.hypot(dx, dz); this.feet.push([x, Math.max(1, groundAt(x, z)) - 1, z]); this.dirs.push([-dz / l, dx / l]) }
      const made = new Struts(COUNT * 170 + COUNT * 4 * 16), g = this.own(new T.InstancedBufferGeometry()); g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
      const at = new T.InstancedInterleavedBuffer(made.data, 6, 1).setUsage(T.DynamicDrawUsage), r = new T.InstancedBufferAttribute(made.r, 2).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute; g.setAttribute('iA', new T.InterleavedBufferAttribute(at, 3, 0)); g.setAttribute('iB', new T.InterleavedBufferAttribute(at, 3, 3)); g.setAttribute('iR', r)
      const mesh = new T.Mesh(g, this.paint(strutVertex, strutPaint, { transparent: true, depthWrite: false, side: T.DoubleSide })); mesh.frustumCulled = false; mesh.renderOrder = 3; this.scene.add(mesh); this.struts = { made, mesh, at, r }; this.town(); this.dam()
    } else if (this.built === 2) { this.woods(); this.route() }
    this.built++
  }
  private blocks(boxes: readonly (readonly [x: number, y: number, z: number, w: number, h: number, d: number, seed: number, turn?: number])[], fragment: string) {
    const unit = new T.BoxGeometry(1, 1, 1).toNonIndexed(), p = unit.attributes.position.array, q = unit.attributes.normal.array, n = p.length / 3, pos = new Float32Array(boxes.length * p.length), nor = new Float32Array(pos.length), seed = new Float32Array(boxes.length * n)
    boxes.forEach(([x, y, z, w, h, d, s, turn = 0], b) => { const c = Math.cos(turn), e = Math.sin(turn); for (let i = 0; i < n; i++) { const k = (b * n + i) * 3, a = p[i * 3] * w, f = p[i * 3 + 2] * d; pos[k] = x + a * c - f * e; pos[k + 1] = y + (p[i * 3 + 1] + 0.5) * h; pos[k + 2] = z + a * e + f * c; nor[k] = q[i * 3] * c - q[i * 3 + 2] * e; nor[k + 1] = q[i * 3 + 1]; nor[k + 2] = q[i * 3] * e + q[i * 3 + 2] * c; seed[b * n + i] = s } }); unit.dispose()
    const g = this.own(new T.BufferGeometry()); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('aSeed', new T.BufferAttribute(seed, 1)); const mesh = new T.Mesh(g, this.paint(solidVertex, fragment)); mesh.frustumCulled = false; this.scene.add(mesh)
  }
  private town() {
    let s = 77; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.0
    const boxes: [number, number, number, number, number, number, number, number][] = [], lamps: number[] = [], info: number[] = [], lamp = (x: number, y: number, z: number, size: number, kind: number, power = 1) => { lamps.push(x, y, z); info.push(rnd() ** 0.8, size, kind, power) }
    for (let i = 0; i < 760; i++) { const x = TOWN.x + gauss() * 1700, z = TOWN.z + gauss() * 2500, y = groundAt(x, z, 4); if (Math.abs(z - riverAt(x)) < riverHalf(x) + 40 || x < 6900 && Math.abs(z - lineZ(x) + 60) < 150) continue; const core = Math.exp(-(((x - TOWN.x) / 900) ** 2 + ((z - TOWN.z) / 1000) ** 2)), h = 14 + rnd() * 26 + core * rnd() ** 2 * 230, w = 22 + rnd() * 30; boxes.push([x, y - 4, z, w, h, w * (0.7 + rnd() * 0.7), rnd(), rnd() * 0.5]); for (let k = 0; k < 3; k++) lamp(x + gauss() * 60, y + rnd() * h, z + gauss() * 60, 2.4, rnd()); if (h > 120) lamp(x, y + h + 4, z, 3.4, 0.1, 1.2) }
    // Street lamps run along the roads, so the town looks like a town.
    for (let road = 0; road < 22; road++) { const along = road % 2 === 0, off = (road - 10.5) * 230; for (let t = -1; t <= 1; t += 0.026) { const x = TOWN.x + (along ? t * 2300 : off * 0.8), z = TOWN.z + (along ? off : t * 2900); if (Math.abs(z - riverAt(x)) < riverHalf(x) + 20 || rnd() < 0.12) continue; lamp(x + rnd() * 14, groundAt(x, z, 4) + 9, z + rnd() * 14, 2.7, 0.05 + rnd() * 0.3, 0.9) } }
    for (const side of [-1, 1]) for (let x = 4900; x < 9600; x += 40) lamp(x, 8, riverAt(x) + side * (riverHalf(x) + 24), 2.6, 0.2, 0.9)
    // A few farmhouses along the line, each with a lamp in the window. The nearest gives the towers their size.
    for (const [x, off] of [[3790, -96], [3835, -128], [3880, -88], [4150, 130], [4210, 165], [4300, -210], [4360, -180], [4700, 170], [5200, -180], [5250, -150], [5900, 150]] as const) { const z = lineZ(x) + off, y = groundAt(x, z); boxes.push([x, y - 2, z, 11, 8, 8, 2.5, 0.5]); boxes.push([x, y + 5.6, z, 12.6, 1.6, 9.6, 3, 0.5]); lamp(x + 5.8, y + 3, z - 1, 1.7, 0.4, 1.5); lamp(x + 2, y + 3, z - 4.6, 1.5, 0.5, 1.4) }
    this.blocks(boxes, blockPaint)
    const g = this.own(new T.BufferGeometry()); g.setAttribute('position', new T.BufferAttribute(new Float32Array(lamps), 3)); g.setAttribute('iLight', new T.BufferAttribute(new Float32Array(info), 4)); const points = new T.Points(g, this.paint(lightVertex, lightPaint, { transparent: true, depthWrite: false, blending: T.AdditiveBlending })); points.frustumCulled = false; points.renderOrder = 4; this.scene.add(points)
  }
  private dam() {
    // The wall: 2.3 km long, 120 m above the water below it, with 14 water pipes on each side of the overflow.
    const shape = new T.Shape([[0, -20], [118, -20], [30, 108], [16, 124], [16, 131], [-4, 131], [-4, -20]].map(([x, y]) => new T.Vector2(x, y))), wall = new T.ExtrudeGeometry(shape, { depth: 2300, bevelEnabled: false }); wall.translate(0, 0, -1150); wall.computeVertexNormals()
    const add = (g: T.BufferGeometry, seed: number) => { this.own(g); g.setAttribute('aSeed', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(seed), 1)); const m = new T.Mesh(g, this.paint(solidVertex, damPaint)); m.frustumCulled = false; this.scene.add(m) }
    add(wall, 0)
    for (const side of [-1, 1]) for (let i = 0; i < 14; i++) { const z = side * (290 + i * 38.3), pipe = new T.CylinderGeometry(6.2, 6.2, 124, 14, 1, true).rotateZ(Math.atan2(88, 128)); pipe.translate(78, 52, z); add(pipe, 0) }
    for (const side of [-1, 1]) { const hall = new T.BoxGeometry(44, 76, 645); hall.translate(142, 24, side * 540); add(hall, 1) }
    for (let i = 0; i <= 23; i++) { const pier = new T.BoxGeometry(34, 40, 4.5); pier.translate(18, 116, -241.5 + i * 21); add(pier, 0) }
  }
  private woods() {
    const base = this.own(new T.IcosahedronGeometry(1, 2)), g = this.own(new T.InstancedBufferGeometry()); g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal)
    const list: number[] = [], most = this.light ? 700 : 2200, centre = v3(3900, 0, lineZ(3900) - 60); let s = 5; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
    for (let i = 0; i < most * 5 && list.length < most * 4; i++) { const r = 40 + 1500 * rnd() ** 1.4, a = rnd() * 6.2832, x = centre.x + r * Math.cos(a), z = centre.z + r * Math.sin(a), y = groundAt(x, z); if (y < 4 || noise(x / 130, z / 130) < 0.46 || Math.abs(z - lineZ(x)) < 46 && rnd() < 0.93 || Math.hypot(x - 3465, z - lineZ(3465) + 50) < 170) continue; list.push(x, y - 1, z, 5 + rnd() * 7) }
    g.setAttribute('iTree', new T.InstancedBufferAttribute(new Float32Array(list), 4)); const m = new T.Mesh(g, this.paint(treeVertex, treePaint)); m.frustumCulled = false; this.scene.add(m)
  }
  private route() {
    // From the edge of the town, along the wires, over the hills, down to the station at the foot of the wall.
    const over = (x: number, up: number, off = 0) => v3(x, Math.max(groundAt(x, lineZ(x) + off), 0) + up, lineZ(x) + off)
    this.path = new T.CatmullRomCurve3([over(6500, 95, -60), over(5600, 105, -90), over(4700, 120, 60), over(3700, 130, -80), over(2700, 150, -120), v3(1750, 330, riverAt(1750) + 520), v3(900, 190, 700), v3(420, 76, 560), v3(196, 44, 545)], false, 'centripetal')
    this.aim = new T.CatmullRomCurve3([over(5600, 40), over(4500, 60), over(3500, 60), over(2500, 60), v3(1300, 160, 500), v3(0, 70, 260), v3(0, 60, 420), v3(100, 46, 540), v3(0, 40, 540)], false, 'centripetal')
  }
  ready() { if (this.built < 3) this.build(); return this.built >= 3 }
  dispose() { for (const j of this.junk) j.dispose() }
  point(x: number, y: number) { this.look.set(x, y) }
  turn(x: number, y: number) { this.yaw = Math.max(-0.55, Math.min(0.55, this.yaw + x)); this.pitch = Math.max(-0.16, Math.min(0.24, this.pitch + y)) }
  closer(by: number) { this.near = Math.max(0.42, Math.min(1.25, this.near * Math.exp(-by))) }
  reset() { this.yaw = this.pitch = 0; this.near = 1 }
  fly() { this.mode = 'fly'; this.flown = 0 }

  private raise(height: number, lattice: number) {
    const s = this.struts.made; s.n = 0; const tips = this.feet.map((f, i) => tower(s, f, ...this.dirs[i], height, lattice)), sag = Math.min(13, height * 0.2)
    for (let i = 0; i + 1 < tips.length; i++) for (let w = 0; w < (lattice < 0.5 ? 2 : 4); w++) { const a = tips[i][w], b = tips[i + 1][w], parts = 14, drop = w < 2 ? sag : sag * 0.6; let last = a; for (let k = 1; k <= parts; k++) { const t = k / parts, p: Tip = [mix(a[0], b[0], t), mix(a[1], b[1], t) - drop * 4 * t * (1 - t), mix(a[2], b[2], t)]; s.add(...last, ...p, w < 2 ? (lattice < 0.5 ? 0.03 : 0.17) : 0.05, 1); last = p } }
    const g = this.struts.mesh.geometry as T.InstancedBufferGeometry; g.instanceCount = s.n; this.struts.at.needsUpdate = true; this.struts.r.needsUpdate = true
  }
  /** Share of the town that is lit, 0 to 1. */
  get lit() { return this.share }
  frame(gl: T.WebGLRenderer, size: Size, dt: number) {
    if (!this.ready()) return
    this.time += dt; const c = this.camera, loss = lineLoss(this.volts), k = 1 - Math.exp(-3.2 * dt), fly = this.mode === 'fly', u = this.shared
    this.share += ((fly ? 0.97 : Math.max(0, 1 - loss) ** 0.7) - this.share) * k; this.heat += ((fly ? 0 : Math.min(1, loss)) - this.heat) * k; if (dt === 0) { this.share = fly ? 0.97 : Math.max(0, 1 - loss) ** 0.7; this.heat = fly ? 0 : loss }
    const want = towerHeight(fly ? 1e6 : this.volts), lattice = want < 20 ? 0 : 1
    if (Math.abs(want - this.tall) > 0.02 || lattice !== this.kind) { this.tall = dt === 0 || this.kind < 0 ? want : Math.abs(want - this.tall) < 0.1 ? want : this.tall + (want - this.tall) * (1 - Math.exp(-7 * dt)); this.kind = this.tall < 20 ? 0 : 1; this.raise(this.tall, this.kind) }
    c.aspect = size.width / size.height; const shot: Shot = { eye: new T.Vector3(), to: new T.Vector3() }
    if (fly) {
      this.flown = Math.min(1, this.flown + dt / 8.5); const t = ease(this.flown * 0.5 + 0.5 * this.flown ** 0.9); this.path.getPoint(t, shot.eye); this.aim.getPoint(t, shot.to); if (size.tall) shot.eye.y += 80 * Math.sin(Math.PI * t) ** 2; c.fov = size.tall ? 62 : 46; c.clearViewOffset()
    } else {
      const s = size.tall ? this.stand.tall : this.stand.wide, foot = this.feet[s.at], [px, pz] = this.dirs[s.at], along = [pz, -px], ex = foot[0] - along[0] * s.back + px * s.side, ez = foot[2] - along[1] * s.back + pz * s.side
      shot.eye.set(ex, Math.max(groundAt(ex, ez) + 14, foot[1] + s.up), ez); shot.to.set(foot[0] + along[0] * s.ahead + px * s.aside, foot[1] + s.drop, foot[2] + along[1] * s.ahead + pz * s.aside); c.fov = s.fov * (0.55 + 0.45 * this.near)
      const way = shot.to.clone().sub(shot.eye); way.applyAxisAngle(new T.Vector3(0, 1, 0), this.yaw - this.lean.x * 0.03); way.y += way.length() * (this.pitch - this.lean.y * 0.012); shot.to.copy(shot.eye).add(way)
      // The near tower stands to the right of the words, or under them on a phone.
      c.setViewOffset(size.width, size.height, size.tall ? 0 : -size.width * 0.12, size.tall ? -size.height * 0.10 : -size.height * 0.04, size.width, size.height)
    }
    this.lean.lerp(this.look, 1 - Math.exp(-3 * dt)); c.position.copy(shot.eye); c.lookAt(shot.to); c.updateProjectionMatrix(); c.updateMatrixWorld()
    u.uEye.value.copy(c.position); u.uTime.value = this.time; u.uShare.value = this.share; u.uHeat.value = this.heat; u.uPixels.value.set(size.width * size.dpr, size.height * size.dpr)
    gl.render(this.scene, c)
  }
}
