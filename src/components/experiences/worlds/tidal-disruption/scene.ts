/** Draws one picture: the Milky Way bent by the hole, then all that shines in front of it, then the glow and the print. */
import { FULL, fillTexture, makeProgram, makeTexture, Target, useProgram, type Program, type Values } from './gl'
import { HALF, Paths, TURNS } from './lens'
import { NOISE, NOISE_MAKE } from './looks'
import { DISC, DISC_MAP, MATTER, PLAN, STREAM } from './matter'
import { dot, norm, Sky, type V3 } from './sky'
import { POINTS } from './tide'
import { INDEX_ROWS, indexStreams } from './stream-index'

const DOWN = /* glsl */`in vec2 vP; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uFirst; out vec4 o; vec3 at(vec2 k) { vec3 c = min(max(texture(uFrom, vP * .5 + .5 + k * uStep).rgb, 0.), vec3(24.)); if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= l / (l + .9); } return c; }
void main() { o = vec4(at(vec2(0.)) * .25 + (at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.)) + at(vec2(1.))) * .125 + (at(vec2(-2., 0.)) + at(vec2(2., 0.)) + at(vec2(0., 2.)) + at(vec2(0., -2.))) * .0625, 1.); }`
const UP = /* glsl */`in vec2 vP; uniform sampler2D uFrom; uniform vec2 uStep; uniform float uShare; out vec4 o; vec3 at(vec2 k) { return texture(uFrom, vP * .5 + .5 + k * uStep).rgb; }
void main() { o = vec4((at(vec2(0.)) * .25 + (at(vec2(1., 0.)) + at(vec2(-1., 0.)) + at(vec2(0., 1.)) + at(vec2(0., -1.))) * .125 + (at(vec2(1.)) + at(vec2(-1.)) + at(vec2(1., -1.)) + at(vec2(-1., 1.))) * .0625) * uShare, 1.); }`
const COPY = /* glsl */`in vec2 vP; uniform sampler2D uFrom; out vec4 o; void main() { o = texture(uFrom, vP * .5 + .5); }`
const PRINT = /* glsl */`in vec2 vP; out vec4 o; uniform sampler2D uLight, uGlow; uniform float uSeed, uFade, uGlowing, uExpose; uniform vec2 uSize;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cv(float x) { x = pow(max(x, 0.), 1.24); return x / (x + .60); }
void main() {
  vec2 uv = vP * .5 + .5; vec3 c = texture(uLight, uv).rgb + texture(uGlow, uv).rgb * uGlowing * vec3(1., .86, .74); c *= uExpose; vec2 q = vP * vec2(min(uSize.x / uSize.y, 1.5) / 1.5, 1.); c *= 1. - .30 * smoothstep(.35, 1.5, length(q));
  // Half channel by channel, half keeping the hue, so that hot gas keeps its colour until it is really bright.
  float m = max(c.r, max(c.g, c.b)) + 1e-6, t = cv(m); vec3 h = mix(c / m, vec3(1.), pow(t, 6.)); c = mix(vec3(cv(c.r), cv(c.g), cv(c.b)), h * t, .55);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (hash(gl_FragCoord.xy + uSeed) + hash(gl_FragCoord.xy * 1.18 - uSeed) - 1.) * .011; o = vec4(mix(vec3(.02, .026, .034), c, uFade), 1.);
}`
/** A line of light: places on the picture (−1 to 1), how bright each is, its colour, its width in pixels of the page, and how fast light runs along it. */
export type Guide = { points: number[]; lights: number[]; rgb: V3; width: number; speed: number }
const REACH = 9
const LINE_VS = /* glsl */`layout(location = 0) in vec2 aAt; layout(location = 1) in vec2 aSide; layout(location = 2) in vec4 aLight; out vec2 vSide; out vec4 vLight; void main() { gl_Position = vec4(aAt, 0., 1.); vSide = aSide; vLight = aLight; }`
const LINE_FS = /* glsl */`in vec2 vSide; in vec4 vLight; out vec4 o; uniform float uTime;
void main() { float a = vSide.x * ${REACH}., run = pow(.5 + .5 * cos(vSide.y * .024 - uTime * 3.1), 14.), core = exp(-a * a * 1.5), soft = 1. - vSide.x * vSide.x; o = vec4(vLight.rgb * (core + .10 * soft * soft * exp(-a * a * .055)) * (1. + 1.6 * run * vLight.a), 0.); }`
const LEVELS = 7
export type Shot = {
  /** Place of the eye; its right, up and forward; tangents of a quarter of the view. Frame of the orbit: the hole at the origin, the star on +x. */
  eye: V3; /** The eye as seen from the star, for the last few digits. */ from: V3; cam: number[]; tan: [number, number]
  /** Turns the frame of the orbit into the frame of the sky, columns first. */
  sky: number[]
  hole: number; lines: Float32Array; values: Values; time: number; dpr: number
  /** Lines behind the gas, and the pixels drawn for one pixel of the page. */
  guides?: Guide[]; scale?: number
  /** Side of the plan of the rivers, when it has to be finer than usual. */
  plan?: number
}
export class Scene {
  readonly sky: Sky
  readonly light: Target
  private readonly matter: Target
  private readonly plan: Target
  private readonly glows: Target[]
  private readonly P: Record<'noise' | 'stream' | 'disc' | 'matter' | 'copy' | 'down' | 'up' | 'print' | 'line', Program>
  private readonly strip: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer }
  private readonly paths = new Paths()
  private readonly path: WebGLTexture
  private readonly line: WebGLTexture
  private readonly indexed = new Float32Array(POINTS * INDEX_ROWS * 4)
  private noise: WebGLTexture
  private face: WebGLTexture
  private readonly map: WebGLTexture
  private readonly mapFrame: WebGLFramebuffer
  private readonly bare: WebGLVertexArrayObject
  fade = 1
  glow = .5
  expose = 1
  /** Size of the pass with the gas, as a share of the picture. */
  share = 1
  constructor(readonly gl: WebGL2RenderingContext, small: boolean) {
    this.bare = gl.createVertexArray()!; gl.bindVertexArray(this.bare); this.sky = new Sky(gl, this.bare, small)
    const half = gl.RGBA16F; this.light = new Target(gl, half, gl.LINEAR); this.matter = new Target(gl, half, gl.LINEAR); this.plan = new Target(gl, half, gl.LINEAR); this.glows = Array.from({ length: LEVELS }, () => new Target(gl, half, gl.LINEAR)); this.plan.size(PLAN, PLAN)
    const make = (name: string, source: string) => makeProgram(gl, name, FULL, source); this.P = { noise: make('noise', NOISE_MAKE), stream: make('stream', STREAM), disc: make('disc', DISC_MAP), matter: make('matter', MATTER), copy: make('copy', COPY), down: make('down', DOWN), up: make('up', UP), print: make('print', PRINT), line: makeProgram(gl, 'line', LINE_VS, LINE_FS) }
    this.strip = { vao: gl.createVertexArray()!, buffer: gl.createBuffer()! }; gl.bindVertexArray(this.strip.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.strip.buffer)
    for (const [i, size, from] of [[0, 2, 0], [1, 2, 8], [2, 4, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, from) }
    gl.bindVertexArray(this.bare)
    this.path = makeTexture(gl, TURNS, HALF * 2, gl.R16F, gl.LINEAR); this.line = makeTexture(gl, POINTS, INDEX_ROWS, gl.RGBA32F, gl.NEAREST)
    this.map = makeTexture(gl, DISC[0], DISC[1], gl.RGBA8, gl.LINEAR, 8); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); this.mapFrame = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.mapFrame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.map, 0)
    this.face = makeTexture(gl, 1, 1, gl.R8, gl.LINEAR); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([86]))
    this.noise = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, this.noise); gl.texStorage3D(gl.TEXTURE_3D, 6, gl.RGBA8, NOISE, NOISE, NOISE)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, k, v)
  }
  get programs() { return [...Object.values(this.P), ...this.sky.programs] }
  /** Fills the noise once everything is built. */
  begin() {
    const { gl } = this, frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, NOISE, NOISE); gl.disable(gl.BLEND)
    for (let z = 0; z < NOISE; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.noise, 0, z); useProgram(gl, this.P.noise, { uZ: (z + .5) / NOISE }); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.deleteFramebuffer(frame); gl.bindTexture(gl.TEXTURE_3D, this.noise); gl.generateMipmap(gl.TEXTURE_3D)
  }
  /** The real face of the Sun, in grey. */
  async loadSun(url: string) {
    const { gl } = this, image = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' }); if (gl.isContextLost()) return
    const t = makeTexture(gl, image.width, image.height, gl.R8, gl.LINEAR, Math.floor(Math.log2(image.width)) + 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RED, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); image.close(); gl.deleteTexture(this.face); this.face = t
  }
  resize(w: number, h: number) { this.light.size(w, h); this.matter.size(w * this.share, h * this.share); this.glows.forEach((g, i) => g.size(w / 2 ** (i + 1), h / 2 ** (i + 1))) }

  draw(shot: Shot) {
    const { gl, light, P } = this, full = () => gl.drawArrays(gl.TRIANGLES, 0, 3), far = Math.hypot(...shot.eye) / shot.hole, [X, Y, Z] = [0, 3, 6].map(k => shot.sky.slice(k, k + 3)), turn = (v: ArrayLike<number>): V3 => [0, 1, 2].map(i => X[i] * v[0] + Y[i] * v[1] + Z[i] * v[2]) as V3
    this.sky.update(far); if (this.paths.update(far)) fillTexture(gl, this.path, TURNS, HALF * 2, this.paths.table)
    const cam = [0, 3, 6].flatMap(k => turn(shot.cam.slice(k, k + 3))); this.sky.draw(light, cam, turn(norm(shot.eye.map(v => -v))), shot.tan, shot.dpr)
    if (shot.guides) this.trace(shot.guides, shot.scale ?? 1, shot.time)
    gl.bindVertexArray(this.bare); gl.disable(gl.BLEND)
    // The distance field is the most expensive fixed-cost pass. Quiet
    // orbits and the late disc need neither its upload nor its 256 segments.
    if ((shot.values.uRiver as number) > .001) {
      this.plan.size(shot.plan ?? PLAN, shot.plan ?? PLAN)
      fillTexture(gl, this.line, POINTS, INDEX_ROWS, indexStreams(shot.lines, this.indexed))
      this.plan.bind()
      useProgram(gl, P.stream, { uLines: this.line, uWide: shot.values.uWide })
      full()
    }
    if (shot.values.uDisc as number > 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.mapFrame); gl.viewport(0, 0, DISC[0], DISC[1]); useProgram(gl, P.disc, { uNoise: this.noise, uTime: shot.time * 6 }); full(); gl.bindTexture(gl.TEXTURE_2D, this.map); gl.generateMipmap(gl.TEXTURE_2D) }
    const m = this.share < 1 ? this.matter : light; m.bind(); if (m === light) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.ONE) }
    useProgram(gl, P.matter, { ...shot.values, uEye: shot.eye, uFrom: shot.from, uCam: shot.cam, uTan: shot.tan, uHole: shot.hole, uEdge: this.sky.lens.shadow, uPaths: this.path, uStream: this.plan.texture, uMap: this.map, uNoise: this.noise, uSun: this.face, uTime: shot.time, uPixel: (4 * shot.tan[1]) / m.height, uSeed: 0 }); full()
    if (m !== light) { light.bind(); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.ONE); useProgram(gl, P.copy, { uFrom: m.texture }); full() } gl.disable(gl.BLEND)
    let from = light; this.glows.forEach((g, i) => { g.bind(); useProgram(gl, P.down, { uFrom: from.texture, uStep: [1 / from.width, 1 / from.height], uFirst: i ? 0 : 1 }); full(); from = g })
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = LEVELS - 1; i > 0; i--) { const g = this.glows[i]; this.glows[i - 1].bind(); useProgram(gl, P.up, { uFrom: g.texture, uStep: [1 / g.width, 1 / g.height], uShare: .8 }); full() } gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); useProgram(gl, P.print, { uLight: light.texture, uGlow: this.glows[0].texture, uSeed: (shot.time * 61.7) % 97, uFade: this.fade, uGlowing: this.glow * .16, uExpose: this.expose, uSize: [light.width, light.height] }); full()
  }
  /** Draws the lines into the light of the sky, so that they glow and are covered by the star as everything else is. */
  private trace(guides: Guide[], scale: number, time: number) {
    const { gl, light, strip } = this, data: number[] = [], runs: [number, number][] = []
    for (const { points, lights, rgb, width, speed } of guides) {
      const n = lights.length, from = data.length / 8, reach = REACH * width * scale
      const px = (i: number) => points[2 * i] * light.width / 2, py = (i: number) => points[2 * i + 1] * light.height / 2
      let along = 0
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = px(b) - px(a), dy = py(b) - py(a), l = Math.hypot(dx, dy) || 1
        if (i) along += Math.hypot(px(i) - px(i - 1), py(i) - py(i - 1)) / scale
        for (const side of [-1, 1]) data.push(points[2 * i] - side * dy / l * reach / light.width * 2, points[2 * i + 1] + side * dx / l * reach / light.height * 2, side, along, rgb[0] * lights[i], rgb[1] * lights[i], rgb[2] * lights[i], speed)
      }
      runs.push([from, 2 * n])
    }
    gl.bindVertexArray(strip.vao); gl.bindBuffer(gl.ARRAY_BUFFER, strip.buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW)
    light.bind(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); useProgram(gl, this.P.line, { uTime: time })
    for (const [from, n] of runs) gl.drawArrays(gl.TRIANGLE_STRIP, from, n)
  }
  dispose() { this.sky.dispose(); this.gl.deleteVertexArray(this.strip.vao); this.gl.deleteBuffer(this.strip.buffer); for (const t of [this.light, this.matter, this.plan, ...this.glows]) t.dispose(); for (const p of this.programs) this.gl.deleteProgram(p.program); for (const t of [this.path, this.line, this.noise, this.face, this.map]) this.gl.deleteTexture(t) }
}
export { dot, norm, type V3 }
