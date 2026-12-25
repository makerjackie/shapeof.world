/**
 * The browser shrinks a canvas by looking at the four nearest pixels. That is a true average only when the canvas is
 * exactly twice as large as its place on the page; at 1.6 times, edges come out almost as jagged as before. So the
 * finished picture is averaged here first, over the size of one pixel of the screen, and then the four nearest will do.
 */
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`
const FRAGMENT = `#version 300 es
precision highp float; uniform sampler2D uFrom; uniform vec2 uSize; uniform float uReach; out vec4 o;
void main() { vec2 p = gl_FragCoord.xy; o = .25 * (texture(uFrom, (p + vec2(uReach, uReach)) / uSize) + texture(uFrom, (p + vec2(-uReach, uReach)) / uSize) + texture(uFrom, (p + vec2(uReach, -uReach)) / uSize) + texture(uFrom, (p - uReach) / uSize)); }`
const SWITCHES = ['BLEND', 'CULL_FACE', 'DEPTH_TEST', 'SCISSOR_TEST', 'STENCIL_TEST', 'SAMPLE_ALPHA_TO_COVERAGE', 'RASTERIZER_DISCARD'] as const

export class Average {
  private program: WebGLProgram | null
  private from: WebGLTexture | null
  private shape: WebGLVertexArrayObject | null
  private at: Record<'uFrom' | 'uSize' | 'uReach', WebGLUniformLocation | null>
  private readonly format: number
  private width = 0
  private height = 0

  constructor(readonly gl: WebGL2RenderingContext) {
    const program = this.program = gl.createProgram()
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); gl.deleteShader(s) }
    gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) this.program = null
    this.at = { uFrom: gl.getUniformLocation(program, 'uFrom'), uSize: gl.getUniformLocation(program, 'uSize'), uReach: gl.getUniformLocation(program, 'uReach') }
    this.from = gl.createTexture(); this.shape = gl.createVertexArray(); this.format = gl.getContextAttributes()?.alpha === false ? gl.RGB8 : gl.RGBA8
  }

  /** Averages what stands on the canvas. `ratio`: canvas pixels per screen pixel, between 1 and 2. Leaves the state of the context as it was. */
  draw(ratio: number) {
    const { gl, program } = this; if (!program || gl.isContextLost()) return
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl, side = 1 - 1 / ratio
    const on = SWITCHES.map(name => gl.isEnabled(gl[name])), colour = gl.getParameter(gl.COLOR_WRITEMASK) as boolean[], view = gl.getParameter(gl.VIEWPORT) as Int32Array
    const old = { program: gl.getParameter(gl.CURRENT_PROGRAM), shape: gl.getParameter(gl.VERTEX_ARRAY_BINDING), draw: gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING), read: gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), unit: gl.getParameter(gl.ACTIVE_TEXTURE) as number }
    gl.activeTexture(gl.TEXTURE0); const texture = gl.getParameter(gl.TEXTURE_BINDING_2D), sampler = gl.getParameter(gl.SAMPLER_BINDING)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, this.from); gl.bindSampler(0, null)
    if (w !== this.width || h !== this.height) {
      gl.deleteTexture(this.from); gl.bindTexture(gl.TEXTURE_2D, this.from = gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, 1, this.format, w, h)
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value)
      this.width = w; this.height = h
    }
    for (const name of SWITCHES) gl.disable(gl[name])
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h)
    gl.useProgram(program); gl.uniform1i(this.at.uFrom, 0); gl.uniform2f(this.at.uSize, w, h); gl.uniform1f(this.at.uReach, (2 * side) / (1 + 2 * side))
    gl.colorMask(true, true, true, true); gl.viewport(0, 0, w, h); gl.bindVertexArray(this.shape); gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindVertexArray(old.shape); gl.useProgram(old.program); gl.bindTexture(gl.TEXTURE_2D, texture); gl.bindSampler(0, sampler); gl.activeTexture(old.unit)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, old.draw); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old.read)
    gl.colorMask(colour[0], colour[1], colour[2], colour[3]); gl.viewport(view[0], view[1], view[2], view[3]); SWITCHES.forEach((name, i) => { if (on[i]) gl.enable(gl[name]) })
  }
}
