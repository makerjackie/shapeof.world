/** Moves every star of both galaxies on the graphics card, and keeps copies along the way so that time can jump back. */
import { program, use, type GL, type Program } from './gl'
import { galaxies, type Galaxy, type Swarm } from './galaxies'
import { STEP, type Dance } from './dance'
import { G, KMS } from './orbit'

const LEAP = 8
const mu = (x: number) => Math.log(1 + x) - x / (1 + x)
const halo = (g: Galaxy) => [G * g.halo.mass / mu(g.halo.c), g.halo.scale, G * g.bulge.mass, g.bulge.s], disc = (g: Galaxy) => [G * g.disc.mass, g.disc.a, g.disc.b, g.disc.a * 0.6]
const moving = /* glsl */`
layout(location=0) in vec3 aAt; layout(location=1) in vec3 aSpeed; layout(location=3) in vec4 aKind; layout(location=2) in vec4 aDice;
out vec3 oAt; out vec3 oSpeed;
uniform vec3 uWay[${2 * LEAP}]; uniform int uSteps; uniform float uStep, uMelt, uSink; uniform vec4 uHalo[2], uDisc[2]; uniform vec3 uSpin[2];
vec3 pull(int g, vec3 d) {
  float r2 = dot(d, d) + .0025, r = sqrt(r2), x = r / uHalo[g].y, h = dot(d, uSpin[g]);
  float round = -(uHalo[g].x * (log(1. + x) - x / (1. + x)) / (r2 * r) + uHalo[g].z / (r * (r + uHalo[g].w) * (r + uHalo[g].w)) + uMelt * uDisc[g].x / (r * (r + uDisc[g].w) * (r + uDisc[g].w)));
  float q = sqrt(h * h + uDisc[g].z * uDisc[g].z), B = uDisc[g].y + q, D = -uDisc[g].x * (1. - uMelt) / pow(r2 - h * h + B * B, 1.5);
  return d * (round + D) + uSpin[g] * (D * (h * B / q - h));
}
void main() {
  vec3 x = aAt, v = aSpeed;
  for (int i = 0; i < ${LEAP}; i++) {
    if (i >= uSteps) break;
    vec3 a = x - uWay[2 * i], b = x - uWay[2 * i + 1];
    v += (pull(0, a) + pull(1, b)) * uStep * ${KMS.toFixed(6)};
    x += v * uStep * ${KMS.toFixed(6)};
  }
  oAt = x; oSpeed = v; gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.;
}`

export class Mover {
  /** Step the stars are at now. */
  at = -1
  /** Which of the two buffers holds them. */
  now = 0
  private step: Program
  readonly buffers: WebGLBuffer[]
  private readers: WebGLVertexArrayObject[]
  private feedback: WebGLTransformFeedback
  private kept: { at: number; buffer: WebGLBuffer }[] = []
  private from = 0
  readonly looks: WebGLBuffer
  private way = new Float32Array(LEAP * 6)
  private halos = new Float32Array(galaxies.flatMap(halo)); private discs = new Float32Array(galaxies.flatMap(disc)); private spins = new Float32Array(galaxies.flatMap(g => g.spin))
  constructor(private gl: GL, private swarm: Swarm, private keepEvery: number) {
    this.step = program(gl, moving, 'out vec4 o; void main() { o = vec4(0.); }', ['oAt', 'oSpeed'])
    const size = swarm.count * 24, make = () => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, size, gl.DYNAMIC_COPY); return b }
    this.looks = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.looks); gl.bufferData(gl.ARRAY_BUFFER, swarm.looks, gl.STATIC_DRAW)
    this.buffers = [make(), make()]; this.readers = this.buffers.map(b => this.reader(b)); this.feedback = gl.createTransformFeedback()!
  }
  /** How the card reads the stars; `more` adds what only the picture needs. */
  reader(b: WebGLBuffer, more?: () => void) {
    const { gl } = this, v = gl.createVertexArray()!; gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.looks); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 8, 0); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 8, 4)
    more?.(); gl.bindVertexArray(null); return v
  }
  get stars() { return this.readers[this.now] }

  private dance: Dance | null = null
  /** Puts both discs in place, ready to follow another path. */
  start(dance: Dance) {
    const { gl, swarm } = this, s = this.from = Math.round(dance.from / STEP), state = new Float32Array(swarm.state), { path } = dance
    this.dance = dance
    for (const p of swarm.parts) { const o = s * 6 + p.galaxy * 3, v = [0, 1, 2].map(k => (path[o + 6 + k] - path[o - 6 + k]) / (2 * STEP) / KMS); for (let i = p.from; i < p.from + p.count; i++) for (let k = 0; k < 3; k++) { state[i * 6 + k] += path[o + k]; state[i * 6 + 3 + k] += v[k] } }
    this.kept.forEach(k => gl.deleteBuffer(k.buffer)); this.kept = []
    this.now = 0; gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, state); this.at = s; this.keep()
  }
  private keep() {
    const { gl } = this, buffer = gl.createBuffer()!
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, buffer); gl.bufferData(gl.COPY_WRITE_BUFFER, this.swarm.count * 24, gl.STATIC_COPY); gl.bindBuffer(gl.COPY_READ_BUFFER, this.buffers[this.now]); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, this.swarm.count * 24)
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); gl.bindBuffer(gl.COPY_READ_BUFFER, null); this.kept.push({ at: this.at, buffer })
  }
  /** Goes towards `time` with at most `most` steps. True when it is there. */
  go(time: number, most: number, melt: (time: number) => number) {
    if (!this.dance) return false
    const { gl } = this, goal = Math.max(this.from, Math.min(Math.round(9.9 / STEP), Math.floor(time / STEP)))
    if (goal < this.at || this.kept.some(k => k.at > this.at && k.at <= goal)) {
      const best = this.kept.reduce((a, b) => (b.at <= goal && b.at > a.at ? b : a), this.kept[0])
      if (goal < this.at || best.at > this.at) { gl.bindBuffer(gl.COPY_READ_BUFFER, best.buffer); gl.bindBuffer(gl.COPY_WRITE_BUFFER, this.buffers[this.now]); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, this.swarm.count * 24); gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); gl.bindBuffer(gl.COPY_READ_BUFFER, null); this.at = best.at }
    }
    while (this.at < goal && most > 0) {
      const next = (Math.floor(this.at / this.keepEvery) + 1) * this.keepEvery, n = Math.min(LEAP, goal - this.at, most, next - this.at)
      this.advance(n, melt(this.at * STEP)); most -= n
      if (this.at === next && !this.kept.some(k => k.at === next)) this.keep()
    }
    return this.at === goal
  }
  private advance(n: number, melt: number) {
    const { gl } = this, { path } = this.dance!, other = 1 - this.now
    for (let i = 0; i < n * 6; i++) this.way[i] = path[(this.at) * 6 + i]
    use(gl, this.step, { uWay: this.way, uSteps: n, uStep: STEP, uMelt: melt, uHalo: this.halos, uDisc: this.discs, uSpin: this.spins })
    gl.bindVertexArray(this.readers[this.now]); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.feedback); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.buffers[other])
    gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, this.swarm.count); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD)
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindVertexArray(null)
    this.now = other; this.at += n
  }
  dispose() { this.kept.forEach(k => this.gl.deleteBuffer(k.buffer)); this.buffers.forEach(b => this.gl.deleteBuffer(b)); this.gl.deleteBuffer(this.looks) }
}
