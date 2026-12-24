/** Boards of pins. Each pin is one number inside the network: the higher it stands, the larger the number. */
import * as T from 'three'

const WIDE = 256, TALL = 160
/** All pins of all boards: colour in rgb, height in a. The shader also reads the neighbours from here, for shade. */
export class Cells {
  readonly data = new Float32Array(WIDE * TALL * 4)
  readonly texture = new T.DataTexture(this.data, WIDE, TALL, T.RGBAFormat, T.FloatType)
  private x = 0
  private y = 0
  private row = 0
  constructor() { this.texture.minFilter = this.texture.magFilter = T.NearestFilter; this.texture.needsUpdate = true }
  /** Room for a map of `side` by `side` pins with an empty line around it. */
  take(side: number) {
    if (this.x + side + 2 > WIDE) { this.x = 0; this.y += this.row; this.row = 0 }
    const at = { x: this.x + 1, y: this.y + 1 }; this.x += side + 2; this.row = Math.max(this.row, side + 2)
    if (this.y + this.row > TALL) throw new Error('no room for more pins'); return at
  }
}

/** Shared by everything solid: one warm lamp at the upper left, a cool room, soft reflections. */
export const lamp = new T.Vector3(-0.52, 0.62, 0.59).normalize()
export const lit = /* glsl */`
vec3 shine(vec3 albedo, vec3 n, vec3 v, float open, float sun, float gloss) {
  vec3 l = vec3(${lamp.toArray().map(x => x.toFixed(4)).join(', ')}), h = normalize(l + v), r = reflect(-v, n);
  float nl = max(dot(n, l), 0.), nh = max(dot(n, h), 0.), edge = pow(1. - max(dot(n, v), 0.), 4.);
  vec3 room = mix(vec3(.050, .046, .050), vec3(.17, .215, .30), n.y * .5 + .5) + vec3(.05, .07, .11) * max(n.z, 0.);
  vec3 c = albedo * (nl * sun * vec3(3.1, 2.86, 2.5) + room * open * 1.35);
  float panel = smoothstep(.45, .86, dot(r, normalize(vec3(-.35, .85, .42)))) * .34 + smoothstep(.7, .96, dot(r, normalize(vec3(.95, .12, .25)))) * .5;
  c += (.045 + .55 * edge) * gloss * (pow(nh, 60.) * nl * sun * vec3(9., 8.3, 7.4) + panel * open * vec3(.55, .68, .92));
  return c;
}`

function pinShape() {
  // z: 0 is the foot, 1 the shoulder, 2 the top.
  const a = 0.455, b = 0.36, position: number[] = [], normal: number[] = [], index: number[] = [], s = Math.SQRT1_2
  const face = (points: number[][], n: number[]) => { const k = position.length / 3; for (const p of points) { position.push(...p); normal.push(...n) } index.push(k, k + 1, k + 2, k, k + 2, k + 3) }
  face([[-b, -b, 2], [b, -b, 2], [b, b, 2], [-b, b, 2]], [0, 0, 1])
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const on = (out: number, along: number, z: number) => [x * out - y * along, y * out + x * along, z]
    face([on(a, -a, 1), on(a, a, 1), on(b, b, 2), on(b, -b, 2)], [x * s, y * s, s]); face([on(a, -a, 0), on(a, a, 0), on(a, a, 1), on(a, -a, 1)], [x, y, 0])
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), index }
}
const pin = pinShape()

const vertexShader = /* glsl */`
attribute vec3 iPlace; attribute vec2 iTexel;
uniform sampler2D uCells; uniform float uTall;
varying vec3 vNormal, vWorld, vTint, vAt; varying float vLevel; varying vec2 vSide;
void main() {
  vec4 cell = texelFetch(uCells, ivec2(iTexel), 0); float top = .1 + cell.a * uTall, z = position.z < .5 ? 0. : top - (position.z < 1.5 ? .1 : 0.);
  vTint = cell.rgb; vLevel = cell.a; vSide = normal.xy; vAt = vec3(iTexel.x + .5 + position.x, iTexel.y + .5 - position.y, z);
  vec4 world = modelMatrix * vec4(iPlace.xy + position.xy * iPlace.z, z * iPlace.z, 1.);
  vWorld = world.xyz; vNormal = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * world;
}`
const fragmentShader = /* glsl */`
uniform sampler2D uCells; uniform float uTall, uGlow, uDim; uniform vec3 uBed, uLamp;
varying vec3 vNormal, vWorld, vTint, vAt; varying float vLevel; varying vec2 vSide;
${lit}
float at(vec2 p) { return .1 + texelFetch(uCells, ivec2(p), 0).a * uTall; }
void main() {
  vec3 n = normalize(vNormal), v = normalize(cameraPosition - vWorld); vec2 home = floor(vAt.xy - vec2(vSide.x, -vSide.y) * .3) + .5; float z = vAt.z, open = 1.;
  if (abs(vSide.x) + abs(vSide.y) > .9) { float next = at(home + vec2(vSide.x, -vSide.y)); open = z < next ? .06 + .1 * exp((z - next) * 2.) : mix(.3, 1., 1. - exp(next * 1.1 - z * 1.1)); }
  else {
    vec2 in01 = vAt.xy - home; float dark = 0.;
    for (int i = 0; i < 8; i++) { float a = float(i) * .7853982; vec2 d = vec2(cos(a), sin(a)); float over = max(0., at(home + sign(floor(d * 1.5 + .5))) - z), gap = .55 - dot(in01, d); dark += over / (over + .5 + 1.6 * gap); }
    open = 1. - .105 * dark;
  }
  float sun = 1.; vec3 l = uLamp; vec2 flat2 = vec2(l.x, -l.y); float run = length(flat2); flat2 /= run;
  for (int i = 1; i <= 8; i++) { float t = .32 + .52 * float(i); vec2 p = vAt.xy + flat2 * t; if (floor(p) == floor(home)) continue; sun = min(sun, smoothstep(-.34, .12, z + l.z / run * t - at(p))); }
  if (abs(vSide.x) + abs(vSide.y) > .9 && open < .2) sun = 0.;
  float up = smoothstep(.015, .32, vLevel); vec3 albedo = mix(uBed, min(vTint, vec3(.92)), up);
  vec3 c = shine(albedo, n, v, open, sun, mix(.6, 1.15, up));
  c += vTint * vLevel * vLevel * uGlow * (.35 + .65 * open);
  gl_FragColor = vec4(c * uDim, 1.);
}`

