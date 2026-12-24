/** Two streams of stars passing through each other, with the real distances between them. Lengths in light-years. */
import { dice } from './galaxies'
import { program, use, type GL, type Program } from './gl'
import type { View } from './painter'

/** Stars per cubic light-year near the Sun: 0.1 per cubic parsec (RECONS, Gaia nearby stars). */
export const CROWD = 0.1 / 3.2616 ** 3
export const SUN_WIDE = 1.3914e6 / 9.4607e12
export const BOX = { long: 84, wide: 44, tall: 40 }
export const LARGEST = 1e7
const HALF = Math.round(BOX.long * BOX.wide * BOX.tall * CROWD)

type Pair = { a: number; b: number; miss: number; reach: number; y: number; z: number }
const vertex = /* glsl */`layout(location=0) in vec4 aAt; layout(location=1) in vec4 aLook; uniform vec3 uEye, uRight, uOver, uAhead; uniform vec4 uLens; uniform float uTall, uPixel; flat out vec4 vLook; flat out vec2 vPart; flat out float vSeed;
void main() { vec3 d = aAt.xyz - uEye; float z = dot(d, uAhead); gl_Position = z > .1 ? vec4(dot(d, uRight) / uLens.x + uLens.z * z, dot(d, uOver) / uLens.y + uLens.w * z, 0., z) : vec4(2., 2., 0., 1.);
  float px = aAt.w / (z * uLens.y) * uTall * .5, halo = uPixel * (aLook.w < 0. ? 3. : 10.) * clamp(pow(26. / z, 1.25), .42, 6.), size = aLook.w < 0. ? max(px * 7., halo * 3.) : max(px * 2.3, halo); vPart = vec2(px * 2. / size, clamp(px / uPixel - .8, 0., 1.)); vLook = vec4(aLook.rgb, aLook.w * smoothstep(1.5, 5., z)); vSeed = float(gl_VertexID % 97); gl_PointSize = min(size, 900.); }`
const fragment = /* glsl */`flat in vec4 vLook; flat in vec2 vPart; flat in float vSeed; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); if (r > 1.) discard;
  if (vLook.w < 0.) { float k = -vLook.w, ring = exp(-pow((r - .85 * (1. - k * .75)) * 9., 2.)) * k; o = vec4(vec3(1., .82, .55) * (exp(-r * r * 26.) * 9. * k * k + exp(-r * 4.) * k * 1.4 * (1. - r) + ring * .5), 0.); return; }
  // A point of light while it is tiny, a ball of glowing gas once it is big enough to see.
  float q = r / max(vPart.x, .001), edge = fwidth(q) + .001, inside = (1. - smoothstep(1. - edge, 1. + edge, q)) * vPart.y, mu = sqrt(max(0., 1. - q * q)); vec2 s = p / max(vPart.x, .001) / (.6 + .4 * mu) * 5. + vSeed * 7.;
  float grain = .82 + .36 * (value(s * 1.7) * .6 + value(s * 4.1) * .4); vec3 hot = mix(vLook.rgb * vLook.rgb, vec3(1.), .34 * mu * mu) * (.35 + 2.1 * mu) * grain; vec3 halo = vLook.rgb * ((exp(-r * r * 9.) * 1.6 + exp(-r * r * 60.) * 9.) * (1. - vPart.y) + .22 * pow(1. - r, 2.) * vPart.y);
  o = vec4(mix(halo, hot, inside) * vLook.w, inside * vLook.w); }`

/** Behind every star a short trace of the way it came. */
const traceVertex = /* glsl */`layout(location=0) in vec4 aAt; layout(location=1) in vec4 aLook; uniform vec3 uEye, uRight, uOver, uAhead; uniform vec4 uLens; uniform float uTall, uPixel, uLong; out vec3 vGlow; out float vSide;
void main() { float go = aLook.b > .7 ? 1. : -1., k = float(gl_VertexID >> 1 & 1), side = float(gl_VertexID & 1) * 2. - 1.; vec3 d = aAt.xyz - uEye, e = d - vec3(go * uLong, 0., 0.); float z = dot(d, uAhead), y = dot(e, uAhead); vSide = side;
  if (min(z, y) < 1.2) { gl_Position = vec4(2., 2., 0., 1.); vGlow = vec3(0.); return; }
  vec2 a = vec2(dot(d, uRight), dot(d, uOver)) / uLens.xy / z, b = vec2(dot(e, uRight), dot(e, uOver)) / uLens.xy / y, wide = vec2(uLens.x / uLens.y, 1.), run = (a - b) * wide; vec2 off = vec2(-run.y, run.x) / max(length(run), 1e-5);
  float ball = aAt.w / (z * uLens.y) * uTall * .5, thick = max(uPixel * .9 * clamp(26. / z, .7, 3.5), ball * .8) * (1. - .7 * k); gl_Position = vec4(mix(a, b, k) + uLens.zw + off * side * thick * 2. / uTall / wide, 0., 1.);
  vGlow = aLook.rgb * aLook.w * (1. - k) * .55 * smoothstep(1.5, 5., z) * clamp(30. / z, .3, 1.6) * (1. - .75 * smoothstep(2., 12., ball / uPixel)); }`
