/**
 * The curtains: thin folded sheets that hang along the lines of the Earth's magnetic field, from about 90 to 500 km up.
 * Electrons fall down the sheet; at each height the air gives back the colours worked out in air.ts.
 * Light passes through light, so the sheets are simply added on top of each other. Seen edge-on a sheet is brighter,
 * which is why folds show up as bright lines.
 */
import * as T from 'three'
import { colourTable, table } from './air'
import { EARTH, FOOT, lean } from './place'
import { eyeGlsl, type EyeUniforms } from './view'
import { adding } from './stage'

export const GROUPS = 3, PER = 4, ROUND = 2600
/** Magnetic position used by observers (AACGM) to the plain dipole frame the scene is drawn in; fitted to 0.1° by tools/fit_frames.py. */
const px = [-0.0559, -0.0685, 1.1138, -0.0138, -0.0111, 0.027, -0.0287, -0.0658, 0.1265, -0.2069, 0.0312, -0.0478, 0.0689, -0.016, 0.0322, 0.0587, -0.1291, -0.0097, 0.0752, -0.0717, 0.1288]
const py = [-0.0211, 0.9463, -0.0669, 0.0487, 0.0152, -0.0029, -0.0165, 0.077, -0.25, -0.0257, -0.084, -0.0751, -0.0732, -0.1068, -0.0009, 0.0514, -0.0583, 0.3228, -0.0766, 0.2162, 0.0822]
const powers = Array.from({ length: 6 }, (_, n) => Array.from({ length: n + 1 }, (_, i) => [i, n - i])).flat()
/** Magnetic latitude and longitude in degrees to the drawing frame: x and y of the unit vector. */
export function fromMagnetic(lat: number, lon: number) {
  const r = Math.PI / 180, x = Math.cos(lat * r) * Math.cos(lon * r), y = Math.cos(lat * r) * Math.sin(lon * r); let a = 0, b = 0
  powers.forEach(([i, j], k) => { const v = x ** i * y ** j; a += px[k] * v; b += py[k] * v })
  return new T.Vector2(a, b)
}
/** The way back: from the drawing frame to magnetic position, as a point on a unit circle seen from above the pole. */
const bx = [0.0516, 0.0658, 0.8998, 0.0182, -0.0017, 0.0064, 0.0404, 0.0436, -0.0495, 0.1433, -0.0281, 0.0664, -0.0698, 0.0315, -0.0615, -0.0714, 0.144, -0.0251, 0.0076, -0.0214, -0.0716]
const by = [0.0259, 1.0585, 0.0639, -0.0574, 0.0026, 0.0115, 0.0261, -0.0459, 0.2712, 0.0567, 0.1081, 0.0901, 0.0855, 0.0811, -0.0153, -0.0549, 0.0632, -0.3555, -0.0231, -0.2178, -0.0989]
export const toMagneticGlsl = () => `vec2 toMagnetic(vec2 a) { return vec2(${horner(bx)}, ${horner(by)}); }`
export function toMagnetic(x: number, y: number) { let a = 0, b = 0; powers.forEach(([i, j], k) => { const v = x ** i * y ** j; a += bx[k] * v; b += by[k] * v }); return new T.Vector2(a, b) }
/** Up a field line from its foot, in kilometres; the same as `climb` in the shader. */
export function climb(foot: T.Vector2, height: number, out = new T.Vector3()) { const r = EARTH + height, k = Math.sqrt(r / (EARTH + FOOT)), x = foot.x * k, y = foot.y * k; return out.set(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))).multiplyScalar(r) }
const num = (v: number) => (Number.isInteger(v) ? `${v}.` : String(v))
/** One row of the polynomial at a time, so the shader needs no powers. */
const horner = (c: number[]) => {
  const at = (i: number, j: number) => c[powers.findIndex(p => p[0] === i && p[1] === j)] ?? 0
  const row = (i: number) => { let s = num(at(i, 5 - i)); for (let j = 4 - i; j >= 0; j--) s = `(${num(at(i, j))} + a.y * ${s})`; return s }
  let s = row(5); for (let i = 4; i >= 0; i--) s = `(${row(i)} + a.x * ${s})`
  return s
}

