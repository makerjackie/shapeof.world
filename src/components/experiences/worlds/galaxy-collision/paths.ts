/** Draws the possible paths of Andromeda as threads of light. */
import { program, use, type GL, type Program } from './gl'
import { FUTURES, POINTS, type Future } from './odds'
import type { View } from './painter'

const vertex = /* glsl */`layout(location=0) in vec4 aFrom; layout(location=1) in vec4 aTo; uniform vec3 uEye, uRight, uOver, uAhead; uniform vec4 uLens; uniform vec2 uSize; uniform float uNow, uWidth, uGain; out float vSide; out vec3 vTint;
vec4 seen(vec3 p) { vec3 d = p - uEye; float z = dot(d, uAhead); return vec4(dot(d, uRight) / uLens.x + uLens.z * z, dot(d, uOver) / uLens.y + uLens.w * z, 0., z); }
void main() {
  bool miss = aTo.w > 50.; float t0 = mod(aFrom.w, 100.), t1 = mod(aTo.w, 100.); if (aTo.w < 0. || t1 <= t0 || t0 > uNow) { gl_Position = vec4(2., 2., 0., 1.); return; }
  float k = clamp((uNow - t0) / (t1 - t0), 0., 1.); vec4 a = seen(aFrom.xyz), b = seen(mix(aFrom.xyz, aTo.xyz, k)); float end = float(gl_VertexID / 2); vSide = float(gl_VertexID & 1) * 2. - 1.;
  vec2 p = a.xy / a.w * uSize, q = b.xy / b.w * uSize, along = q - p; along /= max(length(along), 1e-3); vec4 at = end < .5 ? a : b; gl_Position = vec4((at.xy / at.w * uSize + (vec2(-along.y, along.x) * vSide + along * (end * 2. - 1.) * .3) * uWidth) / uSize, 0., 1.);
  float t = mix(t0, t1, end * k), head = exp(-(uNow - t) * 5.) * step(uNow, 9.99); vTint = (miss ? vec3(.30, .56, 1.) : vec3(1., .60, .24)) * uGain * (.55 + 5. * head) * (miss ? mix(1., .25, t / 10.) : 1.);
}`
const fragment = 'in float vSide; in vec3 vTint; out vec4 o; void main() { o = vec4(vTint * exp(-vSide * vSide * 2.6), 1.); }'

export class Paths {
  private P: Program
  private v: WebGLVertexArrayObject
  private b: WebGLBuffer
  constructor(private gl: GL) {
    this.P = program(gl, vertex, fragment); this.v = gl.createVertexArray()!; this.b = gl.createBuffer()!; gl.bindVertexArray(this.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array((FUTURES * POINTS + 1) * 4).fill(-1), gl.DYNAMIC_DRAW)
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 16, i * 16); gl.vertexAttribDivisor(i, 1) }
    gl.bindVertexArray(null)
  }
  put(i: number, f: Future | null) {
    const { gl } = this, data = new Float32Array(POINTS * 4).fill(-1)
    if (f) for (let k = 0; k < POINTS; k++) { const t = k * 0.05; if (f.merged !== null && t > f.merged) break; data.set([f.trail[k * 3], f.trail[k * 3 + 1], f.trail[k * 3 + 2], t + (f.merged === null ? 100 : 0)], k * 4) }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, i * POINTS * 16, data)
  }
  /** Draws into the picture that is bound now. */
  draw(view: View, size: [number, number], now: number, width: number, gain: number) {
    const { gl } = this; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(gl, this.P, { uEye: view.eye, uRight: view.right, uOver: view.over, uAhead: view.ahead, uLens: [...view.slope, ...view.shift], uSize: size, uNow: now, uWidth: width, uGain: gain })
    gl.bindVertexArray(this.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, FUTURES * POINTS); gl.bindVertexArray(null); gl.disable(gl.BLEND)
  }
}
