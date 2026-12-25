/**
 * Beyond our own Galaxy, drawn one by one: the neighbours with names, and the crowd of galaxies behind them.
 * There is one rule for their light, taken from our film "From Quarks to the Universe": light falls off with the square of the distance,
 * and the longer the night, the longer the exposure. Nothing here fades in or out because the picture has reached some size.
 */
import * as T from 'three'
import { hill, smooth } from './axis'
import { PARSEC, random } from './sky'
import type { Look } from './space'
import { adding, Fill, Single } from './stage'
import table from './art/islands.json'

const MPC = PARSEC * 1e6
/** How much light of one galaxy as bright as ours reaches a picture this wide. */
export const reach = (x: number) => 10 ** (-1.03 * (Math.min(x, 25) - 25) - 1.9 * Math.max(x - 25, 0))
/** The same for things that have a surface: they do not dim with distance, only the exposure changes. The great web comes up with it. */
export const surface = (x: number) => (x < 25 ? 10 ** (1.7 * (x - 25)) : 10 ** (-0.05 * (x - 25)))

/** Seen from this far, galaxies would be specks. They are drawn larger than they are, more so the wider the picture, up to sixteen times; their places are true. */
export const swell = (x: number) => 10 ** (0.60 * Math.max(Math.min(x, 23.7) - 21.7, 0) * smooth(21.7, 22.1, x))

const LIGHT = 'vec2 light(float k) { float b = k / (1. + pow(k, .62)); return vec2(b, clamp(.84 + .55 * log2(1. + b), .84, 3.4)); }'
/** Galaxies too small to have a shape. */
class Swarm {
  private single: Single; private u: Record<string, T.IUniform>
  /** p: places, already in millions of parsecs or packed as signed roots; look: brightness and how crowded it is there. */
  constructor(p: T.BufferAttribute, look: T.BufferAttribute, packed: boolean, private behind = false) {
    const g = new T.BufferGeometry(); g.setAttribute('position', p); g.setAttribute('aLook', look)
    const m = new T.RawShaderMaterial({ glslVersion: T.GLSL3, ...adding, uniforms: { uReach: { value: new T.Vector2() }, uTilt: { value: new T.Vector2() }, uWide: { value: 1 }, uPx: { value: 1 }, uLight: { value: 1 }, uGlow: { value: 1 } },
      vertexShader: /* glsl */`in vec3 position; in vec2 aLook; uniform vec2 uReach, uTilt; uniform float uWide, uPx, uLight, uGlow; out vec3 vColour; out float vPx; ${LIGHT}
void main() { vec3 p = ${packed ? 'sign(position) * position * position * 700.' : 'position'}; float l = .02 * pow(600., aLook.x);
  ${behind ? 'float away = uWide - p.z; vec2 s = p.xy / away; float k = l * uLight * uWide * uWide / (away * away);' : 'vec2 s = (p.xy + uTilt * clamp(p.z, -4. * uWide, .8 * uWide)) / uWide; float k = l * uLight;'}
  vec2 b = light(k * 2.); gl_Position = vec4(s * 2. / uReach, 0., 1.); float w = clamp(.10 + .85 * aLook.y + .15 * step(1.2, l), 0., 1.); vColour = mix(vec3(.60, .66, 1.), vec3(1., .68, .34), w) * b.x * uGlow; vPx = b.y * uPx; gl_PointSize = max(vPx * 5., 3.); if (b.x < .004) gl_Position = vec4(3., 3., 3., 1.); }`,
      fragmentShader: 'precision highp float; in vec3 vColour; in float vPx; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; o = vec4(vColour * (exp(-d * d * 18.) + .10 * exp(-d * d * 4.) * (1. - d)), 0.); }' })
    this.u = m.uniforms; this.single = new Single(new T.Points(g, m))
  }
  draw(gl: T.WebGLRenderer, l: Look, glow = 1) { if (glow < 0.003) return; const u = this.u; u.uReach.value.set(l.ax, l.ay); u.uTilt.value.set(...l.tilt); u.uWide.value = l.f / MPC; u.uPx.value = l.px; u.uLight.value = this.behind ? reach(l.x) * 24 : reach(l.x); u.uGlow.value = glow; this.single.draw(gl) }
  dispose() { this.single.dispose() }
}

