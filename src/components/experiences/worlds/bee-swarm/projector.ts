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
  private loader = new T.TextureLoader()
  private warming = new Set<Asset>()
  private preload = 0
  private done = false
  private loading = false
  private loadedFlight = false
  pending = 0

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
    gl.autoClear = false
    gl.info.autoReset = false
    const atlas = this.load('workers')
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
  private loaded = () => {
    this.pending--
    if (!this.done && this.pending === 0) this.ready()
  }
  private load(key: Asset, warm = false) {
    const cached = this.photos.get(key)
    if (cached) {
      // Only the current scene may hold the animation clock. If an image
      // is already in flight, promote that request instead of issuing two.
      if (!warm && this.warming.delete(key)) this.pending++
      return cached
    }
    if (warm) this.warming.add(key)
    else this.pending++
    const t = this.loader.load(
      pictures[key],
      () => {
        if (!this.warming.delete(key)) this.loaded()
      },
      undefined,
      () => {
        if (this.warming.delete(key)) {
          t.dispose()
          this.photos.delete(key)
        } else {
          this.failure()
          this.loaded()
        }
      },
    )
    t.flipY = false
    this.photos.set(key, t)
    if (key === 'sun') this.backdrop.image('glade', t)
    if (key === 'bough' || key === 'meadow' || key === 'oak') this.backdrop.image(key, t)
    return t
  }
  private get(key: Asset) {
    return this.photos.get(key)!
  }
  prepare(shot: Shot) {
    window.clearTimeout(this.preload)
    for (const key of assets[shot]) this.load(key)
    const next = shots[shots.indexOf(shot) + 1]
    if (next)
      this.preload = window.setTimeout(() => {
        for (const key of assets[next]) this.load(key, true)
        if (next === 'scout') {
          // Decode the orchard in the background after the first view.
          // Build the geometry only if the visitor actually follows the bee.
          void import('./orchard').catch(() => {})
          void import('./macro').catch(() => {})
        }
      }, 1350)
    if (!this.loading && ['scout', 'measure', 'dance', 'vote'].includes(shot)) {
      this.loading = true
      this.pending++
      import('./macro')
        .then(({ Macro }) => {
          if (!this.done) this.macro = new Macro(this.mobile)
        })
        .catch(this.failure)
        .finally(this.loaded)
    }
    if (shot === 'scout' && !this.loadedFlight) {
      this.loadedFlight = true
      this.pending++
      import('./orchard')
        .then(({ Passage }) => {
          if (this.done) return
          this.flight = new Passage(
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
        })
        .catch(this.failure)
        .finally(this.loaded)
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
    }
    this.dissolve.overlay(gl, this.camera, e.travel)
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
    this.gl.dispose()
  }
}
