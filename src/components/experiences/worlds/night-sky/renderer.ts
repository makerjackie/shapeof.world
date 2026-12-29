import { basis, type View } from './camera'
import { catalogue, clamp, dot, rotate, spinFrom, type Sky, type lightsAt, type Vec } from './model'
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
import ridgeUrl from './art/ridge-data.webp?url'

export type Trace = { start: number; end: number; fade: number }
export type Exposure = Trace & { stack: number }
type GL = WebGL2RenderingContext
type Lights = ReturnType<typeof lightsAt>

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
    const messages = gl.getAttachedShaders(id)?.map(s => gl.getShaderInfoLog(s)).join('\n')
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
    premultiplyAlpha: 'none', colorSpaceConversion: 'none',
    ...(width > limit ? { resizeWidth: limit, resizeQuality: 'high' as const } : {}),
  })
}

export class Renderer {
  private gl: GL
  private passes: ReturnType<typeof program>[]
  private buffers: WebGLBuffer[] = []
  private textures: WebGLTexture[] = []
  private starCount = 0
  private trailCount = 0
  private request = new AbortController()
  private ratio = 1
  readonly ready: Promise<void>

  constructor(canvas: HTMLCanvasElement, private sky: Sky, private lights: Lights) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false })
    if (!gl) throw Error('WebGL 2 unavailable')
    this.gl = gl
    this.passes = [
      program(gl, screen, skyFragment), program(gl, starsVertex, starsFragment),
      program(gl, trailsVertex, trailsFragment), program(gl, screen, groundFragment),
    ]
    this.ready = this.load()
  }
  private async load() {
    const { gl, request: { signal } } = this
    const limit: number = gl.getParameter(gl.MAX_TEXTURE_SIZE)
    const [stars, galaxy, ground] = await Promise.all([
      asset(catalogueUrl, signal).then(v => v.arrayBuffer()),
      image(galaxyUrl, signal, 4096, limit), image(ridgeUrl, signal, 8192, limit),
    ])
    try {
      if (signal.aborted) return
      const data = catalogue(stars, this.sky)
      this.starCount = data.length / 5
      // At the pole stars move more slowly across the sensor. Keep fainter
      // trails there and omit circles entirely outside the polar field.
      const trails = new Float32Array(data.length)
      const side = this.sky.observer.latitude < 0 ? -1 : 1
      for (let i = 0; i < data.length; i += 5) {
        const dir: Vec = [data[i], data[i+1], data[i+2]]
        const k = side * dot(rotate(this.sky.rotation, dir), this.sky.pole)
        if (k < -.65 || data[i+3] > 5.32 + 1.89 * clamp((k-.81) / .16, 0, 1)) continue
        trails.set(data.subarray(i, i+5), this.trailCount++ * 5)
      }
      for (const values of [data, this.lights.planets, trails.subarray(0, this.trailCount*5)]) {
        const buf = gl.createBuffer()!
        this.buffers.push(buf)
        gl.bindBuffer(gl.ARRAY_BUFFER, buf)
        gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW)
      }
      for (const [unit, source] of [galaxy, ground, null].entries()) {
        const tex = gl.createTexture()!
        this.textures.push(tex)
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, tex)
        if (source) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        } else {
          let seed = 4213
          const noise = Uint8Array.from({length: 256 * 256}, () => (seed = (seed * 16807) % 2147483647) & 255)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, noise)
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
    } finally {
      galaxy.close()
      ground.close()
    }
  }
  resize(w: number, h: number) {
    const { gl } = this
    const scale = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(3_000_000 / (w*h)))
    gl.canvas.width = Math.round(w * scale)
    gl.canvas.height = Math.round(h * scale)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    this.ratio = Math.max(.82, scale * clamp(Math.sqrt(h / 890), .81, 1.3) * (w / h < .9 ? .84 : 1))
  }
  draw(camera: View, exposure: Exposure, moment: number, remnant?: Trace) {
    if (!this.starCount) return
    const { gl, sky, lights: { moon, sun, moonRadius, sunRadius, towardSun, fraction } } = this
    const w = gl.canvas.width, h = gl.canvas.height, view = basis(camera)
    const { start, end, stack } = exposure
    const fade = Math.max(exposure.fade, remnant?.fade ?? 0)
    const a = spinFrom(sky.time,start), b = spinFrom(sky.time,end)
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
      gl.uniform2f(u('size'), w, h)
      gl.uniform3f(u('lens'), w * camera.x, h * (1-camera.y), h * camera.focal)
      gl.uniform2f(u('turn'), a, b)
      gl.uniform1f(u('dpr'), this.ratio)
      return u
    }
    const bind = (which: number, instanced: number) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[which])
      for (const loc of [0,1]) {
        gl.enableVertexAttribArray(loc)
        gl.vertexAttribPointer(loc, loc ? 2 : 3, gl.FLOAT, false, 20, loc * 12)
        gl.vertexAttribDivisor(loc, instanced)
      }
    }
    gl.disable(gl.BLEND)
    const back = use(0)
    gl.uniform1i(back('galaxy'), 0)
    gl.uniform1i(back('noiseMap'), 2)
    gl.uniform3fv(back('moonLight'), towardSun)
    gl.uniform1f(back('moonRadius'), moonRadius)
    gl.uniform1f(back('sunRadius'), sunRadius)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    if (fade > 0) {
      const trail = use(2)
      bind(2, 1)
      const from = remnant ? spinFrom(sky.time,remnant.start) : 0
      const to = remnant ? spinFrom(sky.time,remnant.end) : 0
      // Share the tessellation budget when re-grabbing during a fade.
      const density = Math.min(16, (299_000 / this.trailCount - 4) / (Math.abs(a-b) + Math.abs(from-to)))
      const arc = (x: number, y: number, value: number) => {
        if (Math.abs(y-x) < .0001) return
        const intervals = Math.max(2, Math.ceil(density * Math.abs(y-x)))
        gl.uniform2f(trail('turn'), x, y)
        gl.uniform1f(trail('fade'), value)
        gl.uniform1f(trail('intervals'), intervals)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2*(intervals+1), this.trailCount)
      }
      if (remnant) arc(from, to, remnant.fade)
      arc(a, b, exposure.fade)
    }
    const point = use(1)
    gl.uniform1f(point('moment'), moment)
    gl.uniform1f(point('planets'), 0)
    bind(0, 0)
    gl.drawArrays(gl.POINTS, 0, this.starCount)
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
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  dispose() {
    this.request.abort()
    this.buffers.forEach(v => this.gl.deleteBuffer(v))
    this.textures.forEach(v => this.gl.deleteTexture(v))
    this.passes.forEach(v => this.gl.deleteProgram(v.id))
  }
}
