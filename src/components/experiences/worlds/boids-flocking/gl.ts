/** Small WebGL2 helpers for this world. */
export type Value = number | ArrayLike<number> | WebGLTexture | null
type Slot = { at: WebGLUniformLocation | null; type: number; unit?: number }
export type Program = { name: string; program: WebGLProgram; vertex: WebGLShader; fragment: WebGLShader; slots: Record<string, Slot> | null }

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;\n'
/** One triangle that covers its target. */
export const FULL = 'void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }'

export function makeProgram(gl: WebGL2RenderingContext, name: string, vertex: string, fragment: string): Program {
  const program = gl.createProgram()!
  const part = (type: number, source: string) => {
    const made = gl.createShader(type)!
    gl.shaderSource(made, HEAD + source); gl.compileShader(made); gl.attachShader(program, made)
    return made
  }
  const v = part(gl.VERTEX_SHADER, vertex), f = part(gl.FRAGMENT_SHADER, fragment)
  gl.bindAttribLocation(program, 0, 'aV')
  gl.bindAttribLocation(program, 1, 'aW')
  gl.linkProgram(program)
  return { name, program, vertex: v, fragment: f, slots: null }
}

/** True when the driver has finished building it, without making the page wait. */
export function isBuilt(gl: WebGL2RenderingContext, item: Program) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  return !parallel || Boolean(gl.getProgramParameter(item.program, parallel.COMPLETION_STATUS_KHR))
}

/** Sets the program and its uniforms. They are looked up on first use, so that building can go on in parallel. */
export function use(gl: WebGL2RenderingContext, item: Program, values: Record<string, Value>) {
  gl.useProgram(item.program)
  if (!item.slots) {
    if (!gl.getProgramParameter(item.program, gl.LINK_STATUS)) throw new Error(`${item.name}: ${gl.getShaderInfoLog(item.vertex) || gl.getShaderInfoLog(item.fragment) || gl.getProgramInfoLog(item.program)}`)
    item.slots = {}
    let unit = 0
    for (let i = 0, n = gl.getProgramParameter(item.program, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
      const info = gl.getActiveUniform(item.program, i)!, slot: Slot = { at: gl.getUniformLocation(item.program, info.name), type: info.type }
      if (info.type === gl.SAMPLER_2D || info.type === gl.UNSIGNED_INT_SAMPLER_2D) { slot.unit = unit; gl.uniform1i(slot.at, unit++) }
      item.slots[info.name] = slot
    }
  }
  for (const key in values) {
    const slot = item.slots[key], value = values[key]
    if (!slot) continue
    if (slot.unit !== undefined) { gl.activeTexture(gl.TEXTURE0 + slot.unit); gl.bindTexture(gl.TEXTURE_2D, value as WebGLTexture) }
    else if (slot.type === gl.FLOAT) gl.uniform1f(slot.at, value as number)
    else if (slot.type === gl.INT) gl.uniform1i(slot.at, value as number)
    else if (slot.type === gl.UNSIGNED_INT) gl.uniform1ui(slot.at, value as number)
    else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_VEC3) gl.uniform3fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_VEC4) gl.uniform4fv(slot.at, value as Float32List)
  }
}

export function makeTexture(gl: WebGL2RenderingContext, w: number, h: number, format: number, filter: number = gl.NEAREST, levels = 1) {
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture); gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}

/** One or more textures of the same size to draw into at once. */
export function makeFrame(gl: WebGL2RenderingContext, textures: readonly WebGLTexture[]) {
  const frame = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  textures.forEach((texture, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0))
  gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('This graphics card cannot draw into the textures of the flock')
  return frame
}
