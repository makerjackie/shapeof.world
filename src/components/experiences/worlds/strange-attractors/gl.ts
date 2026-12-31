/** The passes share a WebGL2 context. Only the single grain's short trail crosses
 * the CPU/GPU boundary each frame. Particle states never have to come back. */
export type GL = WebGL2RenderingContext

export const screenVertex = `
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv*2.-1.,0.,1.);
}
`

export const randomGLSL = `
float random(uint i) {
  i = (i ^ (i >> 16)) * 0x7feb352du;
  i = (i ^ (i >> 15)) * 0x846ca68bu;
  return float(i ^ (i >> 16)) * (1./4294967296.);
}
vec3 random3(uint i) { return vec3(random(i+1u),random(i+2u),random(i+3u)); }
`

export function program(gl: GL, vertex: string, fragment: string, feedback?: string[]) {
  const p = gl.createProgram()!
  function attach(type: number, source: string) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, `#version 300 es
precision highp float;
precision highp int;
${source}`)
    gl.compileShader(shader)
    gl.attachShader(p, shader)
    gl.deleteShader(shader)
    return shader
  }
  const vs = attach(gl.VERTEX_SHADER, vertex), fs = attach(gl.FRAGMENT_SHADER, fragment)
  if (feedback) gl.transformFeedbackVaryings(p, feedback, gl.INTERLEAVED_ATTRIBS)
  gl.linkProgram(p)
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  const uniforms: Record<string, WebGLUniformLocation> = {}
  let linked = false
  // Queue programs together. A link-status read immediately after each
  // compile serializes the driver and used to block the first glass gesture.
  function inspect() {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error([gl.getProgramInfoLog(p), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].join('\n'))
    }
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(p, i)!.name
      uniforms[name] = gl.getUniformLocation(p, name)!
    }
    linked = true
  }
  return {
    ready() {
      if (!linked && parallel && !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)) return false
      if (!linked) inspect()
      return true
    },
    use() {
      if (!linked) inspect()
      gl.useProgram(p)
      return uniforms
    },
    dispose() {
      // A link can still be pending if we left before this pass was needed.
      if (!linked && parallel && !gl.isContextLost()) gl.getProgramParameter(p, gl.LINK_STATUS)
      gl.deleteProgram(p)
    },
  }
}

export function texture(gl: GL) {
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return tex
}

export function bind(gl: GL, u: WebGLUniformLocation, t: WebGLTexture, index: number) {
  gl.activeTexture(gl.TEXTURE0 + index)
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.uniform1i(u, index)
}

export function layer(gl: GL) {
  const tex = texture(gl), fb = gl.createFramebuffer()!
  let w = 0, h = 0
  return {
    tex,
    clear(width: number, height: number, erase = true) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      if (width !== w || height !== h) {
        w = width; h = height
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      }
      gl.viewport(0, 0, w, h)
      gl.clearColor(0, 0, 0, 0)
      if (erase) gl.clear(gl.COLOR_BUFFER_BIT)
    },
    dispose() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb) },
  }
}
