/** The light that every shader of this world shares: sky, moon, headlamps and the warm battery. Also a small tool for building solid things. */
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** One set of values for all shaders; change it here and every surface follows. */
export const shared = {
  /** 0 is a summer night at 25 °C, 1 is a winter night at -20 °C. */
  uCold: { value: 1 },
  uSnow: { value: 1 },
  uTime: { value: 0 },
  uNight: { value: 0 },
  uPack: { value: 0 },
  uEye: { value: new T.Vector3() },
  /** Light that comes out of the pack. */
  uHeat: { value: 1 },
  uBeam: { value: 1 },
  uShade: { value: null as T.Texture | null },
  uShadeView: { value: new T.Matrix4() },
  /** From the world to the car: the light of its pack and lamps goes with it. */
  uHome: { value: new T.Matrix4() },
}
export const MOON = new T.Vector3(-0.42, 0.52, 0.74).normalize()

export const NOISE = /* glsl */`
float hash1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + vec2(1.)), f.x), f.y); }
float soft3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(1., 0.);
  return mix(mix(mix(hash3(i), hash3(i + e.xyy), f.x), mix(hash3(i + e.yxy), hash3(i + e.xxy), f.x), f.y), mix(mix(hash3(i + e.yyx), hash3(i + e.xyx), f.x), mix(hash3(i + e.yxx), hash3(i + 1.), f.x), f.y), f.z); }
float cloud(vec2 p) { return soft(p) * .5 + soft(p * 2.03 + 7.1) * .27 + soft(p * 4.1 + 3.7) * .15 + soft(p * 8.3 + 1.3) * .08; }
`
export const LIGHT = /* glsl */`
uniform float uCold, uSnow, uTime, uHeat, uBeam, uNight, uPack; uniform vec3 uEye; uniform sampler2D uShade; uniform mat4 uShadeView, uHome;
const vec3 MOON = vec3(${MOON.toArray().map(v => v.toFixed(5)).join(', ')});
const vec3 AMBER = vec3(1., .33, .055);
vec3 moonColour() {
  float twilight = smoothstep(.31, .5, abs(uNight - .5));
  vec3 winter = mix(vec3(.16, .29, .52), vec3(.58, .62, .73), twilight);
  return mix(vec3(.83, .45, .24), winter, uCold) * mix(.48, .8, twilight);
}
/** Above the snow, the horizon warms at dusk, then again on the opposite side before sunrise. */
vec3 sky(vec3 d) {
  float h = max(d.y, 0.);
  vec3 horizon = normalize(vec3(d.x, 0., d.z) + 1e-5);
  vec3 dusk = normalize(vec3(-.25, 0., 1.));
  vec3 dawn = normalize(vec3(-1., 0., .32));
  float glow = pow(max(0., dot(horizon, dusk)), 3.) * (1. - smoothstep(.0,.21,uNight)) +
               pow(max(0., dot(horizon, dawn)), 3.) * smoothstep(.77, 1., uNight);
  float night = smoothstep(.26,.49,abs(uNight-.5));
  vec3 deep = mix(vec3(.0014,.004,.016), vec3(.009,.035,.092),night);
  vec3 haze = mix(vec3(.015,.048,.104), vec3(.09,.205,.35),night);
  vec3 c = mix(haze, deep, smoothstep(-.04,.4,h));
  c += mix(vec3(.32,.067,.02),vec3(.8,.31,.12),1.-uCold) * glow * exp(-h * 17.);
  c += vec3(.055,.016,.026) * glow * exp(-h * 7.);
  c += mix(vec3(.04,.011,.002), vec3(0.), uCold) * exp(-h * 6.);
  return c + moonColour() * .14 * pow(clamp(dot(d, MOON), 0., 1.), 12.);
}
vec3 fogged(vec3 c, vec3 p) { vec3 d = p - uEye; float far = length(d), k = 1. - exp(-pow(far * mix(.0045, .0062, uCold), 1.6)); return mix(c, sky(normalize(vec3(d.x, max(d.y, 0.) * .5, d.z))) * .92, k); }
/** Warm light from the pack: it spills out along both sides and under the floor. */
vec3 hearth(vec3 p, vec3 n) {
  float e = 0.; p = (uHome * vec4(p, 1.)).xyz; n = normalize(mat3(uHome) * n);
  for (int k = 0; k < 4; k++) { vec3 l = vec3(-.72 + .48 * float(k), .2, 0.); l.z = clamp(p.z, -.66, .66); l -= p; float d = dot(l, l); e += max(dot(n, l) / sqrt(d + .0004) + .12, 0.) / (d + .11); }
  return mix(vec3(.035, .42, 1.), AMBER, smoothstep(.08,.91,uPack)) * e * .18 * uHeat;
}
/** Headlamps in front, tail lamps behind. */
vec3 lamps(vec3 p, vec3 n) {
  vec3 e = vec3(0.);
  p = (uHome * vec4(p, 1.)).xyz;
  n = normalize(mat3(uHome) * n);
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? -.68 : .68;
    vec3 l = vec3(2.16, .645, s) - p;
    float along = max(.03, -l.x);
    vec2 spread = vec2(l.z / (.18 + along * .39), (l.y - along * .13) / (.08 + along * .17));
    float cone = (1. - smoothstep(.42, 1.8, length(spread))) * smoothstep(0.,.48, -l.x);
    float d2 = dot(l,l);
    float bounce = max(dot(n,l) * inversesqrt(d2 + .04) + .09, 0.);
    e += vec3(.97,.97,1.) * cone * bounce * 30. / (d2 + 13.);
  }
  vec3 t = vec3(-2.34, .86, clamp(p.z, -.76, .76)) - p;
  float d = dot(t,t);
  e += vec3(1., .021, .006) * max(dot(n,t) * inversesqrt(d + .05) + .1, 0.) * .37 / (d+.42);
  return e * uBeam;
}
float moonShade(vec3 p) {
  vec4 q = uShadeView * vec4(p, 1.); vec3 s = q.xyz * .5 + .5; if (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1.) return 1.;
  float lit = 0.; for (int k = 0; k < 9; k++) { vec2 o = vec2(float(k % 3) - 1., float(k / 3) - 1.) * .011 + (vec2(hash1(p.xz * 91.), hash1(p.zx * 77.)) - .5) * .012; lit += step(s.z - .004, texture2D(uShade, s.xy + o).r); }
  return mix(.45, 1., lit / 9.);
}
/** A rough or metal surface in this light. */
vec3 lit(vec3 p, vec3 n, vec3 v, vec3 tint, float rough, float metal, float moon) {
  vec3 up = sky(vec3(0., 1., 0.)) * 1.5 + sky(vec3(n.x, .25, n.z)) * mix(.8, .6, uCold), below = mix(vec3(.03, .024, .02), vec3(.06, .095, .16), uSnow);
  vec3 all = mix(below, up, n.y * .5 + .5) + moonColour() * max(dot(n, MOON), 0.) * moon + hearth(p, n) + lamps(p, n);
  vec3 h = normalize(MOON + v); float gloss = 2. / (rough * rough * rough * rough + .002) - 2., s = pow(clamp(dot(n, h), 0., 1.), gloss) * (gloss + 8.) * .04;
  float f = pow(1. - clamp(dot(n, v), 0., 1.), 5.); vec3 f0 = mix(vec3(.04), tint, metal), spec = f0 + (1. - f0) * f * (1. - rough * .7);
  vec3 r = reflect(-v, n), mirror = sky(vec3(r.x, abs(r.y) + rough * .3, r.z)) * mix(1., .35, step(r.y, 0.)) + hearth(p, r) * .5;
  mirror += vec3(.77,.82,.91) * smoothstep(.012,.16,r.y) * (1. - smoothstep(.18,.54,r.y)) * (.13 + .55 * metal);
  return tint * (1. - metal) * all + spec * (mirror * (1. - rough * .55) + moonColour() * s * moon) + tint * metal * all * .35;
}
`
export const lightUniforms = () => ({ ...shared })

