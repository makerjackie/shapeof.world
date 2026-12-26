/** Small WebGL2 helpers. */
export type Uniform = number | boolean | ArrayLike<number> | WebGLTexture | null
type Slot = { at: WebGLUniformLocation | null; type: number; unit?: number }
export type Program = { name: string; program: WebGLProgram; fragment: WebGLShader; slots: Record<string, Slot> | null }

export function openGl(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null
  gl.getExtension('OES_texture_float_linear')
  return gl
}

function shader(gl: WebGL2RenderingContext, type: number, source: string) {
  const made = gl.createShader(type)!
  gl.shaderSource(made, source)
  gl.compileShader(made)
  return made
}

export function makeProgram(gl: WebGL2RenderingContext, name: string, vertex: string, fragment: string): Program {
  const program = gl.createProgram()!, fs = shader(gl, gl.FRAGMENT_SHADER, fragment)
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, vertex))
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  return { name, program, fragment: fs, slots: null }
}

/** True once the browser has built these programs; using one before that would block the page. */
export function isCompiled(gl: WebGL2RenderingContext, programs: Program[]) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  return !parallel || programs.every(item => gl.getProgramParameter(item.program, parallel.COMPLETION_STATUS_KHR))
}

/** Looks up the uniforms the first time a program is used, so that compiling can go on in parallel. */
export function useProgram(gl: WebGL2RenderingContext, item: Program, values: Record<string, Uniform>) {
  gl.useProgram(item.program)
  if (!item.slots) {
    if (!gl.getProgramParameter(item.program, gl.LINK_STATUS)) throw new Error(`${item.name}: ${gl.getShaderInfoLog(item.fragment) || gl.getProgramInfoLog(item.program)}`)
    item.slots = {}
    let unit = 0
    for (let i = 0, n = gl.getProgramParameter(item.program, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
      const info = gl.getActiveUniform(item.program, i)!
      const slot: Slot = { at: gl.getUniformLocation(item.program, info.name), type: info.type }
      if (info.type === gl.SAMPLER_2D || info.type === gl.SAMPLER_3D || info.type === gl.SAMPLER_CUBE || info.type === gl.SAMPLER_2D_ARRAY) { slot.unit = unit; gl.uniform1i(slot.at, unit++) }
      item.slots[info.name] = slot
    }
  }
  for (const key in values) {
    const slot = item.slots[key], value = values[key]
    if (!slot) continue
    if (slot.unit !== undefined) {
      gl.activeTexture(gl.TEXTURE0 + slot.unit)
      gl.bindTexture(slot.type === gl.SAMPLER_3D ? gl.TEXTURE_3D : slot.type === gl.SAMPLER_CUBE ? gl.TEXTURE_CUBE_MAP : slot.type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, value as WebGLTexture)
    } else if (slot.type === gl.FLOAT) { if (typeof value === 'number') gl.uniform1f(slot.at, value); else gl.uniform1fv(slot.at, value as Float32List) }
    else if (slot.type === gl.INT || slot.type === gl.BOOL) gl.uniform1i(slot.at, Number(value))
    else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_VEC3) gl.uniform3fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_VEC4) gl.uniform4fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(slot.at, false, value as Float32List)
    else if (slot.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(slot.at, false, value as Float32List)
  }
}

export type TextureOptions = { format?: number; levels?: number; wrapS?: number; filter?: number }
export function makeTexture(gl: WebGL2RenderingContext, w: number, h: number, { format = gl.RGBA16F, levels = 1, wrapS = gl.CLAMP_TO_EDGE, filter = gl.LINEAR }: TextureOptions = {}) {
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}

export function makeTarget(gl: WebGL2RenderingContext, ...textures: WebGLTexture[]) {
  const target = gl.createFramebuffer()!
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  textures.forEach((texture, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0))
  if (textures.length > 1) gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
  return target
}

/** Reads a .gz file, whether or not the server has already unpacked it on the way. */
export async function unpack(url: string, signal?: AbortSignal) {
  const answer = await fetch(url, { signal })
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  const data = await answer.arrayBuffer(), start = new Uint8Array(data, 0, 2)
  return start[0] === 0x1f && start[1] === 0x8b ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
}