/** Where the sheets hang; shared with the falling electrons. */
const sheetGlsl = /* glsl */`
uniform float uTime, uSpan, uCount, uHere, uHour, uEdge, uWide, uWild, uSpread, uMirror, uDome;
uniform vec3 uBurst, uGroups, uEast, uNorth;
${eyeGlsl}
const float FOOT = ${(EARTH + FOOT).toFixed(1)}, ROUND = ${ROUND}.;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float wave(float x) { float i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(hash(mod(i, 4096.)), hash(mod(i + 1., 4096.)), f) * 2. - 1.; }
/** A travelling fold that comes and goes along the sheet. Where it is steep the sheet doubles back into a curl. */
vec2 bend(float u, float l, float steep, float pace, float s, float t, float gap) {
  float turn = 6.2831853 * u / l + 2.4 * wave(u / (l * 2.3) + s * 17.3 + t * pace * .09) - t * pace;
  float size = l / 6.2831853 * steep * (.18 + .82 * smoothstep(-.7, .8, wave(u / (l * 3.4) + s * 7.7 - t * pace * .06))) * (1. - smoothstep(l * .1, l * .3, gap));
  return size * vec2(sin(turn), cos(turn));
}
float burst(float u) { float d = (u - uBurst.x) / uBurst.y; return uBurst.z * exp(-d * d); }
/** Foot of the sheet, \`w\` kilometres from the eye's longitude. \`u\` is the same place counted from midnight. */
vec2 foot(float w, float k, float gap) {
  float u = uHour * ROUND + w, hour = u / ROUND, t = uTime, group = floor(k / ${PER}.), one = mod(k, ${PER}.), s = k + 1.;
  float place = (group + .5 + (one < 3.5 ? one - 1. : -.93) * uSpread) / ${GROUPS}.;
  float wild = min(uWild * (.4 + .6 * exp(-pow(sin(hour * .5) * 1.5, 2.))) + .7 * burst(u), 1.35);
  vec2 go = bend(u, 1500., .3, .02, 3.1, t, gap) + bend(u + 90. * group, 520., .42, .04, group * 1.7 + 3., t, gap)
    + bend(u, 236., .75 * wild, .07, group + 5., t, gap) + bend(u, 97., .9 * wild, .13, group * 1.3 + .07 * s + 9., t, gap)
    + bend(u, 41., .82 * wild, .26, group * 2.1 + .16 * s + 13., t, gap) + bend(u, 15.5, .5 * wild, .55, group * 3.3 + .5 * s + 21., t, gap) + bend(u, 5.6, .26 * wild, 1.1, s * 5.7 + 31., t, gap);
  float colat = radians(90. - uEdge - ${lean.toFixed(1)} * (1. - cos(hour)) - uWide * (.06 + .88 * place)) - go.y / FOOT;
  float lon = uHere + w / ROUND + go.x / (FOOT * max(.15, sin(colat)));
  vec2 a = sin(colat) * vec2(cos(lon), sin(lon));
  return vec2(${horner(px)}, ${horner(py)});
}
/** Up the field line from a foot. */
vec3 climb(vec2 a, float h) { float r = EARTH + h; a *= sqrt(r / FOOT); return r * vec3(a, sqrt(max(0., 1. - dot(a, a)))); }
`

