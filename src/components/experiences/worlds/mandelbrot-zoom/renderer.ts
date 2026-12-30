import { COURSE, projection, type Camera, type Frame } from './mandelbrot-model'
import { field, lens, relief, vertex } from './mandelbrot-shader'
import { LIMIT, prefix, real, type Reference, type Site } from './precision'

export type Marble = { path: Float32Array; count: number; x: number; y: number; lift: number; pulse: number }
type Target = { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number }
type Program = { handle: WebGLProgram; uniforms: Record<string, WebGLUniformLocation> }

function program(gl: WebGL2RenderingContext, source: string): Program {
  const handle = gl.createProgram()!
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(handle, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(handle)
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    const message = gl.getAttachedShaders(handle)?.map(s => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(handle)
    gl.deleteProgram(handle)
    throw Error(message ?? 'Shader link failed')
  }
  const uniforms: Record<string, WebGLUniformLocation> = {}
  for (let i = 0; i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); ++i) {
    const name = gl.getActiveUniform(handle, i)!.name
    uniforms[name.replace('[0]', '')] = gl.getUniformLocation(handle, name)!
  }
  return { handle, uniforms }
}

function texture(gl: WebGL2RenderingContext, linear: boolean, tile = false) {
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  for (const param of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER]) gl.texParameteri(gl.TEXTURE_2D, param, linear ? gl.LINEAR : gl.NEAREST)
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, param, tile ? gl.REPEAT : gl.CLAMP_TO_EDGE)
  return t
}

function randomTile() {
  const bytes = new Uint8Array(256 * 256 * 4)
  let state = 92283
  for (let i = 0; i < bytes.length; i++) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    bytes[i] = state & 255
  }
  return bytes
}

function target(gl: WebGL2RenderingContext): Target {
  return { buffer: gl.createFramebuffer()!, texture: texture(gl, true), width: 0, height: 0 }
}

function bind(gl: WebGL2RenderingContext, t: Target, w: number, h: number, half = false) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.buffer)
  if (t.width !== w || t.height !== h) {
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, t.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.texture, 0)
    t.width = w
    t.height = h
  }
  gl.viewport(0, 0, w, h)
}

const near = (a: Site, b: Site, scale: number) => Math.max(Math.abs(real(a.re - b.re)), Math.abs(real(a.im - b.im))) < scale

/** Each stationary view pays for one supersampled relief. A jump only
 * composites the bead over the cached colour texture. */
export class CoastRenderer {
  private gl: WebGL2RenderingContext
  private half: boolean
  private survey: Program
  private shade: Program
  private compose: Program
  private grain: WebGLTexture
  private track: WebGLTexture
  private terrain: Target
  private picture: Target
  private worker: Worker
  private course?: Reference
  private local?: Reference
  private loaded?: Reference
  private pending = false
  private waiting = false
  private probeToken = 0
  private onProbe?: (lost: boolean) => void
  private pixels = new Float32Array(256 * 9 * 4)

