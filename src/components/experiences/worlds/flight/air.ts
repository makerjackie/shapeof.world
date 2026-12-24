/**
 * A sheet of moving air around a slice of wing, worked out live on the graphics card.
 *
 * Lattice Boltzmann, nine directions, with the entropic collision of Karlin, Bösch & Chikatamarla (Phys. Rev. E 90, 2014),
 * which stays steady when the air is thin. Cells that the wing covers only in part push back in part (Noble & Torczynski 1998),
 * so a tilted wing has a smooth edge.
 *
 * Every bit of air carries two labels that travel with it: how high it came in, and how long ago. All colours are painted from these.
 */
import * as T from 'three'
import { MAP } from './shapes'

const quad = /* glsl */`in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }`
/** Where a cell lies in the wing's own frame, and how much of it the wing fills. */
const wing = /* glsl */`
uniform sampler2D uMap; uniform vec2 uAt, uTurn; uniform float uChord, uSpin, uPivot;
const vec4 MAPPED = vec4(${MAP.left}, ${MAP.bottom.toFixed(3)}, ${MAP.width}, ${MAP.height});
vec2 inWing(vec2 p) { vec2 r = (p - uAt) / uChord; return vec2(uPivot + r.x * uTurn.x - r.y * uTurn.y, r.x * uTurn.y + r.y * uTurn.x); }
float away(vec2 q) { vec2 m = (q - MAPPED.xy) / MAPPED.zw, o = max(max(-m, m - 1.), 0.) * MAPPED.zw; return texture(uMap, clamp(m, .002, .998)).r + length(o); }`
const lattice = /* glsl */`
const float W0 = 4. / 9., W1 = 1. / 9., W2 = 1. / 36.;
vec2 wall(vec2 p) { vec2 r = p - uAt; return vec2(r.y, -r.x) * uSpin; }`

/** Air comes to each cell from its nine neighbours. */
const pull = /* glsl */`
ivec2 p = ivec2(gl_FragCoord.xy);
#define A(x, y) texelFetch(uA, p - ivec2(x, y), 0)
#define B(x, y) texelFetch(uB, p - ivec2(x, y), 0)
float g0 = A(0, 0).x, g1 = A(1, 0).y, g2 = A(0, 1).z, g3 = A(-1, 0).w, g4 = B(0, -1).x, g5 = B(1, 1).y, g6 = B(-1, 1).z, g7 = B(-1, -1).w, g8 = texelFetch(uC, p - ivec2(1, -1), 0).x;`

