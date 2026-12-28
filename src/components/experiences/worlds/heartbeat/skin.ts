/**
 * The outside of the heart. Light that goes into the flesh and comes out again is baked into a picture (Blender Cycles);
 * the wet film on top is worked out here, for the lamps in `lamps.ts`, so it runs over the surface as the heart beats and turns.
 */
import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { beat } from './beat'
import { DEPTH_BIAS, junctionDepths } from './junctions'
import { CUTS } from './Heart'
import { LAMP_GLSL, opened } from './lamps'
import { unpack, type Span } from './load'

type Part = { name: string; n: number; i: number; position: Span; normal: Span; normal2: Span; squeeze: Span; kick: Span; uv?: Span; move?: Span; when?: boolean; index: Span }
export async function readSkins(data: ArrayBuffer): Promise<Map<string, T.BufferGeometry>> {
  const raw = await unpack(data); await MeshoptDecoder.ready
  const size = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as { parts: Part[] }, bytes = (s: Span) => new Uint8Array(raw, 4 + size + s[0], s[1]), all = new Map<string, T.BufferGeometry>()
  for (const p of head.parts) {
    const g = new T.BufferGeometry(), four = (s: Span) => { const o = new Int16Array(p.n * 4); MeshoptDecoder.decodeVertexBuffer(new Uint8Array(o.buffer), p.n, 8, bytes(s)); return o }, oct = (s: Span) => { const o = new Int8Array(p.n * 4); MeshoptDecoder.decodeVertexBuffer(new Uint8Array(o.buffer), p.n, 4, bytes(s), 'OCTAHEDRAL'); return new T.BufferAttribute(o, 4, true) }
    const three = (o: Int16Array, per: number) => { const v = new Float32Array(p.n * 3); for (let i = 0; i < p.n; i++) for (let c = 0; c < 3; c++) v[i * 3 + c] = o[i * 4 + c] / per; return new T.BufferAttribute(v, 3) }
    const pos = four(p.position), kick = four(p.kick), shade = new Float32Array(p.n * 2); for (let i = 0; i < p.n; i++) { shade[i * 2] = pos[i * 4 + 3] / 32767; shade[i * 2 + 1] = kick[i * 4 + 3] / 32767 }
    const uv = new Uint16Array(p.n * 2), index = new Uint32Array(p.i), squeeze = four(p.squeeze), when = new Float32Array(p.n); for (let i = 0; i < p.n; i++) when[i] = p.when ? squeeze[i * 4 + 3] / 32 : -1
    if (p.uv) { MeshoptDecoder.decodeVertexBuffer(new Uint8Array(uv.buffer), p.n, 4, bytes(p.uv)); g.setAttribute('uv', new T.BufferAttribute(uv, 2, true)) }
    if (p.move) g.setAttribute('aMove', three(four(p.move), 512))
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), p.i, 4, bytes(p.index))
    g.setAttribute('position', three(pos, 256)); g.setAttribute('normal', oct(p.normal)); g.setAttribute('aNormal2', oct(p.normal2)); g.setAttribute('aSqueeze', three(squeeze, 512)); g.setAttribute('aKick', three(kick, 512)); g.setAttribute('aShade', new T.BufferAttribute(shade, 2)); g.setAttribute('aWhen', new T.BufferAttribute(when, 1)); g.setIndex(new T.BufferAttribute(index, 1)); all.set(p.name, g)
  }
  return all
}

/**
 * How far the cut lies along its own direction at height y. It is flat for the slanted cut. The upright one bends forward
 * on its way up, along with the aorta, or it would leave a ring of the arch hanging in the air; as the
 * ventricles squeeze they pull the root of the aorta forward, and the bend goes with it.
 */
