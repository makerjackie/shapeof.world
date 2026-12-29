/** Small WebGL2 helpers for this world. */
export type Value = number | ArrayLike<number> | WebGLTexture
export type Program = { program: WebGLProgram; slots: Record<string, { at: WebGLUniformLocation | null; type: number; unit?: number }> }

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n'

export function makeProgram(gl: WebGL2RenderingContext, name: string, vertex: string, fragment: string): Program {
  const program = gl.createProgram()!
  const parts = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => {
    const made = gl.createShader(type)!
    gl.shaderSource(made, HEAD + source); gl.compileShader(made); gl.attachShader(program, made)
    return made
  })
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${name}: ${parts.map(part => gl.getShaderInfoLog(part)).join(' ')} ${gl.getProgramInfoLog(program)}`)
  const slots: Program['slots'] = {}
  gl.useProgram(program)
  let unit = 0
  for (let i = 0, n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
    const info = gl.getActiveUniform(program, i)!, at = gl.getUniformLocation(program, info.name)
    slots[info.name] = { at, type: info.type }
    if (info.type === gl.SAMPLER_2D) { slots[info.name].unit = unit; gl.uniform1i(at, unit++) }
  }
  return { program, slots }
}

export function use(gl: WebGL2RenderingContext, { program, slots }: Program, values: Record<string, Value>) {
  gl.useProgram(program)
  for (const key in values) {
    const slot = slots[key], value = values[key]
    if (!slot) continue
    if (slot.unit !== undefined) { gl.activeTexture(gl.TEXTURE0 + slot.unit); gl.bindTexture(gl.TEXTURE_2D, value as WebGLTexture) }
    else if (slot.type === gl.FLOAT) gl.uniform1f(slot.at, value as number)
    else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_VEC3) gl.uniform3fv(slot.at, value as Float32List)
    else if (slot.type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(slot.at, false, value as Float32List)
  }
}

/** A picture as a texture. `fine` keeps smaller copies of it, for blur and for distance. */
export function pictureTexture(gl: WebGL2RenderingContext, picture: TexImageSource, fine: boolean) {
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, fine); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture)
  if (fine) gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fine ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return texture
}
