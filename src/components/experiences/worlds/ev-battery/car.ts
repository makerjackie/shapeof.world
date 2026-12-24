/** The glass car: a clear skin, and inside it the seats, the motors, the cables and the pack of 4,224 cells. */
import * as T from 'three'
import { AXLES, bodyGeometry, skinTables } from './body'
import { dice, LIGHT, lightUniforms, NOISE, Pile, softBox, solidMaterial, tube } from './light'
import { CELLS } from './model'

/* ---------- The skin ---------- */
const SKIN = /* glsl */`
varying vec3 vPos, vLocal, vNormal2; varying float vAcross; uniform float uFrost, uGhost;
const float W1 = ${AXLES.front.toFixed(3)}, W2 = ${AXLES.rear.toFixed(3)};
float band(float d, float w) { float f = fwidth(d) + 1e-5, t = max(w, f * .75); return (1. - smoothstep(t - f * .5, t + f * .75, abs(d))) * min(1., (w + f * .3) / t); }
float inside(float d) { float f = fwidth(d) + 1e-5; return smoothstep(-f, f, d); }
/** Frost flowers: long feathers that branch, drawn from bent noise. */
float feather(vec2 p) { float s = 0., a = .6; for (int k = 0; k < 4; k++) { vec2 b = p + 1.4 * vec2(soft(p * 1.3 + 3.), soft(p * 1.3 + 9.)); s += a * (1. - abs(soft(b * vec2(1.2, 5.5)) * 2. - 1.)); p = mat2(.8, .6, -.6, .8) * p * 1.9 + 5.; a *= .55; } return s; }
void main() {
  vec3 p = vLocal; float z = abs(p.z), a = vAcross;
  // The wheel openings are cut out; there is no skin under the floor.
  if (z > .5) { float r1 = length(vec2(p.x - W1, p.y - .35)), r2 = length(vec2(p.x - W2, p.y - .35)); if (min(r1, r2) < ${AXLES.arch.toFixed(3)}) discard; }
  if (a > 10.6) discard;
  vec3 v = normalize(uEye - vPos), n = normalize(vNormal2); bool back = dot(n, v) < 0.; if (back) n = -n;
  // Which part of the body this is.
  float slant = (5.6 - a) * .1, side = min(min(a - 3.32, 5.62 - a), min((.94 - slant * 1.6 - p.x) * 6., (p.x + 1.62 - (5.6 - a) * .2) * 6.));
  float screen = min(2.62 - a, min((1.06 - z * z * .16 - p.x) * 5., (p.x - .07 + z * z * .1) * 5.)), roof = min(2.5 - a, min((-.03 + z * z * .1 - p.x) * 5., (p.x + 1.02) * 5.)), rear = min(2.5 - a, min((-1.12 - p.x) * 5., (p.x + 2.) * 5.));
  float open = max(max(side, screen), max(roof, rear)), pane = inside(open), trim = inside(open + .16) * (1. - pane), post = inside(side) * band(p.x + .38, .028);
  float door = a > 5.6 && a < 10. ? max(band(p.x - .82 - (a - 6.) * .012, .003), max(band(p.x + .36, .003), a < 8.4 ? band(p.x + 1.18 - (a - 6.) * .05, .003) : 0.)) : 0.;
  door = max(door, a > 5.6 ? band(a - 9.95, .02) * step(-1.05, p.x) * step(p.x, 1.1) : 0.); float hood = a < 5.4 && p.x > 1.02 && p.x < 2.16 ? band(a - 5.02, .012) : 0.; hood = max(hood, a < 5.02 ? max(band(p.x - 1.12 + z * z * .16, .003), band(p.x - 2.1 + z * z * .2, .003)) : 0.);
  float handle = a > 7. && a < 7.9 ? max(band(length(max(abs(vec2(p.x - .0, (p.y - .775) * 1.)) - vec2(.075, .0), 0.)) - .012, .0035), band(length(max(abs(vec2(p.x + .92, p.y - .79)) - vec2(.075, .0), 0.)) - .012, .0035)) : 0.;
  float nv = clamp(dot(n, v), 0., 1.), f = pow(1. - nv, 3.2);
  vec3 r = reflect(-v, n), mirror = r.y > 0. ? sky(r) : mix(vec3(.02, .017, .015), vec3(.055, .085, .15), uSnow) + hearth(p, r) * .7;
  // A long soft cloud lit by the moon gives the panels their sweep.
  float bank = smoothstep(.1, .3, r.y) * (1. - smoothstep(.36, .74, r.y)); mirror += moonColour() * bank * (.5 + .8 * smoothstep(-.4, .9, r.z)); mirror += moonColour() * pow(clamp(dot(r, MOON), 0., 1.), 90.) * 5.;
  float shine = (.05 + .95 * f) * mix(1., 1.2, pane); vec3 tone = mix(vec3(.3, .44, .62), vec3(.46, .37, .36), 1. - uCold);
  float film = mix(.13 + .4 * f, .035 + .22 * f, pane), cover = film;
  vec3 c = mirror * shine + tone * sky(vec3(0., .6, .4)) * film * 2.2;
  // Edges, gaps and window seals.
  float line = max(max(door, hood), handle); c += tone * line * .3 * (back ? .3 : 1.) * (1. + uHeat * .3); cover = max(cover, line * .35);
  float dark = max(trim, post) * .8; c = mix(c, mirror * shine * .6 + vec3(.004, .006, .01), dark); cover = max(cover, dark * .75);
  float sill = smoothstep(9.8, 10.2, a); c = mix(c, vec3(.006, .009, .014) + mirror * shine * .5, sill * .85); cover = max(cover, sill * .8);
  // The heat of the cells shows through the lower doors.
  c += AMBER * uHeat * .035 * smoothstep(.62, .2, p.y) * smoothstep(1.35, .7, abs(p.x - .04)) * (1. - nv * .5);
  if (!back) {
    // Lamps: one thin line across the nose, one across the tail.
    float grow = .004 + fwidth(p.y) * .4, front = band(p.y - .688 + z * z * .012, .0065) * step(1.7, p.x) * step(z, .9), eye = step(.56, z) * max(band(p.y - .664 + z * z * .012, .005), band(p.y - .641 + z * z * .012, .009) * smoothstep(.0, .12, fract(z * 11.) * step(fract(z * 11.), .82))) * step(1.95, p.x) * step(z, .86); c += vec3(1., .95, .86) * (front * 2.6 + eye * 3.) * uBeam; cover = max(cover, max(front, eye)); void(grow);
    float tail = band(p.y - .845, .011) * step(p.x, -1.9) * smoothstep(.93, .85, z); c += vec3(1., .035, .02) * tail * 4.6 * uBeam; cover = max(cover, tail);
    // Frost on the panes: it starts at the edges; the heater keeps a window open in front of the driver.
    float cold = uFrost * pane; if (cold > .01) { vec2 q = side > 0. ? p.xy * 5. : p.zx * 5.; float e = exp(-max(open, 0.) * 2.2), clear = smoothstep(.32, .75, length(vec2((abs(p.z + .36) < .4 ? p.z + .36 : p.z - .36) * 1.5, (p.x - .7) * 1.35))), grown = smoothstep(1.12 - cold * .82, 1.3 - cold * .62, feather(q) * .72 + e * .75); grown *= screen > 0. ? clear : 1.; c = mix(c, lit(vPos, normalize(n + .5 * (feather(q * 1.6) - .5)), v, vec3(.78, .87, .97), .5, 0., 1.) * .8, grown * .72); cover = max(cover, grown * .66); }
    // Snow lies where the skin faces up.
    float heap = cloud(p.xz * 2.3) * .85 + cloud(p.xz * 9.) * .15, edge = n.y - mix(1.32, .83, uSnow) - (heap - .5) * .5 - pane * (screen > 0. ? .32 : rear > 0. ? .12 : .03), lay = smoothstep(0., .028 + fwidth(edge), edge);
    if (lay > .002) { vec3 m = normalize(n + vec3(soft(p.xz * 5. + .2) - soft(p.xz * 5.), 0., soft(p.xz * 5. + 5.) - soft(p.xz * 5. + 5.2)) * 1.1 + vec3(0., -.7, -.5) * smoothstep(.08, 0., edge)); vec3 w = (lit(vPos, m, v, vec3(.83, .89, .97), .8, 0., 1.) + moonColour() * pow(clamp(dot(m, normalize(MOON + v)), 0., 1.), 7.) * .3) * mix(.6, 1., smoothstep(0., .07, edge)); c = mix(c, w, lay * .96); cover = max(cover, lay * .96); }
  }
  float amount = (back ? .55 : 1.) * uGhost; c = mix(c, fogged(c, vPos), .5);
  gl_FragColor = vec4(c * amount, clamp(cover, 0., 1.) * amount);
}`
const VERTEX = /* glsl */`attribute float aAcross; varying vec3 vPos, vLocal, vNormal2; varying float vAcross;
void main() { vec4 p = modelMatrix * vec4(position, 1.); vLocal = position; vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); vAcross = aAcross; gl_Position = projectionMatrix * viewMatrix * p; }`

