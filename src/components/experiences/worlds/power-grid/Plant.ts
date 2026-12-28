/**
 * Unit 5 of the left bank of the Three Gorges, cut open. The model and the light on it come from Blender; this turns it.
 * Metres; z is up, as in the model. The stator is cut along y = 0 and we look from the side that is gone.
 */
import * as T from 'three'
import { BRIGHT, ease, FINISH, HASH, picture, type Place, screen, type Size, unpack } from './load'
import { hertzOf, phases, spin, TAU, UNIT } from './model'

const BASE = '/assets/power-grid/v1/'
type Part = { n: number; i: number; mid: number[]; step: number; pos: number; nor: number; idx: number; light: number; rows: number; count?: number; half?: 'all' | 'back' | 'both' | 'gate'; turns?: boolean; at?: number[] }
type Head = { mats: string[]; parts: Record<string, Part> }
/** Colour, roughness, metal. The same as in plant.py. */
const LOOKS: Record<string, readonly [number, number, number, number, number]> = {
  silicon: [.035, .037, .042, .42, .6], wedge: [.34, .22, .09, .5, 0], copper: [.86, .37, .17, .3, 1], cap: [.23, .035, .02, .35, 0], yellow: [.80, .40, .02, .38, 0], frame: [.10, .17, .20, .45, 0],
  steel: [.30, .31, .33, .35, .9], dark: [.05, .052, .058, .45, .7], mark: [.6, .6, .6, .4, 0], concrete: [.40, .385, .36, .85, 0], cut: [.52, .47, .40, .9, 0], floor: [.20, .245, .235, .3, 0], wall: [.50, .47, .42, .8, 0],
  roof: [.10, .11, .125, .8, 0], grate: [.09, .095, .10, .6, .5], cover: [.50, .13, .03, .45, 0], cabinet: [.42, .45, .46, .5, 0], pipe: [.12, .22, .28, .4, 0], cloth: [.050, .078, .135, .95, 0], skin: [.55, .32, .20, .6, 0],
  helmet: [.75, .10, .02, .3, 0], boot: [.03, .025, .02, .7, 0], glass: [0, 0, 0, .1, 0], lamp: [0, 0, 0, .5, 0],
}
const WZ = -15.2, WIDE = 2048

const vertex = `
uniform highp sampler2D uLight; uniform int uCount, uRows, uKind; uniform bool uTurns; uniform float uTurn, uPitch, uOpen, uAt[8]; uniform vec4 uBox, uSpot; uniform vec3 uGrow; uniform bool uWhole;
attribute vec4 aNor; varying vec3 vAt, vLocal, vUp, vLight; flat varying int vMat; flat varying int vPiece;
vec3 row(int r) { int i = r * uCount + gl_VertexID; vec3 c = texelFetch(uLight, ivec2(i % ${WIDE}, i / ${WIDE}), 0).rgb; return c * c * 4.; }
vec3 spun(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
void main() {
  vec3 p = uBox.xyz + position * uBox.w, n = aNor.xyz / 127.; int k = gl_InstanceID; float flip = 1.; vMat = int(aNor.w + .5);
  if (uKind == 3) { flip = (k & 1) == 0 ? 1. : -1.; k >>= 1; }
  vPiece = k; float a = uPitch * float(k), seen = a + uTurn;
  if (uKind == 4) { p = spun(p, uOpen); n = spun(n, uOpen); p.x += 5.75; a += uPitch * .5; }
  p.z *= flip; n.z *= flip; vLocal = p; p.xy = vec2(uGrow.y + (p.x - uGrow.y) * uGrow.x, p.y * uGrow.x) * uGrow.z; p = spun(p, a + uTurn) * uSpot.w + uSpot.xyz; n = spun(n, a + uTurn); vAt = p; vUp = n;
  if (uRows > 1) {
    seen = mod(seen, ${TAU}); if (uWhole && !uTurns && seen > ${Math.PI}) seen = ${TAU} - seen; int lo = 0; for (int i = 0; i < uRows; i++) if (seen >= uAt[i] - 1e-4) lo = i;
    int hi = lo + 1 < uRows ? lo + 1 : uTurns ? 0 : lo; float from = uAt[lo], to = hi > lo ? uAt[hi] : ${TAU}; vLight = mix(row(lo), row(hi), hi == lo ? 0. : clamp((seen - from) / max(to - from, 1e-3), 0., 1.));
  } else vLight = row(0);
  if (flip < 0.) vLight *= .4;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`

