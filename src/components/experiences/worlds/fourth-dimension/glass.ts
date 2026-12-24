/** A solid piece of coloured glass: the cut of a hypercube, a whole cube, or a ball. Light is followed through its true faces. */
import * as T from 'three'
import { glassVectors, paintGlsl } from './colours'
import { lightGlsl, type Light } from './light'
import { ballCut, cut, type Face, type Turn } from './space'

/** Flat triangles of a cut, each corner knowing which side of the full shape its face belongs to. */
function solid(faces: Face[], g: T.BufferGeometry, room: number) {
  const pos = g.getAttribute('position') as T.BufferAttribute, side = g.getAttribute('aSide') as T.BufferAttribute; let n = 0
  for (const f of faces) for (let i = 1; i < f.points.length - 1; i++) for (const p of [f.points[0], f.points[i], f.points[i + 1]]) { if (n >= room) break; pos.setXYZ(n, p.at[0], p.at[1], p.at[2] ?? 0); side.setX(n, f.side); n++ }
  g.setDrawRange(0, n); pos.needsUpdate = true; side.needsUpdate = true
}
const bodyVertex = /* glsl */`attribute float aSide; varying vec3 vP; flat varying int vSide; void main() { vP = position; vSide = int(aSide + .5); gl_Position = projectionMatrix * viewMatrix * vec4(position + uAt, 1.); }`
/** Sides of a cube with up to four directions, cut at uCut: a set of slabs, each |N·p + O| <= H. */
const slabs = /* glsl */`
uniform vec3 uN[4]; uniform vec4 uO; uniform float uH, uBevel; uniform vec3 uGlass[8]; uniform int uSlabs;
float leave(vec3 o, vec3 d, out int side) { float best = 1e9; side = 0; for (int i = 0; i < 4; i++) { if (i >= uSlabs) break; float k = dot(uN[i], d); if (abs(k) < 1e-5) continue; float t = (sign(k) * uH - uO[i] - dot(uN[i], o)) / k; if (t < best) { best = t; side = i * 2 + (k > 0. ? 1 : 0); } } return max(best, 0.); }
vec3 outOf(int side) { return normalize(uN[side / 2]) * (side % 2 == 1 ? 1. : -1.); }
/** Normal with the sharp edges ground off, and how close the nearest edge is. */
vec3 ground(vec3 p, int side, out float edge) {
  vec3 n = outOf(side), m = n; edge = 1.;
  for (int i = 0; i < 4; i++) { if (i >= uSlabs) break; if (i == side / 2) continue; float b = dot(uN[i], p) + uO[i], s = b > 0. ? 1. : -1.; vec3 q = uN[i] * s; vec3 flatQ = q - n * dot(q, n); float l = length(flatQ); if (l < 1e-4) continue; float d = (uH - abs(b)) / l; if (d < edge) { edge = d; m = normalize(q); } }
  return normalize(mix(n, m, .5 * (1. - smoothstep(0., uBevel, edge))));
}`
const bodyFragment = /* glsl */`uniform vec3 uAt; uniform float uMilk; varying vec3 vP; flat varying int vSide;
${lightGlsl}${slabs}
void main() {
  vec3 v = normalize(vP + uAt - cameraPosition); float edge; vec3 n = ground(vP, vSide, edge), w = vP + uAt, tint = uGlass[vSide];
  float f = .04 + .96 * grazing(n, v), sun = windowLight(w) * uDay;
  vec3 c = around(w, reflect(v, n), .6) * f, through = tint * (1. - f), o = vP, d = refract(v, n, 1. / 1.5);
  for (int i = 0; i < 4; i++) {
    int side; float t = leave(o + d * 1e-4, d, side); o += d * t; float e; vec3 m = ground(o, side, e), away = refract(d, -m, 1.5); vec3 film = uGlass[side]; float seam = .35 + .65 * smoothstep(0., uBevel * .8, e);
    if (dot(away, away) < .01) { d = reflect(d, -m); through *= mix(vec3(1.), film, .35) * .96; continue; }
    float g = .04 + .96 * pow(1. - clamp(dot(d, m), 0., 1.), 5.);
    c += through * (1. - g) * film * seam * around(o + uAt, away, .8); through *= g * film; d = reflect(d, -m);
  }
  c += through * ambient(d);
  // Fine frost inside the glass catches a little light, so every face keeps its own colour in front of a dark wall.
  float lit = max(dot(n, -uSunWay), 0.) * sun; int far; float t = leave(vP - uSunWay * -1e-4, uSunWay, far);
  vec3 back = max(dot(-outOf(vSide), -uSunWay), 0.) * sun * vec3(.5);
  vec3 near = uCandleAt - w; float nl = max(dot(n, normalize(near)), 0.) * uCandle / max(dot(near, near), .01) * .05;
  c = mix(c, tint * (uSunColour * (lit * .40 + back * .20) + ambient(n) * 1.2 + uCandleColour * nl), uMilk);
  c += uSunColour * sun * min(shiny(n, v, -uSunWay, .16), 8.) * .05;
  gl_FragColor = vec4(min(c, vec3(5.)), 1.);
}`
const castFragment = /* glsl */`uniform vec3 uAt; uniform float uClip; varying vec3 vP; flat varying int vSide;${slabs}
void main() { if (vP.z + uAt.z < uClip) discard; float e; ground(vP, vSide, e); vec3 c = uGlass[vSide]; gl_FragColor = vec4(mix(vec3(.10), sqrt(c) * .5 + c * .5, smoothstep(uBevel * .25, uBevel * .6, e)), 1.); }`
export const multiply = { transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor } as const

