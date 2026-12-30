import { fieldCrop, FORK, ISLET, ISLET_PERIOD, LEGS, projection, silhouette, type Camera, type Frame } from './mandelbrot-model'
import { field, lens, relief, vertex } from './mandelbrot-shader'
import { FINISH, RISE, type Spray } from './spray'
import { beadsFragment, beadsVertex } from './spray-shader'
import { LIMIT, prefix, real, returnMap, type Reference, type Site } from './precision'

export type Marble = { path: Float32Array; count: number; x: number; y: number; lift: number; pulse: number }
type Target = { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number }
type Surface = 'rock' | 'scatter' | 'water'
type Dissolve = { other: Camera; weight: number; spread?: number }
type Program = { handle: WebGLProgram; uniforms: Record<string, WebGLUniformLocation> }

function program(gl: WebGL2RenderingContext, source: string, vs = vertex): Program {
  const handle = gl.createProgram()!
  for (const [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, source]] as const) {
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

function makeTarget(gl: WebGL2RenderingContext): Target {
  gl.activeTexture(gl.TEXTURE3)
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
  private drops: Program
  private seeds: WebGLTexture
  private planted?: Spray
  private marks: WebGLTexture
  private recording = false
  private grain: WebGLTexture
  private track: WebGLTexture
  private terrain: Target
  private previousField?: { frame: Frame; camera: Camera; quality: number }
  private picture: Target
  private incoming: Target
  private preview?: Target
  private mix = 0
  private spread = 0
  private departure?: Camera
  private registered?: Frame
  private uploaded = new Set<Reference>()
  private worker: Worker
  private routes: Reference[] = []
  private map?: ReturnType<typeof returnMap>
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
    this.drops = program(gl, beadsFragment, beadsVertex)
    gl.activeTexture(gl.TEXTURE4)
    this.seeds = texture(gl, false)
    gl.activeTexture(gl.TEXTURE5)
    this.marks = texture(gl, true)
    this.terrain = makeTarget(gl)
    this.picture = makeTarget(gl)
    this.incoming = makeTarget(gl)
    gl.activeTexture(gl.TEXTURE0)
    this.grain = texture(gl, true, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, randomTile())
    gl.activeTexture(gl.TEXTURE1)
    this.track = texture(gl, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 9 * (LEGS.length + 1), 0, gl.RGBA, gl.FLOAT, null)
    const worker = this.worker = new Worker(new URL('./reference.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = fail
    worker.onmessage = ({ data }: MessageEvent<Reference | { token: number; lost: boolean }>) => {
      if ('token' in data) {
        if (data.token === this.probeToken) this.onProbe?.(data.lost)
        return
      }
      if (LEGS.some(c => c.re === data.at.re && c.im === data.at.im)) {
        this.routes.push(data)
        this.upload(data, this.routes.length * 9)
      }
      else { this.local = data; this.pending = false }
      if (this.waiting) wake()
    }
    for (const site of LEGS) worker.postMessage(site)
  }

  locate(frame: Frame, camera: Camera, accept: (lost: boolean) => void) {
    this.onProbe = accept
    this.worker.postMessage({ frame, camera, token: ++this.probeToken })
  }

  private reference(center: Site, scale: number) {
    if (scale >= .01) return
    // Retain the same return map while panning across several fields of
    // view. Recentring near an island would discard its 75-hop reference.
    const radius = scale * (scale < 1e-7 ? 64 : 1.5)
    const route = this.routes.find(c => near(c.at, center, radius))
    if (route) return route
    if (LEGS.some(c => near(c, center, radius))) {
      this.waiting = true
      return
    }
    if (this.local && near(this.local.at, center, scale * 1.5)) return this.local
    if (!this.pending) {
      this.worker.postMessage(center)
      this.pending = true
    }
    this.waiting = true
    if (this.loaded && near(this.loaded.at, center, scale * 96)) return this.loaded
  }

  private upload(ref: Reference, row: number) {
    if (this.uploaded.has(ref)) return
    const gl = this.gl
    for (let i = 0; i <= ref.end; ++i) {
      const a = ref.orbit[i * 2], b = ref.orbit[i * 2 + 1]
      this.pixels[4 * i] = a
      this.pixels[4 * i + 1] = b
      this.pixels[4 * i + 2] = a - Math.fround(a)
      this.pixels[4 * i + 3] = b - Math.fround(b)
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, 256, 9, gl.RGBA, gl.FLOAT, this.pixels)
    if (!row && this.loaded) this.uploaded.delete(this.loaded)
    this.uploaded.add(ref)
  }

  private start(p: Program) {
    this.gl.useProgram(p.handle)
    this.gl.uniform1i(p.uniforms.grain, 0)
    return p.uniforms
  }

  draw(f: Frame, camera: Camera, quality: number, time: number, refining = false, join?: Dissolve, rain = false, descending = false) {
    // Budget for long orbits *before* reaching the fork and the tiny
    // island. Keep the presentation buffer fixed throughout the flight.
    this.waiting = false
    const cap = !descending ? .825 : camera.depth < 16.04 ? .755 : camera.depth < 20.94 ? .69 : .615
    if (join || rain) this.registered = undefined
    const q = quality >= 1 ? quality : Math.min(quality, cap) * (join ? .78 : 1)
    // A flight between remote places leaves a fixed view behind. Cache
    // just that view. During a dive both cameras move, so both are drawn.
    this.mix = 0
    this.spread = join?.spread ?? 0
    if (join && (this.departure === join.other || this.render(this.incoming, f, join.other, q, time, false))) {
      this.mix = join.weight
    }
    this.departure = this.mix ? join?.other : undefined
    // A brief zoom needs no new exterior pixels. When under load or deep
    // into the flight, use a single extra view of the last *height field*.
    // Recast the rays, light and water at the true scale on every frame.
    const reusable = descending && !join && !rain
    const prev = this.previousField
    const crop = reusable && prev?.frame === f && prev.quality === q ? fieldCrop(prev.camera, camera) : 1
    const surface = !rain ? 'rock' : this.mix ? 'water' : 'scatter'
    const drawn = this.render(this.picture, f, camera, q, time, refining, surface, crop)
    this.previousField = drawn && reusable && crop === 1 ? { frame: f, camera, quality: q } : undefined
    return drawn
  }

  private render(picture: Target, f: Frame, camera: Camera, quality: number, time: number, refining: boolean, surface: Surface = 'rock', crop = 1) {
    const gl = this.gl
    const rain = surface === 'scatter'
    const scale = 10 ** -camera.depth, { stretch } = projection(f, camera)
    const ref = this.reference(camera.center, scale)
    if (!ref && scale < .0001) return false
    const phone = f.w < 760 || f.h < 520
    const resting = quality >= 1
    const output = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(2_200_000 / (f.w * f.h)))
    const cw = Math.round(f.w * output), ch = Math.round(f.h * output)
    if (picture === this.picture && (this.canvas.width !== cw || this.canvas.height !== ch)) {
      this.canvas.width = cw
      this.canvas.height = ch
    }
    const ratio = !resting ? Math.min(phone ? 1.5 : 1, Math.sqrt(1_000_000 / (f.w * f.h))) * quality
      : refining ? Math.min(output * 1.12, Math.sqrt(1_800_000 / (f.w * f.h)))
      : Math.min(output * 1.7, Math.sqrt(3_600_000 / (f.w * f.h)))
    const w = Math.max(2, Math.round(f.w * ratio)), h = Math.max(2, Math.round(f.h * ratio))
    const padding = 1.105
    const spanX = f.w / f.scale, spanY = f.h / (f.scale * stretch)
    const island = ref?.at.re === ISLET.re && ref?.at.im === ISLET.im
    const fork = ref?.at.re === FORK.re && ref?.at.im === FORK.im
    const cliff = Math.max(1 - Math.min(1, Math.max(0, camera.depth / 1.35)) ** 2,
      island ? Math.max(0, (camera.depth - 30.4) / 1.6) : 0)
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
      gl.uniform1f(u.cliff, cliff)
      gl.uniform1f(u.depth, camera.depth)
      gl.uniform1f(u.landing, island ? 1 : 0)
      return u
    }
    const tw = Math.ceil(w * padding), th = Math.ceil(h * padding)
    const resize = tw !== this.terrain.width || th !== this.terrain.height
    if (resize) crop = 1
    const survey = crop === 1 && (surface !== 'water' || !this.terrain.width)
    if (survey) {
      bind(gl, this.terrain, tw, th, this.half)
      // Record the first escaping hop alongside the terrain during the
      // scatter step only. No per-frame readback and no second iteration.
      if (rain && (resize || !this.recording)) {
        gl.activeTexture(gl.TEXTURE5)
        gl.bindTexture(gl.TEXTURE_2D, this.marks)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, tw, th, 0, gl.RED, gl.UNSIGNED_BYTE, null)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.marks, 0)
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
      } else if (!rain && this.recording) {
        gl.drawBuffers([gl.COLOR_ATTACHMENT0])
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0)
      }
      this.recording = rain
      const a = common(this.survey, padding)
      gl.uniform1i(a.track, 1)
      gl.uniform1f(a.scale, scale)
      gl.uniform2f(a.centre, real(camera.center.re), real(camera.center.im))
      gl.uniform1i(a.last, island ? ISLET_PERIOD : ref?.end ?? 0)
      gl.uniform1i(a.fast, island && scale < 1e-25 ? 1 : 0)
      const split = (uniform: WebGLUniformLocation, x: number, y: number) =>
        gl.uniform4f(uniform, x, y, x - Math.fround(x), y - Math.fround(y))
      if (ref && island) {
        const m = this.map ??= returnMap(ref, ISLET_PERIOD)
        split(a.U, m.ux, m.uy)
        split(a.scaledV, m.vx*scale, m.vy*scale)
      }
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
        // Guided legs have permanent rows. Even a two-camera dissolve
        // therefore requires no repeated upload of the reference orbit.
        const row = (this.routes.indexOf(ref) + 1) * 9
        gl.uniform1i(a.trackRow, row)
        this.upload(ref, row)
        if (!row) this.loaded = ref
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
      const budget = !resting ? fork ? 320 : phone ? 112 : 160 : refining ? 320 : phone ? 640 : 1152
      const cycles = Math.max(0, camera.depth - 22)
      const returns = camera.depth < 30.65 ? 0 : (camera.depth - 30.65) / 1.35
      const laps = !resting ? 28 : refining || phone ? 55 : 108
      const limit = island ? Math.max(budget, 172 + 8 * cycles ** 2 + ISLET_PERIOD * laps * returns ** 4) : budget
      gl.uniform1i(a.steps, Math.min(island ? ISLET_PERIOD * 128 : LIMIT, skip + Math.floor(limit)))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    bind(gl, picture, w, h)
    const b = common(this.shade)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.terrain.texture)
    if (survey) gl.generateMipmap(gl.TEXTURE_2D)
    if (resize) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.uniform1f(b.crop, crop)
    gl.uniform1i(b.vacant, surface === 'water' ? 1 : 0)
    gl.uniform1i(b.terrain, 2)
    gl.uniform1f(b.padding, padding)
    gl.uniform2f(b.texel, 1 / w, 1 / h)
    gl.uniform1f(b.overhead, camera.flat)
    const altitude = .071 + cliff * .009 - .042 * Math.min(1, Math.max(0, camera.depth / 3))
    gl.uniform1f(b.height, altitude)
    gl.uniform1f(b.drop, altitude * Math.sqrt(1 - stretch * stretch) / stretch)
    gl.uniform1f(b.time, time)
    gl.uniform1f(b.phone, f.w < f.h ? 1 : 0)
    gl.uniform1i(b.samples, !resting ? 12 : refining ? 22 : 38)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (rain) {
      bind(gl, this.incoming, Math.min(w, cw), Math.min(h, ch))
      gl.uniform1i(b.vacant, 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    return true
  }

  /** Render a small live survey through the same shaders, in the same
   * context. The site thumbnails are made on demand and never fetched. */
  thumbnail(target: HTMLCanvasElement, camera: Camera, f: Frame) {
    const gl = this.gl, t = this.preview ??= makeTarget(this.gl)
    if (!this.render(t, f, camera, 1, 0, true)) return false
    const bytes = new Uint8Array(t.width*t.height*4)
    gl.readPixels(0, 0, t.width, t.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    target.width = t.width
    target.height = t.height
    const ctx = target.getContext('2d')
    if (!ctx) return false
    const pixels = ctx.createImageData(t.width,t.height)
    for (let row=0;row<t.height;row++) {
      const width = t.width*4
      const i = (t.height-1-row)*width
      pixels.data.set(bytes.subarray(i,i+width),row*width)
    }
    for (let i=3;i<bytes.length;i+=4) pixels.data[i] = 255
    ctx.putImageData(pixels,0,0)
    return true
  }

  display(f: Frame, bead?: Marble, clock = 0, rain?: Spray, reveal = 1, outline = 0) {
    if (!this.picture.width) return
    if (this.mix) rain = undefined
    if (outline && this.map && f !== this.registered) {
      this.render(this.incoming, f, silhouette(this.map), 1, 0, true)
      this.registered = f
    }
    if (this.registered !== f) outline = 0
    const gl = this.gl, a = this.start(this.compose)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.picture.texture)
    gl.uniform1i(a.view, 2)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, this.mix || rain || outline ? this.incoming.texture : this.picture.texture)
    gl.uniform1i(a.other, 3)
    gl.uniform1f(a.join, this.mix)
    gl.uniform1f(a.spread, this.spread)
    gl.uniform2f(a.anchor, f.anchor.x / f.w, 1 - f.anchor.y / f.h)
    gl.uniform1f(a.outline, outline)
    gl.uniform1i(a.shower, rain ? 1 : 0)
    if (rain) {
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, this.seeds)
      const patch = rain.takePatch()
      if (this.planted !== rain) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, rain.cols, rain.rows, 0, gl.RGBA, gl.FLOAT, rain.seeds)
      } else if (patch) {
        const { left, top, right, bottom } = patch
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, rain.cols)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, left, top, right-left, bottom-top,
          gl.RGBA, gl.FLOAT, rain.seeds, 4 * (top * rain.cols + left))
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
      }
      gl.activeTexture(gl.TEXTURE5)
      gl.bindTexture(gl.TEXTURE_2D, this.marks)
      gl.uniform1i(a.seeds, 4)
      gl.uniform1i(a.signalMap, 5)
      gl.uniform1f(a.pad, 1.105)
      gl.uniform1f(a.rainfall, rain.time)
      gl.uniform1f(a.pouring, reveal < 1 ? -Math.max(.0001,reveal) : Math.max(0, rain.full))
      const t = Math.max(0, Math.min(1, (rain.full - RISE) / (FINISH - RISE)))
      gl.uniform1f(a.liftCoast, t*t*(3-2*t))
    }
    this.planted = rain
    gl.uniform2f(a.size, f.w, f.h)
    gl.uniform1f(a.clock, clock)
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
    if (rain?.active && reveal >= 1) this.sprinkle(f, rain)
  }

  private sprinkle(f: Frame, rain: Spray) {
    const gl = this.gl, u = this.start(this.drops)
    gl.uniform1i(u.seeds, 4)
    gl.uniform1f(u.rainfall, rain.time)
    gl.uniform1f(u.radius, Math.min(4.2, Math.max(2.6, f.w / rain.cols * .37)))
    gl.uniform1f(u.pixel, this.canvas.width / f.w)
    gl.uniform2f(u.size, f.w, f.h)
    gl.uniform2f(u.home, real(f.home.re), real(f.home.im))
    gl.uniform2f(u.turn, f.cos, -f.sin)
    gl.uniform2f(u.anchor, f.anchor.x/f.w, 1 - f.anchor.y/f.h)
    gl.uniform2f(u.span, f.w/f.scale, f.h/(f.scale*f.tilt))
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArrays(gl.POINTS, 0, rain.cols*rain.rows)
    gl.disable(gl.BLEND)
  }

  dispose() {
    this.worker.terminate()
    const gl = this.gl
    for (const p of [this.survey, this.shade, this.compose, this.drops]) gl.deleteProgram(p.handle)
    for (const t of [this.picture, this.incoming, this.terrain, this.preview]) {
      if (t) { gl.deleteFramebuffer(t.buffer); gl.deleteTexture(t.texture) }
    }
    gl.deleteTexture(this.seeds)
    gl.deleteTexture(this.marks)
    gl.deleteTexture(this.grain)
    gl.deleteTexture(this.track)
  }
}