const FLAT = 3, BEND = { high: [17.2, 26.2], from: [14, -8], to: [56, 46] } as const, mixed = ([a, b]: readonly [number, number]) => `mix(${a.toFixed(1)}, ${b.toFixed(1)}, uSqueeze)`
export const EDGE_GLSL = `uniform vec4 uCut; uniform float uSqueeze;
float edgeAt(float y) { return uCut.w + max(0., ${mixed(BEND.high)} * smoothstep(${mixed(BEND.from)}, ${mixed(BEND.to)}, y) - max(0., uCut.w - ${FLAT}.)) * smoothstep(.6, .85, uCut.z); }
bool gone(vec3 p) { return dot(p, uCut.xyz) > edgeAt(p.y); }
uniform highp sampler3D tJunction;
uniform vec3 uJunctionAt, uJunctionSize;
float dusk(vec3 p, vec3 rest) {
  float up = smoothstep(.6, .85, uCut.z);
  // During a change of section the plane crosses the arch obliquely.
  // Feather the free ends down to their roots until both walls rejoin.
  float tilt = smoothstep(.50, .603, uCut.z) * (1. - smoothstep(.828, .913, uCut.z));
  float returnPath = smoothstep(36., 53., -p.x) * (1. - smoothstep(13., 31., p.y));
  float farVein = smoothstep(17., 32., rest.x) * smoothstep(18., 29., -rest.z) * smoothstep(-8., 8., rest.y);
  float crown = p.y + tilt * (.13 * abs(p.x) - .14 * p.z + 2.3 * sin(.11 * p.x)
    - 13. * returnPath + 13. * farVein);
  float roof = smoothstep(42. - 41. * tilt, 62. - 35. * tilt, crown);
  float arch = max(up, tilt) * roof * (1. - smoothstep(30., 60., uCut.w));
  if (up >= .999 || uCut.w > 65.) return arch;
  vec2 sample_ = texture(tJunction, (rest - uJunctionAt) / uJunctionSize).rg;
  float level = sample_.r * 255. / max(.0001, sample_.g) - ${DEPTH_BIAS}.;
  float cut = uCut.w - .6 * dot(p - rest, uCut.xyz);
  float loose = smoothstep(.02, .4, sample_.g) * (1. - smoothstep(level - 1.25, level + .4, cut));
  // The thin return near the cava is smaller than the 1.5 mm grid.
  // Let its cap appear as soon as the adjoining wall is exposed.
  float rear = smoothstep(46., 51., -rest.x) * smoothstep(43., 45., rest.y - rest.z);
  loose = max(loose, rear * (1. - smoothstep(3., 7., cut)));
  return max(arch, loose * (1. - up));
}`
/** The same bend for the blood, measured from the flat cut. */
export function bendAt(y: number): number { const c = beat.cut.value, { smoothstep: s, lerp } = T.MathUtils, q = beat.squeeze.value; return Math.max(0, lerp(...BEND.high, q) * s(y, lerp(...BEND.from, q), lerp(...BEND.to, q)) - Math.max(0, c.w - FLAT)) * s(c.z, .6, .85) }

export const NOISE = `
float hash3(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cloud(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`
const VERTEX = `
attribute vec3 aSqueeze, aKick; attribute vec4 aNormal2; attribute vec2 aShade; attribute float aWhen; uniform float uSqueeze, uKick;
varying vec3 vHere, vWas, vOut; varying vec2 vMap, vShade; varying float vWhen, vLive;
void main() {
  vLive = max(0., aNormal2.w); vWas = position; vHere = position + aSqueeze * uSqueeze + aKick * uKick; vOut = mix(normal, aNormal2.xyz, uSqueeze); vMap = uv; vShade = aShade; vWhen = aWhen;
  gl_Position = projectionMatrix * viewMatrix * vec4(vHere, 1.);
}`
/** Turns the small bumps of the picture into the surface's direction, without stored tangents. */
const BUMP_GLSL = `
vec3 bumped(vec3 n, vec3 P, vec2 at, vec2 slope) {
  vec3 q0 = dFdx(P), q1 = dFdy(P); vec2 s0 = dFdx(at), s1 = dFdy(at); vec3 a = cross(q1, n), b = cross(n, q0), t = a * s0.x + b * s1.x, u = a * s0.y + b * s1.y; float d = max(dot(t, t), dot(u, u)), k = d == 0. ? 0. : inversesqrt(d);
  return normalize((t * slope.x + u * slope.y) * k + n * sqrt(max(0., 1. - dot(slope, slope))));
}`
/** The film of water over the flesh, and what of the light still reaches the flesh below it. `rough` says how dry the place is. */
export const FILM_GLSL = `
vec3 filmed(vec3 flesh, vec3 P, vec3 n, float rough, float open) {
  vec3 V = normalize(cameraPosition - P); float c = clamp(dot(n, V), .0001, 1.), f = pow(clamp(1. - c, 0., 1.), 5.), coat = .0255 + .9745 * f, under = .034 + .966 * f, grain = length(fwidth(n)) * .35, film = .05 + .5 * max(0., rough - .12);
  vec3 R = reflect(-V, n), wet = wetness(P, R, 2. * film * film + grain) * coat * mix(.85, .4, smoothstep(.15, .5, rough)) + wetness(P, R, 2. * rough * rough + grain) * under * (1. - .8 * coat);
  return flesh * (1. - .8 * coat) + wet * open;
}`
export const junctionUniforms = {
  tJunction: { value: null as T.Data3DTexture | null },
  uJunctionAt: { value: new T.Vector3() }, uJunctionSize: { value: new T.Vector3(1, 1, 1) },
}
const base = () => ({ ...junctionUniforms, uSqueeze: beat.squeeze, uKick: beat.kick, uCut: beat.cut, uOpen: opened })
const VARY = 'varying vec3 vHere, vWas, vOut; varying vec2 vMap, vShade; varying float vWhen, vLive;'

