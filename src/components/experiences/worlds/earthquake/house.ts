/** The three buildings, cut open like a dolls' house, on a table that shakes. One unit is one metre; sideways movement is drawn larger. */
import * as T from 'three'
import { LIT, NOISE, world } from './shade'
import { STOREY, Table } from './towers'

/** Sideways movement is drawn this many times larger. */
export const LOUD = 14
/** A storey that leans this much is drawn fully red: one part in 150. */
const LIMIT = 1 / 150
const SPOTS = [{ x: -37, wide: 19, deep: 11, rooms: 4 }, { x: -9, wide: 16, deep: 12, rooms: 3 }, { x: 22, wide: 20, deep: 14, rooms: 4 }] as const
const DECK = 3.4
export const loud = { uBall: { value: 0 }, uPads: { value: 0 } }
const uniforms = { ...(world as unknown as Record<string, T.IUniform>), ...loud }

type Bits = { p: number[]; n: number[]; part: number[] }
const box = (b: Bits, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, part: number) => {
  const face = (c: number[][], m: number[]) => { for (const k of [0, 1, 2, 0, 2, 3]) { b.p.push(...c[k]); b.n.push(...m); b.part.push(part) } }
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]); face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]); face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]); face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]); face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]); face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0])
}
const build = (b: Bits) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(b.n), 3)); g.setAttribute('part', new T.BufferAttribute(new Float32Array(b.part), 1)); return g }
/** Parts: 0 slab, 1 back wall, 2 side walls, 3 columns, 4 furniture, 5 lamp, 6 cord. */
function storey(wide: number, deep: number, rooms: number) {
  const b: Bits = { p: [], n: [], part: [] }, w = wide / 2, d = deep / 2, H = STOREY, bay = wide / rooms
  box(b, -w - 0.35, w + 0.35, -0.34, 0, -d - 0.2, d + 0.35, 0); box(b, -w, w, 0, H - 0.34, -d - 0.1, -d + 0.05, 1); box(b, -w, -w + 0.22, 0, H - 0.34, -d, d - 0.6, 2); box(b, w - 0.22, w, 0, H - 0.34, -d, d - 0.6, 2)
  for (let i = 1; i < rooms; i++) box(b, -w + bay * i - 0.09, -w + bay * i + 0.09, 0, H - 0.34, -d, d - 1.4, 2)
  for (let i = 0; i <= rooms; i++) { const x = -w + bay * i; box(b, x - 0.24, x + 0.24, 0, H - 0.34, d - 0.4, d + 0.08, 3) }
  for (let i = 0; i < rooms; i++) { const x = -w + bay * (i + 0.5); box(b, x - bay * 0.3, x + bay * 0.3, 0, 0.72, -d + 0.4, -d + 2.2, 4); box(b, x - 0.7, x + 0.5, 0, 0.55, 0.6, 1.9, 4); box(b, x - 0.02, x + 0.02, H - 0.98, H - 0.34, 0.4, 0.44, 6); box(b, x - 0.27, x + 0.27, H - 1.2, H - 0.92, 0.15, 0.69, 5) }
  return build(b)
}

