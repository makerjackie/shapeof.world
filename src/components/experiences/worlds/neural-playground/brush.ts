/**
 * Runs the network on the graphics card, once for every pixel of a texture. The numbers go in as three or more
 * uniform blocks (never above the 16 KB every WebGL 2 device allows) and the sum is the one in net.ts.
 */
import * as T from 'three'
import { count, parts } from './net'

const BLOCK = 256 // four-by-four tables in 16 KB
const blocks = (w: number) => Math.ceil((w * w) / 16 / BLOCK)
const table = (name: string, w: number, from: string, to: string) => {
  const g = w / 4, rows = Math.min(g, BLOCK / g); let s = ''
  for (let k = 0; k < blocks(w); k++) s += `for (int j = 0; j < ${rows}; j++) { vec4 s = shift${name}[j + ${k * rows}]; for (int i = 0; i < ${g}; i++) s += ${name}${k}[j * ${g} + i] * ${from}[i]; ${to}[j + ${k * rows}] = sin(s); }\n`
  return s
}
/** `what` is the last line: the colour, or what four of the units say. */
const program = (w: number, what: string) => {
  const g = w / 4, many = Array.from({ length: blocks(w) }, (_, k) => k)
  return `#version 300 es
precision highp float; precision highp int;
layout(std140) uniform Ends { vec4 ax[${g}]; vec4 ay[${g}]; vec4 a[${g}]; vec4 shiftB[${g}]; vec4 shiftC[${g}]; vec4 red[${g}]; vec4 green[${g}]; vec4 blue[${g}]; vec4 base; };
${many.map(k => `layout(std140) uniform Bs${k} { mat4 B${k}[${Math.min(BLOCK, (w * w) / 16)}]; }; layout(std140) uniform Cs${k} { mat4 C${k}[${Math.min(BLOCK, (w * w) / 16)}]; };`).join('\n')}
uniform vec4 uFrom; uniform int uGroup; in vec2 vAt; out vec4 oColour;
void main() {
  vec2 p = mix(uFrom.xy, uFrom.zw, vAt); vec4 one[${g}], two[${g}], three[${g}];
  for (int i = 0; i < ${g}; i++) one[i] = sin(ax[i] * p.x + ay[i] * p.y + a[i]);
  ${table('B', w, 'one', 'two')}  ${table('C', w, 'two', 'three')}  ${what}
}`
}
const colour = (w: number) => `vec3 c = base.rgb; for (int i = 0; i < ${w / 4}; i++) c += vec3(dot(red[i], three[i]), dot(green[i], three[i]), dot(blue[i], three[i])); oColour = vec4(c * .5 + .5, 1.);`
const corner = `#version 300 es
out vec2 vAt; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vAt = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`

