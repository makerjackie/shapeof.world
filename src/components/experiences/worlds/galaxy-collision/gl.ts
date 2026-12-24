/** Small WebGL2 helpers. */
export type Value = number | boolean | ArrayLike<number> | WebGLTexture | null
type Slot = { at: WebGLUniformLocation | null; type: number; size: number; unit?: number }
export type Program = { program: WebGLProgram; slots: Record<string, Slot> }
export type GL = WebGL2RenderingContext

export function openGl(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('This device cannot draw into bright textures')
  gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend')
  return gl
}

export function program(gl: GL, vertex: string, fragment: string, record?: string[]): Program {
  const p = gl.createProgram()!, add = (type: number, source: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n${source}`); gl.compileShader(s); gl.attachShader(p, s); return s }
  const v = add(gl.VERTEX_SHADER, vertex), f = add(gl.FRAGMENT_SHADER, fragment)
  if (record) gl.transformFeedbackVaryings(p, record, gl.INTERLEAVED_ATTRIBS)
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p) || 'link')
  gl.deleteShader(v); gl.deleteShader(f); gl.useProgram(p)
  const slots: Program['slots'] = {}; let unit = 0
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
    const info = gl.getActiveUniform(p, i)!, name = info.name.replace('[0]', ''), slot: Slot = { at: gl.getUniformLocation(p, info.name), type: info.type, size: info.size }
    if (info.type === gl.SAMPLER_2D) { slot.unit = unit; gl.uniform1i(slot.at, unit++) }
    slots[name] = slot
  }
  return { program: p, slots }
}

export function use(gl: GL, item: Program, values: Record<string, Value>) {
  gl.useProgram(item.program)
  for (const key in values) {
    const slot = item.slots[key], v = values[key]; if (!slot) continue
    if (slot.unit !== undefined) { gl.activeTexture(gl.TEXTURE0 + slot.unit); gl.bindTexture(gl.TEXTURE_2D, v as WebGLTexture) }
    else if (slot.type === gl.FLOAT) { if (slot.size > 1) gl.uniform1fv(slot.at, v as Float32List); else gl.uniform1f(slot.at, v as number) }
    else if (slot.type === gl.INT || slot.type === gl.BOOL) gl.uniform1i(slot.at, Number(v))
    else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.at, v as Float32List)
    else if (slot.type === gl.FLOAT_VEC3) gl.uniform3fv(slot.at, v as Float32List)
    else if (slot.type === gl.FLOAT_VEC4) gl.uniform4fv(slot.at, v as Float32List)
    else if (slot.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(slot.at, false, v as Float32List)
  }
}

export type Target = { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number }
export function target(gl: GL, w: number, h: number, format: number = gl.RGBA16F, levels = 1): Target {
  const t = gl.createTexture()!, f = gl.createFramebuffer()!
  gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const wrap = levels > 1 ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
  return { t, f, w, h }
}
export const drop = (gl: GL, ...all: (Target | null | undefined)[]) => { for (const x of all) if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f) } }

export const fullVertex = `out vec2 vUv; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`