/* ---------- The cells ---------- */
export const GRID = { along: 66, across: 64, dx: 0.0278, dz: 0.0203, gap: 0.024, y: 0.235, x: 0.04 }
/** Middle of cell k in the car. */
export function cellAt(k: number): [number, number, number] {
  const j = k % GRID.across, i = (k - j) / GRID.across, group = Math.floor(j / 16)
  return [GRID.x + (i - (GRID.along - 1) / 2 + (j % 2 ? 0.25 : -0.25)) * GRID.dx, GRID.y, (j - (GRID.across - 1) / 2) * GRID.dz + (group - 1.5) * GRID.gap]
}
function cells(light: boolean) {
  const base = new T.CylinderGeometry(0.0105, 0.0105, 0.07, light ? 7 : 10, 1, false), g = new T.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.getAttribute('position')); g.setAttribute('normal', base.getAttribute('normal'))
  const at = new Float32Array(CELLS * 4), roll = dice(5); for (let k = 0; k < CELLS; k++) at.set([...cellAt(k), roll()], k * 4)
  g.setAttribute('aAt', new T.InstancedBufferAttribute(at, 4)); g.instanceCount = CELLS; g.boundingSphere = new T.Sphere(new T.Vector3(), 3); return g
}
const CELL_VERTEX = /* glsl */`attribute vec4 aAt; varying vec3 vPos, vNormal2, vIn; varying vec4 vAt;
void main() { vec4 p = modelMatrix * vec4(position + aAt.xyz, 1.); vPos = p.xyz; vIn = position; vNormal2 = normalize(mat3(modelMatrix) * normal); vAt = aAt; gl_Position = projectionMatrix * viewMatrix * p; }`
/** Colour of a cell at a temperature: the outer ones lose heat first. */
const CELL_FRAGMENT = /* glsl */`${NOISE}${LIGHT}
varying vec3 vPos, vNormal2, vIn; varying vec4 vAt; uniform float uPulse, uHide, uEmber;
void main() {
  if (abs(vAt.w - uHide) < 1e-6) discard;
  vec3 n = normalize(vNormal2), v = normalize(uEye - vPos); float r = length(vIn.xz) / .0105, top = step(.9, n.y);
  vec2 q = abs(vec2((vAt.x - ${GRID.x.toFixed(3)}) / .93, vAt.z / .69)); float rim = max(q.x, q.y), beat = .5 + .5 * sin(uTime * 1.3 - length(q) * 4. + vAt.w * 1.2), flow2 = soft(vAt.xz * 5. + uTime * .16);
  float heat = clamp(1.05 - pow(rim, 3.) * mix(.15, .72, uCold) - .2 * uCold * (1. - flow2) + .1 * beat, 0., 1.3);
  vec3 ember = mix(vec3(.1, .16, .5), mix(vec3(.95, .13, .03), vec3(1., .37, .055), smoothstep(.35, 1., heat)), smoothstep(.12, .5, heat));
  vec3 r2 = reflect(-v, n), c = vec3(.42, .46, .52) * (1. - .55 * top * smoothstep(.09, .03, abs(r - .64)) + .5 * top * smoothstep(.4, .34, r)) * (sky(vec3(r2.x, abs(r2.y) + .15, r2.z)) * 1.1 + moonColour() * pow(clamp(dot(n, normalize(MOON + v)), 0., 1.), 24.) * .9 + .02) * mix(.35, 1., top);
  float px = fwidth(r), ring = top * (smoothstep(.8 - px, 1., r) * .85 + .035), wall = (1. - top) * (1.5 - 1.1 * smoothstep(-.035, .035, vIn.y)); ring = mix(ring, .42 * top, smoothstep(.2, .7, px));
  c += ember * (ring * 1.5 + wall * 1.9) * heat * uEmber * (1. + uPulse * beat);
  gl_FragColor = vec4(c, 1.);
}`

