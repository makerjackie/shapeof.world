/** Small WebGL2 helpers for this world. */
export type Uniform = number | boolean | ArrayLike<number> | WebGLTexture | null
type Slot = { at: WebGLUniformLocation | null; type: number; unit?: number }
export type Program = { name: string; program: WebGLProgram; vertex: WebGLShader; fragment: WebGLShader; slots: Record<string, Slot> | null }
export type Values = Record<string, Uniform>

export function openGl(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null
  return gl
}

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;\n'
/** One triangle that covers its target. */
export const FULL = 'out vec2 vP; void main() { vP = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.; gl_Position = vec4(vP, 0., 1.); }'

export function makeProgram(gl: WebGL2RenderingContext, name: string, vertex: string, fragment: string): Program {
  const program = gl.createProgram()!, part = (type: number, source: string) => { const made = gl.createShader(type)!; gl.shaderSource(made, HEAD + source); gl.compileShader(made); gl.attachShader(program, made); return made }
  const v = part(gl.VERTEX_SHADER, vertex), f = part(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  return { name, program, vertex: v, fragment: f, slots: null }
}

/** True when the driver has finished building it, without making the page wait. */
export function isBuilt(gl: WebGL2RenderingContext, item: Program) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  return !parallel || Boolean(gl.getProgramParameter(item.program, parallel.COMPLETION_STATUS_KHR))
}

/** Sets the program and its uniforms. They are looked up on first use, so that building can go on in parallel. */
export function useProgram(gl: WebGL2RenderingContext, item: Program, values: Values) {
  gl.useProgram(item.program)
  if (!item.slots) {
    if (!gl.getProgramParameter(item.program, gl.LINK_STATUS)) throw new Error(`${item.name}: ${gl.getShaderInfoLog(item.vertex) || gl.getShaderInfoLog(item.fragment) || gl.getProgramInfoLog(item.program)}`)
    item.slots = {}
    let unit = 0
    for (let i = 0, n = gl.getProgramParameter(item.program, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
      const info = gl.getActiveUniform(item.program, i)!, slot: Slot = { at: gl.getUniformLocation(item.program, info.name), type: info.type }
      if (info.type === gl.SAMPLER_2D || info.type === gl.SAMPLER_3D) { slot.unit = unit; gl.uniform1i(slot.at, unit++) }
      item.slots[info.name] = slot
    }
  }
  for (const key in values) {
    const slot = item.slots[key], value = values[key]
    if (!slot) continue
    if (slot.unit !== undefined) { gl.activeTexture(gl.TEXTURE0 + slot.unit); gl.bindTexture(slot.type === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, value as WebGLTexture) }
    else if (slot.type === gl.FLOAT) gl.uniform1f(slot.at, value as number)
    else if (slot.type === gl.INT || slot.type === gl.BOOL) gl.uniform1i(slot.at, Number(value))
    else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_VEC3) gl.uniform3fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_VEC4) gl.uniform4fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(slot.at, false, value as Float32List)
  }
}

/** A flat texture with room for one picture. */
export function makeTexture(gl: WebGL2RenderingContext, w: number, h: number, format: number, filter: number, levels = 1) {
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture); gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}
export function fillTexture(gl: WebGL2RenderingContext, texture: WebGLTexture, w: number, h: number, data: Float32Array) {
  gl.bindTexture(gl.TEXTURE_2D, texture); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, data.length === w * h ? gl.RED : data.length === w * h * 2 ? gl.RG : gl.RGBA, gl.FLOAT, data)
}

/** Something to draw into. */
export class Target {
  texture: WebGLTexture | null = null
  frame: WebGLFramebuffer | null = null
  width = 0
  height = 0
  constructor(private gl: WebGL2RenderingContext, private format: number, private filter: number) {}
  size(w: number, h: number) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (w === this.width && h === this.height) return
    this.dispose(); const gl = this.gl; this.width = w; this.height = h; this.texture = makeTexture(gl, w, h, this.format, this.filter); this.frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0)
  }
  bind() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame); gl.viewport(0, 0, this.width, this.height) }
  dispose() { this.gl.deleteTexture(this.texture); this.gl.deleteFramebuffer(this.frame); this.texture = this.frame = null }
}