/* ---------- Solid things ---------- */
export type Finish = { rough?: number; metal?: number; glow?: number }
const SOLID_VERTEX = /* glsl */`attribute vec3 aTint; attribute vec3 aFinish; varying vec3 vPos, vNormal2, vTint, vFinish, vLocal2;
void main() { vLocal2 = position; vec4 p = modelMatrix * vec4(position, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); vTint = aTint; vFinish = aFinish; gl_Position = projectionMatrix * viewMatrix * p; }`
export const solidMaterial = (extra = '', uniforms: Record<string, T.IUniform> = {}) => new T.ShaderMaterial({
  uniforms: { ...lightUniforms(), ...uniforms }, vertexShader: SOLID_VERTEX,
  fragmentShader: `${NOISE}${LIGHT}${extra.includes('uniform') ? extra.split('---')[0] : ''} varying vec3 vPos, vNormal2, vTint, vFinish, vLocal2;
void main() { vec3 n = normalize(vNormal2), v = normalize(uEye - vPos); if (!gl_FrontFacing) n = -n; vec3 tint = vTint; float glow = vFinish.z;
${extra.includes('uniform') ? extra.split('---')[1] : extra}
  vec3 c = lit(vPos, n, v, tint, vFinish.x, vFinish.y, 1.) + tint * glow; gl_FragColor = vec4(fogged(c, vPos), 1.); }`, side: T.DoubleSide,
})
/** Collects shapes with their colours and turns them into one mesh. */
export class Pile {
  private parts: T.BufferGeometry[] = []
  add(shape: T.BufferGeometry, colour: T.ColorRepresentation, finish: Finish = {}, place?: T.Matrix4 | [number, number, number], turn?: [number, number, number]) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone(); for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    if (place instanceof T.Matrix4) g.applyMatrix4(place); else if (place) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...(turn ?? [0, 0, 0]))).setPosition(...place))
    const c = new T.Color(colour), n = g.getAttribute('position').count, tint = new Float32Array(n * 3), fin = new Float32Array(n * 3)
    for (let k = 0; k < n; k++) { tint.set([c.r, c.g, c.b], k * 3); fin.set([finish.rough ?? 0.6, finish.metal ?? 0, finish.glow ?? 0], k * 3) }
    g.setAttribute('aTint', new T.BufferAttribute(tint, 3)); g.setAttribute('aFinish', new T.BufferAttribute(fin, 3)); this.parts.push(g); shape.dispose(); return this
  }
  both(make: () => T.BufferGeometry, colour: T.ColorRepresentation, finish: Finish, [x, y, z]: [number, number, number], [a, b, c]: [number, number, number] = [0, 0, 0]) { return this.add(make(), colour, finish, [x, y, z], [a, b, c]).add(make(), colour, finish, [x, y, -z], [-a, -b, c]) }
  geometry() { const g = mergeGeometries(this.parts); this.parts.forEach(p => p.dispose()); this.parts = []; return g }
}
/** A box with soft corners; `round` 0.2 is nearly a box, 1 is an ellipsoid. */
export function softBox(x: number, y: number, z: number, round = 0.35, detail = 20) {
  const g = new T.SphereGeometry(1, detail * 2, detail), p = g.getAttribute('position') as T.BufferAttribute, bend = (v: number) => Math.sign(v) * Math.abs(v) ** round
  for (let k = 0; k < p.count; k++) { const a = p.getX(k), b = p.getY(k), c = p.getZ(k), m = 2 / round, l = (Math.abs(a) ** m + Math.abs(b) ** m + Math.abs(c) ** m) ** (-1 / m); void bend; p.setXYZ(k, a * l * x * 0.5, b * l * y * 0.5, c * l * z * 0.5) }
  g.computeVertexNormals(); return g
}
export const tube = (points: Array<[number, number, number]>, radius: number, steps = 40, sides = 8) => new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, 'centripetal'), steps, radius, sides)
/** Repeatable random numbers. */
export const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