/* ---------- Everything else inside ---------- */
function innards(light: boolean) {
  const p = new Pile(), metal = { rough: 0.35, metal: 0.9 }, matt = { rough: 0.8 }, fine = light ? 12 : 18
  // Tray, rails and lids of the pack.
  p.add(new T.BoxGeometry(2.02, 0.018, 1.46), '#20262e', metal, [GRID.x, 0.185, 0]); for (const z of [-0.735, 0.735]) p.add(softBox(2.06, 0.105, 0.05, 0.12, 10), '#59636f', metal, [GRID.x, 0.235, z]); for (const x of [-1.0, 1.08]) p.add(softBox(0.05, 0.105, 1.5, 0.12, 10), '#59636f', metal, [x, 0.235, 0]); for (const z of [-0.349, 0, 0.349]) p.add(new T.BoxGeometry(1.98, 0.075, 0.009), '#7f8a97', metal, [GRID.x, 0.235, z])
  // Motors with their gears, and the orange cables that feed them.
  for (const [x, s] of [[-1.42, 1], [1.5, 0.84]] as const) {
    p.add(new T.CylinderGeometry(0.155 * s, 0.155 * s, 0.36, 40), '#8a95a2', metal, [x, 0.36, 0.1], [Math.PI / 2, 0, 0]); for (let k = 0; k < 9; k++) p.add(new T.CylinderGeometry(0.168 * s, 0.168 * s, 0.01, 40), '#a9b4c0', metal, [x, 0.36, -0.05 + k * 0.036], [Math.PI / 2, 0, 0])
    p.add(softBox(0.3 * s, 0.34 * s, 0.17, 0.4, fine), '#6d7885', metal, [x + 0.03, 0.36, -0.18]); p.both(() => new T.CylinderGeometry(0.024, 0.024, 0.5, 12), '#4a525c', metal, [x, 0.35, 0.47], [Math.PI / 2, 0, 0]); p.add(softBox(0.3, 0.1, 0.36, 0.3, fine), '#3b444f', metal, [x + 0.05, 0.56, 0.04])
  }
  const cable = { rough: 0.45, glow: 0.35 }; for (const z of [-0.05, 0.03]) { p.add(tube([[-1.0, 0.27, z], [-1.12, 0.33, z], [-1.2, 0.5, z + 0.03], [-1.36, 0.6, z + 0.04]], 0.013), '#ff6a12', cable); p.add(tube([[1.08, 0.27, z], [1.2, 0.34, z], [1.32, 0.52, z + 0.02], [1.48, 0.58, z + 0.03]], 0.013), '#ff6a12', cable) } p.add(tube([[-1.02, 0.28, -0.3], [-1.3, 0.62, -0.5], [-1.62, 0.8, -0.72], [-1.8, 0.84, -0.82]], 0.013), '#ff6a12', cable)
  // Subframes.
  for (const x of [-1.42, 1.5]) { p.both(() => softBox(0.62, 0.05, 0.05, 0.2, 8), '#39414b', metal, [x, 0.24, 0.42]); p.both(() => tube([[0, 0, 0], [0.01, 0.2, 0.02], [0, 0.42, 0]], 0.03, 12), '#3a434e', metal, [x, 0.36, 0.56]) } p.add(softBox(0.09, 0.12, 1.3, 0.3, 12), '#39414b', metal, [2.16, 0.42, 0]); p.add(softBox(0.09, 0.12, 1.26, 0.3, 12), '#39414b', metal, [-2.14, 0.46, 0])
  // Seats, dash and wheel.
  const cloth = { rough: 0.9 }, seat = (x: number, z: number, wide: number, tall: number) => { p.add(softBox(0.52, 0.17, wide, 0.45, fine), '#8c8078', cloth, [x, 0.52, z], [0, 0, 0.08]); p.add(softBox(0.16, tall, wide * 0.94, 0.45, fine), '#94887f', cloth, [x - 0.3, 0.52 + tall * 0.46, z], [0, 0, 0.24]) }
  for (const z of [-0.37, 0.37]) { seat(0.2, z, 0.5, 0.62); p.add(softBox(0.09, 0.17, 0.26, 0.5, fine), '#9a8e85', cloth, [-0.21, 1.17, z], [0, 0, 0.12]); p.add(softBox(0.46, 0.1, 0.4, 0.3, 10), '#2b3036', matt, [0.2, 0.4, z]) }
  seat(-0.72, 0, 1.26, 0.56); for (const z of [-0.36, 0.36]) p.add(softBox(0.08, 0.13, 0.24, 0.5, fine), '#9a8e85', cloth, [-1.13, 1.07, z], [0, 0, 0.16])
  p.add(softBox(0.36, 0.2, 1.42, 0.35, fine), '#3f454c', matt, [0.86, 0.79, 0]); p.add(softBox(0.018, 0.19, 0.34, 0.12, 8), '#6fa9c9', { rough: 0.2, glow: 0.55 }, [0.63, 0.92, 0], [0, 0, 0.2]); p.add(new T.TorusGeometry(0.17, 0.016, 10, 40), '#22272d', { rough: 0.5 }, [0.55, 0.86, -0.37], [0, Math.PI / 2, 0]); p.add(softBox(0.04, 0.05, 0.3, 0.4, 10), '#22272d', matt, [0.57, 0.86, -0.37]); p.add(tube([[0.57, 0.86, -0.37], [0.8, 0.76, -0.37]], 0.025, 6), '#22272d', matt)
  return p.geometry()
}
export function wheel(light: boolean) {
  const p = new Pile(), R = AXLES.radius, turns = light ? 40 : 64, tyre = [[0.255, -0.1], [0.272, -0.112], [0.325, -0.118], [R - 0.008, -0.1], [R, -0.07], [R, 0.07], [R - 0.008, 0.1], [0.325, 0.118], [0.272, 0.112], [0.255, 0.1]].map(([r, z]) => new T.Vector2(r, z))
  const lathe = new T.LatheGeometry(tyre, turns); lathe.computeVertexNormals(); p.add(lathe, '#0c0e11', { rough: 0.85 }, [0, 0, 0], [Math.PI / 2, 0, 0])
  p.add(new T.LatheGeometry([[0.2, -0.09], [0.247, -0.095], [0.258, -0.1], [0.258, 0.1], [0.247, 0.096], [0.236, 0.08]].map(([r, z]) => new T.Vector2(r, z)), turns), '#5d6875', { rough: 0.3, metal: 0.95 }, [0, 0, 0], [Math.PI / 2, 0, 0])
  // Ten broad blades, a hub, and the brake disc behind them.
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, m = new T.Matrix4().makeRotationZ(a).multiply(new T.Matrix4().makeTranslation(0.142, 0, 0.082)).multiply(new T.Matrix4().makeRotationX(0.32)); p.add(softBox(0.225, 0.062, 0.02, 0.2, 8), k % 2 ? '#4a5461' : '#aab4c0', { rough: 0.32, metal: 0.92 }, m) }
  p.add(new T.CylinderGeometry(0.052, 0.058, 0.03, 32), '#8d98a5', { rough: 0.3, metal: 0.95 }, [0, 0, 0.09], [Math.PI / 2, 0, 0]); p.add(new T.CylinderGeometry(0.175, 0.175, 0.02, 40), '#717a84', { rough: 0.45, metal: 0.9 }, [0, 0, 0.02], [Math.PI / 2, 0, 0]); return p.geometry()
}
/** Thin bright rims round the wheel openings, laid on the skin. */
function arches() {
  const p = new Pile(), { out } = skinTables(); for (const x of [AXLES.front, AXLES.rear]) for (const side of [1, -1]) {
    const line: Array<[number, number, number]> = []; for (let a = -0.16; a <= Math.PI + 0.161; a += Math.PI / 26) { const r = AXLES.arch + 0.004, px = x + Math.cos(a) * r, py = 0.35 + Math.sin(a) * r; line.push([px, py, (Math.max(out(px, py), 0.86) + 0.002) * side]) }
    p.add(tube(line, 0.011, 80, 6), '#76889d', { rough: 0.3, metal: 0.7 })
  }
  return p.geometry()
}

