import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Backdrop } from './backdrop'
import { Cluster } from './cluster'
import { Air, departure, Petal } from './flight'
import { Hollow, fullscreen } from './hollow'
import { Inspectors } from './inspectors'
import { framing, macroScale, type Frame } from './layout'
import { meeting, type View } from './progress'
import { shots, smooth, SPEED, timing, type Point, type Pose, type Shot } from './model'
import type { Macro } from './macro'
import type { Passage } from './orchard'
import type { Caucus } from './court'
import type { Walk } from './walk'
import bough from './art/bough.webp'
import workers from './art/workers.webp'
import airborne from './art/airborne.webp'
import sun from './art/sun.webp'
import meadow from './art/meadow.webp'
import oak from './art/oak.webp'
import bloom from './art/bloom.webp'
import woodland from './art/woodland.webp'
import ancient from './art/ancient.webp'
import cavity from './art/inside.webp'
import trunk from './art/trunk.webp'

const pictures = { bough, workers, airborne, sun, meadow, oak, bloom, woodland, ancient, cavity, trunk }
type Asset = keyof typeof pictures
type Plate = HTMLImageElement | ImageBitmap
const assets: Record<Shot, Asset[]> = {
  cluster: ['bough'],
  scout: ['sun', 'ancient', 'trunk', 'bloom', 'woodland'],
  measure: ['cavity', 'trunk'],
  dance: ['sun', 'oak'],
  vote: ['trunk'],
  quorum: ['trunk', 'bough'],
  flight: ['bough', 'airborne', 'meadow', 'trunk'],
}

export type Exposure = {
  frame: Frame
  pan: Point
  view: View
  time: number
  pose: Pose
  elapsed: number
  travel: number
  calm: boolean
  moving: boolean
  active: boolean
  hand: Point & { press: number }
  walk: Walk
  direction: number
  reveal: number
  vote: Caucus
  better: number
}

// Keep the previous view resident for just the length of the move. A push
// towards the next plane of focus avoids doubling the scene's geometry.
class Dissolve {
  private scene = new T.Scene()
  private u = {
    last: { value: null as T.FramebufferTexture | null },
    progress: { value: 0 },
    focus: { value: new T.Vector2() },
  }
  private screen = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: fullscreen,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      fragmentShader: `
      varying vec2 uvTop;
      uniform float progress;
      uniform vec2 focus;
      uniform sampler2D last;
      void main(){
        vec2 p=focus+(uvTop-focus)/(1.+progress*.29);
        vec4 frame=texture2D(last,vec2(p.x,1.-p.y));
        gl_FragColor=vec4(frame.rgb,1.-progress);
      }`,
    }),
  )
  constructor() {
    this.screen.frustumCulled = false
    this.scene.add(this.screen)
  }
  prepare(gl: T.WebGLRenderer, camera: T.Camera) {
    gl.compile(this.scene, camera)
  }
  hold(gl: T.WebGLRenderer, frame: Frame) {
    this.release()
    const { x, y } = gl.getDrawingBufferSize(new T.Vector2())
    const texture = new T.FramebufferTexture(x, y)
    texture.magFilter = texture.minFilter = T.LinearFilter
    gl.copyFramebufferToTexture(texture)
    this.u.focus.value.set(frame.portrait ? 0.51 : 0.675, 0.536)
    this.u.last.value = texture
  }
  overlay(gl: T.WebGLRenderer, camera: T.Camera, t: number) {
    if (!this.u.last.value) return
    if (t >= 1) this.release()
    else {
      this.u.progress.value = smooth(t)
      gl.render(this.scene, camera)
    }
  }
  private release() {
    this.u.last.value?.dispose()
    this.u.last.value = null
  }
  dispose() {
    this.release()
    this.screen.geometry.dispose()
    this.screen.material.dispose()
  }
}