const traceFragment = /* glsl */`in vec3 vGlow; in float vSide; out vec4 o; void main() { o = vec4(vGlow * (1. - vSide * vSide), 0.); }`

/** The two crowds: places, widths in Suns and colours, and every pair that would touch if stars were a few light-years wide, closest first. */
export function crowds() {
  const n = HALF * 2, x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), size = new Float32Array(n), look = new Float32Array(n * 3), pairs: Pair[] = [], rnd = dice(91)
  for (let i = 0; i < n; i++) {
    x[i] = (rnd() - 0.5) * BOX.long; y[i] = (rnd() - 0.5) * BOX.wide; z[i] = (rnd() - 0.5) * BOX.tall
    // Most stars are smaller than the Sun.
    size[i] = 0.35 + 1.1 * rnd() ** 2.2; const warm = rnd(); look.set(i < HALF ? [0.62 + 0.2 * warm, 0.78 + 0.1 * warm, 1] : [1, 0.62 + 0.2 * warm, 0.30 + 0.25 * warm], i * 3)
  }
  for (let a = 0; a < HALF; a++) for (let b = HALF; b < n; b++) { const miss = Math.hypot(y[a] - y[b], z[a] - z[b]), reach = (size[a] + size[b]) / 2 * SUN_WIDE; if (miss < reach * LARGEST) pairs.push({ a, b, miss, reach, y: (y[a] + y[b]) / 2, z: (z[a] + z[b]) / 2 }) }
  pairs.sort((p, q) => p.miss / p.reach - q.miss / q.reach)
  /** Pairs that hit each other while the two groups pass once, with every star `times` its real size. */
  const hits = (times: number) => { let k = 0; for (const p of pairs) if (p.miss < p.reach * times) k++; else break; return k }
  return { n, x, y, z, size, look, pairs, hits }
}

export class Crossing {
  private crowd = crowds()
  private P: Program; private T: Program; private w: WebGLVertexArrayObject; private v: WebGLVertexArrayObject; private b: WebGLBuffer; private order = Array.from({ length: HALF * 2 }, (_, i) => i); private data = new Float32Array((HALF * 2 + 260) * 8)
  constructor(private gl: GL) {
    this.P = program(gl, vertex, fragment); this.v = gl.createVertexArray()!; this.b = gl.createBuffer()!; gl.bindVertexArray(this.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW)
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16) }
    this.T = program(gl, traceVertex, traceFragment); this.w = gl.createVertexArray()!; gl.bindVertexArray(this.w)
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1) }
    gl.bindVertexArray(null)
  }
  hits(times: number) { return this.crowd.hits(times) }
  /** `path` is how far the two groups have moved against each other, in light-years. */
  draw(view: View, times: number, path: number, tall: number, pixel: number) {
    const { gl, order, data } = this, { x, y, z, size, look, pairs } = this.crowd, L = BOX.long, wrap = (x: number) => x - L * Math.round(x / L), at = (i: number) => wrap(x[i] + (i < HALF ? path : -path) / 2), deep = new Float32Array(HALF * 2)
    for (let i = 0; i < HALF * 2; i++) deep[i] = (at(i) - view.eye[0]) * view.ahead[0] + (y[i] - view.eye[1]) * view.ahead[1] + (z[i] - view.eye[2]) * view.ahead[2]
    order.sort((a, b) => deep[b] - deep[a]); let n = 0
    for (const i of order) { const x = at(i), ends = Math.min(1, (L / 2 - Math.abs(x)) / 7); data.set([x, y[i], z[i], size[i] * SUN_WIDE * times / 2, look[i * 3], look[i * 3 + 1], look[i * 3 + 2], Math.max(0, ends)], n++ * 8) }
    const solid = n
    for (const p of pairs) {
      if (p.miss >= p.reach * times) break; if (n - solid >= 250) break
      const xa = at(p.a), xb = at(p.b), start = Math.sqrt((p.reach * times) ** 2 - p.miss ** 2); let gone = wrap(xa - xb) + start; if (gone < 0) gone += L; if (gone > 9 || Math.abs(xa) > L / 2 - 6) continue
      data.set([(xa + xb) / 2, p.y, p.z, Math.max(p.reach * times * 0.5, 0.12), 1, 1, 1, -Math.exp(-gone / 2.4) * Math.min(1, gone * 4 + 0.3)], n++ * 8)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 8)
    const seeing = { uEye: view.eye, uRight: view.right, uOver: view.over, uAhead: view.ahead, uLens: [...view.slope, ...view.shift], uTall: tall, uPixel: pixel }
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    use(gl, this.T, { ...seeing, uLong: 5 }); gl.bindVertexArray(this.w); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, solid)
    use(gl, this.P, seeing); gl.bindVertexArray(this.v); gl.drawArrays(gl.POINTS, 0, n); gl.bindVertexArray(null); gl.disable(gl.BLEND)
  }
}