export class Car {
  readonly group = new T.Group()
  readonly wheels: T.Mesh[] = []
  readonly far: T.ShaderMaterial
  readonly near: T.ShaderMaterial
  readonly skinMesh: T.Mesh
  readonly cells: T.Mesh
  readonly uniforms = { uFrost: { value: 0 }, uGhost: { value: 1 }, uPulse: { value: 0 }, uHide: { value: -1 }, uEmber: { value: 1 }, uGlowCabin: { value: 1 } }
  /** Everything above this height inside the car is taken away, seats first. */
  readonly peel = { value: 9 }
  private solid = solidMaterial('uniform float uPeel; --- if (vLocal2.y > uPeel) discard;', { uPeel: this.peel })
  private spin = 0
  constructor(light: boolean) {
    const u = this.uniforms, look = (side: T.Side): T.ShaderMaterialParameters => ({ uniforms: { ...lightUniforms(), uFrost: u.uFrost, uGhost: u.uGhost }, vertexShader: VERTEX, fragmentShader: `${NOISE}${LIGHT}${SKIN}`.replace('void(grow);', ''), side, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })
    this.far = new T.ShaderMaterial(look(T.BackSide)); this.near = new T.ShaderMaterial(look(T.FrontSide))
    const body = bodyGeometry(light ? 110 : 170, light ? 60 : 96), behind = new T.Mesh(body, this.far); this.skinMesh = new T.Mesh(body, this.near); behind.renderOrder = 5; this.skinMesh.renderOrder = 7
    this.cells = new T.Mesh(cells(light), new T.ShaderMaterial({ uniforms: { ...lightUniforms(), uPulse: u.uPulse, uHide: u.uHide, uEmber: u.uEmber }, vertexShader: CELL_VERTEX, fragmentShader: CELL_FRAGMENT }))
    this.group.add(new T.Mesh(innards(light), this.solid), new T.Mesh(arches(), this.solid), this.cells, behind, this.skinMesh)
    const w = wheel(light); for (const x of [AXLES.front, AXLES.rear]) for (const side of [-1, 1]) { const m = new T.Mesh(w, this.solid); m.position.set(x, AXLES.height, AXLES.out * side); m.scale.z = side; this.wheels.push(m); this.group.add(m) }
    // Warm air in the cabin: brightest where the eye looks through the most of it.
    const air = new T.Mesh(softBox(2.3, 0.86, 1.36, 0.7, 24), new T.ShaderMaterial({ uniforms: { ...lightUniforms(), uGlowCabin: u.uGlowCabin }, vertexShader: 'varying vec3 vPos, vNormal2; void main() { vec4 p = modelMatrix * vec4(position, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `${NOISE}${LIGHT} varying vec3 vPos, vNormal2; uniform float uGlowCabin; void main() { float k = clamp(dot(normalize(vNormal2), normalize(uEye - vPos)), 0., 1.), w = soft3(vPos * vec3(3., 2.4, 3.) - vec3(uTime * .1, uTime * .24, 0.)); gl_FragColor = vec4(vec3(1., .4, .12) * pow(k, 2.4) * (.55 + .7 * w) * .2 * uGlowCabin, 0.); }`,
      transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })); air.position.set(-0.22, 0.9, 0); air.renderOrder = 6; this.group.add(air)
  }
  roll(metres: number) { this.spin -= metres / AXLES.radius; for (const w of this.wheels) w.rotation.z = this.spin * 1 }
  dispose() { this.group.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }) }
}
