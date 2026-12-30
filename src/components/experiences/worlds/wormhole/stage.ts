import { BallRender } from './ball-render'
import type { Cast } from './balls'
import { Objects } from './objects'
import { Stand } from './stand'
import { COUNT, SkyMap } from './model'
import { frame, type Frame, type Pose } from './projection'
import { fullscreen, worlds } from './rays'
import garden0 from './art/wormhole-garden0.webp?url'
import garden1 from './art/wormhole-garden1.webp?url'
import garden2 from './art/wormhole-garden2.webp?url'
import garden3 from './art/wormhole-garden3.webp?url'
import pass0 from './art/wormhole-pass0.webp?url'
import pass1 from './art/wormhole-pass1.webp?url'
import pass2 from './art/wormhole-pass2.webp?url'
import pass3 from './art/wormhole-pass3.webp?url'

type GL = WebGL2RenderingContext

function shader(gl: GL, type: number, code: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, code)
  gl.compileShader(s)
  return s
}

export function program(gl: GL, vertex: string, fragment: string) {
  const p = gl.createProgram()!
  const v = shader(gl, gl.VERTEX_SHADER, vertex), f = shader(gl, gl.FRAGMENT_SHADER, fragment)
  gl.attachShader(p, v)
  gl.attachShader(p, f)
  gl.linkProgram(p)
  gl.deleteShader(v)
  gl.deleteShader(f)
  const uniforms = new Map<string, WebGLUniformLocation | null>()
  function bind() {
    if (!uniforms.size && !gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw Error([gl.getProgramInfoLog(p), gl.getShaderInfoLog(v), gl.getShaderInfoLog(f)].join(' '))
    }
    gl.useProgram(p)
  }
  function uniform(name: string) {
    if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(p, name))
    return uniforms.get(name)!
  }
  function prepare(view: Frame, time: number) {
    bind()
    gl.uniform4f(uniform('film'), view.width, view.height, view.cx, view.cy)
    gl.uniform4f(uniform('camera'), view.f, view.r, view.l, time)
    gl.uniform3f(uniform('bearing'), Math.sin(view.angle), Math.cos(view.angle), view.yaw)
    gl.uniform4fv(uniform('flatDoor'), view.flat)
    gl.uniform4f(uniform('metric'), view.size, view.a, view.M, view.open)
    gl.uniform3f(uniform('rotateView'), Math.cos(view.turn * Math.PI), Math.sin(view.turn * Math.PI), +view.reverse)
    gl.uniform1i(uniform('courtMap'), 0)
    gl.uniform1i(uniform('passMap'), 1)
    gl.uniform1i(uniform('rayMap'), 2)
    gl.uniform1i(uniform('grain'), 3)
    gl.uniform1i(uniform('shadeMap'), 5)
  }
  return { prepare, uniform, dispose: () => gl.deleteProgram(p) }
}

function texture(gl: GL, slot: number, filter: number, wrap: number) {
  const tex = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0 + slot)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR)
  return tex
}

async function load(url: string) {
  const img = new Image()
  img.src = url
  await img.decode()
  return img
}

export class Stage {
  private readonly gl: GL
  private readonly objects: Objects
  private readonly stand: Stand
  private readonly balls: BallRender
  private marks = ''
  private readonly scene: ReturnType<typeof program>
  private readonly map = new SkyMap()
  private readonly outward = new SkyMap()
  private textures: (WebGLTexture | null)[] = []
  private disposed = false
  private ratio = 1
  private last?: Pose
  private steady = 0
  private backdrop?: { surface: WebGLFramebuffer; image: WebGLTexture }
  readonly ready: Promise<void>