const stepper = /* glsl */`precision highp float; precision highp sampler2D;
uniform sampler2D uA, uB, uC; uniform ivec2 uSize; uniform float uSpeed, uBeta, uStir, uSkin, uEddy;
layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; layout(location = 2) out vec4 c;
${wing}${lattice}
void still(float d, vec2 u, out vec4 ea, out vec4 eb, out float e8) {
  float r = 1. + d, q = 1.5 * dot(u, u), s = u.x + u.y, m = u.x - u.y; vec4 k = vec4(u.x, u.y, -u.x, -u.y), l = vec4(s, -m, -s, m);
  vec4 near = W1 * (d + r * (3. * k + 4.5 * k * k - q)), far = W2 * (d + r * (3. * l + 4.5 * l * l - q));
  ea = vec4(W0 * (d - r * q), near.xyz); eb = vec4(near.w, far.xyz); e8 = far.w;
}
void main() {
  vec2 at = gl_FragCoord.xy; ivec2 here = ivec2(at); vec4 ea, eb; float e8;
  if ((here.y == 0 || here.y == uSize.y - 1) && here.x > 0) {
    // Floor and ceiling are mirrors.
    here.y += here.y == 0 ? 1 : -1; a = texelFetch(uA, here, 0); b = texelFetch(uB, here, 0); c = texelFetch(uC, here, 0);
    a.z += b.x; b.x = a.z - b.x; a.z -= b.x; float k = b.y; b.y = c.x; c.x = k; b.zw = b.wz; c.w = -c.w; return;
  }
  if (here.x == 0) { still(0., vec2(uSpeed, 0.), ea, eb, e8); a = ea; b = eb; c = vec4(e8, 0., uSpeed, 0.); return; }
  if (here.x == uSize.x - 1) { here.x--; a = texelFetch(uA, here, 0); b = texelFetch(uB, here, 0); c = texelFetch(uC, here, 0); return; }
  ${pull}
  float d = g0 + g1 + g2 + g3 + g4 + g5 + g6 + g7 + g8, r = 1. + d; vec2 u = vec2(g1 + g5 + g8 - g3 - g6 - g7, g2 + g5 + g6 - g4 - g7 - g8) / r;
  float fast = length(u); if (!(fast < .32) || !(abs(d) < .4)) { u = fast < 9. ? u / fast * .3 : vec2(uSpeed, 0.); d = abs(d) < .4 ? d : 0.; r = 1. + d; still(d, u, a, b, e8); c = vec4(e8, d, u); return; }
  still(d, u, ea, eb, e8);
  // What differs from calm air, split into shear and the rest.
  float d0 = g0 - ea.x; vec4 n = vec4(g1, g2, g3, g4) - vec4(ea.yzw, eb.x), f = vec4(g5, g6, g7, g8) - vec4(eb.yzw, e8);
  float N = (n.x + n.z - n.y - n.w) * .25, P = (f.x + f.z - f.y - f.w) * .25;
  vec4 sn = vec4(N, -N, N, -N), sf = vec4(P, -P, P, -P), hn = n - sn, hf = f - sf;
  vec4 wn = 1. / max(W1 + vec4(ea.yzw, eb.x), .001), wf = 1. / max(W2 + vec4(eb.yzw, e8), .0002);
  float mixed = dot(sn * hn, wn) + dot(sf * hf, wf), rest = d0 * d0 / (W0 + ea.x) + dot(hn * hn, wn) + dot(hf * hf, wf), beta = uBeta;
  // Whirls smaller than a cell are felt as extra thickness (Smagorinsky 1963).
  float loose = .5 / beta, thick = .5 * (loose + sqrt(loose * loose + uEddy * length(vec2(N, P)) * 2.83)); beta = .5 / thick;
  // The outer rim soaks up sound before it can bounce back.
  vec2 rim = min(at, vec2(uSize) - at) / vec2(uSize); float soak = smoothstep(.07, 0., rim.x);
  beta = mix(beta, .75, soak);
  float gamma = rest < 1e-14 ? 2. : 1. / beta - (2. - 1. / beta) * mixed / rest;
  vec4 on = n * 0. + vec4(g1, g2, g3, g4) - beta * (2. * sn + gamma * hn), of = vec4(g5, g6, g7, g8) - beta * (2. * sf + gamma * hf); float o0 = g0 - beta * gamma * d0;
  float away_ = away(inWing(at)) * uChord, cover = clamp(.5 - away_, 0., 1.);
  if (cover > 0.) {
    vec2 v = wall(at);
    vec4 kn = 6. * W1 * r * vec4(v.x, v.y, -v.x, -v.y), kf = 6. * W2 * r * vec4(v.x + v.y, v.y - v.x, -v.x - v.y, v.x - v.y);
    on = mix(on, vec4(g3, g4, g1, g2) + kn, cover); of = mix(of, vec4(g7, g8, g5, g6) + kf, cover); o0 = mix(o0, g0, cover);
    u = mix(u, v, cover);
    // Deep inside nothing moves.
    if (away_ < -1.) { on = of = vec4(0.); o0 = 0.; d = 0.; }
  }
  else if (away_ < uSkin) {
    // On a real wing the skin of air next to it is full of tiny whirls that keep bringing in fast air from outside. They are far
    // too small for these cells, so the slow air near the wing is pulled along by the air just outside the skin instead.
    vec2 q = inWing(at); float e = .008; vec2 k = vec2(away(q + vec2(e, 0.)) - away(q - vec2(e, 0.)), away(q + vec2(0., e)) - away(q - vec2(0., e))); k = vec2(k.x * uTurn.x + k.y * uTurn.y, -k.x * uTurn.y + k.y * uTurn.x); k /= max(length(k), 1e-5);
    vec2 out_ = texelFetch(uC, ivec2(at + k * (uSkin * 1.25 - away_)), 0).zw, along = vec2(k.y, -k.x), v = wall(at); if (along.x < 0.) along = -along;
    float want = dot(out_ - v, along) * pow(clamp(away_ / uSkin, .02, 1.), .15), got = dot(u - v, along);
    if (want > got) { vec2 w = u + along * (want - got) * uStir; vec4 fa, fb, la, lb; float f8, l8; still(d, w, fa, fb, f8); still(d, u, la, lb, l8); o0 += fa.x - la.x; on += vec4(fa.yzw, fb.x) - vec4(la.yzw, lb.x); of += vec4(fb.yzw, f8) - vec4(lb.yzw, l8); u = w; }
  }
  vec4 fa, fb; float f8; still(0., vec2(uSpeed, 0.), fa, fb, f8); soak *= .03;
  a = mix(vec4(o0, on.xyz), fa, soak); b = mix(vec4(on.w, of.xyz), fb, soak); c = vec4(mix(of.w, f8, soak), d, u);
}`

