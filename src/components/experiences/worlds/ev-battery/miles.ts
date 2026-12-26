/** The full summer range drawn as one road across the land, seen from the air. What the cold takes is snowed under, piece by piece. */
import * as T from 'three'
import { dice, LIGHT, lightUniforms, NOISE, Pile, shared, softBox, solidMaterial, tube } from './light'
import { THIEVES, type Trip } from './model'
import { hills, noise, spruce } from './night'

/** The way as seen on the screen: to the right, and away from the viewer. */
const WAY: Array<[number, number]> = [[-6.2, -10.6], [-1.6, -11.2], [4.2, -9.8], [8.6, -6.6], [7.6, -2.6], [2.4, -0.9], [-2.6, 0.6], [-3.8, 4.2], [0.6, 6.6], [6.6, 6], [11.4, 7.4], [11.8, 11.6], [7, 14], [1, 13.6], [-3.4, 15.6], [-2, 19.6], [3.6, 21]]
const LAKE = { x: -3.4, z: -5.4, r: 2.5 }
export const TINTS = { heat: '#ff8a62', battery: '#6fd0ff', air: '#b7bdff', tyres: '#9fb3c4' } as const
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }, land = (x: number, z: number) => (hills(x * 0.09 + 21, z * 0.09 + 13) - 0.4) * 5.4 + step(17, 60, z) * 9 * hills(x * 0.05 + 2, z * 0.05) + hills(x * 0.5, z * 0.5) * 0.35

export class Miles {
  readonly scene = new T.Scene()
  readonly places = THIEVES.map(() => new T.Vector3())
  readonly here = new T.Vector3()
  readonly end = new T.Vector3()
  private path: T.CatmullRomCurve3
  private heights: number[] = []
  private u = { uReach: { value: 1 }, uCuts: { value: new T.Vector4(1, 1, 1, 1) }, uShown: { value: 1 } }
  private flag: T.Group
  /** Where along the road things are, moving softly to where they should be. */
  private now = { reach: 1, cuts: [1, 1, 1, 1] }