const vertex = /* glsl */`
precision highp float;
attribute float along, high, sheet;
${sheetGlsl}
varying vec3 vWay, vBend; varying vec4 vFlow; varying vec2 vAt; varying float vSheet;
void main() {
  float round_ = 3.14159265 * ROUND, reach = abs(along), k = uSpan / round_, w = sign(along) * uSpan * reach / (1. + k - reach);
  float gap = uSpan * (1. + k) / pow(1. + k - reach, 2.) / uCount, step_ = max(.12, gap * .5);
  vec2 a = foot(w, sheet, gap), before = foot(w - step_, sheet, gap), after = foot(w + step_, sheet, gap);
  vec3 at = climb(a, high), side = (climb(after, high) - climb(before, high)) / (2. * step_);
  vWay = at - uUp * (EARTH + uHeight);
  vBend = cross(side, normalize(climb(a, high + 4.) - climb(a, high - 4.)));
  float u = uHour * ROUND + w, hour = u / ROUND, night = exp(-pow(sin(hour * .5) * 1.3, 2.)), b = burst(u), group = floor(sheet / ${PER}.), one = mod(sheet, ${PER}.);
  // How much falls here: most near midnight, in patches that wander, and in a burst. Stretched sheets are thinner.
  float patchy = smoothstep(-.7, .7, wave(u / 640. + group * 5.1 + uTime * .012) + .55 * wave(u / 170. + group * 2.7 + sheet * .4 - uTime * .035));
  float many = group < .5 ? uGroups.x : group < 1.5 ? uGroups.y : uGroups.z;
  float flow = (.2 + .8 * night) * mix(.05, 1., patchy) * many * (one < .5 ? .55 : one < 1.5 ? 1. : one < 2.5 ? .4 : .5) / clamp(length(side), .55, 2.2);
  vFlow = vec4(flow * (1. + 2.4 * b), 2.6 + 3.2 * night * patchy * (.5 + .5 * many) + 9. * b, uWild + b, many);
  vAt = vec2(u, high); vSheet = sheet;
  if (uMirror > .5) vWay -= 2. * uUp * dot(vWay, uUp);
  gl_Position = onScreen(vWay);
  if (uDome > .5) { vec3 d = normalize(vWay); float up = dot(d, uUp); gl_Position = up < -.3 ? vec4(4., 4., 0., 1.) : vec4(vec2(dot(d, uEast), dot(d, uNorth)) / (1. + up) * .985, 0., 1.); }
}`

/** Electrons on their way down one sheet: short bright strokes that end where they run out of energy. */
const rainVertex = /* glsl */`
precision highp float;
attribute vec4 seed; attribute float tail; uniform float uStop, uRain; varying float vLight;
${sheetGlsl}
void main() {
  float w = (seed.x - .5) * 2. * uSpan * 2.2, life = fract(seed.y + uTime * (.16 + .10 * seed.z)), h = mix(560., uStop, life) + tail * (20. + 16. * seed.w); h = min(h, 560.);
  vec2 a = foot(w, 5., 1.); vec3 way = climb(a, h) - uUp * (EARTH + uHeight);
  gl_Position = onScreen(way);
  vLight = uRain * smoothstep(0., .1, life) * (1. - tail) * (.4 + .8 * seed.w) * smoothstep(1., .985, life);
}`