const paint = `
uniform vec3 uCol[MATS], uEye; uniform vec2 uFeel[MATS]; uniform sampler2D uHall; uniform float uTime, uPhase, uBeat, uPower, uPart; varying vec3 vAt, vLocal, vUp, vLight; flat varying int vMat; flat varying int vPiece; ${BRIGHT}${FINISH}${HASH}
// The two big lamps stand in front of the machine, where the panorama has nothing.
float lobe(vec3 d, vec3 to, float size, float rough) { float w = .012 + .42 * rough * rough; return size / (size + w) * exp(-(1. - dot(d, to)) / (size + w)); }
vec3 hall(vec3 d, float rough) { vec3 c = bright(textureLod(uHall, vec2(.5 + atan(d.x, d.y) / ${TAU}, .5 + asin(clamp(d.z, -1., 1.)) / ${Math.PI}), 1.2 + rough * 7.).rgb); return c + vec3(1., .80, .58) * 19. * lobe(d, normalize(vec3(-24., -34., 30.)), .035, rough) + vec3(.55, .70, 1.) * 8. * lobe(d, normalize(vec3(30., -30., 14.)), .035, rough); }
float line(float x, float wide) { float f = fwidth(x), d = abs(fract(x - .5) - .5); return smoothstep(wide + f, wide, d) * clamp(.35 / max(f, 1e-4), 0., 1.); }
void main() {
  vec3 away = vAt - uEye; float d = length(away); vec3 v = away / d, n = normalize(vUp); if (dot(n, v) > 0.) n = -n;
  vec3 base = uCol[vMat], light = vLight, glow = vec3(0.); float rough = uFeel[vMat].x, metal = uFeel[vMat].y, shine = 1.;
  if (vMat == M_silicon) { float gap = line(vLocal.z / .048, .09); base *= 1. - .75 * gap; light *= 1. - .6 * gap; }
  else if (vMat == M_copper) { base *= .92 + .16 * noise(vLocal.xy * 40.); 
    if (uPart > .5 && uPart < 1.5 && uPhase > 0.) { float slot = float(vPiece) * 9. + floor(atan(vLocal.y, vLocal.x) / ${(TAU / 540).toFixed(8)}), e = fract(slot * 40. / 540.) * 6.; int g = int(e) % 3; vec3 mine = g == 0 ? vec3(.80, .50, .08) : g == 1 ? vec3(.55, .10, .06) : vec3(.16, .36, .16); float now = sin(uBeat - (g == 0 ? 0. : g == 1 ? ${(2 * TAU / 3).toFixed(5)} : ${(TAU / 3).toFixed(5)})); base = mix(base, mine, uPhase * .72); metal = mix(metal, .5, uPhase); light *= 1. + uPhase * .7 * abs(now); } }
  else if (vMat == M_cap && uPart > 1.5 && uPart < 2.5) { if (uPhase > 0.) { float slot = float(vPiece) * 9. + floor(atan(vLocal.y, vLocal.x) / ${(TAU / 540).toFixed(8)} - 3.5 + .001), e = fract(slot * 40. / 540. + 2.) * 6.; int g = int(e) % 3; vec3 mine = g == 0 ? vec3(.42, .26, .06) : g == 1 ? vec3(.31, .045, .03) : vec3(.07, .16, .085); base = mix(base, mine, uPhase * .9); } }
  else if (vMat == M_mark) base = (vPiece & 1) == 0 ? vec3(.62, .045, .03) : vec3(.045, .13, .42);
  else if (vMat == M_yellow) { base *= .88 + .2 * cloud(vLocal.xz * 1.3 + vLocal.y); rough += .12 * noise(vLocal.xz * 9.); }
  else if (vMat == M_floor) { float tile = max(line(vAt.x / 2.4, .004), line(vAt.y / 2.4, .004)); base *= (1. - .4 * tile) * (.92 + .16 * cloud(vAt.xy * .7)); rough = .16 + .12 * cloud(vAt.xy * 2.); shine = 1.6; float ring = abs(length(vAt.xy) - 13.3); base = mix(base, vec3(.75, .42, .03), smoothstep(.09, .07, ring) * .9); }
  else if (vMat == M_cut) { vec2 q = vAt.xz; float near = clamp(16. / d, 0., 1.), stone = noise(q * 11.) * .5 + noise(q * 27.) * .5; base *= .80 + .26 * cloud(q * vec2(.22, .5)) + .13 * near * near * (smoothstep(.45, .75, stone) - .5); base *= 1. - .25 * line(vAt.z / 3., .006); light *= 1. - smoothstep(20., 43., abs(vAt.x)) * .85; light *= 1. - smoothstep(-15., -25., vAt.z) * .8; }
  else if (vMat == M_concrete || vMat == M_wall) { vec2 q = vec2(abs(n.y) > .7 ? vAt.x : atan(vAt.y, vAt.x) * 12., vAt.z); base *= .84 + .3 * cloud(q * vec2(1.1, .35)); base *= 1. - .22 * max(line(q.x / 2.7, .006), line(q.y / 2.1, .006)); }
  else if (vMat == M_cloth) { vec2 q = vec2(vLocal.x + vLocal.y, vLocal.z); base *= .62 + .75 * cloud(q * vec2(7., 4.)); shine = .3; }
  else if (vMat == M_skin) shine = .5;
  else if (vMat == M_grate) { base *= .7 + .6 * line(vAt.x * 14., .2); }
  else if (vMat == M_glass) { float h = clamp((vAt.z - 17.5) / 11., 0., 1.); glow = mix(vec3(1.55, .62, .28), vec3(.26, .34, .66), smoothstep(0., .85, h)) * (1.1 + .25 * noise(vAt.xz * .5)); }
  else if (vMat == M_lamp) glow = vec3(7., 4.6, 2.6);
  float seen = clamp(dot(light, vec3(.34)) * 1.5, 0., 1.), facing = clamp(1. + dot(n, v), 0., 1.); vec3 f0 = mix(vec3(.04), base, metal), f = f0 + (max(vec3(1. - rough), f0) - f0) * pow(facing, 5.);
  vec3 r = reflect(v, n), around = hall(normalize(r), rough) * smoothstep(0., .22, seen);
  vec3 c = base * (1. - metal * .82) * light + f * around * shine * (metal > .5 ? 1.5 : 1.) + glow;
  c = mix(c, vec3(.17, .135, .125), (1. - exp(-max(d - 14., 0.) * .0032)) * step(vAt.y, 60.));
  gl_FragColor = vec4(finish(c * 1.12, gl_FragCoord.xy), 1.);
}`