const labeller = /* glsl */`precision highp float; precision highp sampler2D;
uniform sampler2D uLabel, uC; uniform vec2 uSize, uFine; uniform float uSteps, uAge; out vec4 o;
${wing}
vec2 wind(vec2 p) { return texture(uC, p / uSize).zw; }
/** Smooth reading between texels; keeps thin bands thin for a long time. */
vec2 read(vec2 p) {
  vec2 x = p / uSize * uFine, k = floor(x - .5) + .5, f = x - k, w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 m = (k + w2 / w12) / uFine, l = (k - 1.) / uFine, n = (k + 2.) / uFine;
  vec2 s = texture(uLabel, vec2(m.x, l.y)).xy * w12.x * w0.y + texture(uLabel, vec2(l.x, m.y)).xy * w0.x * w12.y + texture(uLabel, m).xy * w12.x * w12.y + texture(uLabel, vec2(n.x, m.y)).xy * w3.x * w12.y + texture(uLabel, vec2(m.x, n.y)).xy * w12.x * w3.y;
  s /= w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  ivec2 i = ivec2(k - .5), e = ivec2(uFine) - 1; vec2 a = texelFetch(uLabel, clamp(i, ivec2(0), e), 0).xy, b = texelFetch(uLabel, clamp(i + ivec2(1, 0), ivec2(0), e), 0).xy, c = texelFetch(uLabel, clamp(i + ivec2(0, 1), ivec2(0), e), 0).xy, d = texelFetch(uLabel, clamp(i + 1, ivec2(0), e), 0).xy;
  return clamp(s, min(min(a, b), min(c, d)), max(max(a, b), max(c, d)));
}
void main() {
  vec2 p = gl_FragCoord.xy / uFine * uSize; vec2 q = inWing(p); float d = away(q) * uChord;
  if (uAge < 0.) { o = vec4(0., 0., 0., 1.); return; }
  vec2 place = p;
  if (d < 1.2) {
    // Under the skin, copy the nearest air outside, so that nothing old seeps out.
    float e = .01; vec2 k = vec2(away(q + vec2(e, 0.)) - away(q - vec2(e, 0.)), away(q + vec2(0., e)) - away(q - vec2(0., e))); k = vec2(k.x * uTurn.x + k.y * uTurn.y, -k.x * uTurn.y + k.y * uTurn.x); k /= max(length(k), 1e-5);
    p += k * (1.7 - d);
  }
  vec2 half_ = p - wind(p) * uSteps * .5, from = p - wind(half_) * uSteps;
  // Kept as shifts from where undisturbed air would be: small numbers, so that rounding does not show.
  o = vec4((from.x < 1. ? vec2(0.) : read(from)) + vec2(from.y - place.y, uAge * uChord - (place.x - from.x)) / uChord, 0., 1.);
}`

const BLOCK = 16
/** Adds up the push of the air on the wing, block by block. */
const weigher = /* glsl */`precision highp float; precision highp sampler2D;
uniform sampler2D uA, uB, uC, uD, uE, uF; uniform ivec2 uFrom; out vec4 o;
${wing}${lattice}
void main() {
  vec2 sum = vec2(0.), side = vec2(0.); float all = 0.; ivec2 block = uFrom + ivec2(gl_FragCoord.xy) * ${BLOCK};
  for (int k = 0; k < ${BLOCK * BLOCK}; k++) {
    ivec2 p = block + ivec2(k % ${BLOCK}, k / ${BLOCK}); vec2 at = vec2(p) + .5; float d = away(inWing(at)) * uChord, cover = clamp(.5 - d, 0., 1.); if (cover <= 0. || d < -1.) continue;
    // Two steps, because air caught in the skin swings back and forth.
    float g1 = A_(1, 0).y + D_(1, 0).y, g2 = A_(0, 1).z + D_(0, 1).z, g3 = A_(-1, 0).w + D_(-1, 0).w, g4 = B_(0, -1).x + E_(0, -1).x, g5 = B_(1, 1).y + E_(1, 1).y, g6 = B_(-1, 1).z + E_(-1, 1).z, g7 = B_(-1, -1).w + E_(-1, -1).w, g8 = C_(1, -1).x + F_(1, -1).x;
    sum += cover * vec2(g1 + g5 + g8 - g3 - g6 - g7, g2 + g5 + g6 - g4 - g7 - g8);
  }
  o = vec4(sum, 0., 1.);
}`.replace(/([A-F])_\(([^)]*)\)/g, 'texelFetch(u$1, p - ivec2($2), 0)')