/** The outside, with the electric wave that runs over it in one of the views. */
export function skinMaterial(lit: T.Texture, bump: T.Texture): T.ShaderMaterial {
  return new T.ShaderMaterial({
    side: T.FrontSide, uniforms: { ...base(), uNow: beat.now, uWave: beat.wave, uBack: beat.back, uTour: beat.tour, tLit: { value: lit }, tBump: { value: bump } }, vertexShader: VERTEX,
    fragmentShader: `
uniform sampler2D tLit, tBump; uniform float uNow, uWave, uBack, uTour; ${VARY}
${EDGE_GLSL}${LAMP_GLSL}${BUMP_GLSL}${FILM_GLSL}${NOISE}
void main() {
  if (gone(vHere)) discard;
  vec3 flesh = texture2D(tLit, vMap).rgb * 1.6, b = texture2D(tBump, vMap).rgb;
  vec3 n = bumped(normalize(vOut), vHere, vMap, b.xy * 2. - 1.);
  // Where the amber veil of epicardial fat is thin, let some more muscle
  // through. Its patches stay on the resting tissue as the heart wrings.
  float gold = flesh.g / max(.001, flesh.r);
  float fat = smoothstep(.105, .28, gold) * (1. - smoothstep(.57, .9, flesh.b / max(.001, flesh.g)));
  float thin = fat * (1. - smoothstep(.24, .54, gold + .08 * (cloud(vWas * .18) - .5)));
  flesh *= mix(vec3(1.), vec3(.89, .717, .87), thin);
  flesh *= mix(vec3(1.), vec3(.99, .96, 1.06), fat);
  vec3 color = filmed(flesh, vHere, n, b.z + .037 * fat, smoothstep(.05, .75, vShade.x) * (1. - .19 * fat));
  if (uWave > .001) {
    color = mix(color, color * vec3(.26, .23, .29), uWave * .9);
    // The front is a bright line; behind it the muscle stays charged for a while and then lets go. The light comes from inside, along the strands.
    float age = uNow - vWhen - (cloud(vWas * .22) - .5) * 5., front = exp(-age * age / (age > 0. ? 150. : 10.)), charged = smoothstep(0., 12., age) * (1. - smoothstep(uBack - 70., uBack, uNow)) * (.35 + .65 * exp(-max(0., age) / 60.)), grey = dot(flesh, vec3(.35, .5, .15)), live = smoothstep(.3, .8, vLive + (cloud(vWas * .5) - .5) * .35) * uWave;
    float edge = pow(clamp(1. - abs(dot(n, normalize(cameraPosition - vHere))), 0., 1.), 2.2);
    float strand = sqrt(max(0., grey)); color += live * (charged * vec3(.010, .150, .235) * (.10 + .62 * strand + .35 * edge) + front * vec3(.26, .86, 1.10) * (.06 + .95 * strand + .3 * edge));
  }
  // At the deep, slanted section only a thin shell of the posterior
  // pulmonary veins remains. Taper their speculars along with the diffuse.
  float branch = smoothstep(17., 24., vWas.x) * (1. - smoothstep(-40., -33., vWas.z));
  float low = (1. - smoothstep(.6, .85, uCut.z)) * (1. - smoothstep(0., 22., uCut.w));
  float wall = smoothstep(3., 14., uCut.w) * (1. - smoothstep(22., 60., uCut.w)) * (1. - smoothstep(.6, .85, uCut.z));
  float near = exp(-max(0., edgeAt(vHere.y) - dot(vHere, uCut.xyz)) / 17.);
  float spill = wall * near * smoothstep(14., 35., vWas.y - vWas.z);
  color += vec3(.072, .016, .012) * spill * (.35 + .65 * max(0., dot(n, uCut.xyz)));
  // The original fade ends at the inferior vena cava. The guided circuit
  // extends it, so keep the skin lit through that junction.
  float cava = uTour * smoothstep(21., 32., -vWas.x) * smoothstep(40., 53., -vWas.y);
  vec3 vein = vec3(.073, .014, .031) * (.4 + .6 * max(0., dot(n, vec3(-.43, .32, .84))));
  color = mix(color, vein, .78 * cava);
  float end = max(vShade.y * (1. - .6 * spill) * (1. - .8 * cava), max(dusk(vHere, vWas), branch * low));
  gl_FragColor = vec4(color * (1. - end), 1.);
}` })
}
/**
 * What is left of the light from a wall after its way through the liquid that fills the room up to the cut. Real blood is
 * opaque after a millimetre; this one is thinned about fifty times so that the walls stay in view.
 */