// The water, cut along the same plane as the machine: what fills the pipe, and streaks that show where it goes.
const waterVertex = 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }'
const waterPaint = `varying vec3 vAt; uniform float uTime, uFlow, uShow; ${FINISH}${HASH}
float inside(vec2 p) { float r = abs(p.x), z = p.y - ${WZ.toFixed(1)}, big = p.x > 0. ? 6.1 : 4.27, pipe = big - length(vec2(r - 6.75 - big, z - .5)), slot = min(min(7.4 - r, r - 1.), 1.45 - abs(z - .5)), wide = z > -3.2 ? 4.6 : 4.75 + (-3.2 - z) * .16, tube = min(wide - r, min(-1.2 - z, z + 9.4)); return max(max(pipe, slot), tube); }
void main() { float e = inside(vAt.xz); if (e < 0. || uShow < .01) discard; vec2 q = vAt.xz; float t = uTime * uFlow; float swirl = cloud(q * .8 + vec2(cos(t * .5), t * .9)) + .5 * noise(q * 3. + t * 1.7); vec3 c = mix(vec3(.02, .13, .17), vec3(.10, .36, .40), swirl); c += vec3(.35, .55, .55) * smoothstep(.12, 0., e) * .7; gl_FragColor = vec4(finish(c, gl_FragCoord.xy), uShow * mix(.50, .86, smoothstep(.12, 0., e)) * smoothstep(-24.8, -21., vAt.z)); }`
const streakVertex = `attribute vec4 iSeed; uniform float uGone, uShow; uniform vec2 uPixels; varying float vSide, vFade;
vec3 way(float s) {
  float leave = .5 + iSeed.x * 5.6, a, r, z, q = iSeed.y * ${TAU}, rho = sqrt(iSeed.z) * .92; float h = (fract(iSeed.w * 7.) - .5) * 2.4;
  float one = clamp(s / leave, 0., 1.); a = min(s, leave); float R = 6.1 * (1. - .30 * a / ${Math.PI}), k = one * one * one; r = mix(6.75 + R + rho * R * cos(q), 6.95, k); z = mix(rho * R * sin(q), h, k);
  float two = max(0., s - leave) / .45; a += min(two, 1.) * .34; r = mix(r, 4.75, clamp(two, 0., 1.));
  float three = clamp(two - 1., 0., 1.), v = fract(iSeed.w * 13.); a += three * .5; r = mix(r, 1.0 + 3.3 * v, three * three * (3. - 2. * three)); z = mix(z, -4.1 - 0.4 * v, three * three);
  float four = max(0., two - 2.); z -= four * 4.6; r *= 1. + four * .03; a += four * .10; return vec3(r * cos(a), r * sin(a), z + ${(WZ + 0.5).toFixed(1)});
}
void main() {
  float leave = .5 + iSeed.x * 5.6, whole = leave + .45 * 3.6, s = mod(uGone * (.9 + .2 * iSeed.w) + iSeed.w * 40., whole), tail = .11 + .05 * iSeed.y; vec3 a = way(max(s - tail * position.x, 0.)), b = way(max(s - tail * position.x - .02, 0.) + .0);
  vec4 p = projectionMatrix * viewMatrix * vec4(a, 1.), o = projectionMatrix * viewMatrix * vec4(b, 1.); vec2 along = (p.xy / p.w - o.xy / o.w) * uPixels; along = length(along) < 1e-4 ? vec2(1., 0.) : normalize(along); float wide = max(.045 * projectionMatrix[1][1] * uPixels.y * .5 / p.w, .8);
  p.xy += vec2(-along.y, along.x) * position.y * wide / (uPixels * .5) * p.w; gl_Position = p; vSide = position.y; vFade = uShow * sin(3.14159 * position.x) * smoothstep(0., .25, s) * smoothstep(whole, whole - .3, s) * (length(a.xy) < 4.9 ? 1. : smoothstep(-.6, .2, a.y)) * (.35 + .65 * iSeed.z);
}`
const streakPaint = `varying float vSide, vFade; void main() { gl_FragColor = vec4(.80, .93, .95, vFade * .62 * (1. - vSide * vSide)); }`