  constructor(light: boolean) {
    const roll = dice(23), S = 420; this.path = new T.CatmullRomCurve3(WAY.map(([x, z]) => new T.Vector3(-x, 0, z)), false, 'centripetal'); this.path.arcLengthDivisions = 800
    const pts = this.path.getSpacedPoints(S), raw = pts.map(p => land(p.x, p.z)); this.heights = raw.map((_, k) => { let sum = 0, n = 0; for (let j = -16; j <= 16; j++) { sum += raw[Math.min(S, Math.max(0, k + j))]; n++ } return sum / n })
    /** Distance to the road, and how far along it. */
    const near = (x: number, z: number): [number, number] => { let best = 1e9, at = 0; for (let k = 0; k <= S; k += 3) { const d = (pts[k].x - x) ** 2 + (pts[k].z - z) ** 2; if (d < best) { best = d; at = k } } for (let k = Math.max(0, at - 3); k <= Math.min(S, at + 3); k++) { const d = (pts[k].x - x) ** 2 + (pts[k].z - z) ** 2; if (d < best) { best = d; at = k } } return [Math.sqrt(best), at / S] }
    const water = land(LAKE.x, LAKE.z) - 0.15, height = (x: number, z: number, [d, s]: [number, number]) => { const flat = step(2.6, 0.35, d), pool = step(1.25, 0.85, Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.15) / LAKE.r / (0.85 + 0.3 * noise(x * 0.6 + 4, z * 0.6))); const h = land(x, z), r = this.heights[Math.round(s * S)]; return (h + (r - h) * flat) * (1 - pool) + water * pool }
    const N = light ? 150 : 240, pos = new Float32Array((N + 1) ** 2 * 3), way = new Float32Array((N + 1) ** 2 * 2), index: number[] = [], bend = (t: number, a: number, b: number) => a * t + b * Math.sign(t) * Math.abs(t) ** 3.4
    for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) { const x = bend((a / N) * 2 - 1, 17, 70), z = bend((b / N) * 2 - 1, 19, b > N / 2 ? 50 : 10) + 4, w = near(x, z), k = a * (N + 1) + b; pos.set([x, height(x, z, w), z], k * 3); way.set(w, k * 2) }
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const k = a * (N + 1) + b; index.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aWay', new T.BufferAttribute(way, 2)); g.setIndex(index); g.computeVertexNormals()
    const tints = THIEVES.map(t => { const c = new T.Color(TINTS[t]); return `vec3(${[c.r, c.g, c.b].map(v => v.toFixed(3)).join(', ')})` }), piece = /* glsl */`uniform float uReach, uShown; uniform vec4 uCuts;
/** Colour of the road at s: warm where the car gets to, tinted by whoever took it beyond. */
vec4 owner(float s) { if (s < uReach) return vec4(AMBER, 1.); vec3 c = s < uCuts.x ? ${tints[0]} : s < uCuts.y ? ${tints[1]} : s < uCuts.z ? ${tints[2]} : ${tints[3]}; return vec4(c, 0.); }
/** Little gates between two pieces. */
float gate(float s) { float d = min(min(abs(s - uCuts.x), abs(s - uCuts.y)), min(abs(s - uCuts.z), abs(s - uReach))); return smoothstep(.0032, .0018, d); }`
    const SUN = `vec3 sunny(vec3 n, vec3 tint) { return tint * vec3(1.15, .78, .42) * max(dot(n, normalize(vec3(.62, .42, .5))), 0.) * 1.5 * (1. - smoothstep(0., .62, uCold)); }`, make = (vertexShader: string, fragmentShader: string, extra: Partial<T.ShaderMaterialParameters> = {}) => new T.ShaderMaterial({ uniforms: { ...lightUniforms(), ...this.u }, vertexShader, fragmentShader: `${NOISE}${LIGHT}${SUN}${piece}${fragmentShader}`, ...extra })
    this.scene.add(new T.Mesh(g, make('attribute vec2 aWay; varying vec2 vWay; varying vec3 vPos, vNormal2; void main() { vWay = aWay; vPos = position; vNormal2 = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', /* glsl */`varying vec2 vWay; varying vec3 vPos, vNormal2;
void main() { vec3 p = vPos, v = normalize(uEye - p); float d = vWay.x, e = .05, h = cloud(p.xz * 2.2) * .22; vec3 n = normalize(normalize(vNormal2) - vec3(cloud((p.xz + vec2(e, 0.)) * 2.2) * .22 - h, 0., cloud((p.xz + vec2(0., e)) * 2.2) * .22 - h) / e * .7);
  // Fields: patches of slightly different colour with hedges between them.
  vec2 q = p.xz * .42 + .6 * vec2(soft(p.xz * .25), soft(p.zx * .25 + 5.)), i = floor(q), f = fract(q); float a = 9., b = 9., id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); float r = length(o + .15 + .7 * vec2(hash1(i + o), hash1(i + o + 31.)) - f); if (r < a) { b = a; a = r; id = hash1(i + o + 7.); } else if (r < b) b = r; }
  float hedge = smoothstep(.07, .02, b - a), lake = smoothstep(1.02, .94, length((p.xz - vec2(${LAKE.x}, ${LAKE.z})) * vec2(1., 1.15)) / ${LAKE.r} / (.85 + .3 * soft(p.xz * .6 + vec2(4., 0.)))), rows = .5 + .5 * sin((id > .5 ? p.x + p.z * .4 : p.z - p.x * .3) * 26.);
  vec3 field = mix(mix(vec3(.05, .1, .022), vec3(.27, .19, .05), id), vec3(.08, .15, .03), step(.7, fract(id * 7.))) * (.8 + .3 * rows * step(.35, id)); field = mix(field, vec3(.012, .022, .01), hedge * .9);
  float cover = smoothstep(h * 3. + .1, h * 3. + .4, uSnow * 1.15); vec3 white = mix(vec3(.72, .79, .9), vec3(.3, .36, .45), hedge * .55) * (.93 + .07 * rows); vec3 tint = mix(field, white, cover); tint = mix(tint, mix(vec3(.01, .02, .035), vec3(.34, .45, .6) * (.7 + .5 * cloud(p.xz * 1.5)), uSnow), lake);
  vec3 c = lit(p, mix(n, vec3(0., 1., 0.), lake * .9), v, tint, mix(.85, .16, lake), 0., 1.) + sunny(n, tint); vec4 who = owner(vWay.y);
  // Light on the road spreads over the land beside it.
  float glow = exp(-d * d * 5.) + .32 * exp(-d * 1.55); c += tint * who.rgb * glow * mix(.34, 3.1, who.a) * mix(1., .55 + .45 * uCold, who.a); gl_FragColor = vec4(fogged(c, p), 1.); }`)))
    // The road itself, wider than life so that it can be seen.
    const rp: number[] = [], rs: number[] = [], ri: number[] = []; for (let k = 0; k <= S; k++) { const p = pts[k], t = this.path.getTangentAt(k / S), nx = -t.z, nz = t.x; for (const side of [-1, 1]) { rp.push(p.x + nx * 0.17 * side, this.heights[k] + 0.06, p.z + nz * 0.17 * side); rs.push(k / S, side) } if (k < S) { const j = k * 2; ri.push(j, j + 1, j + 2, j + 1, j + 3, j + 2) } }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); rg.setAttribute('aWay', new T.Float32BufferAttribute(rs, 2)); rg.setIndex(ri)
    const road = new T.Mesh(rg, make('attribute vec2 aWay; varying vec2 vWay; varying vec3 vPos; void main() { vWay = aWay; vPos = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', /* glsl */`varying vec2 vWay; varying vec3 vPos;
void main() { float s = vWay.x, x = abs(vWay.y); vec4 who = owner(s); float dash = smoothstep(.42, .5, abs(fract(s * 95.) - .5) * 2.), run = pow(.5 + .5 * sin(s * 150. - uTime * 3.2), 6.), core = smoothstep(1., .35, x);
  vec3 warm = AMBER * (1.3 + run * 1.5) * (.35 + core) + vec3(1., .75, .4) * core * core * .5, lost = who.rgb * (.12 + .85 * dash * smoothstep(.62, .4, x)); float travelled = 1. - smoothstep(uShown-.002,uShown+.002,s);
  warm = mix(vec3(.32,.18,.059) + vec3(.47,.291,.094)*core, warm, travelled);
  vec3 c = mix(lost, warm, who.a) + gate(s) * vec3(1.) * .9; gl_FragColor = vec4(fogged(c, vPos), 1.); }`, { side: T.DoubleSide })); road.renderOrder = 1; this.scene.add(road)
    // Woods in clumps, off the road, off the ice.
    const many = light ? 420 : 1100, trees = new T.InstancedMesh(spruce(light ? 4 : 6, 9), new T.ShaderMaterial({ uniforms: lightUniforms(), vertexShader: 'attribute float aRim; varying vec3 vPos; varying float vRim; varying vec2 vSeat; void main() { vRim = aRim; vSeat = position.xz; vec4 p = instanceMatrix * vec4(position, 1.); vPos = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `${NOISE}${LIGHT}${SUN} varying vec3 vPos; varying float vRim; varying vec2 vSeat; void main() { vec3 n = normalize(vec3(vSeat.x, .12, vSeat.y)); float heap = uSnow * smoothstep(.2, .5, soft(vPos.xz * 9. + vPos.y * 7.) + .3 * (1. - vRim)) * (1. - .8 * smoothstep(.8, .97, vRim)); vec3 tint = mix(mix(vec3(.022, .04, .034), vec3(.03, .045, .018), 1. - uCold), vec3(.66, .74, .86), heap); gl_FragColor = vec4(fogged(lit(vPos, n, normalize(uEye - vPos), tint * mix(.25, 1., smoothstep(.2, .8, vRim)), .9, 0., 1.) + sunny(n, tint), vPos), 1.); }`, side: T.DoubleSide }), many), o = new T.Object3D(); let put = 0
    for (let tries = 0; put < many && tries < many * 40; tries++) { const x = (roll() * 2 - 1) * 26, z = -13 + roll() * 46, w = near(x, z); if (w[0] < 0.75 || Math.hypot(x - LAKE.x, z - LAKE.z) < 3.3 || hills(x * 0.24 + 40, z * 0.24) < 0.47 + 0.1 * roll()) continue; const s = 0.55 + roll() * 0.75; o.position.set(x, height(x, z, w) - 0.03, z); o.scale.setScalar(s); o.rotation.y = roll() * 6; o.updateMatrix(); trees.setMatrixAt(put++, o.matrix) }
    trees.count = put; trees.frustumCulled = false; this.scene.add(trees)
    // Villages, lamps on.
    const homes = new Pile(); for (const [at, n] of [[0.02, 9], [0.21, 6], [0.4, 8], [0.56, 5], [0.7, 7], [0.86, 6]]) { const p = this.path.getPointAt(at), t = this.path.getTangentAt(at); for (let k = 0, tries = 0; k < n && tries < 90; tries++) { const side = roll() < 0.5 ? -1 : 1, along = (roll() - 0.5) * 3.2, off = (0.62 + roll() * 1.3) * side, x = p.x + t.x * along - t.z * off, z = p.z + t.z * along + t.x * off, w = near(x, z); if (w[0] < 0.55 || Math.hypot(x - LAKE.x, z - LAKE.z) < 2.9) continue
      const y = height(x, z, w), a = Math.atan2(t.x, t.z) + (roll() - 0.5) * 0.7, m = (dx: number, dy: number, dz: number) => new T.Matrix4().makeRotationY(a).setPosition(x, y, z).multiply(new T.Matrix4().makeTranslation(dx, dy, dz)), l = 0.36 + roll() * 0.16; homes.add(new T.BoxGeometry(0.3, 0.24, l), roll() < 0.4 ? '#5a3226' : '#4a4540', { rough: 0.9 }, m(0, 0.1, 0)); const roof = new T.CylinderGeometry(0.24, 0.24, l + 0.06, 3, 1).rotateX(Math.PI / 2).rotateZ(0).scale(1, 0.62, 1); homes.add(roof, '#a9b8ca', { rough: 0.9 }, m(0, 0.29, 0)); for (const s of [-1, 1]) { homes.add(new T.BoxGeometry(0.306, 0.075, 0.06), '#ff9a3a', { glow: 5 }, m(0, 0.11, s * l * 0.24)); homes.add(new T.BoxGeometry(0.06, 0.075, l + 0.006), '#ff9a3a', { glow: 5 }, m(s * 0.07, 0.11, 0)) } k++ } }
    this.scene.add(new T.Mesh(homes.geometry(), solidMaterial('if (vNormal2.y > .3 && glow < .1) tint = mix(vec3(.12, .05, .035), vec3(.75, .82, .92), uSnow);')))
    // The flag where a summer day would have taken you.
    this.flag = new T.Group(); const f = new Pile(); f.add(tube([[0, 0, 0], [0, 2.5, 0]], 0.045, 4, 8), '#e8edf2', { rough: 0.4, metal: 0.4 }); f.add(softBox(0.96, 0.62, 0.03, 0.1, 8), '#ffb468', { rough: 0.6, glow: 1.1 }, [-0.5, 2.18, 0]); this.flag.add(new T.Mesh(f.geometry(), solidMaterial())); this.end.copy(this.at(1)); this.flag.position.copy(this.end); this.scene.add(this.flag)
  }
  at(s: number) { const k = Math.min(1, Math.max(0, s)), p = this.path.getPointAt(k), i = k * (this.heights.length - 1), j = Math.min(this.heights.length - 2, Math.floor(i)); p.y = this.heights[j] + (this.heights[j + 1] - this.heights[j]) * (i - j) + 0.06; return p }
  /** Lays the road out for this trip and drives the car to where it ends. */
  lay(t: Trip, car: T.Object3D, scale: number, ease: number, progress: number) {
    const n = this.now, reach = t.left / t.full; n.reach += (reach - n.reach) * ease; let s = reach; THIEVES.forEach((k, i) => { s += Math.max(0, t.lost[k]) / t.full; n.cuts[i] += (s - n.cuts[i]) * ease }); this.u.uReach.value = n.reach; this.u.uCuts.value.set(n.cuts[0], n.cuts[1], n.cuts[2], n.cuts[3])
    let from = n.reach; THIEVES.forEach((_, i) => { this.places[i].copy(this.at((from + n.cuts[i]) / 2)); from = n.cuts[i] })
    this.u.uShown.value = n.reach * progress
    const stop = Math.min(0.99, n.reach * progress), p = this.at(stop), a = this.at(Math.max(0, stop - 0.008)), b = this.at(Math.min(1, stop + 0.008)); this.here.copy(p); car.position.copy(p); car.scale.setScalar(scale); car.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), b.sub(a).setY(0).normalize()); car.updateMatrixWorld(true); shared.uHome.value.copy(car.matrixWorld).invert()
  }
  dispose() { this.scene.traverse(o => { if (o instanceof T.InstancedMesh) o.dispose(); if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }) }
}