  constructor(readonly canvas: HTMLCanvasElement, staticFrame: boolean) {
    // In reduced motion the first frame is also the last until input. Keep
    // that buffer for the shell's two consecutive opening-frame samples.
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: true, preserveDrawingBuffer: staticFrame, powerPreference: 'high-performance',
    })
    if (!gl) throw Error('WebGL 2')
    this.gl = gl
    this.scene = program(gl, fullscreen, worlds)
    this.objects = new Objects(gl, program)
    this.stand = new Stand(gl, program)
    this.balls = new BallRender(gl, program)
    this.ready = Promise.all([
      this.panorama([garden0, garden1, garden2, garden3], 0),
      this.panorama([pass0, pass1, pass2, pass3], 1),
    ]).then(() => {})
    this.textures.push(texture(gl, 2, gl.NEAREST, gl.CLAMP_TO_EDGE))
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, COUNT, 4)
    this.textures.push(texture(gl, 3, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT))
    const noise = new Uint8Array(256 * 256 * 4)
    let seed = 719
    for (let i = 0; i < noise.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      noise[i] = seed >>> 24
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  private async panorama(urls: string[], slot: number) {
    const gl = this.gl
    const images = await Promise.all(urls.map(load))
    if (this.disposed) return
    const tile = images[0]
    const w = Math.min(tile.naturalWidth, gl.getParameter(gl.MAX_TEXTURE_SIZE) / images.length)
    const h = Math.round(w * tile.naturalHeight / tile.naturalWidth)
    this.textures.push(texture(gl, slot, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE))
    const levels = 1 + Math.floor(Math.log2(w * images.length))
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w * images.length, h)
    const buffer = document.createElement('canvas')
    buffer.width = w
    buffer.height = h
    for (const [i, img] of images.entries()) {
      if (w !== tile.naturalWidth) buffer.getContext('2d')!.drawImage(img, 0, 0, w, h)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, i * w, 0, gl.RGBA, gl.UNSIGNED_BYTE, w === tile.naturalWidth ? img : buffer)
    }
    gl.generateMipmap(gl.TEXTURE_2D)
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
  }

  resize() {
    const { canvas, gl } = this
    this.releaseBackdrop()
    const width = canvas.clientWidth, height = canvas.clientHeight
    this.ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2160000 / Math.max(1, width * height)))
    canvas.width = Math.max(1, Math.round(width * this.ratio))
    canvas.height = Math.max(1, Math.round(height * this.ratio))
    gl.viewport(0, 0, canvas.width, canvas.height)
  }

  private releaseBackdrop() {
    if (this.backdrop) {
      this.gl.deleteFramebuffer(this.backdrop.surface)
      this.gl.deleteTexture(this.backdrop.image)
      this.backdrop = undefined
    }
    this.last = undefined
  }

  // Ripples and shadows can move while most of the two panoramas are
  // stationary. Retain their pixels at full resolution after a pause.
  // During a drag draw straight to the screen with no intermediate pass.
  private paintWorld(pose: Pose) {
    const { gl, last, scene } = this
    const still = last && (Object.keys(last) as (keyof Pose)[]).every(key => last[key] === pose[key])
    this.steady = still ? this.steady + 1 : 0
    if (!still) this.last = { ...pose }
    if (this.steady === 4) {
      if (!this.backdrop) {
        const image = texture(gl, 4, gl.LINEAR, gl.CLAMP_TO_EDGE)!
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        const surface = gl.createFramebuffer()!
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, gl.drawingBufferWidth, gl.drawingBufferHeight)
        gl.bindFramebuffer(gl.FRAMEBUFFER, surface)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
          this.backdrop = { surface, image }
        } else {
          gl.deleteFramebuffer(surface)
          gl.deleteTexture(image)
        }
      } else gl.bindFramebuffer(gl.FRAMEBUFFER, this.backdrop.surface)
      if (this.backdrop) {
        gl.uniform1i(scene.uniform('saved'), 3)
        gl.uniform1i(scene.uniform('reuse'), 0)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }
    const reuse = this.steady >= 4 && !!this.backdrop
    gl.uniform1i(scene.uniform('saved'), reuse ? 4 : 3)
    gl.uniform1i(scene.uniform('reuse'), +reuse)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  draw(pose: Pose, time: number, cast?: Cast) {
    const { gl, canvas } = this
    const view = frame(canvas.clientWidth, canvas.clientHeight, pose)
    const { cx, cy, f, flat } = view
    const device = { ...view, width: canvas.width, height: canvas.height, cx: cx * this.ratio, cy: cy * this.ratio, f: f * this.ratio,
      flat: flat.map((n, i) => i < 3 ? n * this.ratio : n) }
    if (this.map.update(view.l, view.a, view.M)) {
      gl.activeTexture(gl.TEXTURE2)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COUNT, 2, gl.RED, gl.FLOAT, this.map.data)
    }
    if (view.reverse && Math.abs(view.turn) < 1 && this.outward.update(-view.l, view.a, view.M)) {
      gl.activeTexture(gl.TEXTURE2)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 2, COUNT, 2, gl.RED, gl.FLOAT, this.outward.data)
    }
    if (view.open > 0) this.objects.castSun(device, time)
    this.scene.prepare(device, time)
    gl.uniform2fv(this.scene.uniform('grazing'), this.map.grazing)
    const snow = cast?.snow ?? [], wet = cast?.wet ?? []
    const key = snow.join() + '/' + wet.join()
    if (!this.marks) gl.uniform4fv(this.scene.uniform('shadowBands'), this.objects.shadowBands)
    if (this.marks !== key) {
      this.last = undefined
      this.marks = key
      gl.uniform2i(this.scene.uniform('marks'), snow.length / 4, wet.length / 4)
      if (snow.length) gl.uniform4fv(this.scene.uniform('hollows'), snow)
      if (wet.length) gl.uniform4fv(this.scene.uniform('melt'), wet)
    }
    gl.disable(gl.DEPTH_TEST)
    this.paintWorld(pose)
    this.objects.draw(device,time)
    this.stand.draw(device,time)
    if (cast) this.balls.draw(device,time,cast)
    return view.fraction
  }

  dispose() {
    this.disposed = true
    this.releaseBackdrop()
    this.scene.dispose()
    this.objects.dispose()
    this.stand.dispose()
    this.balls.dispose()
    for (const tex of this.textures) this.gl.deleteTexture(tex)
  }
}