export type View = 'whole' | 'gap' | 'water'
type Orbit = { az: number; el: number; far: number; to: [number, number, number]; fov: number; low: number; high: number; side: number }
const VIEWS: Record<View, { wide: Orbit; tall: Orbit }> = {
  whole: { wide: { az: -.34, el: .47, far: 33, to: [-2.6, 1.6, 1.3], fov: 42, low: -.12, high: 1.25, side: 1.1 }, tall: { az: -.26, el: .56, far: 47, to: [0, 4, 7.2], fov: 46, low: -.12, high: 1.25, side: 1.1 } },
  gap: { wide: { az: .30, el: .40, far: 6.6, to: [9.0, .9, 1.15], fov: 42, low: .05, high: 1.1, side: .5 }, tall: { az: .26, el: .44, far: 9.4, to: [9.7, 1.1, 2.1], fov: 44, low: .05, high: 1.1, side: .5 } },
  water: { wide: { az: -.22, el: .16, far: 38, to: [-1.2, 0, -12.4], fov: 42, low: -.05, high: .7, side: .8 }, tall: { az: -.2, el: .20, far: 62, to: [1, 0, -8.6], fov: 46, low: -.05, high: .7, side: .8 } },
}
/** How many times slower than life the picture runs. */
export const SLOWER: Record<View, number> = { whole: 15, gap: 15, water: 5 }
export const PLACES = { man: [6.1, 10.7, 5.1], guard: [-10.9, 2.6, 3.95], pole: [0, -9.2, 1.7], bar: [9.47, 0, 1.0], gapAt: [9.385, 0, 1.42], shaft: [0, -1.95, -6], wheel: [0, -4.7, -14.6], pipe: [12.8, 0, -14.7], out: [0, 0, -22] } as const satisfies Record<string, readonly [number, number, number]>
export type PlaceName = keyof typeof PLACES