const fragment = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec3 vWay, vBend; varying vec4 vFlow; varying vec2 vAt; varying float vSheet;
uniform sampler2D uColour, uNoise; uniform float uTime, uPower, uMirror, uOne, uRed, uEnergy, uFast; uniform vec3 uTint;
${eyeGlsl}
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(uNoise, (i + f + .5) / 256., 0.).r; }
vec4 colour(float h, float fast) {
  float x = sqrt(clamp((h - ${table.low.toFixed(1)}) / ${(table.high - table.low).toFixed(1)}, 0., 1.)), y = clamp(log(max(fast, .01) / ${table.slow}) / ${Math.log(table.fast / table.slow).toFixed(5)}, 0., 1.);
  y = (y * ${(table.rows - 1).toFixed(1)} + .5 + uOne * ${table.rows.toFixed(1)}) / ${(table.rows * 2).toFixed(1)};
  return texture2D(uColour, vec2((x * ${table.width - 1}. + .5) / ${table.width}., y));
}
void main() {
  float far = length(vWay), up = dot(vWay, uUp) / far; vec3 d = vWay / far;
  if (uMirror > .5) { up = -up; d -= 2. * uUp * dot(d, uUp); }
  // Behind the edge of the planet.
  float r0 = EARTH + uHeight, b = up * r0;
  float behind = 1.; if (b < 0. && far > -b) { behind = smoothstep(0., min(32., uHeight * .7 + .001), sqrt(r0 * r0 - b * b) - EARTH); if (behind <= 0.) discard; }
  float thin = min(1., abs(dot(vBend, d)) / max(length(vBend), 1e-6)), edge = smoothstep(0., 1., thin / max(fwidth(thin) * 3.2, 1e-4)), path = edge * thin / (thin * thin + .03), broad = 1.6 * thin * thin / (thin * thin + .3);
  float u = vAt.x, h = vAt.y, wild = clamp(vFlow.z, 0., 1.6), s = floor(vSheet / ${PER}.) * 7.3 + mod(vSheet, ${PER}.) * 1.9, t = uTime;
  // Upright rays of many widths, racing along the sheet. The finest fade out where a pixel is wider than they are.
  float px = fwidth(u);
  float a = wave(vec2((u + t * 3.1) / 31. + s, t * .13)), c = wave(vec2((u - t * 4.2) / 8.7 + s, t * .4 + s)), e = wave(vec2((u + t * 2.6) / 2.7 + s, t * .9)), f = wave(vec2((u - t * 2.2) / .95 + s, t * 1.7)), g = wave(vec2((u + t) / .36, t * 2.6));
  float kc = 1. - smoothstep(2., 6., px), ke = 1. - smoothstep(.7, 2., px), kf = 1. - smoothstep(.25, .7, px), kg = 1. - smoothstep(.1, .28, px);
  float bold = .5 + .4 * wild, ray = mix(1., .25 + 1.6 * a * a + .25 * a, .8);
  ray *= mix(1., .22 + 1.56 * c, kc * min(1., bold)); ray *= mix(1., .35 + 1.3 * e, ke * min(1., bold)); ray *= mix(1., .5 + f, kf * bold * .8); ray *= mix(1., .65 + .7 * g, kg * bold * .7);
  ray += .35 * wild * max(0., ray - 1.1) * ray;
  float fast = mix(vFlow.y * uFast * (.55 + .5 * ray), uEnergy, uOne), reach = 60. + 230. * mix(.5, c, kc) * (.4 + .9 * a);
  vec4 k = colour(h, fast);
  vec3 light = k.rgb * uTint * exp(-max(0., h - 128.) / reach) * ray * path + vec3(1., .055, .13) * k.a * (.35 + .8 * a) * broad * uRed;
  // On the rim of a thin triangle the values passed down can overshoot; keep the light within reason.
  light *= clamp(vFlow.x, 0., 6.) * uPower * smoothstep(1., 26., far) * behind * throughAir(up);
  gl_FragColor = vec4(clamp(light, vec3(0.), vec3(24.)), 1.);
}`

export type Weather = {
  time: number
  /** Magnetic latitude of the ring's equator side at midnight, and how many degrees wide the ring is. */
  edge: number
  wide: number
  /** 0 is a calm arc, 1 is folded and curling. */
  wild: number
  spread: number
  /** A sudden brightening: place along the ring in kilometres from midnight, half its width, its strength. */
  burst: { at: number; width: number; power: number }
  midnight: number
  /** Brightness of the three groups of sheets, from the equator side to the pole side. */
  groups: readonly [number, number, number]
}

export class Curtains {
  power = 1
  /** Kilometres to either side of the eye that get half of all the points. */
  span = 130
  /** Magnetic longitude the points are centred on, in radians. */
  here = 0
  readonly uniforms
  private scenes: T.Scene[]
  private camera = new T.Camera()
  private material: T.ShaderMaterial
  private colour: T.DataTexture
  private counts: number[]
  private rain: T.Scene
  private rainMaterial: T.ShaderMaterial
  readonly grain = grainPicture()

  constructor(readonly eye: EyeUniforms, points: number) {
    const half = Uint16Array.from(colourTable(), v => T.DataUtils.toHalfFloat(v))
    this.colour = new T.DataTexture(half, table.width, table.rows * 2, T.RGBAFormat, T.HalfFloatType); this.colour.minFilter = this.colour.magFilter = T.LinearFilter; this.colour.needsUpdate = true
    this.uniforms = {
      ...eye, uColour: { value: this.colour }, uNoise: { value: this.grain }, uTime: { value: 0 }, uPower: { value: 1 }, uMirror: { value: 0 }, uDome: { value: 0 }, uOne: { value: 0 }, uEnergy: { value: 4 }, uFast: { value: 1 }, uRed: { value: 1 }, uTint: { value: new T.Vector3(1, 1, 1) }, uSpan: { value: 130 }, uCount: { value: points / 2 }, uHere: { value: 0 }, uHour: { value: 0 },
      uEdge: { value: 60 }, uWide: { value: 9 }, uWild: { value: 0.6 }, uSpread: { value: 0.2 }, uBurst: { value: new T.Vector3(0, 1, 0) }, uGroups: { value: new T.Vector3(0.35, 1, 0.5) }, uEast: { value: new T.Vector3() }, uNorth: { value: new T.Vector3() }, uStop: { value: 110 }, uRain: { value: 0 },
    }
    this.material = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms, depthTest: false, depthWrite: false, side: T.DoubleSide, ...adding })
    this.rainMaterial = new T.ShaderMaterial({ vertexShader: rainVertex, fragmentShader: 'varying float vLight; void main() { gl_FragColor = vec4(vec3(.62, .82, 1.) * vLight, 1.); }', uniforms: this.uniforms, depthTest: false, depthWrite: false, ...adding })
    const drops = 520, seed = new Float32Array(drops * 8).map((_, i) => { const v = Math.sin((i % 8 < 4 ? i : i - 4) * 78.233 + 1.7) * 43758.5453; return v - Math.floor(v) }), strokes = new T.BufferGeometry()
    strokes.setAttribute('seed', new T.BufferAttribute(seed, 4)); strokes.setAttribute('tail', new T.BufferAttribute(new Float32Array(drops * 2).map((_, i) => i % 2), 1)); strokes.setAttribute('position', new T.BufferAttribute(new Float32Array(drops * 6), 3))
    const lines = new T.LineSegments(strokes, this.rainMaterial); lines.frustumCulled = false; this.rain = new T.Scene(); this.rain.add(lines)
    this.counts = [points, Math.round(points / 6)]
    this.scenes = this.counts.map(n => { const s = new T.Scene(), m = new T.Mesh(sheets(n), this.material); m.frustumCulled = false; s.add(m); return s })
  }

  /** Electrons stop at this height, in kilometres. */
  fall(gl: T.WebGLRenderer, stop: number, much: number) { this.uniforms.uStop.value = stop; this.uniforms.uRain.value = much; gl.render(this.rain, this.camera) }
  set(w: Weather) {
    const u = this.uniforms
    u.uTime.value = w.time; u.uHere.value = this.here; u.uHour.value = Math.atan2(Math.sin(this.here - w.midnight), Math.cos(this.here - w.midnight))
    u.uEdge.value = w.edge; u.uWide.value = w.wide; u.uWild.value = w.wild; u.uSpread.value = w.spread; u.uGroups.value.set(...w.groups); u.uBurst.value.set(w.burst.at, w.burst.width, w.burst.power); u.uSpan.value = this.span
  }
  /** `mirror` draws what still water shows; `dome` draws the whole sky as a disc, with the zenith in the middle. */
  draw(gl: T.WebGLRenderer, how: 'sky' | 'mirror' | 'dome' = 'sky') {
    const u = this.uniforms, k = how === 'dome' ? 1 : 0
    u.uPower.value = this.power; u.uMirror.value = how === 'mirror' ? 1 : 0; u.uDome.value = k; u.uCount.value = this.counts[k] / 2
    gl.render(this.scenes[k], this.camera)
  }
  dispose() { this.colour.dispose(); this.grain.dispose(); this.material.dispose(); this.rainMaterial.dispose(); [...this.scenes, this.rain].forEach(s => s.traverse(o => { if (o instanceof T.Mesh || o instanceof T.LineSegments) o.geometry.dispose() })) }
}

/** Random numbers in a picture that repeats: looking one up is cheaper than working it out. */
export function grainPicture() {
  let s = 20240510; const one = new Uint8Array(65536).map(() => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s >>> 24 }), data = new Uint8Array(131072)
  // The second channel is the first one moved, so that one lookup gives two layers of a solid field.
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { data[(y * 256 + x) * 2] = one[y * 256 + x]; data[(y * 256 + x) * 2 + 1] = one[((y + 17) % 256) * 256 + ((x + 37) % 256)] }
  const t = new T.DataTexture(data, 256, 256, T.RGFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true
  return t
}

const HEIGHTS = [84, 100, 135, 230, 500]
function sheets(points: number) {
  const g = new T.InstancedBufferGeometry(), along: number[] = [], high: number[] = [], index: number[] = [], n = HEIGHTS.length
  for (let i = 0; i <= points; i++) for (const h of HEIGHTS) { along.push((i / points) * 2 - 1); high.push(h) }
  for (let i = 0; i < points; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1) }
  g.setAttribute('along', new T.Float32BufferAttribute(along, 1)); g.setAttribute('high', new T.Float32BufferAttribute(high, 1)); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(along.length * 3), 3))
  g.setAttribute('sheet', new T.InstancedBufferAttribute(Float32Array.from({ length: GROUPS * PER }, (_, i) => i), 1)); g.setIndex(index); g.instanceCount = GROUPS * PER
  return g
}
