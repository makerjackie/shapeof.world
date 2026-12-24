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
  float px = aAt.w / (z * uLens.y) * uTall * .5, halo = uPixel * (aLook.w < 0. ? 3. : 9.) * clamp(34. / z, .45, 2.2), size = aLook.w < 0. ? max(px * 7., halo * 3.) : max(px * 2.3, halo); vPart = vec2(px * 2. / size, clamp(px / uPixel - .8, 0., 1.)); vLook = aLook; vSeed = float(gl_VertexID % 97); gl_PointSize = min(size, 900.); }`
const fragment = /* glsl */`flat in vec4 vLook; flat in vec2 vPart; flat in float vSeed; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); if (r > 1.) discard;
  if (vLook.w < 0.) { float k = -vLook.w, ring = exp(-pow((r - .85 * (1. - k * .75)) * 9., 2.)) * k; o = vec4(vec3(1., .82, .55) * (exp(-r * r * 26.) * 9. * k * k + exp(-r * 4.) * k * 1.4 * (1. - r) + ring * .5), 0.); return; }
  // A point of light while it is tiny, a ball of glowing gas once it is big enough to see.
  float q = r / max(vPart.x, .001), edge = fwidth(q) + .001, inside = (1. - smoothstep(1. - edge, 1. + edge, q)) * vPart.y, mu = sqrt(max(0., 1. - q * q)); vec2 s = p / max(vPart.x, .001) / (.6 + .4 * mu) * 5. + vSeed * 7.;
  float grain = .82 + .36 * (value(s * 1.7) * .6 + value(s * 4.1) * .4); vec3 hot = mix(vLook.rgb, vec3(1.), .25 * mu) * (.30 + .85 * mu) * grain; vec3 halo = vLook.rgb * ((exp(-r * r * 9.) * 1.6 + exp(-r * r * 60.) * 9.) * (1. - vPart.y) + .22 * pow(1. - r, 2.) * vPart.y);
  o = vec4(mix(halo, hot, inside) * vLook.w, inside * vLook.w); }`

export class Crossing {
  readonly count = HALF * 2
  private y = new Float32Array(HALF * 2); private z = new Float32Array(HALF * 2); private x = new Float32Array(HALF * 2); private size = new Float32Array(HALF * 2); private look = new Float32Array(HALF * 6)
  /** Every pair that would touch if stars were a few light-years wide, closest first. */
  private pairs: Pair[] = []
  private P: Program; private v: WebGLVertexArrayObject; private b: WebGLBuffer; private order = Array.from({ length: HALF * 2 }, (_, i) => i); private data = new Float32Array((HALF * 2 + 260) * 8)
  constructor(private gl: GL) {
    const rnd = dice(91)
    for (let i = 0; i < HALF * 2; i++) {
      this.x[i] = (rnd() - 0.5) * BOX.long; this.y[i] = (rnd() - 0.5) * BOX.wide; this.z[i] = (rnd() - 0.5) * BOX.tall
      // Most stars are smaller than the Sun.
      const wide = this.size[i] = 0.35 + 1.1 * rnd() ** 2.2, warm = rnd(); this.look.set(i < HALF ? [0.62 + 0.2 * warm, 0.78 + 0.1 * warm, 1] : [1, 0.62 + 0.2 * warm, 0.30 + 0.25 * warm], i * 3); void wide
    }
    for (let a = 0; a < HALF; a++) for (let b = HALF; b < HALF * 2; b++) { const miss = Math.hypot(this.y[a] - this.y[b], this.z[a] - this.z[b]), reach = (this.size[a] + this.size[b]) / 2 * SUN_WIDE; if (miss < reach * LARGEST) this.pairs.push({ a, b, miss, reach, y: (this.y[a] + this.y[b]) / 2, z: (this.z[a] + this.z[b]) / 2 }) }
    this.pairs.sort((p, q) => p.miss / p.reach - q.miss / q.reach)
    this.P = program(gl, vertex, fragment); this.v = gl.createVertexArray()!; this.b = gl.createBuffer()!; gl.bindVertexArray(this.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW)
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16) }
    gl.bindVertexArray(null)
  }
  /** Pairs that hit each other while the two groups pass once, with every star `times` its real size. */
  hits(times: number) { let n = 0; for (const p of this.pairs) if (p.miss < p.reach * times) n++; else break; return n }
  /** How much stars must grow for the first hit in this box. */
  get first() { const p = this.pairs[0]; return p.miss / p.reach }
  /** `path` is how far the two groups have moved against each other, in light-years. */
  draw(view: View, times: number, path: number, tall: number, pixel: number) {
    const { gl, order, data } = this, L = BOX.long, wrap = (x: number) => x - L * Math.round(x / L), at = (i: number) => wrap(this.x[i] + (i < HALF ? path : -path) / 2), deep = new Float32Array(HALF * 2)
    for (let i = 0; i < HALF * 2; i++) deep[i] = (at(i) - view.eye[0]) * view.ahead[0] + (this.y[i] - view.eye[1]) * view.ahead[1] + (this.z[i] - view.eye[2]) * view.ahead[2]
    order.sort((a, b) => deep[b] - deep[a]); let n = 0
    for (const i of order) { const x = at(i), ends = Math.min(1, (L / 2 - Math.abs(x)) / 7); data.set([x, this.y[i], this.z[i], this.size[i] * SUN_WIDE * times / 2, this.look[i * 3], this.look[i * 3 + 1], this.look[i * 3 + 2], Math.max(0, ends)], n++ * 8) }
    const solid = n
    for (const p of this.pairs) {
      if (p.miss >= p.reach * times) break; if (n - solid >= 250) break
      const xa = at(p.a), xb = at(p.b), start = Math.sqrt((p.reach * times) ** 2 - p.miss ** 2); let gone = wrap(xa - xb) + start; if (gone < 0) gone += L; if (gone > 9 || Math.abs(xa) > L / 2 - 6) continue
      data.set([(xa + xb) / 2, p.y, p.z, Math.max(p.reach * times * 0.5, 0.12), 1, 1, 1, -Math.exp(-gone / 2.4) * Math.min(1, gone * 4 + 0.3)], n++ * 8)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 8)
    use(gl, this.P, { uEye: view.eye, uRight: view.right, uOver: view.over, uAhead: view.ahead, uLens: [...view.slope, ...view.shift], uTall: tall, uPixel: pixel })
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.bindVertexArray(this.v); gl.drawArrays(gl.POINTS, 0, n); gl.bindVertexArray(null); gl.disable(gl.BLEND)
  }
}