const BLOOD_GLSL = `
uniform float uBlood;
vec3 soaked(vec3 seen, vec3 P, float fresh) {
  float deep = max(0., edgeAt(P.y) - dot(P, uCut.xyz)); vec3 V = normalize(P - cameraPosition); float way = deep / clamp(-dot(V, uCut.xyz), .35, 1.);
  // The deoxygenated side is a darker wine red. The baked wall carries
  // its chamber id, so this difference survives even in a quiet pocket.
  fresh = clamp(fresh, 0., 1.);
  vec3 left = exp(-way * mix(vec3(.092, .23, .095), vec3(.028, .19, .245), fresh) * uBlood);
  vec3 glow = mix(vec3(.022, .0014, .0055), vec3(.147, .0060, .0035), fresh)
    * daylight(P + uCut.xyz * deep, uCut.xyz) * (1. - exp(-way / 11.)) * exp(-way / 60.);
  // Guard the bloom pass against isolated HDR spikes at grazing angles.
  return min(vec3(7.), seen * left + glow * uBlood);
}`
/** Which of the two cuts the light inside was worked out for: 0 slanted, 1 upright. */
export const upright = { value: 0 }
export function insideMaterial(rooms: T.Texture, outlet: T.Texture, bump: T.Texture): T.ShaderMaterial {
  return new T.ShaderMaterial({
    side: T.FrontSide, uniforms: { ...base(), uBlood: beat.blood, uUpright: upright, tRooms: { value: rooms }, tOutlet: { value: outlet }, tBump: { value: bump } }, vertexShader: VERTEX,
    fragmentShader: `
uniform sampler2D tRooms, tOutlet, tBump; uniform float uUpright; ${VARY}
${EDGE_GLSL}${LAMP_GLSL}${BUMP_GLSL}${FILM_GLSL}${BLOOD_GLSL}${NOISE}
void main() {
  if (gone(vHere)) discard;
  vec3 flesh = mix(texture2D(tRooms, vMap).rgb, texture2D(tOutlet, vMap).rgb, uUpright) * 1.6, b = texture2D(tBump, vMap).rgb, n = bumped(normalize(vOut), vHere, vMap, b.xy * 2. - 1.);
  // The last Cycles samples end at 32 mm and 44 mm (bake_in.py).
  // Beyond these planes the UV padding is for filtering, not illumination.
  // Light the newly exposed vessel walls from the same lamps with a soft
  // transition measured on the resting mesh, so the detail stays put.
  float slanted = dot(vWas, normalize(vec3(.15, .87, .47)));
  float upright = dot(vWas, normalize(vec3(.06, .4, .915)));
  float exposed = mix(smoothstep(21., 29., slanted), smoothstep(33., 41., upright), uUpright);
  if (exposed > .001) {
    float grain = cloud(vWas * 1.25) - .5, broad = cloud(vWas * .16) - .5;
    float depth = max(0., edgeAt(vHere.y) - dot(vHere, uCut.xyz));
    float light = .42 + .58 * exp(-depth / 21.);
    vec3 wall = mix(vec3(.305, .101, .116), vec3(.415, .135, .083), vShade.y);
    vec3 diffuse = daylight(vHere, n) * .45 + daylight(vHere, -n) * .13 + .28;
    flesh = mix(flesh, wall * diffuse * light * (1. + .12 * grain + .26 * broad), exposed);
  }
  // A little red light scatters through shaded tissue in the recesses.
  flesh += vec3(.013, .0016, .0026) * (1. - smoothstep(.01, .07, flesh.r));
  // A lamp that the flesh cannot see does not show in its film either.
  float seen = smoothstep(.0, .16, dot(flesh, vec3(.4, .4, .2))) * smoothstep(.02, .6, vShade.x + .1); gl_FragColor = vec4(soaked(filmed(flesh, vHere, n, b.z, seen * (1. - .85 * uBlood)), vHere, vShade.y) * (1. - dusk(vHere, vWas)), 1.);
}` })
}
/** Counts walls behind the cut in the stencil buffer: back faces up, front faces down. What is left over is solid. */
export function counter(side: T.Side): T.ShaderMaterial {
  const op = side === T.BackSide ? T.IncrementWrapStencilOp : T.DecrementWrapStencilOp
  return new T.ShaderMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilZPass: op, stencilZFail: op, stencilFail: op, uniforms: base(), vertexShader: VERTEX, fragmentShader: `${VARY}\n${EDGE_GLSL}\nvoid main() { if (gone(vHere)) discard; gl_FragColor = vec4(0.); }` })
}