type Piece = { part: Part; name: string; index: T.BufferAttribute; pos: T.BufferAttribute; nor: T.BufferAttribute; light: T.Texture; defines: Record<string, string | number>; colours: T.Vector3[]; feel: T.Vector2[] }
export type Shared = Record<string, { value: unknown }>
/** One part, drawn `count` times round an axis. `spot` is where the axis stands and how big it is; `grow` widens the piece about a radius. */
export function draw(p: Piece, shared: Shared, o: { count?: number; draws?: number; kind?: number; whole?: boolean; spot?: T.Vector4; grow?: T.Vector3 } = {}) {
  const g = new T.InstancedBufferGeometry(), { part, name } = p, kind = o.kind ?? (!part.half || part.half === 'all' ? 1 : part.half === 'back' ? 2 : part.half === 'both' ? 3 : 4), count = o.count ?? part.count ?? 1
  g.setAttribute('position', p.pos); g.setAttribute('aNor', p.nor); g.setIndex(p.index); g.instanceCount = o.draws ?? (kind === 1 || kind === 3 ? count : count / 2)
  const m = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: paint, defines: p.defines, side: T.DoubleSide, toneMapped: false, uniforms: { ...shared, uLight: { value: p.light }, uCount: { value: part.n }, uRows: { value: part.rows }, uKind: { value: kind }, uTurns: { value: !!part.turns }, uWhole: { value: !!o.whole }, uTurn: { value: 0 }, uPitch: { value: TAU / count }, uOpen: { value: .45 }, uAt: { value: Array.from({ length: 8 }, (_, i) => part.at?.[i] ?? 0) }, uBox: { value: new T.Vector4(part.mid[0], part.mid[1], part.mid[2], part.step) }, uSpot: { value: o.spot ?? new T.Vector4(0, 0, 0, 1) }, uGrow: { value: o.grow ?? new T.Vector3(1, 0, 1) }, uCol: { value: p.colours }, uFeel: { value: p.feel }, uPart: { value: name === 'core' ? 1 : name === 'crown' ? 2 : 0 } } })
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; return mesh
}
type Drawn = { mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>; part: Part; name: string }
export class Plant implements Place {
  readonly camera = new T.PerspectiveCamera(44, 1, .4, 260)
  view: View = 'whole'; gate = 1; rpm = 0; trueSpeed = false; readonly now = { rpm: 0, hz: 0, volts: [0, 0, 0] as [number, number, number], still: 1 }
  readonly pieces = new Map<string, Piece>(); private scene = new T.Scene(); private asked = false; private loaded = false; private drawn: Drawn[] = []; private hall: T.Texture | null = null; private hallReady = false; private junk: { dispose(): void }[] = []
  private angle = 0; private beat = 0; private time = 0; private phase = 0; private water = 0; private yaw = 0; private lift = 0; private near = 1; private at: Orbit | null = null; private aim = { yaw: 0, lift: 0, near: 1 }; private lean = new T.Vector2(); private look = new T.Vector2(); private arrive = 1
  readonly shared = { uEye: { value: new T.Vector3() }, uTime: { value: 0 }, uHall: { value: null as T.Texture | null }, uPhase: { value: 0 }, uBeat: { value: 0 }, uPower: { value: 0 }, uFlow: { value: 0 }, uShow: { value: 0 }, uGone: { value: 0 }, uPixels: { value: new T.Vector2(1, 1) } }
  private blur: Blur | null = null; private size: Size = { width: 1, height: 1, dpr: 1, tall: false }
  /** Moves with one finger or the mouse: radians. */
  turn(x: number, y: number) { const v = this.preset(); this.aim.yaw = Math.max(-v.side - v.az, Math.min(v.side - v.az, this.aim.yaw + x)); this.aim.lift = Math.max(v.low - v.el, Math.min(v.high - v.el, this.aim.lift + y)) }
  closer(by: number) { this.aim.near = Math.max(.45, Math.min(1.5, this.aim.near * Math.exp(-by))) }
  point(x: number, y: number) { this.look.set(x, y) }
  show(view: View) { if (view === this.view) return; this.view = view; this.aim.yaw = this.aim.lift = 0; this.aim.near = 1; this.trueSpeed = false }
  /** Comes in from close to the wall, as at the end of the flight. */
  enter() { this.arrive = 0; this.at = null }
  private preset() { return VIEWS[this.view][this.size.tall ? 'tall' : 'wide'] }
  get slower() { return this.trueSpeed ? 1 : SLOWER[this.view] }

