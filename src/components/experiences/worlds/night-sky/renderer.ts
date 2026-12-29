import { basis, type View } from './camera'
import { clamp, spinFrom, type Sky, type lightsAt } from './model'
import common from './shaders/common.glsl?raw'
import screen from './shaders/screen.vert?raw'
import skyFragment from './shaders/sky.frag?raw'
import groundFragment from './shaders/ground.frag?raw'
import starsVertex from './shaders/stars.vert?raw'
import starsFragment from './shaders/stars.frag?raw'
import trailsVertex from './shaders/trails.vert?raw'
import trailsFragment from './shaders/trails.frag?raw'
import catalogueUrl from './art/hip.bin?url'
import galaxyUrl from './art/milky-way-data.webp?url'
import { campsite } from './camp'
import { Field, trailGeometry } from './field'
import { starRows } from './starRows'
import { BINS, Pollution } from './pollution'
import groveUrl from './art/grove-data.webp?url'
import ridgeUrl from './art/ridge-data.webp?url'

export type Trace = { start: number; end: number; fade: number }
export type Exposure = Trace & { stack: number }
type GL = WebGL2RenderingContext
type Lights = ReturnType<typeof lightsAt>
export type Appearance = { city: number; galaxy: number; relief: number; offset: number }
export const clearNight = (): Appearance => ({ city: 0, galaxy: 1, relief: 1, offset: 0 })

function program(gl: GL, vertex: string, fragment: string) {
  const id = gl.createProgram()!
  function attach(type: number, body: string) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, '#version 300 es\n' + common + '\n' + body)
    gl.compileShader(shader)
    gl.attachShader(id, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, vertex)
  attach(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(id)
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
    const messages = gl
      .getAttachedShaders(id)
      ?.map(s => gl.getShaderInfoLog(s))
      .join('\n')
    const log = gl.getProgramInfoLog(id)
    gl.deleteProgram(id)
    throw Error(messages || log || 'Sky shader')
  }
  const uniforms = new Map<string, WebGLUniformLocation | null>()
  return {
    id,
    u(name: string) {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(id, name))
      return uniforms.get(name)!
    },
  }
}

async function asset(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw Error(response.statusText + ' ' + url)
  return response
}
async function image(url: string, signal: AbortSignal, width: number, limit: number) {
  const blob = await (await asset(url, signal)).blob()
  return createImageBitmap(blob, {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
    ...(width > limit ? { resizeWidth: limit, resizeQuality: 'high' as const } : {}),
  })
}

export class Renderer {
  readonly textArea = new Float32Array(3)
  private gl: GL
  private passes: ReturnType<typeof program>[]
  private buffers: WebGLBuffer[] = []
  private textures: WebGLTexture[] = []
  private starCount = 0
  private rings?: ReturnType<typeof trailGeometry>
  private request = new AbortController()
  private ratio = 1
  readonly ready: Promise<void>
  readonly districts = new Pollution()
  field?: Field
  private refresh = false
  private pickBuffer?: { frame: WebGLFramebuffer; colour: WebGLRenderbuffer }
  private cityReady?: Promise<void>
  private lampCount = 0
  private districtRevision = -1

  get frameSky() {
    return this.sky
  }
  get frameLights() {
    return this.lights
  }

