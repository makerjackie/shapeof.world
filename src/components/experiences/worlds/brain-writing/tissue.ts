/**
 * Inside the cortex, beside one row of needles. Micrometres; the tip of one needle is the origin, the surface of the brain is
 * 1.45 mm above it. Cells are drawn the way a Golgi stain shows them: black on amber, and only about one in a hundred.
 * They are grown here from rules (an illustration); the firing of the needle is real.
 */
import * as T from 'three'
import { Fill, room } from './studio'

const SURFACE = 1450, TAN = Math.tan((12 * Math.PI) / 180)
type Seg = { a: T.Vector3; b: T.Vector3; ra: number; rb: number; da: number; db: number; cell: number }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
function dice(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** One pyramidal cell: a body like a teardrop, a trunk that climbs to the surface, a skirt of dendrites and a thin axon going down. */
function pyramid(out: Seg[], cell: number, at: T.Vector3, size: number, climb: number, r: () => number, fine: number) {
  const g = () => (r() + r() + r() - 1.5) * 1.2, lean = new T.Vector3(g() * 0.09, 1, g() * 0.09).normalize(), put = (a: T.Vector3, b: T.Vector3, ra: number, rb: number, da: number, db: number) => out.push({ a: a.clone(), b: b.clone(), ra, rb, da, db, cell })
  const twig = (from: T.Vector3, way: T.Vector3, long: number, thick: number, far: number, wild: number, split: number, pull: T.Vector3 | null, end = 0.32, depth = 0): void => {
    const p = from.clone(), d = way.clone().normalize(); let gone = 0, t = thick; const n = Math.max(3, Math.round(long / fine)), step = long / n; let forks = split
    for (let i = 0; i < n; i++) {
      d.x += g() * wild; d.y += g() * wild; d.z += g() * wild; if (pull) d.addScaledVector(pull, 0.055); d.normalize(); const q = p.clone().addScaledVector(d, step); if (q.y > SURFACE - 26) { q.y = SURFACE - 26 - r() * 8; d.y *= -0.1 }
      const next = Math.max(end, thick * (1 - 0.62 * ((i + 1) / n))); put(p, q, t, next, far + gone, far + gone + step); gone += step; t = next; p.copy(q)
      if (fine < 9 && depth < 3 && t < 1.6 && r() < 0.95) for (let k = 0; k < 2; k++) { const s = new T.Vector3(g(), g(), g()).normalize().multiplyScalar(t + 0.9 + r() * 0.9).add(p); put(p, s, 0.12, 0.34, far + gone, far + gone + 1) }
      if (forks > 0 && i > 1 && r() < (forks * 1.9) / n) { forks--; twig(p, d.clone().add(new T.Vector3(g(), g(), g()).multiplyScalar(0.62)), (long - gone) * (0.7 + r() * 0.45), t * 0.86, far + gone, wild, Math.max(0, split - 2), pull, end, depth + 1) }
    }
  }
  // Body
  const prof = [[-0.95, 0.34], [-0.62, 0.74], [-0.2, 1], [0.25, 0.94], [0.75, 0.68], [1.35, 0.42], [2.1, 0.29]]; for (let i = 1; i < prof.length; i++) put(at.clone().addScaledVector(lean, prof[i - 1][0] * size), at.clone().addScaledVector(lean, prof[i][0] * size), prof[i - 1][1] * size, prof[i][1] * size, 0, 0)
  // Trunk, with side branches, and the tuft under the surface
  const p = at.clone().addScaledVector(lean, 2 * size), d = lean.clone(), n = Math.max(4, Math.round(climb / (fine * 1.5))), step = climb / n; let far = 0, t = size * 0.27; const sides = Math.min(9, 3 + climb / 150)
  for (let i = 0; i < n; i++) { d.x += g() * 0.035; d.z += g() * 0.035; d.y += 0.03; d.normalize(); const q = p.clone().addScaledVector(d, step), u = size * (0.27 - 0.13 * ((i + 1) / n)); if (q.y > SURFACE - 60) break; put(p, q, t, u, far, far + step); t = u; far += step; p.copy(q); if (r() < sides / n) { const a = r() * 6.283; twig(p, new T.Vector3(Math.cos(a), 0.35 + r() * 0.5, Math.sin(a)), 70 + r() * 110, 0.85, far, 0.12, 1, null) } }
  const tufts = climb > 260 ? 5 : 4; for (let k = 0; k < tufts; k++) { const a = (k / tufts) * 6.283 + r(); twig(p, new T.Vector3(Math.cos(a) * 0.75, 0.9, Math.sin(a) * 0.75), 130 + r() * 130, Math.max(0.8, t * 0.62), far, 0.11, 2, null) }
  // Skirt
  const skirt = 5 + Math.floor(r() * 3); for (let k = 0; k < skirt; k++) { const a = (k / skirt) * 6.283 + r() * 0.8; twig(at.clone().add(new T.Vector3(Math.cos(a) * size * 0.55, -size * (0.45 + r() * 0.3), Math.sin(a) * size * 0.55)), new T.Vector3(Math.cos(a), -0.28 - r() * 0.75, Math.sin(a)), 95 + r() * 100, size * 0.145, 6, 0.1, 3, null) }
  // Axon
  twig(at.clone().addScaledVector(lean, -0.9 * size), new T.Vector3(g() * 0.15, -1, g() * 0.15), 420 + r() * 420, 0.62, 4, 0.05, 2, new T.Vector3(0, -1, 0), 0.4, 3)
}

const HEROES: [x: number, y: number, z: number, size: number][] = [[-44, -14, -16, 9.6], [47, 27, -44, 9], [-15, 64, -78, 8.4], [66, -49, -30, 9.2], [-78, 58, -120, 8.8], [14, -88, -60, 9.4]]
export class Tissue {
  readonly scene = new T.Scene()
  readonly uniforms: Record<string, T.IUniform>
  readonly camera = new T.PerspectiveCamera(24, 1, 5, 60000)
  private back: Fill
  private fired: Float32Array
  private map: T.DataTexture
  private rings: { u: number; at: T.Vector3 }[] = Array.from({ length: 8 }, () => ({ u: 2, at: new T.Vector3() }))
  private waves: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>
  private pulses = new Float32Array(8).fill(9)
  private bits: { dispose: () => void }[] = []
  private cells: number
  clock = 0
  constructor(light: boolean) {
    const r = dice(77), segs: Seg[] = [], count = light ? 100 : 210; this.cells = count + HEROES.length
    HEROES.forEach(([x, y, z, s], i) => pyramid(segs, i, new T.Vector3(x, y, z), s, 1180 - y, r, 7))
    for (let i = 0; i < count; i++) {
      const deep = r(), y = deep < 0.42 ? -260 + r() * 420 : deep < 0.8 ? 560 + r() * 620 : -1500 + r() * 1000, z = -130 - Math.pow(r(), 0.8) * 2100, x = (r() - 0.5) * 7400; if (Math.hypot(x, y) < 190 && z > -260) continue
      pyramid(segs, HEROES.length + i, new T.Vector3(x, y, z), y > 500 ? 6.2 + r() * 1.6 : 8 + r() * 2.4, y < -500 ? 500 + r() * 300 : Math.max(120, SURFACE - 170 - y - r() * 120), r, light ? 30 : 22)
    }
    segs.sort((a, b) => a.a.z + a.b.z - b.a.z - b.b.z); const n = segs.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4), D = new Float32Array(n * 3); segs.forEach((s, i) => { A.set([s.a.x, s.a.y, s.a.z, s.ra], i * 4); B.set([s.b.x, s.b.y, s.b.z, s.rb], i * 4); D.set([s.da, s.db, s.cell], i * 3) })
    this.fired = new Float32Array(this.cells * 4).fill(-99); this.map = new T.DataTexture(this.fired, this.cells, 1, T.RGBAFormat, T.FloatType); this.map.needsUpdate = true
    this.uniforms = { uTime: { value: 0 }, uFired: { value: this.map }, uCells: { value: this.cells }, uFar: { value: 1000 }, uPixel: { value: 1 }, uShow: { value: 1 }, uView: { value: new T.Vector4(0, 0, 1, 1) }, uShift: { value: new T.Vector2() }, uPulse: { value: this.pulses }, uAmber: { value: 1 } }
    // The colour of the slab behind everything; the same function gives the haze that far cells fade into.
    const honey = /* glsl */`uniform vec4 uView; uniform vec2 uShift; uniform float uFar;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
vec3 honey(vec2 ndc) {
  vec2 q = ndc - uShift, w = uView.xy + q * uView.zw; float glow = exp(-dot(q * vec2(.62, .74), q * vec2(.62, .74)) * .8);
  vec3 c = mix(vec3(.095, .025, .007), vec3(1.02, .445, .098), glow * .92); float y = w.y;
  // Bands of the cortex: a pale one on top, then crowded ones and looser ones.
  float band = .10 * exp(-pow((y - 1330.) / 110., 2.)) - .10 * exp(-pow((y - 1020.) / 170., 2.)) - .07 * exp(-pow((y - 420.) / 110., 2.)) - .05 * exp(-pow((y + 650.) / 300., 2.)); c *= 1. + band * 1.3 + .10 * (noise(w * .0021) - .5) + .07 * (noise(w * .011) - .5);
  return c;
}`
    this.back = new Fill(/* glsl */`${honey} varying vec2 vUv; uniform float uShow;
void main() {
  vec2 ndc = vUv * 2. - 1., w = uView.xy + (ndc - uShift) * uView.zw; vec3 c = honey(ndc);
  // Unstained cells, packed side by side, only just visible.
  float see = 1. - smoothstep(900., 4200., uView.w * 2.); if (see > .01) { for (int k = 0; k < 2; k++) { vec2 g = w / (k == 0 ? 31. : 47.) + float(k) * 7.3, i = floor(g), f = fract(g) - .5; vec2 o = (vec2(hash(i), hash(i + 9.)) - .5) * .5; float d = length((f - o) * vec2(1., .86)), s = .17 + .07 * hash(i + 3.); c *= 1. - see * .11 * (1. - smoothstep(s * .7, s, d)) + see * .05 * (1. - smoothstep(.0, s * .35, abs(d - s))); } }
  // The glazed rim of the cut, and the dark room above it.
  float top = w.y - ${SURFACE}. - 26. * (noise(w * .0016 + 3.) - .5) * 2., px = uView.w * .0024; vec3 rim = mix(vec3(.62, .60, .55), vec3(.18, .34, .31), smoothstep(40., 96., top)) * (.75 + .5 * noise(w * .004)); c = mix(c, rim, smoothstep(-px, px, top)); c = mix(c, vec3(.030, .0125, .0118) * (1. + .8 * exp(-(top - 104.) / 500.)), smoothstep(104. - px, 104. + px, top));
  gl_FragColor = vec4(c, uShow);
}`, this.uniforms, { transparent: true })
    const quad = new T.InstancedBufferGeometry(); quad.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); quad.setIndex([0, 1, 2, 2, 1, 3]); quad.setAttribute('aA', new T.InstancedBufferAttribute(A, 4)); quad.setAttribute('aB', new T.InstancedBufferAttribute(B, 4)); quad.setAttribute('aD', new T.InstancedBufferAttribute(D, 3)); quad.instanceCount = n
    const stain = new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: /* glsl */`attribute vec4 aA, aB; attribute vec3 aD; uniform float uFar, uPixel, uTime, uCells; uniform sampler2D uFired; varying float vX, vR, vSoft, vAway, vLit, vThin; varying vec4 vClip;
void main() {
  vec4 a = modelViewMatrix * vec4(aA.xyz, 1.), b = modelViewMatrix * vec4(aB.xyz, 1.); vec3 d = b.xyz - a.xyz; float l = max(length(d), 1e-4); d /= l; float e = position.y, r = mix(aA.w, aB.w, e); vec3 p = mix(a.xyz, b.xyz, e); float away = -p.z;
  vec3 side = normalize(cross(d, vec3(0., 0., 1.)) + 1e-6); float px = away * uPixel, soft = abs(away - uFar) * .0085 * smoothstep(9000., 1200., uFar) + px * .55, wide = max(r, px * .62) + soft; vThin = pow(min(1., r / (px * .62)), .55); vR = max(r, px * .62); vSoft = soft; vX = position.x * wide; vAway = away;
  p += side * position.x * wide + d * (e * 2. - 1.) * min(r * .5, l * .5); float since = uTime - texture2D(uFired, vec2((aD.z + .5) / uCells, .5)).r, dist = mix(aD.x, aD.y, e); float t = since - dist / 900.; vLit = t > 0. ? exp(-t * 15.) * (dist < 1. ? 1. : .85 * exp(-dist / 210.)) : 0.;
  vClip = projectionMatrix * vec4(p, 1.); gl_Position = vClip;
}`, fragmentShader: /* glsl */`${honey} uniform float uShow; varying float vX, vR, vSoft, vAway, vLit, vThin; varying vec4 vClip;
void main() {
  float x = abs(vX), a = (1. - smoothstep(max(0., vR - vSoft), vR + vSoft, x)) * vThin * smoothstep(.12, .45, vAway / uFar) * min(1., vR / vSoft * 1.6); if (a < .004) discard;
  float round_ = sqrt(max(0., 1. - min(1., x / vR) * min(1., x / vR))), haze = 1. - exp(-max(0., vAway - uFar) / (uFar * .34 + 190.)); vec3 back = honey(vClip.xy / vClip.w);
  vec3 c = mix(vec3(.105, .036, .012), vec3(.020, .0085, .006), round_) + vec3(.16, .085, .045) * pow(clamp(round_ * .7 + vX / max(vR, 1e-4) * -.5, 0., 1.), 7.); c = mix(c, back * .94, haze * .93);
  c = mix(c, vec3(1., .58, .17) * (1.1 + 2.3 * round_), clamp(vLit, 0., 1.) * (1. - haze * .6)); gl_FragColor = vec4(c, a * uShow);
}` })
    const cells = new T.Mesh(quad, stain); cells.frustumCulled = false; cells.renderOrder = 2; this.bits.push(quad, stain)
    // Needles: a slim cone of silicon, bare metal over the last fraction at the tip.
    const prof: T.Vector2[] = [[0, 0], [2.4, 3], [6, 22], [10.5, 60], [18, 170], [29, 480], [38, 1000], [43, 1500]].map(([x, y]) => new T.Vector2(x, y)), cone = new T.LatheGeometry(prof, light ? 14 : 22), steel = new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, vertexShader: 'varying vec3 vN, vP; varying float vY, vMain; varying vec4 vClip; void main() { vN = normalMatrix * normal; vY = position.y; vMain = instanceMatrix[3].x == 0. && instanceMatrix[3].z == 0. ? 1. : 0.; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vP = p.xyz; vClip = projectionMatrix * p; gl_Position = vClip; }', fragmentShader: /* glsl */`${room} ${honey} uniform float uShow, uPulse[8]; varying vec3 vN, vP; varying float vY, vMain; varying vec4 vClip;
void main() {
  vec3 n = normalize(vN), v = normalize(-vP); float bare = 1. - smoothstep(52., 60., vY); vec3 r = around(reflect(-v, n), .22); vec3 c = mix(vec3(.30, .30, .32) * r + vec3(.045, .04, .042) * (.5 + n.y), vec3(1., .93, .84) * r * 1.15 + .05, bare); c += vec3(.20, .09, .025) * (1. - abs(dot(n, v)));
  if (vMain > .5) for (int i = 0; i < 8; i++) { float d = (vY - uPulse[i] * 1500.) / (7. + uPulse[i] * 42.); if (uPulse[i] < 1.2) c += vec3(1., .56, .16) * exp(-d * d) * (.85 - .45 * uPulse[i]); }
  float haze = 1. - exp(-max(0., -vP.z - uFar - 60.) / (uFar * .34 + 260.)); c = mix(c, honey(vClip.xy / vClip.w), haze * .9); gl_FragColor = vec4(c, uShow);
}` }), rows = 4, comb = new T.InstancedMesh(cone, steel, 12 * rows), m = new T.Matrix4(); let k = 0; for (let z = rows - 1; z >= 0; z--) for (let x = -5; x < 7; x++) comb.setMatrixAt(k++, m.makeTranslation(x * 400, x === 0 && z === 0 ? 0 : (dice(x * 31 + z)() - 0.5) * 34, -z * 400)); comb.frustumCulled = false; comb.renderOrder = 1; this.bits.push(cone, steel, comb)
    const slab = new T.BoxGeometry(5000, 260, 1720), plate = new T.InstancedMesh(slab, steel, 1); plate.setMatrixAt(0, m.makeTranslation(200, SURFACE + 250, -690)); plate.frustumCulled = false; plate.renderOrder = 1; this.bits.push(slab, plate)
    // A spike spreads through the wet tissue and reaches the tip.
    this.waves = new T.InstancedMesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, vertexShader: 'varying vec2 vQ; varying float vU; void main() { vQ = position.xy; vU = instanceMatrix[3].w; mat4 m = instanceMatrix; m[3].w = 1.; gl_Position = projectionMatrix * modelViewMatrix * m * vec4(position, 1.); }', fragmentShader: 'uniform float uShow; varying vec2 vQ; varying float vU; void main() { float d = length(vQ), w = exp(-pow((d - .86) / .07, 2.)) + .35 * exp(-pow((d - .6) / .09, 2.)); gl_FragColor = vec4(vec3(1., .62, .24) * w * .34 * (1. - vU) * uShow, 0.); }' }), 8); this.waves.frustumCulled = false; this.waves.renderOrder = 3; this.bits.push(this.waves.geometry, this.waves.material, this.waves)
    this.scene.add(comb, plate, cells, this.waves)
  }
  /** One of the cells beside the tip fires. Which one is a guess; when is not. */
  fire(cell = Math.floor(Math.random() * 4)) {
    this.fired[cell * 4] = this.clock; this.map.needsUpdate = true; const g = this.rings.find(g => g.u > 1); if (g) { g.u = 0; g.at.set(HEROES[cell][0], HEROES[cell][1], HEROES[cell][2]) }
    const i = this.pulses.findIndex(p => p > 1.2); if (i >= 0 && Math.random() < 0.45) this.pulses[i] = -0.06
  }
  /** deep: 0 shows the whole row of needles, 1 one tip. */
  draw(gl: T.WebGLRenderer, deep: number, delta: number, show: number, aspect: number, shift: [number, number], pixels: number, turn: { yaw: number; pitch: number; zoom: number }, still: boolean) {
    this.clock += delta; const u = this.uniforms, tall = (5200 * Math.pow(330 / 5200, deep)) / turn.zoom, far = tall / (2 * TAN), c = this.camera, sway = still ? 0 : 1, yaw = clamp(turn.yaw * 0.5, -0.5, 0.5) + 0.05 * sway * Math.sin(this.clock * 0.23), pitch = clamp(turn.pitch * 0.5, -0.35, 0.35) + 0.03 * sway * Math.sin(this.clock * 0.17), up = 620 * Math.pow(1 - deep, 1.6) + 12 * deep
    // Other cells chatter now and then; how often is made up.
    if (!still && Math.random() < delta * 5) { this.fired[(HEROES.length + Math.floor(Math.random() * (this.cells - HEROES.length))) * 4] = this.clock; this.map.needsUpdate = true }
    c.position.set(-Math.sin(yaw) * Math.cos(pitch) * far, up + Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far); c.up.set(0, 1, 0); c.lookAt(0, up, 0); c.aspect = aspect; c.near = far * 0.03; c.far = far * 4 + 6000; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -shift[0]; c.projectionMatrix.elements[9] = -shift[1]; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld()
    u.uTime.value = this.clock; u.uFar.value = far; u.uPixel.value = (2 * TAN) / pixels; u.uShow.value = show; u.uView.value.set(0, up, (tall / 2) * aspect, tall / 2); u.uShift.value.set(shift[0], shift[1])
    for (let i = 0; i < 8; i++) if (this.pulses[i] <= 1.2) this.pulses[i] += delta * 0.9
    const m = new T.Matrix4(); this.rings.forEach((g, i) => { if (g.u <= 1) g.u += delta * 3.2; const s = 8 + 92 * Math.sqrt(Math.min(1, Math.max(0, g.u))); m.makeScale(s, s, s).setPosition(g.at); m.elements[15] = Math.min(1, g.u); this.waves.setMatrixAt(i, m) }); this.waves.instanceMatrix.needsUpdate = true
    this.back.draw(gl); gl.clearDepth(); gl.render(this.scene, c)
  }
  /** Width of the picture in micrometres, for the scale bar. */
  static wide(deep: number, zoom: number) { return (5200 * Math.pow(330 / 5200, deep)) / zoom }
  warm(gl: T.WebGLRenderer) { gl.compile(this.scene, this.camera) }
  dispose() { this.bits.forEach(b => b.dispose()); this.back.dispose(); this.map.dispose() }
}