export type AirOptions = { width: number; height: number; /** Cells along the wing from front to back. */ chord: number; /** Where the wing turns, as a share of the sheet. */ at: [number, number]; /** Label texels per cell. */ fine: number; viscosity?: number }
export class Air {
  readonly width: number
  readonly height: number
  readonly chord: number
  readonly at: T.Vector2
  /** Cells per step. Sound goes at 0.58, so this is well below it. */
  readonly speed = 0.1
  /** Nose up, in radians. */
  angle = 0
  /** Lift and drag, as shares of half ρU² per chord; smoothed over about a third of a wing length. */
  lift = 0
  drag = 0
  raw: [number, number] = [0, 0]
  /** Wing lengths that the free air has gone since the start. */
  clock = 0
  readonly map: T.DataTexture
  private now: T.WebGLRenderTarget
  private next: T.WebGLRenderTarget
  private ink: T.WebGLRenderTarget
  private wet: T.WebGLRenderTarget
  private scale: T.WebGLRenderTarget
  private from = new T.Vector2()
  private stepping: T.RawShaderMaterial
  private labelling: T.RawShaderMaterial
  private weighing: T.RawShaderMaterial
  private scene = new T.Scene()
  private camera = new T.Camera()
  private mesh: T.Mesh
  private was = 0
  private waiting = false
  private weighed = 0
  private gone = false
  readonly shared: Record<'uMap' | 'uAt' | 'uTurn' | 'uChord' | 'uSpin' | 'uPivot', T.IUniform>