  private own<G extends { dispose(): void }>(g: G) { this.junk.push(g); return g }
  private async load() {
    this.hall = this.own(picture(`${BASE}hall.webp`, () => { this.hallReady = true })); this.hall.wrapS = T.RepeatWrapping; this.shared.uHall.value = this.hall
    const raw = await unpack(`${BASE}plant.bin`), size = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as Head, from = 4 + size
    const defines: Record<string, string | number> = { MATS: head.mats.length }; head.mats.forEach((m, i) => { defines[`M_${m}`] = i })
    const colours = head.mats.map(m => new T.Vector3(...LOOKS[m].slice(0, 3) as [number, number, number])), feel = head.mats.map(m => new T.Vector2(LOOKS[m][3], LOOKS[m][4]))
    for (const [name, part] of Object.entries(head.parts)) {
      const texels = part.n * part.rows, high = Math.ceil(texels / WIDE), data = new Uint8Array(WIDE * high * 4); data.set(new Uint8Array(raw, from + part.light, texels * 4)); const light = this.own(new T.DataTexture(data, WIDE, high)); light.needsUpdate = true
      const piece: Piece = { part, name, light, defines, colours, feel, pos: new T.BufferAttribute(new Int16Array(raw, from + part.pos, part.n * 4), 4), nor: new T.BufferAttribute(new Int8Array(raw, from + part.nor, part.n * 4), 4), index: new T.BufferAttribute(new Uint32Array(raw, from + part.idx, part.i), 1) }
      this.pieces.set(name, piece); if (name === 'stand' || name === 'lean' || name === 'point') continue
      const mesh = draw(piece, this.shared); this.own(mesh.geometry); this.own(mesh.material); mesh.renderOrder = name === 'far' ? 1 : 0; this.scene.add(mesh); this.drawn.push({ mesh, part, name })
    }
    // Rock below and beside the cut, so the block does not end in the air.
    const rock = new T.Mesh(this.own(new T.PlaneGeometry(260, 120).rotateX(Math.PI / 2).translate(0, .06, 3.1 - 60)), this.own(new T.ShaderMaterial({ vertexShader: waterVertex, fragmentShader: `varying vec3 vAt; ${FINISH}${HASH} void main() { vec2 q = vAt.xz; if (abs(q.x) < 43.9 && q.y > -24.6) discard; vec3 c = vec3(.050, .046, .045) * (.55 + .8 * cloud(q * vec2(.10, .22))) * (1. - .75 * smoothstep(-24., -50., vAt.z)); c *= 1. - .3 * smoothstep(.03, .0, abs(fract(q.y / 6. + .12 * noise(q * .06)) - .5) - .47); gl_FragColor = vec4(finish(c, gl_FragCoord.xy), 1.); }`, side: T.DoubleSide, toneMapped: false }))); rock.frustumCulled = false; rock.renderOrder = 2; this.scene.add(rock)
    const deep = new T.Mesh(this.own(new T.CircleGeometry(5.85, 48, 0, Math.PI).translate(0, 0, WZ - 9.8)), this.own(new T.ShaderMaterial({ vertexShader: waterVertex, fragmentShader: `varying vec3 vAt; ${FINISH} void main() { gl_FragColor = vec4(finish(mix(vec3(.012, .050, .062), vec3(.004, .014, .018), length(vAt.xy) / 5.9), gl_FragCoord.xy), 1.); }`, side: T.DoubleSide, toneMapped: false }))); this.scene.add(deep)
    const sheet = new T.Mesh(this.own(new T.PlaneGeometry(40, 20).rotateX(Math.PI / 2).translate(0, .03, WZ - 2)), this.own(new T.ShaderMaterial({ vertexShader: waterVertex, fragmentShader: waterPaint, uniforms: this.shared, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false }))); sheet.renderOrder = 3; sheet.frustumCulled = false; this.scene.add(sheet)
    const g = this.own(new T.InstancedBufferGeometry()), strip: number[] = [], order: number[] = [], cuts = 9, most = 900; for (let i = 0; i <= cuts; i++) { strip.push(i / cuts, -1, 0, i / cuts, 1, 0); if (i < cuts) order.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(strip), 3)); g.setIndex(order); let s = 9; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }; g.setAttribute('iSeed', new T.InstancedBufferAttribute(Float32Array.from({ length: most * 4 }, rnd), 4)); g.instanceCount = most
    const streaks = new T.Mesh(g, this.own(new T.ShaderMaterial({ vertexShader: streakVertex, fragmentShader: streakPaint, uniforms: this.shared, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false }))); streaks.frustumCulled = false; streaks.renderOrder = 4; this.scene.add(streaks)
    this.loaded = true
  }
  failed = false
  /** After a failed download it tries again, but not more than once in five seconds. */
  ready() { if (!this.asked) { this.asked = true; this.load().then(() => { this.failed = false }, () => { this.failed = true; setTimeout(() => { this.asked = false }, 5000) }) } return this.loaded && this.hallReady }
  dispose() { for (const j of this.junk) j.dispose(); this.blur?.dispose(); this.blur = null }

  /** Where something is on the page, in CSS pixels. */
  where(name: PlaceName) { const p = new T.Vector3(...PLACES[name]).project(this.camera); return { x: (p.x * .5 + .5) * this.size.width, y: (.5 - p.y * .5) * this.size.height, seen: p.z < 1 && Math.abs(p.x) < .98 && Math.abs(p.y) < .98 } }

  frame(gl: T.WebGLRenderer, size: Size, dt: number) {
    this.size = size; if (!this.ready()) return
    this.time += dt; this.rpm = dt > 0 ? spin(this.rpm, this.gate, dt) : this.rpm || UNIT.rpm * this.gate ** .5; const v = this.preset(), k = 1 - Math.exp(-3.4 * dt), u = this.shared, turned = this.rpm / 60 * TAU * dt / this.slower
    this.angle = (this.angle + turned) % TAU; this.beat = (this.beat + turned * UNIT.polePairs) % TAU; const share = this.rpm / UNIT.rpm; Object.assign(this.now, { rpm: this.rpm, hz: hertzOf(this.rpm), volts: phases(this.beat).map(x => x * share) })
    const glide = dt === 0 ? 1 : k, want = this.view === 'water' ? 1 : 0; this.water += (want - this.water) * glide; this.phase += ((this.view === 'gap' ? 1 : 0) - this.phase) * glide; this.yaw += (this.aim.yaw - this.yaw) * (dt === 0 ? 1 : 1 - Math.exp(-9 * dt)); this.lift += (this.aim.lift - this.lift) * (dt === 0 ? 1 : 1 - Math.exp(-9 * dt)); this.near += (this.aim.near - this.near) * (dt === 0 ? 1 : 1 - Math.exp(-9 * dt)); this.lean.lerp(this.look, k)
    if (!this.at || dt === 0) this.at = { ...v, to: [...v.to] }; else { const a = this.at; for (const key of ['az', 'el', 'far', 'fov'] as const) a[key] += (v[key] - a[key]) * k; for (const i of [0, 1, 2]) a.to[i] += (v.to[i] - a.to[i]) * k }
    this.arrive = dt === 0 ? 1 : Math.min(1, this.arrive + dt / 3.4); const o = this.at, in_ = 1 - ease(this.arrive), az = o.az + this.yaw + this.lean.x * .035 - in_ * .5, el = o.el + this.lift - this.lean.y * .025 + in_ * .35, far = o.far * this.near * (1 + in_ * .55), c = this.camera
    c.up.set(0, 0, 1); c.position.set(o.to[0] + far * Math.cos(el) * Math.sin(az), o.to[1] - far * Math.cos(el) * Math.cos(az), o.to[2] + far * Math.sin(el)); c.lookAt(o.to[0], o.to[1], o.to[2]); c.fov = o.fov; c.aspect = size.width / size.height; c.near = this.view === 'gap' ? .15 : .6; c.updateProjectionMatrix(); c.updateMatrixWorld()
    u.uEye.value.copy(c.position); u.uTime.value = this.time; u.uPhase.value = this.phase < .01 ? 0 : this.phase; u.uBeat.value = this.beat; u.uPower.value = share; u.uFlow.value = this.gate < .02 ? 0 : 1; u.uShow.value = this.water; u.uGone.value += dt * .62 * Math.min(1, this.gate) ** .5 * (this.gate < .02 ? 0 : 1); u.uPixels.value.set(size.width * size.dpr, size.height * size.dpr)
    const set = (angle: number) => { for (const { mesh, part, name } of this.drawn) { const m = mesh.material.uniforms; if (part.turns) m.uTurn.value = angle; if (name === 'vane') m.uOpen.value = .02 + .46 * Math.min(1, this.gate) } }
    if (this.trueSpeed && this.rpm > 3) (this.blur ??= new Blur()).draw(gl, size, this.scene, c, ago => set(this.angle - turned * ago)); else { if (this.blur) this.blur.steps = 0; set(this.angle); gl.render(this.scene, c) }
  }
}