  constructor(
    canvas: HTMLCanvasElement,
    private sky: Sky,
    private lights: Lights,
  ) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false })
    if (!gl) throw Error('WebGL 2 unavailable')
    this.gl = gl
    this.passes = [
      program(gl, screen, skyFragment),
      program(gl, starsVertex, starsFragment),
      program(gl, trailsVertex, trailsFragment),
      program(gl, screen, groundFragment),
    ]
    this.ready = this.load(sky)
  }
  private async load(origin: Sky) {
    const {
      gl,
      request: { signal },
    } = this
    const limit: number = gl.getParameter(gl.MAX_TEXTURE_SIZE)
    const [stars, galaxy, ground, grove] = await Promise.all([
      asset(catalogueUrl, signal).then(async v => starRows(new Uint8Array(await v.arrayBuffer()))),
      image(galaxyUrl, signal, 4096, limit),
      image(ridgeUrl, signal, 8192, limit),
      image(groveUrl, signal, 1024, limit),
    ])
    try {
      if (signal.aborted) return
      this.field = new Field(stars, origin)
      const data = this.field.trails
      this.starCount = data.length / 5
      this.rings = trailGeometry(data, origin)
      for (const values of [this.field.sources, this.lights.planets, this.rings.vertices, this.field.motion]) {
        const buf = gl.createBuffer()!
        this.buffers.push(buf)
        gl.bindBuffer(gl.ARRAY_BUFFER, buf)
        gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW)
      }
      for (const [unit, source] of [
        galaxy,
        ground,
        null,
        grove,
        campsite(gl.canvas.width, gl.canvas.height),
      ].entries()) {
        const tex = gl.createTexture()!
        this.textures.push(tex)
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, tex)
        if (source) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
          if (unit > 2) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        } else {
          let seed = 4213
          const noise = Uint8Array.from({ length: 256 * 256 }, () => (seed = (seed * 16807) % 2147483647) & 255)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, noise)
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
      // A transparent placeholder keeps the sampler complete until the
      // first visit to a city. Districts are one short, unfiltered scanline.
      for (const unit of [5, 6]) {
        const tex = gl.createTexture()!
        this.textures.push(tex)
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, unit === 5 ? 1 : BINS, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      }
    } finally {
      galaxy.close()
      ground.close()
      grove.close()
    }
  }
  city() {
    if (!this.cityReady)
      this.cityReady = this.ready.then(async () => {
        const {
          gl,
          request: { signal },
        } = this
        const { city, lamps, vertex, fragment } = await import('./lamps')
        const [source, records] = await Promise.all([
          image(city, signal, 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)),
          asset(lamps, signal).then(r => r.arrayBuffer()),
        ])
        if (!signal.aborted) {
          if (records.byteLength % 6) throw Error('Invalid window catalogue')
          this.passes.push(program(gl, vertex, fragment))
          const lights = gl.createBuffer()!
          this.buffers.push(lights)
          gl.bindBuffer(gl.ARRAY_BUFFER, lights)
          gl.bufferData(gl.ARRAY_BUFFER, records, gl.STATIC_DRAW)
          this.lampCount = records.byteLength / 6
          gl.activeTexture(gl.TEXTURE5)
          gl.bindTexture(gl.TEXTURE_2D, this.textures[5])
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
          gl.generateMipmap(gl.TEXTURE_2D)
        }
        source.close()
      })
    return this.cityReady
  }
  update(sky: Sky, lights: Lights) {
    this.sky = sky
    this.refresh ||= this.lights !== lights
    this.lights = lights
  }
  resize(w: number, h: number, still?: { scale: number; near: number }) {
    const { gl } = this
    const scale = still?.scale ?? Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(3_000_000 / (w * h)))
    gl.canvas.width = Math.round(w * scale)
    gl.canvas.height = Math.round(h * scale)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    if (this.textures[4]) {
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, this.textures[4])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, campsite(w, h, still?.near))
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    this.ratio = Math.max(0.82, scale * clamp(Math.sqrt(h / 890), 0.81, 1.3) * (w / h < 0.9 ? 0.84 : 1))
  }
  draw(camera: View, exposure: Exposure, moment: number, remnant?: Trace, look = clearNight()) {
    if (!this.starCount) return
    const {
      gl,
      sky,
      lights: { moon, sun, moonRadius, sunRadius, towardSun, fraction },
    } = this
    const w = gl.canvas.width,
      h = gl.canvas.height,
      view = basis(camera)
    const { start, end, stack } = exposure
    if (this.refresh) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[1])
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lights.planets)
      this.refresh = false
    }
    // A hundred windows can be fading independently while the light
    // dome stays put. Keep the existing texture until the next district.
    if (look.city > 0 && this.districtRevision !== this.districts.revision) {
      gl.activeTexture(gl.TEXTURE6)
      gl.bindTexture(gl.TEXTURE_2D, this.textures[6])
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BINS, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.districts.pixels)
      this.districtRevision = this.districts.revision
    }
    const fade = Math.max(exposure.fade, remnant?.fade ?? 0)
    const a = spinFrom(sky.time, start),
      b = spinFrom(sky.time, end)
    const moonGlow = Math.pow(fraction, 2.1) * Math.sqrt(clamp(moon.ray[2] * 1.4, 0, 1))
    const use = (index: number) => {
      const { id, u } = this.passes[index]
      gl.useProgram(id)
      gl.uniformMatrix3fv(u('view'), false, view)
      gl.uniformMatrix3fv(u('sky'), false, sky.rotation)
      gl.uniform3fv(u('pole'), sky.pole)
      gl.uniform3fv(u('moon'), moon.ray)
      gl.uniform3fv(u('sun'), sun.ray)
      gl.uniform1f(u('sunAlt'), sun.alt)
      gl.uniform1f(u('moonGlow'), moonGlow)
      gl.uniform1f(u('fade'), fade)
      gl.uniform1f(u('stack'), stack)
      gl.uniform1f(u('city'), look.city)
      gl.uniform1i(u('districts'), 6)
      gl.uniform2f(u('size'), w, h)
      if (index === 1 || index === 2) gl.uniform3fv(u('textArea'), this.textArea)
      gl.uniform3f(u('lens'), w * camera.x, h * (1 - camera.y), h * camera.focal)
      gl.uniform2f(u('turn'), a, b)
      gl.uniform1f(u('dpr'), this.ratio)
      return u
    }
    const bind = (which: number, instanced: number) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[which])
      for (const loc of [0, 1]) {
        gl.enableVertexAttribArray(loc)
        gl.vertexAttribPointer(loc, loc ? 2 : 3, gl.FLOAT, false, 20, loc * 12)
        gl.vertexAttribDivisor(loc, instanced)
      }
    }
    gl.disable(gl.BLEND)
    const back = use(0)
    gl.uniform1i(back('galaxy'), 0)
    gl.uniform1f(back('galaxyGain'), look.galaxy)
    gl.uniform1i(back('noiseMap'), 2)
    gl.uniform3fv(back('moonLight'), towardSun)
    gl.uniform1f(back('moonRadius'), moonRadius)
    gl.uniform1f(back('sunRadius'), sunRadius)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    if (fade > 0 && this.rings) {
      const visible = this.rings.count(sky, camera, w / h)
      const total = this.rings.vertices.length / 5
      const trail = use(2)
      bind(2, 1)
      const from = remnant ? spinFrom(sky.time, remnant.start) : 0
      const to = remnant ? spinFrom(sky.time, remnant.end) : 0
      // Share the tessellation budget when re-grabbing during a fade.
      const density = Math.min(16, (299_000 / total - 4) / (Math.abs(a - b) + Math.abs(from - to)))
      const arc = (x: number, y: number, value: number) => {
        if (Math.abs(y - x) < 0.0001) return
        const intervals = Math.max(2, Math.ceil(density * Math.abs(y - x)))
        gl.uniform2f(trail('turn'), x, y)
        gl.uniform1f(trail('fade'), value)
        gl.uniform1f(trail('intervals'), intervals)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (intervals + 1), visible)
      }
      if (remnant) arc(from, to, remnant.fade)
      arc(a, b, exposure.fade)
    }
    const point = use(1)
    gl.uniform1f(point('moment'), moment)
    gl.uniform1f(point('planets'), 0)
    gl.uniform1f(point('years'), sky.time.tt / 365.25 + 8.75)
    gl.uniform3fv(point('velocity'), sky.velocity)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[3])
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0)
    bind(0, 0)
    gl.drawArrays(gl.POINTS, 0, this.starCount)
    gl.disableVertexAttribArray(2)
    if (stack < 1) {
      gl.uniform1f(point('planets'), 1)
      bind(1, 0)
      gl.drawArrays(gl.POINTS, 0, 5)
    }
    gl.disableVertexAttribArray(0)
    gl.disableVertexAttribArray(1)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    const land = use(3)
    gl.uniform1i(land('landscape'), 1)
    gl.uniform1i(land('grove'), 3)
    gl.uniform1i(land('camp'), 4)
    gl.uniform1i(land('buildings'), 5)
    gl.uniform1f(land('relief'), look.relief)
    const ledge = look.offset +
        camera.y +
        2 * camera.focal * Math.tan((camera.alt * Math.PI) / 360) -
        (w / h < 0.9 ? 0.117 : 0.104)
    gl.uniform1f(land('ledge'), ledge)
    const split = this.lampCount > 0 && look.city > 0.001
    gl.uniform1i(land('layer'), split ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (split) {
      const windows = use(4)
      gl.uniform1f(windows('ledge'), ledge)
      gl.uniform1f(windows('moment'), moment)
      gl.uniform4fv(windows('swept[0]'), this.districts.swept)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[4])
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, 6, 0)
      gl.drawArrays(gl.POINTS, 0, this.lampCount)
      gl.disableVertexAttribArray(0)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(this.passes[3].id)
      gl.uniform1i(land('layer'), 2)
      // The nearest layer only reaches the treetops. See ground.frag:
      // maximum span .272, base .079, with at most .033 of relief.
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(0, 0, w, clamp(Math.ceil(h * (1.23 - ledge)), 0, h))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.disable(gl.SCISSOR_TEST)
      gl.uniform1i(land('layer'), 0)
    }
  }
  /** Draw just the foreground alpha for a tap using the same projection
   * and textures as the photograph. A small viewport around the finger
   * gives one sample per CSS pixel. Keyboard picking spans the whole sky.
   * The ordinary animation loop never reads back from the GPU. */
  foreground(width: number, height: number, finger?: { x: number; y: number }) {
    const { gl } = this,
      side = 192
    const w = finger ? width : side,
      h = finger ? height : side
    const left = finger ? Math.round(finger.x) - side / 2 : 0
    const bottom = finger ? Math.round(height - finger.y) - side / 2 : 0
    const rgba = new Uint8Array(side * side * 4)
    if (!this.pickBuffer) {
      const frame = gl.createFramebuffer()!,
        colour = gl.createRenderbuffer()!
      gl.bindRenderbuffer(gl.RENDERBUFFER, colour)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, side, side)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour)
      gl.bindRenderbuffer(gl.RENDERBUFFER, null)
      this.pickBuffer = { frame, colour }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickBuffer.frame)
    gl.viewport(-left, -bottom, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.disable(gl.BLEND)
    gl.useProgram(this.passes[3].id)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    return (x: number, y: number) => {
      const col = Math.floor(w * x) - left,
        row = Math.floor(h * (1 - y)) - bottom
      return rgba[4 * (row * side + col) + 3] > 127
    }
  }
  dispose() {
    this.request.abort()
    if (this.pickBuffer) {
      this.gl.deleteFramebuffer(this.pickBuffer.frame)
      this.gl.deleteRenderbuffer(this.pickBuffer.colour)
    }
    this.buffers.forEach(v => this.gl.deleteBuffer(v))
    this.textures.forEach(v => this.gl.deleteTexture(v))
    this.passes.forEach(v => this.gl.deleteProgram(v.id))
  }
}