  constructor(private gl: T.WebGLRenderer, { width, height, chord, at, fine, viscosity = 6e-4 }: AirOptions) {
    this.width = width; this.height = height; this.chord = chord; this.at = new T.Vector2(at[0] * width, at[1] * height)
    const context = gl.getContext(), full = !!context.getExtension('EXT_color_buffer_float'), smooth = !!context.getExtension('OES_texture_float_linear'), type = full ? T.FloatType : T.HalfFloatType
    const sheet = () => { const t = new T.WebGLRenderTarget(width, height, { count: 3, type, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false, generateMipmaps: false }); if (smooth || !full) t.textures[2].minFilter = t.textures[2].magFilter = T.LinearFilter; return t }
    const labels = () => new T.WebGLRenderTarget(Math.round(width * fine), Math.round(height * fine), { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false })
    this.now = sheet(); this.next = sheet(); this.ink = labels(); this.wet = labels()
    const reach = Math.ceil((chord * 1.5) / BLOCK); this.scale = new T.WebGLRenderTarget(reach, reach, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }); this.from.set(Math.max(1, Math.round(this.at.x - (reach * BLOCK) / 2)), Math.max(1, Math.round(this.at.y - (reach * BLOCK) / 2)))
    this.map = new T.DataTexture(new Float32Array(MAP.w * MAP.h).fill(1), MAP.w, MAP.h, T.RedFormat, T.FloatType)
    if (smooth) this.map.minFilter = this.map.magFilter = T.LinearFilter
    this.shared = { uMap: { value: this.map }, uAt: { value: this.at }, uTurn: { value: new T.Vector2(1, 0) }, uChord: { value: chord }, uSpin: { value: 0 }, uPivot: { value: 0.35 } }
    const make = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: quad, fragmentShader, uniforms: { ...this.shared, ...uniforms }, depthTest: false, depthWrite: false })
    const state = () => ({ uA: { value: null }, uB: { value: null }, uC: { value: null } })
    this.stepping = make(stepper, { ...state(), uSize: { value: [width, height] }, uSpeed: { value: this.speed }, uBeta: { value: 1 / (6 * viscosity + 1) }, uStir: { value: 0 }, uSkin: { value: 0 }, uEddy: { value: 0 } })
    this.labelling = make(labeller, { uLabel: { value: null }, uC: { value: null }, uSize: { value: new T.Vector2(width, height) }, uFine: { value: new T.Vector2(this.ink.width, this.ink.height) }, uSteps: { value: 0 }, uAge: { value: -1 } })
    this.weighing = make(weigher, { ...state(), uD: { value: null }, uE: { value: null }, uF: { value: null }, uFrom: { value: this.from } })
    const geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.mesh = new T.Mesh(geometry, this.stepping); this.mesh.frustumCulled = false; this.scene.add(this.mesh)
    this.reset()
  }
  /** How strongly, and how far out as a share of the wing, the skin of air is stirred; and how much small whirls thicken the air. */
  tune({ stir, skin, eddy }: { stir: number; skin: number; eddy: number }) { const u = this.stepping.uniforms; u.uStir.value = stir; u.uSkin.value = skin * this.chord; u.uEddy.value = eddy }
  /** Labels, in wing lengths: x how much higher this air came in than it is now, y how much later it is than undisturbed air. */
  get labels() { return this.ink.texture }
  /** x, y: spare; z, w: velocity in cells per step. */
  get flow() { return this.now.textures[2] }
  setShape(map: Float32Array) { (this.map.image.data as unknown as Float32Array).set(map); this.map.needsUpdate = true }
  /** Calm air everywhere, moving straight. */
  reset() {
    const w = [4 / 9, 1 / 9, 1 / 36], u = this.speed, q = 1.5 * u * u, e = (k: number, s: number) => w[s] * (3 * k + 4.5 * k * k - q), sheet = this.now
    const colours = [new T.Vector4(-w[0] * q, e(u, 1), e(0, 1), e(-u, 1)), new T.Vector4(e(0, 1), e(u, 2), e(-u, 2), e(-u, 2)), new T.Vector4(e(u, 2), 0, u, 0)]
    const fill = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: quad, fragmentShader: 'precision highp float; uniform vec4 a0, b0, c0; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; layout(location = 2) out vec4 c; void main() { a = a0; b = b0; c = c0; }', uniforms: { a0: { value: colours[0] }, b0: { value: colours[1] }, c0: { value: colours[2] } }, depthTest: false, depthWrite: false })
    this.draw(fill, sheet); this.draw(fill, this.next); fill.dispose(); this.clock = this.weighed = 0; this.was = this.angle; this.labelling.uniforms.uAge.value = -1; this.label(0)
  }
  private draw(material: T.Material, target: T.WebGLRenderTarget) { this.mesh.material = material; const old = this.gl.getRenderTarget(); this.gl.setRenderTarget(target); this.gl.render(this.scene, this.camera); this.gl.setRenderTarget(old) }
  private turn(angle: number) { (this.shared.uTurn.value as T.Vector2).set(Math.cos(angle), Math.sin(angle)) }
  /** Moves the air on. The wing turns smoothly from where it was to `angle`. */
  run(steps: number) {
    const u = this.stepping.uniforms, by = this.angle - this.was; this.shared.uSpin.value = steps ? by / steps : 0
    for (let k = 0; k < steps; k++) {
      this.turn(this.was + (by * (k + 1)) / steps); const [a, b, c] = this.now.textures; u.uA.value = a; u.uB.value = b; u.uC.value = c
      this.draw(this.stepping, this.next); const t = this.now; this.now = this.next; this.next = t
    }
    this.was = this.angle; this.shared.uSpin.value = 0; this.turn(this.angle); if (steps) this.label(steps)
  }
  private label(steps: number) {
    const u = this.labelling.uniforms, age = (steps * this.speed) / this.chord; u.uLabel.value = this.ink.texture; u.uC.value = this.flow; u.uSteps.value = steps; if (steps) u.uAge.value = age
    this.draw(this.labelling, this.wet); const t = this.ink; this.ink = this.wet; this.wet = t; this.clock += age
  }
  /** Asks for the push on the wing; the answer comes a few frames later, so nothing has to wait. `rate`: how fast the smoothed reading follows, per wing length of air gone by. */
  weigh(rate = 2.2) {
    if (this.waiting || this.gone) return
    const smooth = 1 - Math.exp(-Math.max(0, this.clock - this.weighed) * rate); this.weighed = this.clock
    const u = this.weighing.uniforms, [a, b, c] = this.now.textures, [d, e, f] = this.next.textures; u.uA.value = a; u.uB.value = b; u.uC.value = c; u.uD.value = d; u.uE.value = e; u.uF.value = f; this.draw(this.weighing, this.scale); this.waiting = true
    const n = this.scale.width, out = new Float32Array(n * n * 4)
    this.gl.readRenderTargetPixelsAsync(this.scale, 0, 0, n, n, out).then(() => {
      let x = 0, y = 0; for (let k = 0; k < out.length; k += 4) { x += out[k]; y += out[k + 1] }
      const q = 0.5 * this.speed ** 2 * this.chord; if (!Number.isFinite(x + y)) return
      this.raw = [x / q, y / q]; this.drag += (this.raw[0] - this.drag) * smooth; this.lift += (this.raw[1] - this.lift) * smooth
    }, () => {}).finally(() => { this.waiting = false })
  }
  dispose() { this.gone = true; for (const t of [this.now, this.next, this.ink, this.wet, this.scale]) t.dispose(); this.map.dispose(); this.stepping.dispose(); this.labelling.dispose(); this.weighing.dispose(); this.mesh.geometry.dispose() }
}