export type Block = { x: number; y: number; pitch: number; side: number }
/** One slab with one or more square maps of pins on it. */
export class Board {
  readonly group = new T.Group()
  readonly count: number
  /** Where each pin sits in the shared texture, times four. */
  readonly slots: Uint32Array
  readonly goal: Float32Array
  readonly level: Float32Array
  readonly rgb: Float32Array
  /** How fast each pin follows, per second. */
  speed = 12
  readonly uniforms: Record<string, T.IUniform>
  private geometry = new T.InstancedBufferGeometry()
  private material: T.ShaderMaterial
  readonly mesh: T.Mesh
  constructor(readonly cells: Cells, readonly blocks: readonly Block[], tall: number, glow: number) {
    const n = this.count = blocks.reduce((s, b) => s + b.side * b.side, 0), place = new Float32Array(n * 3), texel = new Float32Array(n * 2)
    this.slots = new Uint32Array(n); this.goal = new Float32Array(n); this.level = new Float32Array(n); this.rgb = new Float32Array(n * 3).fill(0.5)
    let i = 0
    for (const b of blocks) { const at = cells.take(b.side); for (let y = 0; y < b.side; y++) for (let x = 0; x < b.side; x++, i++) { place.set([b.x + (x + 0.5 - b.side / 2) * b.pitch, b.y - (y + 0.5 - b.side / 2) * b.pitch, b.pitch], i * 3); texel.set([at.x + x, at.y + y], i * 2); this.slots[i] = ((at.y + y) * WIDE + at.x + x) * 4 } }
    const g = this.geometry; g.setAttribute('position', new T.BufferAttribute(pin.position, 3)); g.setAttribute('normal', new T.BufferAttribute(pin.normal, 3)); g.setIndex(pin.index); g.setAttribute('iPlace', new T.InstancedBufferAttribute(place, 3)); g.setAttribute('iTexel', new T.InstancedBufferAttribute(texel, 2)); g.instanceCount = n
    this.uniforms = { uCells: { value: cells.texture }, uTall: { value: tall }, uGlow: { value: glow }, uBed: { value: new T.Color(0.017, 0.0225, 0.033) }, uLamp: { value: lamp.clone() }, uDim: { value: 1 } }
    this.material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms })
    this.mesh = new T.Mesh(g, this.material); this.mesh.frustumCulled = false; this.group.add(this.mesh)
  }
  /** Pins move toward their goals; returns true while anything still moves. */
  step(delta: number, now = false) {
    const { data } = this.cells, k = now ? 1 : 1 - Math.exp(-this.speed * delta); let busy = false
    for (let i = 0; i < this.count; i++) {
      const gap = this.goal[i] - this.level[i]; if (gap > 0.0008 || gap < -0.0008) { this.level[i] += gap * k; busy = true } else this.level[i] = this.goal[i]
      const s = this.slots[i]; data[s] = this.rgb[i * 3]; data[s + 1] = this.rgb[i * 3 + 1]; data[s + 2] = this.rgb[i * 3 + 2]; data[s + 3] = this.level[i]
    }
    return busy
  }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}

/** A dark slab with a rounded edge, for the pins to stand on. */
export function plate(wide: number, high: number, deep = 0.5, round = 0.35) {
  const s = new T.Shape(), x = wide / 2, y = high / 2, r = round; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y)
  const g = new T.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -deep - 0.07); return g
}
export const solid = (albedo: T.Color, gloss = 1) => new T.ShaderMaterial({
  uniforms: { uAlbedo: { value: albedo }, uGloss: { value: gloss }, uDim: { value: 1 } },
  vertexShader: /* glsl */`varying vec3 vNormal, vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; vNormal = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`uniform vec3 uAlbedo; uniform float uGloss, uDim; varying vec3 vNormal, vWorld; ${lit}
void main() { vec3 n = normalize(vNormal); gl_FragColor = vec4(shine(uAlbedo, n, normalize(cameraPosition - vWorld), 1., 1., uGloss) * uDim, 1.); }`,
})