type Program = { it: WebGLProgram; from: WebGLUniformLocation | null; group: WebGLUniformLocation | null }
export class Brush {
  private gl: WebGL2RenderingContext
  private colours: Program
  private units: Program | null = null
  private ends: WebGLBuffer
  private tables: WebGLBuffer[] = []
  private none: WebGLVertexArrayObject
  private small: Float32Array
  private big: Float32Array
  constructor(private renderer: T.WebGLRenderer, readonly width: number) {
    const gl = this.gl = renderer.getContext() as WebGL2RenderingContext, buffer = (bytes: number) => { const b = gl.createBuffer()!; gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, bytes, gl.DYNAMIC_DRAW); return b }
    this.small = new Float32Array(width * 8 + 4); this.big = new Float32Array(width * width)
    this.ends = buffer(this.small.byteLength); for (let k = 0; k < blocks(width) * 2; k++) this.tables.push(buffer(Math.min(BLOCK * 64, width * width * 4)))
    this.none = gl.createVertexArray()!; this.colours = this.build(colour(width)); renderer.resetState()
  }
  private build(what: string): Program {
    const { gl } = this, it = gl.createProgram()!, add = (kind: number, source: string) => { const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(it, s); return s }
    const v = add(gl.VERTEX_SHADER, corner), f = add(gl.FRAGMENT_SHADER, program(this.width, what)); gl.linkProgram(it)
    if (!gl.getProgramParameter(it, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(f) || gl.getProgramInfoLog(it) || 'program')
    gl.deleteShader(v); gl.deleteShader(f); gl.uniformBlockBinding(it, gl.getUniformBlockIndex(it, 'Ends'), 0)
    for (let k = 0; k < blocks(this.width); k++) { gl.uniformBlockBinding(it, gl.getUniformBlockIndex(it, `Bs${k}`), 1 + 2 * k); gl.uniformBlockBinding(it, gl.getUniformBlockIndex(it, `Cs${k}`), 2 + 2 * k) }
    return { it, from: gl.getUniformLocation(it, 'uFrom'), group: gl.getUniformLocation(it, 'uGroup') }
  }
  /** Hands over all the numbers. `share` says how much of each unit of the last row to add to the picture. */
  load(n: Float32Array, share?: ArrayLike<number>) {
    const { gl, width: w, small, big } = this, o = parts(w); if (n.length !== count(w)) throw new Error('wrong size')
    for (let i = 0; i < w; i++) { small[i] = n[o.A + 2 * i]; small[w + i] = n[o.A + 2 * i + 1]; small[2 * w + i] = n[o.a + i]; small[3 * w + i] = n[o.b + i]; small[4 * w + i] = n[o.c + i]; const k = share ? share[i] : 1; for (let j = 0; j < 3; j++) small[(5 + j) * w + i] = n[o.D + j * w + i] * k }
    for (let j = 0; j < 3; j++) small[8 * w + j] = n[o.d + j]
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.ends); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, small)
    ;[o.B, o.C].forEach((from, which) => {
      // Rows and columns in fours: the table that takes units i..i+3 to units j..j+3, column by column.
      let at = 0; for (let j = 0; j < w; j += 4) for (let i = 0; i < w; i += 4) for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) big[at++] = n[from + (j + r) * w + i + c]
      for (let k = 0; k < blocks(w); k++) { gl.bindBuffer(gl.UNIFORM_BUFFER, this.tables[2 * k + which]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, big, k * BLOCK * 16, Math.min(BLOCK * 16, w * w)) }
    })
  }
  private draw(p: Program, x0: number, y0: number, x1: number, y1: number, group = 0) {
    const { gl } = this; gl.useProgram(p.it); gl.bindVertexArray(this.none); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); gl.depthMask(false)
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ends); this.tables.forEach((b, k) => gl.bindBufferBase(gl.UNIFORM_BUFFER, 1 + k, b))
    gl.uniform4f(p.from, x0, y0, x1, y1); if (p.group) gl.uniform1i(p.group, group); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  /** Paints the whole picture into a texture. Row 0 of the texture is the top of the picture. */
  paint(to: T.WebGLRenderTarget) { const a = to.width / to.height; this.renderer.setRenderTarget(to); this.draw(this.colours, -a, -1, a, 1); this.renderer.setRenderTarget(null); this.renderer.resetState() }
  /** Writes down what every unit of the last row says, four units to a layer. */
  look(to: T.WebGLArrayRenderTarget) {
    this.units ??= this.build('oColour = three[uGroup] * .5 + .5;'); const a = to.width / to.height
    for (let k = 0; k < this.width / 4; k++) { this.renderer.setRenderTarget(to, k); this.draw(this.units, -a, -1, a, 1, k) }
    this.renderer.setRenderTarget(null); this.renderer.resetState()
  }
  dispose() { const { gl } = this; for (const p of [this.colours, this.units]) if (p) gl.deleteProgram(p.it); gl.deleteBuffer(this.ends); this.tables.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(this.none) }
}
/** A texture to paint into. Half floats where the device can draw to them, bytes elsewhere. */
export function sheet(gl: T.WebGLRenderer, wide: number, high: number) {
  const fine = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float')
  return new T.WebGLRenderTarget(wide, high, { type: fine ? T.HalfFloatType : T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false })
}