/** The neighbours: each lies in its own plane, tilted as it was measured, and is as large as it is. Too small for a shape, it becomes a dot with the same light. */
class Islands {
  private single: Single; private u: Record<string, T.IUniform>
  constructor(rows: number[][]) {
    const g = new T.InstancedBufferGeometry(), add = (name: string, from: number, n: number) => g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(from, from + n))), n))
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); add('aAt', 0, 3); add('aKind', 3, 3); add('aLong', 6, 3); add('aWide', 9, 3); g.instanceCount = rows.length
    const m = new T.RawShaderMaterial({ glslVersion: T.GLSL3, ...adding, uniforms: { uReach: { value: new T.Vector2() }, uTilt: { value: new T.Vector2() }, uWide: { value: 1 }, uPx: { value: 1 }, uHalf: { value: 450 }, uLight: { value: 1 }, uSwell: { value: 1 }, uOurs: { value: 0 } }, side: T.DoubleSide,
      vertexShader: /* glsl */`in vec3 position, aAt, aKind, aLong, aWide; uniform vec2 uReach, uTilt; uniform float uWide, uPx, uHalf, uLight, uSwell, uOurs; out vec2 vP; out vec3 vDot; out float vShape, vKind, vSeed, vShown, vFull; ${LIGHT}
void main() { float wide = aKind.x * (aKind.y > 2.5 && aKind.y < 3.5 ? sqrt(uSwell) : uSwell) / uWide, R = wide * uHalf; vShape = smoothstep(1.4, 4.5, R); vec2 b = light(aKind.z * uLight * 2.); float dotR = b.y * uPx * 2.5; vP = position.xy * 1.25; vKind = aKind.y; vFull = .22 + .78 * smoothstep(-3.2, -.8, log2(aKind.z) * .30103); vSeed = aAt.x * 37. + aAt.y * 91.; vShown = aKind.y > 3.5 ? uOurs : 1.;
  vec2 at = (aAt.xy + uTilt * clamp(aAt.z, -4. * uWide, .8 * uWide)) / uWide * 2.; vec2 flat_ = (aLong.xy * vP.x + aWide.xy * vP.y) * wide, round_ = vP * dotR / uHalf; gl_Position = vec4((at + mix(round_, flat_, vShape)) / uReach, 0., 1.);
  float warm = aKind.y < .5 || aKind.y > 3.5 ? .62 : aKind.y < 1.5 ? .95 : .15; vDot = mix(vec3(.60, .66, 1.), vec3(1., .72, .40), warm) * b.x; if (vShown < .003) gl_Position = vec4(3., 3., 3., 1.); }`,
      fragmentShader: /* glsl */`precision highp float; in vec2 vP; in vec3 vDot; in float vShape, vKind, vSeed, vShown, vFull; out vec4 o; float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
float many(vec2 p) { return noise(p) * .5 + noise(p * 2.1 + 7.) * .27 + noise(p * 4.3 + 3.) * .15 + noise(p * 8.7 + 1.) * .08; }
void main() { float r = length(vP); vec3 c = vec3(0.); if (r > 1.25) discard; float rim = 1. - smoothstep(.85, 1.25, r);
  if (vShape > 0.) { vec3 old = vec3(1., .74, .44), young = vec3(.40, .62, 1.), pink = vec3(1., .30, .44); vec2 q = vP; float s = vSeed;
    if (vKind < .5 || vKind > 3.5) { float a = atan(q.y, q.x), th = log(max(r, .02)) / .30 - a, arm = pow(.5 + .5 * cos(2. * th + s + 2.4 * (many(q * 3. + s) - .5)), 2.2) * smoothstep(.10, .28, r), disc = exp(-r / .30); float bits = many(q * 9. + s); c = old * (disc * .62 + exp(-r * r / .010) * 1.7) + young * disc * arm * (1.3 + 3. * bits * bits) + pink * disc * arm * smoothstep(.62, .80, noise(q * 13. + s)) * .9; c *= 1. - .45 * smoothstep(.48, .75, many(q * 5. - s)) * smoothstep(.1, .3, r); }
    else if (vKind < 1.5) c = old * (exp(-pow(r / .11, .75)) * 2.4);
    else if (vKind < 2.5) { float n = many(q * 4. + s); c = (young * .75 + old * .30) * exp(-r * r / .20) * smoothstep(.25, .75, n) * 1.5 + pink * smoothstep(.66, .82, noise(q * 8. + s)) * exp(-r * r / .3) * .5; }
    // The two Clouds of Magellan: a bar of old stars, knots of young ones around it.
    else { float n = many(q * 5. + s), bar = exp(-q.x * q.x / .16 - (q.y + .06) * (q.y + .06) / .013), disc = exp(-r / .30); c = old * (bar * .9 + disc * .55 * (.5 + n)) + young * disc * smoothstep(.40, .78, many(q * 7. + 9.)) * 2.1 + pink * (exp(-dot(q - vec2(.38, .22), q - vec2(.38, .22)) / .0016) * 1.3 + smoothstep(.70, .86, noise(q * 15.)) * disc * .8); }
    c *= rim * 1.35 * vFull; }
  float d = r / 1.25; c = mix(vDot * (exp(-d * d * 18.) + .10 * exp(-d * d * 4.) * (1. - d)), c, vShape); o = vec4(c * vShown, 0.); }` })
    this.u = m.uniforms; this.single = new Single(new T.Mesh(g, m))
  }
  draw(gl: T.WebGLRenderer, l: Look) { const u = this.u, size = gl.getDrawingBufferSize(new T.Vector2()); u.uReach.value.set(l.ax, l.ay); u.uTilt.value.set(...l.tilt); u.uWide.value = l.f / MPC; u.uPx.value = l.px; u.uHalf.value = Math.min(size.x / l.ax, size.y / l.ay) / 2; u.uLight.value = reach(l.x); u.uSwell.value = swell(l.x); u.uOurs.value = smooth(23.35, 23.9, l.x); this.single.draw(gl) }
  dispose() { this.single.dispose() }
}