export class Block {
  readonly mesh: T.Mesh
  readonly shade: T.Mesh
  faces: Face[] = []
  readonly at = new T.Vector3()
  private g = new T.BufferGeometry()
  private u
  constructor(light: Light, readonly directions: 3 | 4, readonly half: number) {
    const room = 240; this.g.setAttribute('position', new T.BufferAttribute(new Float32Array(room * 3), 3).setUsage(T.DynamicDrawUsage)); this.g.setAttribute('aSide', new T.BufferAttribute(new Float32Array(room), 1).setUsage(T.DynamicDrawUsage))
    this.u = { ...light.uniforms, uAt: { value: this.at }, uN: { value: [0, 1, 2, 3].map(() => new T.Vector3()) }, uO: { value: new T.Vector4() }, uH: { value: half }, uBevel: { value: half * 0.055 }, uGlass: { value: glassVectors() }, uSlabs: { value: directions }, uMilk: { value: 0.4 }, uClip: { value: -99 } }
    const vertexShader = `uniform vec3 uAt;\n${bodyVertex}`
    this.mesh = new T.Mesh(this.g, new T.ShaderMaterial({ vertexShader, fragmentShader: bodyFragment, uniforms: this.u })); this.shade = new T.Mesh(this.g, new T.ShaderMaterial({ vertexShader, fragmentShader: castFragment, uniforms: this.u, ...multiply })); this.mesh.frustumCulled = this.shade.frustumCulled = false
  }
  set milk(v: number) { this.u.uMilk.value = v }
  set clip(v: number) { this.u.uClip.value = v }
  get glass() { return this.u.uGlass.value }
  /** Slab numbers for shaders that need the same shape, such as the cut on the sheet. */
  get shape() { return { n: this.u.uN.value, o: this.u.uO.value } }
  /** For four directions `height` is where our room cuts the shape. For three it stays whole and only the turn counts. */
  set(turn: Turn, height = 0) {
    for (let i = 0; i < this.directions; i++) { this.u.uN.value[i].set(turn[0][i], turn[1][i], turn[2][i]); this.u.uO.value.setComponent(i, this.directions === 4 ? turn[3][i] * height : 0) }
    this.faces = this.directions === 4 ? cut(turn, this.half, height) : whole(turn, this.half); solid(this.faces, this.g, 240)
  }
  dispose() { this.g.dispose(); (this.mesh.material as T.Material).dispose(); (this.shade.material as T.Material).dispose() }
}
/** All six faces of an ordinary cube: the cut through the middle of a hypercube that lies along it. */
function whole(turn: Turn, half: number) { return cut([...turn.map(r => [...r, 0]), [0, 0, 0, 1]], half, 0).filter(f => f.side < 6) }

