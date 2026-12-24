/** Glowing lava thrown into the air, and lightning in the ash. */
import * as T from 'three'
import { VENT } from './land'
import { adding } from './stage'

const G = 0.0098
const shader = (vertexShader: string, fragmentShader: string, uniforms: Record<string, T.IUniform>) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: `precision highp float; uniform mat4 projectionMatrix, viewMatrix; ${vertexShader}`, fragmentShader: `precision highp float; precision highp sampler3D; out vec4 o; ${fragmentShader}`, uniforms, depthTest: true, side: T.DoubleSide, ...adding })
const quads = (free: { dispose(): void }[]) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('corner', new T.BufferAttribute(new Float32Array([-1, 0, 1, 0, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); free.push(g); return g }

/** Every clot flies like a thrown stone; its place at any moment is worked out from the clock. */
export class Fountain {
  readonly group = new T.Group()
  /** Height in kilometres, how much it comes in separate bursts, share of the clots in use. */
  readonly uniforms = { uTime: { value: 0 }, uHigh: { value: 0.4 }, uBurst: { value: 0 }, uShare: { value: 1 }, uSpread: { value: 0.16 }, uPixel: { value: 1000 }, uGain: { value: 1 }, uNoise: { value: null as T.Texture | null }, uEye: { value: new T.Vector3() } }
  private free: { dispose(): void }[] = []
  constructor(noise: T.Texture, count: number) {
    this.uniforms.uNoise.value = noise; const u = this.uniforms
    const flight = /* glsl */`uniform float uTime, uHigh, uBurst, uShare, uSpread, uPixel, uGain; uniform vec3 uEye;
float hash(float n) { return fract(sin(n * 91.345 + 3.1) * 47453.5453); }
/** Where clot number id is; w is its age as a share of the flight. */
vec4 thrown(float id, float late, out vec3 v, out float t, out float on) {
  float a = hash(id), b = hash(id + .37), c = hash(id + .71), d = hash(id + .13); float slot = floor(a * 5.) / 5. + b * .035; float phase = mix(a + b, slot, uBurst); float top = uHigh * mix(.22 + .78 * c, .35 + .65 * c, uBurst), T = 2.5 * sqrt(2. * top / ${G}); float beat = uTime * 1.5 / T + phase, turn = floor(beat); t = max((beat - turn) * T - late, 0.); float r2 = hash(id * 1.7 + turn * .618);
  float angle = 6.2831853 * hash(id * 3.1 + turn * .77), lean = uSpread * (.12 + 1.2 * r2 * r2) * (1. + uBurst * 1.6); float up = sqrt(2. * ${G} * top) * cos(lean); v = vec3(cos(angle) * tan(lean) * up, up, sin(angle) * tan(lean) * up); vec3 p = vec3(cos(angle), 0., sin(angle)) * .045 * sqrt(d) + vec3(0., ${(VENT + 0.03).toFixed(2)}, 0.) + v * t - vec3(0., ${(G / 2).toFixed(4)} * t * t, 0.); p.xz += vec2(.95, -.3) * .0011 * t * t * (1. - c) * .12; v.y -= ${G} * t; on = step(d, uShare);
  // It lands on the slope and lies there a while.
  float out_ = length(p.xz), ground = out_ < .34 ? ${(VENT + 0.01).toFixed(2)} + .26 * pow(out_ / .34, 2.6) : 2.63 - (out_ - .34) * .60; float down = step(p.y, ground) * step(.02, t); p.y = max(p.y, ground + .004); v *= 1. - down; return vec4(p, t / T); }`
    const add = (n: number, material: T.RawShaderMaterial) => { const g = quads(this.free), ids = new Float32Array(n); for (let k = 0; k < n; k++) ids[k] = k * 0.618034 + 1; g.setAttribute('id', new T.InstancedBufferAttribute(ids, 1)); g.instanceCount = n; const m = new T.Mesh(g, material); m.frustumCulled = false; this.free.push(material); this.group.add(m); return m }
    // Clots: short bright strokes along the way they fly.
    add(count, shader(/* glsl */`in vec2 corner; in float id; out vec2 q; out vec3 c; ${flight}
void main() { vec3 v; float t, on; vec4 p = thrown(id, 0., v, t, on); float size = .0035 + .011 * pow(hash(id + .9), 5.), hot = clamp(1.12 - p.w * mix(1.25, .62, hash(id + .9)), 0., 1.); vec3 side = normalize(cross(v + vec3(1e-6, 1e-6, 0.), p.xyz - uEye)), along = v * .55 + normalize(v + vec3(0., 1e-6, 0.)) * size * 1.5; float least = 1.1 * length(p.xyz - uEye) / uPixel, w = max(size, least); vec3 at = p.xyz + side * corner.x * w + along * (corner.y - .5); q = vec2(corner.x, corner.y * 2. - 1.);
  c = (vec3(2.6, .52, .06) * hot * hot + vec3(2.6, 1.7, .55) * pow(hot, 6.)) * min(1., size / least + .12) * on * uGain * .62; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); if (on < .5) gl_Position = vec4(2., 2., 2., 1.); }`, /* glsl */`in vec2 q; in vec3 c; void main() { float d = dot(q, q); o = vec4(c * exp(-d * 2.2) * smoothstep(1., .7, abs(q.x)) * smoothstep(1., .5, abs(q.y)), 0.); }`, u))
    // Veils: torn sheets of melt that make the core one body instead of a cloud of dots.
    add(Math.round(count * 0.05), shader(/* glsl */`in vec2 corner; in float id; out vec3 q; out vec3 c; ${flight}
void main() { vec3 v; float t, on; vec4 p = thrown(id + .5, 0., v, t, on); float hot = clamp(1.05 - p.w * 1.5, 0., 1.), size = (.022 + .05 * hash(id + .2)) * (.6 + 2.2 * p.w); vec3 side = normalize(cross(v + vec3(1e-6, 1e-6, 0.), p.xyz - uEye)), along = v * 1.5 + normalize(v + vec3(0., 1e-6, 0.)) * size * 2.; vec3 at = p.xyz + side * corner.x * size + along * (corner.y - .5); q = vec3(corner.x, corner.y * 2. - 1., hash(id));
  c = (vec3(1.9, .40, .045) * hot + vec3(2., 1.2, .3) * pow(hot, 5.)) * on * uGain * .20; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); if (on < .5) gl_Position = vec4(2., 2., 2., 1.); }`, /* glsl */`in vec3 q, c; uniform sampler3D uNoise; uniform float uTime; void main() { vec2 n = texture(uNoise, vec3(q.x * .11 + q.z * 7., q.y * .19 - uTime * .12, q.z)).rg; float d = dot(q.xy, q.xy); o = vec4(c * smoothstep(1., .1, d) * smoothstep(.38, .74, n.r + .25 * n.g - .12) * 2., 0.); }`, u))
  }
  dispose() { this.free.forEach(f => f.dispose()) }
}

type Stroke = { born: number; life: number; power: number; at: T.Vector3 }
const SEGMENTS = 260
/** Lightning: a crooked path with side branches, lit in a few quick strokes. */
export class Lightning {
  readonly mesh: T.Mesh
  /** What each bolt gives off now: place and strength. */
  readonly glow = [new T.Vector4(0, 6, 0, 0), new T.Vector4(0, 6, 0, 0)]
  private bolts: Stroke[] = [0, 1].map(() => ({ born: -9, life: 0.1, power: 0, at: new T.Vector3() }))
  private from: T.InstancedBufferAttribute
  private to: T.InstancedBufferAttribute
  private uniforms = { uPower: { value: new T.Vector2() }, uPixel: { value: 1000 }, uEye: { value: new T.Vector3() } }
  private free: { dispose(): void }[] = []
  private next = 1.4
  private turn = 0
  constructor() {
    const g = quads(this.free); this.from = new T.InstancedBufferAttribute(new Float32Array(SEGMENTS * 2 * 4), 4); this.to = new T.InstancedBufferAttribute(new Float32Array(SEGMENTS * 2 * 4), 4); for (const a of [this.from, this.to]) a.setUsage(T.DynamicDrawUsage); g.setAttribute('a', this.from); g.setAttribute('b', this.to); g.instanceCount = SEGMENTS * 2
    const m = shader(/* glsl */`in vec2 corner; in vec4 a, b; out vec2 q; out float w; uniform vec2 uPower; uniform float uPixel; uniform vec3 uEye;
void main() { vec3 p = mix(a.xyz, b.xyz, corner.y), side = normalize(cross(b.xyz - a.xyz + 1e-6, p - uEye)); float far = length(p - uEye), core = .010 * a.w, wide = max(core, 1.3 * far / uPixel) * 7.; p += side * corner.x * wide + normalize(b.xyz - a.xyz + 1e-6) * (corner.y - .5) * wide * .1; q = vec2(corner.x, 0.); w = a.w * (gl_InstanceID < ${SEGMENTS} ? uPower.x : uPower.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (w <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`, /* glsl */`in vec2 q; in float w; void main() { float d = q.x * q.x; o = vec4((vec3(6.5, 6.2, 8.) * exp(-d * 60.) + vec3(.62, .50, 1.35) * exp(-d * 7.) * smoothstep(1., .5, abs(q.x))) * w, 0.); }`, this.uniforms); this.free.push(m); this.mesh = new T.Mesh(g, m); this.mesh.frustumCulled = false
  }
  /** Sends one bolt from a place to another. */
  strike(which: number, a: T.Vector3, b: T.Vector3, now: number, power = 1, rnd = Math.random) {
    let n = which * SEGMENTS; const end = n + SEGMENTS, put = (p: T.Vector3, q: T.Vector3, w: number) => { if (n >= end) return; this.from.setXYZW(n, p.x, p.y, p.z, w); this.to.setXYZW(n, q.x, q.y, q.z, w); n++ }
    const path = (p: T.Vector3, q: T.Vector3, deep: number, w: number, crook: number) => { let line = [p, q]; for (let k = 0; k < deep; k++) { const more: T.Vector3[] = [line[0]]; for (let i = 1; i < line.length; i++) { const s = line[i - 1], e = line[i], l = s.distanceTo(e); more.push(s.clone().lerp(e, 0.42 + rnd() * 0.16).add(new T.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(l * crook)), e) } line = more } line.forEach((s, i) => { if (i) put(line[i - 1], s, w * (1 - (0.35 * i) / line.length)) }); return line }
    const main = path(a, b, 5, 1, 0.42), way = b.clone().sub(a), long = way.length(); for (let k = 0; k < 9; k++) { const at = main[3 + Math.floor(rnd() * (main.length - 6))], to = at.clone().addScaledVector(way, 0.12 + rnd() * 0.24).add(new T.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.5).multiplyScalar(long * 0.55)), twig = path(at, to, 4, 0.42 * (0.5 + rnd() * 0.5), 0.4); if (rnd() < 0.5) path(twig[8], twig[8].clone().add(new T.Vector3(rnd() - 0.5, -rnd() * 0.6, rnd() - 0.5).multiplyScalar(long * 0.2)), 3, 0.2, 0.4) }
    for (; n < end; n++) this.from.setW(n, 0); this.from.needsUpdate = this.to.needsUpdate = true; Object.assign(this.bolts[which], { born: now, life: 0.36 + rnd() * 0.3, power }); this.bolts[which].at.copy(a).lerp(b, 0.45)
  }
  /** Keeps time. often: bolts a second; spot gives the two ends of the next one. */
  tick(now: number, often: number, spot: () => [T.Vector3, T.Vector3], eye: T.Vector3, pixel: number) {
    this.uniforms.uEye.value.copy(eye); this.uniforms.uPixel.value = pixel; if (often > 0 && now > this.next) { this.turn = 1 - this.turn; const [a, b] = spot(); this.strike(this.turn, a, b, now, 0.7 + Math.random() * 0.6); this.next = now + (Math.random() < 0.3 ? 0.18 : (0.35 + Math.random() * 1.5) / often) }
    this.bolts.forEach((s, k) => { const t = (now - s.born) / s.life, flick = t < 0 || t > 1 ? 0 : (1 - t) * (0.35 + 0.65 * Math.abs(Math.sin(t * 17 + s.born * 7))) * s.power; this.uniforms.uPower.value.setComponent(k, flick); this.glow[k].set(s.at.x, s.at.y, s.at.z, flick * 1.5) })
  }
  get quiet() { return this.uniforms.uPower.value.x + this.uniforms.uPower.value.y <= 0 }
  dispose() { this.free.forEach(f => f.dispose()) }
}