  constructor(private canvas: HTMLCanvasElement, wake: () => void, fail: () => void) {
    const gl = canvas.getContext('webgl2', { alpha: false, depth: false, antialias: false, stencil: false })
    if (!gl) throw Error('WebGL 2')
    this.gl = gl
    this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
    this.survey = program(gl, field)
    this.shade = program(gl, relief)
    this.compose = program(gl, lens)
    this.terrain = target(gl)
    this.picture = target(gl)
    gl.activeTexture(gl.TEXTURE0)
    this.grain = texture(gl, true, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, randomTile())
    gl.activeTexture(gl.TEXTURE1)
    this.track = texture(gl, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 9, 0, gl.RGBA, gl.FLOAT, this.pixels)
    const worker = this.worker = new Worker(new URL('./reference.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = fail
    worker.onmessage = ({ data }: MessageEvent<Reference | { token: number; lost: boolean }>) => {
      if ('token' in data) {
        if (data.token === this.probeToken) this.onProbe?.(data.lost)
        return
      }
      if (data.at.re === COURSE.re && data.at.im === COURSE.im) this.course = data
      else { this.local = data; this.pending = false }
      if (this.waiting) wake()
    }
    worker.postMessage(COURSE)
  }

  locate(frame: Frame, camera: Camera, accept: (lost: boolean) => void) {
    this.onProbe = accept
    this.worker.postMessage({ frame, camera, token: ++this.probeToken })
  }

  private reference(center: Site, scale: number) {
    this.waiting = false
    if (scale >= .01) return
    if (near(COURSE, center, scale * 1.5)) {
      this.waiting = !this.course
      return this.course
    }
    if (this.local && near(this.local.at, center, scale * 1.5)) return this.local
    if (!this.pending) {
      this.worker.postMessage(center)
      this.pending = true
    }
    this.waiting = true
    if (this.loaded && near(this.loaded.at, center, scale * 96)) return this.loaded
  }

  private start(p: Program) {
    this.gl.useProgram(p.handle)
    this.gl.uniform1i(p.uniforms.grain, 0)
    return p.uniforms
  }

  draw(f: Frame, camera: Camera, quality: number, time: number, refining = false) {
    const gl = this.gl
    const scale = 10 ** -camera.depth, { stretch } = projection(f, camera)
    const ref = this.reference(camera.center, scale)
    if (!ref && scale < .0001) return false
    const phone = f.w < 760 || f.h < 520
    const resting = quality >= 1
    const output = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(2_200_000 / (f.w * f.h)))
    const cw = Math.round(f.w * output), ch = Math.round(f.h * output)
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw
      this.canvas.height = ch
    }
    const ratio = !resting ? Math.min(phone ? 1.5 : 1, Math.sqrt(1_000_000 / (f.w * f.h))) * quality
      : refining ? Math.min(output * 1.12, Math.sqrt(1_800_000 / (f.w * f.h)))
      : Math.min(output * 1.7, Math.sqrt(3_600_000 / (f.w * f.h)))
    const w = Math.max(2, Math.round(f.w * ratio)), h = Math.max(2, Math.round(f.h * ratio))
    const padding = 1.105
    const spanX = f.w / f.scale, spanY = f.h / (f.scale * stretch)
    const lo = Math.max(0, camera.depth * Math.log2(10))
    const oct = Math.floor(lo)
    // Reduce the origin before casting to float, even beyond the 100th octave.
    // Both layers sample the same tile at their common endpoint.
    const tile = (n: bigint) => real((n << BigInt(oct)) % (512n << 224n))
    const common = (p: Program, pad = 1) => {
      const u = this.start(p)
      gl.uniform2f(u.anchor, f.anchor.x / (f.w * pad), (1 - f.anchor.y / f.h) / pad)
      gl.uniform2f(u.span, spanX * pad, spanY * pad)
      gl.uniform2f(u.turn, f.cos, -f.sin)
      gl.uniform2f(u.phase, tile(camera.center.re), tile(camera.center.im))
      gl.uniform1f(u.octave, scale * 2 ** oct)
      gl.uniform1f(u.blend, lo - oct)
      return u
    }
    bind(gl, this.terrain, Math.ceil(w * padding), Math.ceil(h * padding), this.half)
    const a = common(this.survey, padding)
    gl.uniform1i(a.track, 1)
    gl.uniform1f(a.scale, scale)
    gl.uniform2f(a.centre, real(camera.center.re), real(camera.center.im))
    gl.uniform1i(a.last, ref?.end ?? 0)
    const split = (uniform: WebGLUniformLocation, x: number, y: number) =>
      gl.uniform4f(uniform, x, y, x - Math.fround(x), y - Math.fround(y))
    const x = real(camera.center.re - (ref?.at.re ?? 0n)) / scale
    const y = real(camera.center.im - (ref?.at.im ?? 0n)) / scale
    gl.uniform1i(a.refine, resting && !refining ? 1 : 0)
    if (resting && !refining) {
      // Pixel centres for the second, compensated evaluation. Interpolated
      // UVs would throw away the extra mantissa bits before the first hop.
      const u = -f.anchor.x / f.scale, v = (f.anchor.y - f.h) / (f.scale * stretch)
      const dx = spanX * padding / this.terrain.width, dy = spanY * padding / this.terrain.height
      split(a.corner, x + f.cos * u + f.sin * v, y + f.cos * v - f.sin * u)
      split(a.east, dx * f.cos, -dx * f.sin)
      split(a.north, dy * f.sin, dy * f.cos)
      split(a.unit, scale, 0)
      gl.uniform1ui(a.keepBits, 0xffffffff)
    }
    let skip = 0
    if (ref) {
      if (ref !== this.loaded) {
        for (let i = 0; i <= ref.end; ++i) {
          const a = ref.orbit[i * 2], b = ref.orbit[i * 2 + 1]
          this.pixels[4 * i] = a
          this.pixels[4 * i + 1] = b
          this.pixels[4 * i + 2] = a - Math.fround(a)
          this.pixels[4 * i + 3] = b - Math.fround(b)
        }
        gl.activeTexture(gl.TEXTURE1)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 9, gl.RGBA, gl.FLOAT, this.pixels)
        this.loaded = ref
      }
      const c = prefix(ref, scale, Math.hypot(spanX, spanY) + Math.hypot(x, y))
      skip = c.n
      gl.uniform2f(a.origin, x, y)
      split(a.A, c.ax, c.ay)
      split(a.B, c.bx, c.by)
      split(a.D, c.dx, c.dy)
    } else {
      gl.uniform2f(a.origin, 0, 0)
      split(a.A, 0, 0)
      split(a.B, 0, 0)
      split(a.D, 0, 0)
    }
    gl.uniform1i(a.skip, skip)
    gl.uniform1i(a.steps, Math.min(LIMIT, skip + (!resting ? phone ? 112 : 160 : refining ? 320 : phone ? 640 : 1152)))
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    bind(gl, this.picture, w, h)
    const b = common(this.shade)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.terrain.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.uniform1i(b.terrain, 2)
    gl.uniform1f(b.padding, padding)
    gl.uniform2f(b.texel, 1 / w, 1 / h)
    gl.uniform1f(b.overhead, camera.flat)
    const altitude = .071 - .042 * Math.min(1, Math.max(0, camera.depth / 3))
    gl.uniform1f(b.height, altitude)
    gl.uniform1f(b.drop, altitude * Math.sqrt(1 - stretch * stretch) / stretch)
    gl.uniform1f(b.depth, camera.depth)
    gl.uniform1f(b.time, time)
    gl.uniform1f(b.phone, f.w < f.h ? 1 : 0)
    gl.uniform1i(b.samples, !resting ? 12 : refining ? 22 : 38)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return true
  }

  display(f: Frame, bead?: Marble) {
    if (!this.picture.width) return
    const gl = this.gl, a = this.start(this.compose)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.picture.texture)
    gl.uniform1i(a.view, 2)
    gl.uniform2f(a.size, f.w, f.h)
    const aa = this.picture.width > this.canvas.width ? .285 : 0
    gl.uniform2f(a.stepSize, aa / this.canvas.width, aa / this.canvas.height)
    gl.uniform1i(a.count, bead?.count ?? 0)
    if (bead) {
      const radius = Math.min(19, Math.max(11, f.scale * .046))
      // Most of the screen needs just the cached image, even on the
      // longest spiral. Keep the penumbra and the landing pulse in bounds.
      let left = bead.x, right = bead.x, top = bead.y, bottom = bead.y
      for (let j = 0; j < bead.count; ++j) {
        const x = bead.path[2 * j], y = bead.path[2 * j + 1]
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
      const pad = 6 * radius
      gl.uniform4f(a.bounds, left - pad, top - pad, right + pad, bottom + pad)
      gl.uniform2fv(a.trail, bead.path)
      gl.uniform4f(a.ball, bead.x, bead.y, radius * (1 + .18 * bead.lift), bead.lift)
      gl.uniform1f(a.pulse, bead.pulse)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose() {
    this.worker.terminate()
    const gl = this.gl
    for (const p of [this.survey, this.shade, this.compose]) gl.deleteProgram(p.handle)
    for (const t of [this.picture, this.terrain]) { gl.deleteFramebuffer(t.buffer); gl.deleteTexture(t.texture) }
    gl.deleteTexture(this.grain)
    gl.deleteTexture(this.track)
  }
}