export type Section = { junction: T.Data3DTexture; body: T.Data3DTexture; back: T.Data3DTexture; push: T.Data3DTexture; bodyAt: T.Vector3; bodySize: T.Vector3; backAt: T.Vector3; backSize: T.Vector3 }
export async function readSection(data: ArrayBuffer): Promise<Section> {
  const raw = await unpack(data), size = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as { body: number[]; bodyAt: number[]; bodyStep: number; back: number[]; backAt: number[]; backStep: number }
  const solid = (t: T.Data3DTexture) => { t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t }, n = head.body.reduce((a, b) => a * b), m = head.back.reduce((a, b) => a * b), [x, y, z] = head.body, [i, j, k] = head.back
  const moves = (at: number) => { const v = new Int16Array(raw.slice(at, at + m * 6)), o = new Uint16Array(m * 4); for (let q = 0; q < m; q++) for (let c = 0; c < 3; c++) o[q * 4 + c] = T.DataUtils.toHalfFloat(v[q * 3 + c] / 512); const t = new T.Data3DTexture(o, i, j, k); t.type = T.HalfFloatType; return solid(t) }
  const v = (a: number[]) => new T.Vector3(...(a as [number, number, number]))
  const volume = new Uint8Array(raw, 4 + size, n * 4)
  const joined = junctionDepths(volume, head.body, head.bodyAt, head.bodyStep, CUTS.rooms.n.toArray())
  const junction = new T.Data3DTexture(joined, x, y, z)
  junction.format = T.RGFormat
  return { junction: solid(junction), body: solid(new T.Data3DTexture(volume, x, y, z)), back: moves(4 + size + n * 4), push: moves(4 + size + n * 4 + m * 6), bodyAt: v(head.bodyAt), bodySize: v(head.body).multiplyScalar(head.bodyStep), backAt: v(head.backAt).addScalar(-head.backStep / 2), backSize: v(head.back).multiplyScalar(head.backStep) }
}
/** A sheet laid on the cut. It also finds where each of its points was in the heart at rest. */
export const CUT_VERTEX = `
precision highp sampler3D; uniform float uKick; uniform vec3 uX, uY, uBackAt, uBackSize; uniform sampler3D tBack, tPush; varying vec3 vHere, vWas, vOut;
${EDGE_GLSL}
void main() {
  vec3 flat_ = uCut.xyz * uCut.w + uX * position.x + uY * position.y; float lift = 0.; for (int i = 0; i < 5; i++) lift = edgeAt(flat_.y + uCut.y * lift) - uCut.w;
  vHere = flat_ + uCut.xyz * lift; float slope = edgeAt(vHere.y + .5) - edgeAt(vHere.y - .5); vOut = normalize(uCut.xyz - vec3(0., slope, 0.));
  vec3 at = (vHere - uBackAt) / uBackSize; vec3 far = texture(tBack, at).xyz; at = (vHere + far * (1. - uSqueeze) - uBackAt) / uBackSize; vWas = vHere - texture(tBack, at).xyz * uSqueeze - texture(tPush, at).xyz * uKick;
  gl_Position = projectionMatrix * viewMatrix * vec4(vHere, 1.);
}`
/** The light of the lamps on a flat face, for the two cuts, as Cycles would have it: worked out once, since the cut barely moves. */
export type Across = { uX: { value: T.Vector3 }; uY: { value: T.Vector3 } }
export function capMaterial(s: Section, rooms: T.Texture, outlet: T.Texture, across: Across): T.ShaderMaterial {
  return new T.ShaderMaterial({
    side: T.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc, stencilFail: T.ZeroStencilOp, stencilZFail: T.ZeroStencilOp, stencilZPass: T.ZeroStencilOp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8,
    uniforms: { ...base(), uUpright: upright, tBody: { value: s.body }, tBack: { value: s.back }, tPush: { value: s.push }, uBodyAt: { value: s.bodyAt }, uBodySize: { value: s.bodySize }, uBackAt: { value: s.backAt }, uBackSize: { value: s.backSize }, tRooms: { value: rooms }, tOutlet: { value: outlet }, ...across },
    vertexShader: CUT_VERTEX,
    fragmentShader: `
precision highp sampler3D; uniform sampler3D tBody; uniform sampler2D tRooms, tOutlet; uniform vec3 uBodyAt, uBodySize, uX, uY; uniform float uUpright; varying vec3 vHere, vWas, vOut;
${EDGE_GLSL}${LAMP_GLSL}${FILM_GLSL}${NOISE}
vec3 lin(vec3 c) { return pow(c / 255., vec3(2.2)); }
void main() {
  vec4 body = texture(tBody, (vWas - uBodyAt) / uBodySize); float outer = body.r * 14., inner = body.g * 14.;
  // Outside the heart a stray pixel of the count can be left over; a fold of the surface is too thin for the volume, so look around first.
  if (outer < .02) { float any = 0.; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; any += texture(tBody, (vWas + (uX * cos(a) + uY * sin(a)) * 4.5 - uBodyAt) / uBodySize).r; } if (any < .01) discard; }
   float fat = smoothstep(.3, .7, body.b), pipe = smoothstep(.3, .7, body.a) * (1. - fat);
  vec2 at = vec2(.5 + dot(vWas, uX) / 170., .5 - dot(vWas, uY) / 170.); vec3 g = mix(texture2D(tRooms, at).rgb, texture2D(tOutlet, at).rgb, step(.5, uUpright)); float tone = g.r - .45, white = smoothstep(.62, .95, g.r);
  // Muscle, brownish red, a little paler towards the inside, with fine white threads of connective tissue.
  float broad = cloud(vWas * .09) - .5, fine = cloud(vWas * 4.3) - .5; vec3 meat = lin(vec3(126., 47., 42.)) * (1. + tone * .62 + broad * .55 + fine * .2); meat = mix(meat, lin(vec3(84., 22., 25.)), smoothstep(5., .6, outer) * .4); meat = mix(meat, lin(vec3(168., 104., 92.)), white * .16);
  meat = mix(meat, lin(vec3(190., 132., 118.)), smoothstep(1.1, .1, inner) * .5);
  vec3 lard = lin(vec3(222., 162., 84.)) * (1. + tone * .8 + broad * .3 + fine * .15); lard = mix(lard, lin(vec3(150., 66., 40.)), smoothstep(.62, .86, cloud(vWas * .75)) * .4);
  // The wall of a great vessel: pale and firm, in thin layers, red only at its outer skin.
  vec3 tube = lin(vec3(206., 160., 126.)) * (1. + tone * .5 + broad * .3 + .035 * sin(outer * 7. + broad * 9. + fine * 2.)); tube = mix(tube, lin(vec3(146., 58., 50.)), smoothstep(1., .1, outer) * .6);
  vec3 skin = mix(mix(meat, tube, pipe), lard, fat); skin = mix(skin, skin * vec3(.72, .5, .45), smoothstep(.7, .0, outer) * .5);
  // Where the wall is thin the light that went in comes out redder at its rim.
  skin *= mix(vec3(1.), vec3(.86, .62, .56), smoothstep(1.6, .0, min(inner, outer)) * (1. - fat) * .7);
  vec2 slope = (g.gb * 2. - 1.) * .42; vec3 n = normalize(vOut + uX * slope.x - uY * slope.y);
  vec3 light = daylight(vHere, n) * .66; gl_FragColor = vec4(filmed(skin * light, vHere, n, .36 - .3 * tone + .1 * fat - .16 * fine, .42) * (1. - dusk(vHere, vWas)), 1.);
}` })
}
/** Valve leaflets and their cords: thin white skin that lets light through. */
export function membraneMaterial(outlet: boolean): T.ShaderMaterial {
  return new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { ...base(), uBlood: beat.blood, uGate: outlet ? beat.outlet : beat.inlet, uFocus: { value: 0 } },
    vertexShader: VERTEX.replace('uniform float uSqueeze', 'attribute vec3 aMove; uniform float uGate, uSqueeze').replace('vOut = mix(normal, aNormal2.xyz, uSqueeze)', `float gate = ${outlet ? 'uGate' : '1. - uGate'}; vHere += aMove * gate; vOut = mix(normal, aNormal2.xyz, gate)`),
    fragmentShader: `
uniform float uFocus;
${VARY}
${EDGE_GLSL}${LAMP_GLSL}${FILM_GLSL}${NOISE}${BLOOD_GLSL}
void main() {
  if (gone(vHere)) discard;
  vec3 n = normalize(vOut); vec3 V = normalize(cameraPosition - vHere); if (dot(n, V) < 0.) n = -n;
  float thread = cloud(vWas * vec3(1.5, .55, 1.5)) - .5, fine = cloud(vWas * 2.6) - .5, down = max(0., edgeAt(vHere.y) - dot(vHere, uCut.xyz));
  n = normalize(n + (vec3(cloud(vWas * 1.7), cloud(vWas * 1.7 + 9.), cloud(vWas * 1.7 + 21.)) - .5) * .5);
  vec3 skin = pow(vec3(206., 164., 142.) / 255., vec3(2.2)) * (1. + thread * .34 + fine * .16); skin = mix(skin, pow(vec3(196., 116., 100.) / 255., vec3(2.2)), smoothstep(.52, .78, cloud(vWas * .32)) * .55);
  vec3 light = daylight(vHere, n) + daylight(vHere, -n) * vec3(.62, .34, .26); light *= .62 * (.30 + .70 * exp(-down / 20.));
  float grazing = pow(clamp(1. - dot(n, V), 0., 1.), 2.);
  vec3 leaf = filmed(skin * light, vHere, n, .26 + .2 * fine, (.25 + .75 * exp(-down / 14.)) * (1. - .62 * uBlood));
  // The collagen reflects a little light even through this translucent
  // blood. Keep the free edges and the fine chordae legible as they close.
  leaf += vec3(.08, .04, .022) * grazing * exp(-down / 30.);
  // Warm, directional light on the moving membranes. Retain the original
  // cut, occlusion and wet reflections, even deep in the left ventricle.
  vec3 seen = mix(leaf, soaked(leaf, vHere, vShade.y), .72 - .38 * uFocus);
  float lamp = .24 + .51 * max(0., dot(n, normalize(vec3(.35, .76, .46)))) + .42 * grazing;
  seen += uFocus * vec3(.60, .33, .105) * lamp * (1. + .2 * thread);
  gl_FragColor = vec4(seen * (1. - dusk(vHere, vWas)), 1.);
}` })
}