export class Far {
  private crowd: Swarm | null = null; private islands = new Islands(table as number[][]); private deep: Swarm; private night: Fill; private asked = false; private gone = false
  constructor(private gl: T.WebGLRenderer, private base: string, light: boolean) {
    // What lies far behind our neighbours. Made up: it is only there so that the night has a depth.
    const r = random(41), n = light ? 700 : 1100, p = new Float32Array(n * 3), look = new Float32Array(n * 2), knots = Array.from({ length: 60 }, () => [(r() - 0.5) * 2.6, (r() - 0.5) * 2.6, 45 + 260 * r() ** 0.7])
    for (let i = 0; i < n; i++) { const k = knots[Math.floor(r() * knots.length)], z = r() < 0.45 ? k[2] : 45 + 260 * r() ** 0.7, loose = z === k[2] ? 0.09 : 0; p[i * 3] = (loose ? k[0] + (r() + r() - 1) * loose : (r() - 0.5) * 2.6) * z; p[i * 3 + 1] = (loose ? k[1] + (r() + r() - 1) * loose : (r() - 0.5) * 2.6) * z; p[i * 3 + 2] = -z; look[i * 2] = 0.45 + 0.5 * r(); look[i * 2 + 1] = loose ? 0.4 + 0.5 * r() : 0.6 * r() }
    this.deep = new Swarm(new T.BufferAttribute(p, 3), new T.BufferAttribute(look, 2), false, true)
    this.night = new Fill('uniform vec3 uNight; void main() { o = vec4(uNight, 0.); }', { uNight: { value: new T.Vector3() } }, adding)
  }
  /** The dots take as much room as a small picture, so they are only fetched when they are about to be needed. */
  private async load() { this.asked = true; try { const r = await fetch(`${this.base}galaxies.bin`); if (!r.ok) throw new Error('galaxies'); const data = await r.arrayBuffer(); if (this.gone) return; const n = data.byteLength / 8, a = new Int16Array(data), b = new Uint8Array(data), p = new Int16Array(n * 3), look = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { p.set(a.subarray(i * 4, i * 4 + 3), i * 3); look[i * 2] = b[i * 8 + 6]; look[i * 2 + 1] = b[i * 8 + 7] } this.crowd = new Swarm(new T.BufferAttribute(p, 3, true), new T.BufferAttribute(look, 2, true), true) } catch { window.setTimeout(() => { this.asked = false }, 4000) } }
  draw(l: Look) {
    const { x } = l; if (x > 16 && !this.asked) void this.load(); if (x < 19.4) return
    const dark = hill(19.4, 21.4, 26.2, 26.9, x); this.night.u.uNight.value.set(0.0024 * dark, 0.0026 * dark, 0.0080 * dark); this.night.draw(this.gl)
    if (x > 20.6 && x < 24.4) this.deep.draw(this.gl, l, 0.42 * hill(20.7, 21.9, 23.3, 24.1, x))
    if (x > 21 && x < 26) this.islands.draw(this.gl, l)
    if (x > 22.4 && x < 26.8) this.crowd?.draw(this.gl, l)
  }
  dispose() { this.gone = true; this.crowd?.dispose(); this.islands.dispose(); this.deep.dispose(); this.night.dispose() }
}