const ballFragment = /* glsl */`uniform vec3 uAt; uniform float uR, uWhole, uDepth, uBanded; varying vec3 vP;
${lightGlsl}${paintGlsl}
vec3 tintAt(vec3 p) { return paint(uBanded > .5 ? -p.z / uWhole : uDepth); }
void main() {
  vec3 w = vP + uAt, v = normalize(w - cameraPosition), n = normalize(vP), d = refract(v, n, 1. / 1.45); float f = .04 + .96 * grazing(n, v), sun = windowLight(w) * uDay;
  vec3 o = vP + d * (-2. * dot(vP, d)), m = normalize(o), away = refract(d, -m, 1.45), a = tintAt(vP), b = tintAt(o), body = sqrt(a * b);
  vec3 c = around(w, reflect(v, n), .4) * f + body * mix(a, vec3(1.), .25) * (1. - f) * around(o + uAt, away, .6);
  // Light gathered by the ball glows on the side away from the sun.
  float focus = pow(max(dot(m, uSunWay), 0.), 6.); vec3 near = uCandleAt - w; float nl = max(dot(n, normalize(near)), 0.) * uCandle / max(dot(near, near), .01) * .05;
  c += a * uSunColour * sun * (max(dot(n, -uSunWay), 0.) * .13 + focus * .10) + a * (ambient(n) * .55 + uCandleColour * nl);
  c += uSunColour * sun * min(shiny(n, v, -uSunWay, .14), 40.) * .06;
  gl_FragColor = vec4(c, 1.);
}`
/** A ball. In the room it is the cut of a ball with four directions, so all of it lies at one depth and has one colour. */
export class Ball {
  readonly mesh: T.Mesh
  readonly shade: T.Mesh
  readonly at = new T.Vector3()
  radius = 0
  private g = new T.SphereGeometry(1, 72, 48)
  private u
  constructor(light: Light, readonly whole: number, banded: boolean) {
    this.u = { ...light.uniforms, uAt: { value: this.at }, uR: { value: whole }, uWhole: { value: whole }, uDepth: { value: 0 }, uBanded: { value: banded ? 1 : 0 }, uClip: { value: -99 } }
    const vertexShader = 'uniform vec3 uAt; uniform float uR; varying vec3 vP; void main() { vP = position * uR; gl_Position = projectionMatrix * viewMatrix * vec4(vP + uAt, 1.); }'
    this.mesh = new T.Mesh(this.g, new T.ShaderMaterial({ vertexShader, fragmentShader: ballFragment, uniforms: this.u }))
    // Glass gathers the light into a bright spot and leaves a dark rim.
    this.shade = new T.Mesh(this.g, new T.ShaderMaterial({ vertexShader, uniforms: this.u, ...multiply, side: T.FrontSide, fragmentShader: `uniform vec3 uAt, uSunWay; uniform float uR, uWhole, uDepth, uBanded, uClip; varying vec3 vP;${paintGlsl}
void main() { if (vP.z + uAt.z < uClip) discard; float k = length(vP - uSunWay * dot(vP, uSunWay)) / uR; vec3 c = paint(uBanded > .5 ? -vP.z / uWhole : uDepth); gl_FragColor = vec4(mix(min(sqrt(c) * 1.25, 1.), vec3(.05), smoothstep(.45, .98, k)), 1.); }` }))
    this.mesh.frustumCulled = this.shade.frustumCulled = false
  }
  set clip(v: number) { this.u.uClip.value = v }
  set(height: number) { this.radius = this.u.uBanded.value ? this.whole : ballCut(this.whole, height); this.u.uR.value = Math.max(1e-4, this.radius); this.u.uDepth.value = -height / this.whole; this.mesh.visible = this.shade.visible = this.radius > 1e-3 }
  dispose() { this.g.dispose(); (this.mesh.material as T.Material).dispose(); (this.shade.material as T.Material).dispose() }
}