export class Projector {
  private gl: T.WebGLRenderer
  private camera = new T.Camera()
  private scene = new T.Scene()
  private backdrop = new Backdrop()
  private cluster: Cluster
  private flying: Air
  private cloud: Air
  private q: Inspectors
  private petal = new Petal()
  private hollow = new Hollow()
  private dissolve = new Dissolve()
  private macro?: Macro
  private flight?: Passage
  private blend = new T.Vector3()
  private mobile = matchMedia('(pointer:coarse)').matches
  private photos = new Map<Asset, T.Texture>()
  private bitmaps = typeof createImageBitmap === 'function' ? new T.ImageBitmapLoader() : null
  private loader = new T.ImageLoader()
  private atlas = new T.Texture()
  private images = new Map<Asset, Promise<Plate>>()
  private staged = new Map<Shot, Promise<void>>()
  private assembling?: Promise<void>
  private ticket = 0
  private linked = 0
  private parallel: KHR_parallel_shader_compile | null
  private preload = 0
  private done = false
  pending = false

  constructor(
    private canvas: HTMLCanvasElement,
    still: boolean,
    private ready: () => void,
    private failure: () => void,
  ) {
    const gl = (this.gl = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: still,
    }))
    // Reading three driver logs for *each* successful program can block
    // the first frame. Still check every link, and read the log on failure.
    this.parallel = gl.getContext().getExtension('KHR_parallel_shader_compile')
    gl.debug.checkShaderErrors = !this.parallel
    gl.autoClear = false
    gl.info.autoReset = false
    const atlas = this.atlas
    this.cluster = new Cluster(atlas, this.mobile)
    this.flying = new Air(atlas, this.mobile, false)
    this.cloud = new Air(atlas, this.mobile, true)
    this.q = new Inspectors(atlas)
    this.cluster.mesh.renderOrder = 1
    this.scene.add(
      this.backdrop.mesh,
      this.cluster.inside,
      this.cluster.mesh,
      this.flying.mesh,
      this.cloud.mesh,
      this.hollow.mesh,
      this.q.mesh,
      this.petal.mesh,
    )
  }
  // Stage only the next scene. A jump promotes the existing promise and
  // only the latest selection may restart the animation clock.
  prepare(shot: Shot) {
    window.clearTimeout(this.preload)
    const ticket = ++this.ticket
    this.pending = true
    this.prepareOnce(shot).then(
      () => {
        if (this.done || ticket !== this.ticket) return
        this.pending = false
        this.ready()
        const next = shots[shots.indexOf(shot) + 1]
        if (!next) return
        this.preload = window.setTimeout(() => {
          void this.prepareOnce(next).catch(() => {
            // A failed speculative request can be retried on selection.
          })
        }, 360)
      },
      () => {
        if (!this.done && ticket === this.ticket) this.failure()
      },
    )
  }
  private prepareOnce(shot: Shot) {
    const cached = this.staged.get(shot)
    if (cached) return cached
    const job = this.stage(shot).catch((error) => {
      this.staged.delete(shot)
      throw error
    })
    this.staged.set(shot, job)
    return job
  }
  private pause() {
    return new Promise<void>((resume) => {
      if (!this.pending && typeof requestIdleCallback === 'function')
        requestIdleCallback(() => resume(), { timeout: 48 })
      else window.setTimeout(resume, this.pending ? 0 : 12)
    })
  }
  private get(key: Asset) {
    return this.photos.get(key)!
  }
  private decode(key: Asset) {
    let job = this.images.get(key)
    if (!job) {
      // Decode the WebP blob directly, without a synchronous conversion
      // of a full-size HTML image. Keep straight alpha and a top-left origin.
      const fallback = () => this.loader.loadAsync(pictures[key])
      job = this.bitmaps
        ? this.bitmaps.loadAsync(pictures[key]).catch((error) => {
            if (this.done) throw error
            return fallback()
          })
        : fallback()
      this.images.set(key, job)
      void job.catch(() => this.images.delete(key))
    }
    return job
  }
  private async plates(shot: Shot) {
    const keys: Asset[] = ['workers', ...assets[shot]]
    const images = await Promise.all(keys.map((key) => this.decode(key)))
    for (const [i, key] of keys.entries()) {
      if (this.photos.has(key)) continue
      // A browser can run several idle callbacks between the same pair
      // of frames. Admit only one speculative upload in each frame.
      if (!this.pending) await new Promise(requestAnimationFrame)
      if (this.done) return
      if (this.photos.has(key)) continue
      const t = key === 'workers' ? this.atlas : new T.Texture()
      t.image = images[i]
      t.flipY = false
      t.needsUpdate = true
      this.gl.initTexture(t)
      this.photos.set(key, t)
      if (key === 'sun') this.backdrop.image('glade', t)
      if (key === 'bough' || key === 'meadow' || key === 'oak') this.backdrop.image(key, t)
    }
  }
  private async build() {
    const { Macro } = await import('./macro')
    const steps = Macro.build(this.mobile)
    while (!this.done) {
      const until = performance.now() + (this.pending ? 12 : 3)
      do {
        const part = steps.next()
        if (part.done) {
          this.macro = part.value
          await this.pause()
          if (!this.done) this.macro.prepare(this.gl, false)
          return
        }
      } while (performance.now() < until)
      await this.pause()
    }
  }
  private async stage(shot: Shot) {
    const { gl, camera } = this
    const backdrop = this.plates(shot)
    const route = shot === 'scout' ? import('./orchard') : undefined
    const model = shot !== 'cluster' && shot !== 'quorum'
      ? (this.assembling ??= this.build().catch((error) => {
          this.assembling = undefined
          throw error
        }))
      : undefined
    const [, , passage] = await Promise.all([backdrop, model, route])
    if (this.done || shot === 'cluster') return
    if (!this.pending) await this.pause()
    if (this.done) return
    this.dissolve.prepare(gl, camera)
    if (passage) {
      this.flight = new passage.Passage(
        {
          ancient: this.get('ancient'),
          trunk: this.get('trunk'),
          woodland: this.get('woodland'),
          bloom: this.get('bloom'),
          sun: this.get('sun'),
        },
        this.mobile,
      )
      this.flight.resize(framing(this.canvas.clientWidth, this.canvas.clientHeight))
      if (!this.pending) await this.pause()
      if (this.done) return
      this.flight.prepare(gl)
    }
    if (shot === 'dance' || shot === 'vote') this.macro!.prepare(gl, true)
    if (shot === 'measure' || shot === 'vote' || shot === 'quorum') this.hollow.prepare(gl, camera, shot)
    if (shot === 'quorum') gl.compile(this.q.mesh, camera)
    if (shot === 'flight') {
      gl.compile(this.cloud.mesh, camera)
      gl.compile(this.petal.mesh, camera)
      this.hollow.prepare(gl, camera, 'quorum')
      this.macro!.flyby.prepare(gl)
    }
  }
  fit(f: Frame) {
    const { width, height } = f
    this.gl.setPixelRatio(Math.min(2, Math.max(devicePixelRatio, 1.12), Math.sqrt(2450000 / (width * height))))
    this.gl.setSize(width, height, false)
    this.flight?.resize(f)
  }
  hold(frame: Frame) {
    this.dissolve.hold(this.gl, frame)
  }

  private checkLinks() {
    const { programs } = this.gl.info
    if (!this.parallel || !programs || this.linked === programs.length) return
    const api = this.gl.getContext()
    // Programs live as long as this projector. A speculative compile may
    // still be running. Never wait for it on the current scene's clock.
    while (this.linked < programs.length) {
      const program = programs[this.linked].program as WebGLProgram
      if (!api.getProgramParameter(program, this.parallel.COMPLETION_STATUS_KHR)) break
      this.linked++
      if (!api.getProgramParameter(program, api.LINK_STATUS)) {
        console.error(api.getProgramInfoLog(program))
        this.failure()
      }
    }
  }
  draw(e: Exposure) {
    const { frame: f, pan, view: v, time, pose, hand } = e
    const { shot, time: t, site } = v
    const { gl, macro, hollow } = this
    gl.info.reset()
    const idle = shot === 'cluster',
      quorum = shot === 'quorum',
      leaving = shot === 'flight'
    const change = leaving ? departure(t) : null
    const meetingAt = quorum ? meeting(v.need, t) : null
    let count = 0
    if (shot === 'scout') {
      this.flight!.render(gl, f, macro!, t, v.steer, pan.x / 12, e.calm)
    } else {
      const frame = { ...f, anchorX: f.anchorX + pan.x, anchorY: f.anchorY + pan.y }
      const volume = idle ? 1 : (meetingAt?.home ?? change?.workers ?? 0)
      const heat = meetingAt?.heat ?? (leaving ? 1 : 0)
      const size = macroScale(f, site.metres)
      const detail = shot === 'dance' ? macro!.render(gl, pose, time, e.moving) : null
      const reach = (SPEED * timing(site.metres).waggle * 0.5 + 8) * size
      const blend = this.blend.set(leaving ? change!.home : idle || quorum ? 1 : 0, detail ? 1 : 0, change?.sky ?? 0)
      this.backdrop.set(
        frame,
        blend,
        site,
        pose,
        size,
        reach,
        detail,
        e.active,
        pan,
        (change?.swing ?? 0) * f.height * 0.025,
        volume,
      )
      this.cluster.set(frame, time, 1, volume, hand.x, hand.y, hand.press, heat, change?.release)
      this.flying.set(frame, time, volume, pan)
      this.cloud.set(f, t, change?.flying ?? 0, pan, this.get('airborne'))
      this.petal.set(frame, change?.petal ?? 0)
      this.q.mesh.visible = hollow.mesh.visible = false
      this.backdrop.mesh.visible = idle || quorum || leaving || !!detail
      if (shot === 'measure') {
        hollow.set(f, time, pan, this.get('trunk'))
        const bee = macro!.scout(gl, time, e.direction, e.moving ? 1 : 0, 0)
        hollow.measure(f, e.walk, e.direction, e.reveal, pan, this.get('cavity'), bee)
      } else if (shot === 'vote') {
        hollow.set(f, time, pan, this.get('trunk'))
        hollow.compare(f, e.better, macro!.voting(gl, time, e.vote.bees))
      } else if (meetingAt || change?.entrance) {
        const opacity = meetingAt ? 1 - meetingAt.home : change!.entrance
        if (opacity > 0.001) {
          hollow.set(f, time, pan, this.get('trunk'), opacity)
          hollow.quorum(f, pan)
          if (meetingAt) {
            count = meetingAt.count
            this.q.set(f, pan, time, opacity, meetingAt.side !== v.better, meetingAt.log, t)
          }
        }
      }
      gl.setRenderTarget(null)
      gl.clear()
      gl.render(this.scene, this.camera)
      if (leaving && change!.sky > 0) macro!.flyby.render(gl, f, t, pan)
    }
    this.dissolve.overlay(gl, this.camera, e.travel)
    this.checkLinks()
    if (!this.canvas.style.opacity) this.canvas.style.opacity = '1'
    this.canvas.toggleAttribute('data-waggle', shot === 'dance' && pose.waggle > 0.26)
    film({
      frame: f,
      site,
      shot,
      pose,
      elapsed: e.elapsed,
      gl,
      view: v,
      time: t,
      count: meetingAt?.count ?? count,
      support: e.vote.support,
      better: e.better,
      trail: e.walk.progress,
      reveal: e.reveal,
      point: e.walk.point,
      travel: e.travel,
      pan,
      calm: e.calm,
      heat: meetingAt?.heat ?? 0,
      change,
    })
  }
  dispose() {
    this.done = true
    window.clearTimeout(this.preload)
    this.cluster.dispose()
    this.flying.dispose()
    this.cloud.dispose()
    this.petal.dispose()
    this.q.dispose()
    this.macro?.dispose()
    this.backdrop.dispose()
    this.flight?.dispose()
    this.hollow.dispose()
    this.dissolve.dispose()
    for (const t of this.photos.values()) t.dispose()
    this.bitmaps?.abort()
    for (const job of this.images.values())
      void job.then((image) => {
        if ('close' in image) image.close()
      }, () => {})
    this.gl.dispose()
  }
}