const ROOM = /* glsl */`
vec3 paper(float r) { return r < .2 ? vec3(.13, .36, .31) : r < .4 ? vec3(.12, .25, .42) : r < .58 ? vec3(.62, .45, .24) : r < .74 ? vec3(.5, .17, .1) : r < .9 ? vec3(.68, .58, .42) : vec3(.3, .22, .3); }
`
class Building {
  readonly group = new T.Group()
  private shift: T.InstancedBufferAttribute
  private top: { value: number } = { value: 0 }
  constructor(readonly index: number, private table: Table) {
    const s = SPOTS[index], floors = table.towers[index].floors, g = new T.InstancedBufferGeometry(), base = storey(s.wide, s.deep, s.rooms); for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]); g.instanceCount = floors
    const level = new Float32Array(floors); for (let i = 0; i < floors; i++) level[i] = i
    this.shift = new T.InstancedBufferAttribute(new Float32Array(floors * 3), 3); this.shift.setUsage(T.DynamicDrawUsage); g.setAttribute('level', new T.InstancedBufferAttribute(level, 1)); g.setAttribute('shift', this.shift)
    const own = { ...uniforms, uAt: { value: new T.Vector3(s.x, DECK, 0) }, uRoom: { value: new T.Vector4(s.wide, s.deep, s.rooms, index) }, uTop: this.top }
    const vertex = /* glsl */`attribute float part, level; attribute vec3 shift; uniform vec3 uAt; uniform float uPads; uniform vec4 uRoom; varying vec3 vL, vN, vW; varying float vPart, vLevel, vHeat;
void main() { vL = position; vN = normal; vPart = part; vLevel = level; vHeat = shift.z; float t = clamp(position.y / ${STOREY.toFixed(2)}, 0., 1.); vec3 p = position; p.y += level * ${STOREY.toFixed(2)} + .34; p.x += mix(shift.x, shift.y, t); if (part > 4.5) p.x += (shift.x - shift.y) * .5 * step(p.y, 1e4) * (part > 5.5 ? 0. : 1.); vW = p + uAt; vW.y += uRoom.w < .5 ? uPads * 1.7 : 0.;
#ifdef MIRROR
vec4 q = vec4(vW.x, -vW.y, vW.z, 1.); gl_Position = projectionMatrix * viewMatrix * q;
#else
gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
#endif
}`, fragment = /* glsl */`precision highp float; varying vec3 vL, vN, vW; varying float vPart, vLevel, vHeat; uniform vec4 uRoom; uniform float uBall; ${NOISE} ${LIT} ${ROOM}
void main() {
  float wide = uRoom.x, bay = wide / uRoom.z, bays = floor((vL.x + wide * .5) / bay), id = hash1(vec2(bays + uRoom.w * 17., vLevel + 3.)), id2 = hash1(vec2(bays + uRoom.w * 31., vLevel + 61.)), mid = (bays + .5) * bay - wide * .5; bool hall = uRoom.w > 1.5 && vLevel > 18.5 && vLevel < 21.5 && abs(vL.x) < bay * 1.02 && uBall > .5;
  if (hall && (vPart > 3.5 || (vPart > 1.5 && vPart < 2.5) || (vPart < .5 && vLevel > 19.5 && vL.z < uRoom.y * .5 - .5 && vL.z > -uRoom.y * .5) || (vPart > 2.5 && abs(vL.x) < 1.))) discard;
  float on = hall ? .8 : step(.2, id2) * (.75 + .5 * fract(id2 * 9.)); vec3 warm = mix(vec3(1., .66, .32), vec3(1., .85, .62), fract(id * 5.)), lamp0 = vec3(mid, ${(STOREY - 1.05).toFixed(2)}, .42), away = lamp0 - vL; float r = length(away), light = on * (.35 + .65 * clamp(dot(vN, away / r), 0., 1.)) * 5.2 / (1. + r * r * .55); vec3 a, c, extra = vec3(0.);
  float front = step(uRoom.y * .5 - .7, vL.z);
  if (vPart < .5) { a = vN.y > .5 ? vec3(.34, .2, .11) * (.8 + .25 * step(.5, fract(vL.z * 1.4))) : vec3(.78, .7, .56); if (vN.y < -.5) a = vec3(.6, .55, .48); }
  else if (vPart < 1.5) {
    a = paper(id); vec2 q = vec2(vL.x - mid, vL.y); float kind = fract(id * 23.); a *= .9 + .1 * step(.5, fract(q.x * 2.2)); 
    if (hall) a = vec3(.1, .14, .18);
    else if (kind < .34) { vec2 b = abs(q - vec2(0., 1.75)) - vec2(.95, .62); float in0 = step(max(b.x, b.y), 0.); vec2 u = q - vec2(0., 1.13); float hill = .25 + .55 * value2(vec2(q.x * 1.6 + id * 40., 2.)); a = mix(a, vec3(.8, .55, .2), step(max(b.x, b.y), .09)); a = mix(a, u.y < hill * .8 ? mix(vec3(.08, .34, .3), vec3(.05, .16, .34), u.y / hill) : vec3(.72, .6, .38), in0); }
    else if (kind < .67) { vec2 b = abs(q - vec2(0., 1.5)) - vec2(1.1, 1.2); vec2 cell = vec2(floor(q.x * 7.), floor((q.y - .3) / .6)); if (max(b.x, b.y) < 0.) a = abs(fract((q.y - .3) / .6) - .5) > .43 ? vec3(.25, .15, .09) : mix(vec3(.2, .12, .08), paper(hash1(cell + id * 9.)) * 1.2, step(fract((q.y - .3) / .6), .55 + .3 * hash1(cell + 4.))); }
    else { vec2 b = abs(q - vec2(0., 1.6)) - vec2(.8, .85); a = mix(a, vec3(.72, .62, .46), step(max(b.x, b.y), .1)); if (max(b.x, b.y) < 0.) { a = vec3(.03, .05, .1); extra = vec3(.05, .09, .17); if (min(abs(q.x), abs(q.y - 1.6)) < .04) { a = vec3(.72, .62, .46); extra = vec3(0.); } } }
  } else if (vPart < 2.5) a = front > .5 ? vec3(.8, .72, .58) : paper(id) * .95; else if (vPart < 3.5) a = vec3(.82, .74, .6); else if (vPart < 4.5) a = mix(paper(id2), vec3(.42, .26, .15), .5) * 1.2; else a = vec3(.4);
  bool outside = front > .5 && vPart < 3.5 || abs(vN.x) > .5 && abs(vL.x) > wide * .5 - .01 || vN.z < -.5; vec3 key = lamp() * (max(dot(vN, normalize(vec3(-.4, .55, .75))), 0.) * .42 + .06), fill = room();
  c = outside ? a * (key + fill * .7) : a * (warm * light + (fill * .22 + key * .1));
  if (vPart > 4.5 && vPart < 5.5) c = warm * (on > 0. ? 7. : .05); 
  // Columns and floor edges show how far the storey leans.
  float heat = clamp(vHeat, 0., 1.3); if (vPart > 2.5 && vPart < 3.5 || vPart < .5 && outside) { vec3 h = heat < .5 ? mix(a * .35, vec3(1.3, .72, .15), smoothstep(.12, .5, heat)) : mix(vec3(1.3, .72, .15), vec3(2.6, .22, .04), smoothstep(.5, 1., heat)); c = mix(c, h, smoothstep(.1, .4, heat) * .92); }
  c += extra;
  #ifdef MIRROR
  float deep = vW.y; gl_FragColor = vec4(c * .16 * exp(-deep * .035), .5);
  #else
  gl_FragColor = vec4(c, blur(vW));
  #endif
}`
    const mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: own, vertexShader: vertex, fragmentShader: fragment })), mirror = new T.Mesh(g, new T.ShaderMaterial({ uniforms: own, vertexShader: vertex, fragmentShader: fragment, defines: { MIRROR: 1 }, side: T.BackSide, depthTest: true })); mirror.renderOrder = -2; mesh.frustumCulled = mirror.frustumCulled = false; this.group.add(mesh, mirror, this.crown(own, s, floors))
  }
  /** Roofs: a garden, a water tank, a gilded crown. Rides on the top floor. */
  private crown(own: Record<string, T.IUniform>, s: (typeof SPOTS)[number], floors: number) {
    const b: Bits = { p: [], n: [], part: [] }, w = s.wide / 2, d = s.deep / 2, y = floors * STOREY
    box(b, -w - 0.35, w + 0.35, 0, 0.36, -d - 0.2, d + 0.35, 0); box(b, -w - 0.35, w + 0.35, 0.36, 1, d + 0.05, d + 0.35, 0); box(b, -w - 0.35, -w - 0.05, 0.36, 1, -d - 0.2, d + 0.05, 0); box(b, w + 0.05, w + 0.35, 0.36, 1, -d - 0.2, d + 0.05, 0)
    if (this.index === 0) for (let i = 0; i < 5; i++) { const x = -w + 2 + i * 3.7, h = 1.6 + (i % 3) * 0.7; box(b, x - 0.09, x + 0.09, 0.36, h * 0.7, -0.1, 0.1, 1); for (let k = 0; k < 3; k++) { const r = 1.05 - k * 0.3, e = h * 0.55 + k * 0.62; box(b, x - r, x + r, e, e + 0.6, -r, r, 2) } }
    if (this.index === 1) { box(b, -4, -0.6, 0.36, 3, -3, 1, 0); box(b, 2.2, 5.4, 1.6, 4.2, -2, 1.4, 3); for (const x of [2.5, 5.1]) box(b, x - 0.1, x + 0.1, 0.36, 1.6, 0.9, 1.1, 1) }
    if (this.index === 2) { box(b, -w * 0.72, w * 0.72, 0.36, 3.4, -d * 0.7, d * 0.7, 4); box(b, -w * 0.45, w * 0.45, 3.4, 6, -d * 0.45, d * 0.45, 4); box(b, -1.2, 1.2, 6, 8, -1.2, 1.2, 3); box(b, -0.16, 0.16, 8, 13.4, -0.16, 0.16, 3) }
    const m = new T.Mesh(build(b), new T.ShaderMaterial({ uniforms: own, vertexShader: /* glsl */`attribute float part; uniform vec3 uAt; uniform float uTop, uPads; uniform vec4 uRoom; varying vec3 vN, vW, vL; varying float vPart; void main() { vL = position; vN = normal; vPart = part; vW = position + uAt + vec3(uTop, ${y.toFixed(2)} + (uRoom.w < .5 ? uPads * 1.7 : 0.), 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */`precision highp float; varying vec3 vN, vW, vL; varying float vPart; ${NOISE} ${LIT}
void main() { vec3 a = vPart < .5 ? vec3(.74, .66, .52) : vPart < 1.5 ? vec3(.2, .12, .08) : vPart < 2.5 ? mix(vec3(.05, .2, .13), vec3(.12, .32, .16), hash1(floor(vL.xy * 3.))) : vPart < 3.5 ? vec3(1., .66, .24) : vec3(.2, .24, .28); vec3 c = a * (lamp() * (max(dot(vN, normalize(vec3(-.4, .55, .75))), 0.) * .5 + .05) + room() * .75); if (vPart > 3.5 && abs(vN.y) < .5) c += vec3(1.5, .9, .36) * step(.3, fract(vL.x * .8 + .15)) * step(.25, fract(vL.y * .6)); gl_FragColor = vec4(c, blur(vW)); }` })); m.frustumCulled = false; return m
  }
  update() {
    const t = this.table.towers[this.index], a = this.shift.array as Float32Array, soft = (v: number) => { const m = v * LOUD; return 9 * Math.tanh(m / 9) }, ground = this.table.x * LOUD
    for (let i = 0; i < t.floors; i++) { a[i * 3] = ground + soft(t.x[i]); a[i * 3 + 1] = ground + soft(t.x[i + 1]); a[i * 3 + 2] = Math.min(1.3, Math.abs(t.lean(i + 1)) / LIMIT) } this.shift.needsUpdate = true; this.top.value = ground + soft(t.x[t.floors])
  }
  floor(i: number) { const t = this.table.towers[this.index]; return 9 * Math.tanh((t.x[i] * LOUD) / 9) + this.table.x * LOUD }
}

/** A folding screen on gold leaf: blue and green hills over mist. */
function screen() {
  const p: number[] = [], n: number[] = [], u: number[] = [], P = 8, W = 46, H = 118
  for (let i = 0; i < P; i++) { const x0 = (i - P / 2) * W * 0.96 + 14, x1 = x0 + W * 0.96, z0 = -92 + (i % 2 ? 9 : 0), z1 = -92 + (i % 2 ? 0 : 9), l = Math.hypot(x1 - x0, z1 - z0), m = [-(z1 - z0) / l, 0, (x1 - x0) / l]; const c = [[x0, 0, z0, 0, 0], [x1, 0, z1, 1, 0], [x1, H, z1, 1, 1], [x0, H, z0, 0, 1]]; for (const k of [0, 1, 2, 0, 2, 3]) { p.push(c[k][0], c[k][1], c[k][2]); n.push(...m); u.push(i + c[k][3], c[k][4]) } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(u), 2))
  const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vU; varying vec3 vN, vW; void main() { vU = uv; vN = normal; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: /* glsl */`precision highp float; varying vec2 vU; varying vec3 vN, vW; ${NOISE} ${LIT}
float crest(float x, float k) { return cloud(vec2(x * (1.1 + k * .35) + k * 7.7, k * 3.1)); }
void main() {
  vec2 p = vec2(vU.x, vU.y * 2.5), f = vec2(fract(vU.x), vU.y); vec2 leaf = p * vec2(5., 5.); float seam = smoothstep(.03, .0, min(abs(fract(leaf.x) - .5), abs(fract(leaf.y) - .5)) ); vec3 c = vec3(.62, .4, .14) * (.72 + .3 * hash1(floor(leaf + .5)) + .16 * cloud(p * 3.)) + seam * .03;
  for (int i = 0; i < 5; i++) { float k = float(i), top = 1.42 - k * .25 + (crest(p.x, k) - .5) * (1.35 - k * .1) + (value2(vec2(p.x * 7., k)) - .5) * .09, d = top - p.y; if (d > 0.) { float t = d / (.62 + .1 * k) + (cloud(p * 2.2 + k) - .5) * .5; vec3 m = mix(vec3(.05, .17, .38), vec3(.1, .4, .34), smoothstep(.1, .62, t)); m = mix(m, vec3(.5, .33, .15), smoothstep(.7, 1.25, t)); m *= .74 + .36 * cloud(vec2(p.x * 9. + d * 2., p.y * 1.6)); m = mix(m, vec3(1.1, .72, .26), smoothstep(.022, .006, d) * .9); float mist = smoothstep(.75, 1.7, t + .3 * cloud(vec2(p.x * 1.4, p.y * 3. + k))); c = mix(m, c, mist * .92); } }
  float frame = max(step(f.x, .018), step(.982, f.x)); frame = max(frame, max(step(f.y, .012), step(.986, f.y))); c = mix(c, vec3(.1, .035, .02), frame); float side = .72 + .5 * vN.x * 2.;
  float up = smoothstep(-.1, .55, vU.y); gl_FragColor = vec4(c * side * mix(vec3(.62, .58, .55), vec3(.26, .27, .33), uDim) * (.45 + .6 * up), .55);
}`, side: T.DoubleSide })); m.frustumCulled = false; return m
}

/** Lacquer floor, the table on its rail, the pads and the ball. */
export class House {
  readonly scene = new T.Scene()
  readonly table = new Table()
  private buildings: Building[]
  private deck: T.Mesh
  private pads: T.Mesh[] = []
  private ball: T.Group
  constructor() {
    const plain = (color: string, glow = '0.') => new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec3 vN, vW, vL; void main() { vL = position; vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }', fragmentShader: `precision highp float; varying vec3 vN, vW, vL; ${NOISE} ${LIT} void main() { vec3 n = normalize(vN), look = normalize(uEye - vW), a = ${color}; float s = pow(clamp(dot(reflect(-normalize(vec3(-.4, .55, .75)), n), look), 0., 1.), 26.); gl_FragColor = vec4(a * (lamp() * (max(dot(n, normalize(vec3(-.4, .55, .75))), 0.) * .5 + .05) + room() * .8) + s * ${glow} * lamp(), blur(vW)); }` })
    const floor = new T.Mesh(new T.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms, transparent: true, vertexShader: 'varying vec3 vW; void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `precision highp float; varying vec3 vW; ${NOISE} ${LIT} void main() { float d = length(vW.xz - vec2(0., 5.)); vec3 c = vec3(.052, .024, .017) * (.8 + .4 * cloud(vec2(vW.x * .05, vW.z * .9))) * (.4 + 2.4 * exp(-d * d / 9000.)); gl_FragColor = vec4(c * .75, .62); }` })); floor.renderOrder = -1
    this.deck = new T.Mesh(new T.BoxGeometry(104, 2.4, 24).translate(0, DECK - 1.2, 0), plain('abs(vN.y) > .5 ? vec3(.2, .09, .05) * (.8 + .3 * cloud(vec2(vL.x * .1, vL.z * 1.5))) : (abs(vL.y - 3.) < .14 || abs(vL.y - 1.4) < .1 ? vec3(1., .66, .24) : vec3(.15, .055, .035))', '.12')); const rail = new T.Mesh(new T.BoxGeometry(150, 0.6, 3).translate(0, 0.35, 5), plain('vec3(.6, .42, .2)', '.4')), rail2 = rail.clone(); rail2.position.z = -11
    this.buildings = [0, 1, 2].map(i => new Building(i, this.table)); this.scene.add(screen(), rail, rail2, this.deck, floor); for (const b of this.buildings) this.scene.add(b.group)
    for (const x of [-7.4, 0, 7.4]) { const m = new T.Mesh(new T.CylinderGeometry(1.15, 1.15, 1.7, 28, 8).translate(0, 0.85, 0), plain('mix(vec3(.05, .05, .06), vec3(.75, .5, .2), step(.62, fract(vL.y * 4.1)))', '.2')); m.position.set(SPOTS[0].x + x, DECK, 3.2); m.visible = false; this.pads.push(m); this.scene.add(m) }
    this.ball = new T.Group(); const sphere = new T.Mesh(new T.SphereGeometry(2.75, 48, 32), plain('vec3(1., .6, .19) * (.86 + .14 * step(.12, fract(vL.y * 1.5)))', '1.6')); this.ball.add(sphere); for (const [x, z] of [[-1.6, 1.4], [1.6, 1.4], [-1.6, -1.4], [1.6, -1.4]]) this.ball.add(new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 6.2, 6).translate(x, 4.2, z), plain('vec3(.9, .8, .6)', '.4'))); this.ball.visible = false; this.scene.add(this.ball)
  }
  step(delta: number) {
    const { table } = this, tall = table.towers[2], low = table.towers[0]; table.step(delta); for (const b of this.buildings) b.update(); this.deck.position.x = table.x * LOUD
    loud.uBall.value = tall.hasBall ? 1 : 0; loud.uPads.value += ((low.hasPads ? 1 : 0) - loud.uPads.value) * Math.min(1, delta * 6)
    const floor = (this.buildings[2].floor(22) + this.buildings[2].floor(20)) / 2; this.ball.visible = tall.hasBall; this.ball.position.set(SPOTS[2].x + floor + 3.4 * Math.tanh((tall.ball * LOUD * 0.55) / 3.4), DECK + 20.35 * STOREY, 1.2)
    this.pads.forEach(m => { m.visible = loud.uPads.value > 0.02; m.scale.y = Math.max(0.01, loud.uPads.value); m.position.x = SPOTS[0].x + [-7.4, 0, 7.4][this.pads.indexOf(m)] + table.x * LOUD + (this.buildings[0].floor(0) - table.x * LOUD) * 0.5 })
  }
  dispose() { this.scene.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material | undefined)?.dispose() }) }
}
/** Where each building stands and how high it is, for the labels. */
export const PLACES = SPOTS.map((s, i) => ({ x: s.x, y: DECK + [4, 10, 24][i] * STOREY + [2.6, 4.4, 7][i] }))