/** At full speed a hundred magnets go by every second, more than a screen can show one by one. Like a camera, this adds up what went by. */
export class Blur {
  private one = new T.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: true }); private sum = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type: T.HalfFloatType }); private scene = new T.Scene(); private eye = new T.Camera(); private was = new T.Vector3(); steps = 0
  private material = new T.ShaderMaterial({ vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vAt; uniform sampler2D uPicture; uniform float uShare; void main() { gl_FragColor = vec4(texture2D(uPicture, vAt).rgb, uShare); }', uniforms: { uPicture: { value: null as T.Texture | null }, uShare: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
  private sheet = screen(this.material)
  constructor() { this.scene.add(this.sheet) }
  dispose() { this.one.dispose(); this.sum.dispose(); this.material.dispose(); this.sheet.geometry.dispose() }
  /** `set` turns everything to some moment within the last frame, 0 now, 1 a frame ago. */
  draw(gl: T.WebGLRenderer, size: Size, scene: T.Scene, camera: T.Camera, set: (ago: number) => void, most = 10) {
    const w = Math.round(size.width * size.dpr), h = Math.round(size.height * size.dpr), u = this.material.uniforms
    if (this.one.width !== w || this.one.height !== h) { this.one.setSize(w, h); this.sum.setSize(w, h); this.steps = 0 }
    if (this.was.distanceTo(camera.position) > .02) this.steps = Math.min(this.steps, 3); this.was.copy(camera.position)
    const clear = gl.autoClear, before = gl.getRenderTarget()
    { this.steps++; set((this.steps * .6180339887) % 1); gl.setRenderTarget(this.one); gl.autoClear = true; gl.render(scene, camera); u.uPicture.value = this.one.texture; u.uShare.value = 1 / Math.min(this.steps, most); gl.setRenderTarget(this.sum); gl.autoClear = false; gl.render(this.scene, this.eye) }
    gl.setRenderTarget(before); u.uPicture.value = this.sum.texture; u.uShare.value = 1; gl.autoClear = clear; gl.render(this.scene, this.eye)
  }
}
