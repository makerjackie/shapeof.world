import { BufferGeometry, Color, Group, Material, Mesh, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { clamp, ease, mix, umbo } from './model'
import { airSpeed, makeCanal } from './canal'
import { makeOuter } from './outer'
import { Cochlea } from './cochlea'
import { grain } from './surface'

export const VIEWS = ['ear', 'canal', 'drum', 'coil', 'wave'] as const
export type View = (typeof VIEWS)[number]
export type State = {
  view: View
  hz: number
  calm: boolean
}

export function dispose(group: Group | Scene) {
  group.traverse((obj) => {
    const mesh = obj as Mesh<BufferGeometry, Material>
    mesh.geometry?.dispose()
    mesh.material?.dispose()
  })
}

export class Expedition {
  private gl: WebGLRenderer
  private world = new Scene()
  private backdrop = new Color(0x0f0908)
  private camera = new PerspectiveCamera(42, 1, 0.055, 360)
  private outer = new Group()
  private uniforms = {
    grain: { value: grain() },
    arrival: { value: 1 },
    descent: { value: 0 },
    time: { value: 0 },
    hz: { value: 500 },
    phaseAir: { value: 0 },
    level: { value: 1 },
    screen: { value: 900 },
    portal: { value: 0 },
    nearDrum: { value: 0 },
    excursion: { value: 0 },
  }
  private canal = makeCanal(this.uniforms)
  private cochlea: Cochlea | null = null
  private delta = 0
  private resize: ResizeObserver
  private frame = 0
  private dead = false
  private w = 0
  private h = 0
  private last = 0
  private start = 0
  private firstLight = 0
  private depth: number
  private from: number
  private to: number

  constructor(
    private canvas: HTMLCanvasElement,
    private state: State,
    ready: () => void,
    failed: () => void,
  ) {
    this.depth = this.from = this.to = VIEWS.indexOf(state.view)
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.world.background = this.backdrop
    this.world.add(this.outer, this.canal.group)
    this.resize = new ResizeObserver(this.fit)
    this.resize.observe(canvas)
    this.fit()
    makeOuter(this.uniforms)
      .then((model) => {
        if (this.dead) {
          dispose(model)
          return
        }
        this.outer.add(model)
        this.canal.join((model.children[0] as Mesh).geometry)
        if (this.to === 0 && !this.state.calm) {
          this.firstLight = performance.now()
          this.uniforms.arrival.value = 0
        }
        this.draw()
        this.wake()
        ready()
      })
      .catch((e) => {
        if (!this.dead) {
          console.error(e)
          failed()
        }
      })
    document.addEventListener('visibilitychange', this.wake)
  }
  private fit = () => {
    this.w = Math.max(1, this.canvas.clientWidth)
    this.h = Math.max(1, this.canvas.clientHeight)
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2000000 / (this.w * this.h))))
    this.gl.setSize(this.w, this.h, false)
    this.uniforms.screen.value = this.canvas.height
    this.wake()
  }
  set(state: State) {
    if (this.cochlea && state.view === 'wave' && (this.state.hz !== state.hz || this.state.view !== state.view)) {
      this.cochlea.wave.excite([state.hz], this.state.view === state.view, state.calm)
    }
    this.state = state
    const next = VIEWS.indexOf(state.view)
    if (this.to !== next) {
      this.from = this.depth
      this.start = performance.now()
      this.to = next
    }
    this.wake()
  }
  private wake = () => {
    if (document.hidden || this.dead || this.frame) return
    this.frame = requestAnimationFrame(this.loop)
  }
  private loop = (t: number) => {
    this.frame = 0
    if (document.hidden || this.dead) return
    this.delta = clamp((t - this.last) * 0.001, 0, 0.05)
    this.uniforms.time.value += this.delta
    this.last = t
    this.uniforms.arrival.value = this.state.calm || !this.firstLight ? 1 : ease((t - this.firstLight) / 1140)
    const time = clamp((t - this.start) / 1370)
    this.depth = this.state.calm || time === 1 ? this.to : mix(this.from, this.to, ease(time))
    this.draw()
    if (
      this.uniforms.arrival.value < 1 ||
      this.depth !== this.to ||
      (!this.state.calm && (this.to === 1 || this.to === 2 || (this.to === 4 && this.cochlea?.wave.moving)))
    )
      this.wake()
  }
  private draw() {
    const { camera: cam, w, h, depth } = this
    const ratio = w / h,
      portrait = ratio < 0.9,
      low = h <= 510 && !portrait
    const a = clamp(depth),
      b = clamp(depth - 1)
    const short = portrait ? ease((810 - h) / 175) : 0
    const openingHeight = portrait ? Math.max(119 + 24 * short, 48 / ratio) : low ? 94 : 83
    const from = new Vector3(4, 5, 12 + openingHeight / 0.7677)
    const target = new Vector3(-8, 6, 12)
    const position = from.lerp(new Vector3(0.1, -0.15, -1.2), 1 - (1 - a) ** 1.8)
    const aim = target.lerp(new Vector3(-0.6, 0.2, -16), a)
    position.lerp(new Vector3(-0.93, 0.47, -12.55), b)
    aim.lerp(new Vector3(1.1, -1, -25.5), b)
    const approach = ease(depth - 2)
    position.lerp(new Vector3(0.89, -0.68, -24.3), approach)
    aim.lerp(new Vector3(1.25, -1.2, -27), approach)
    cam.position.copy(position)
    cam.lookAt(aim)
    const drumFov = portrait
      ? (2 * Math.atan(Math.max(0.69 + short * 0.12, 0.32 / ratio)) * 180) / Math.PI
      : low
        ? 52
        : 46
    cam.fov = mix(mix(42, 72, a), drumFov, b)
    const focusX = portrait ? 0.5 : mix(0.696, 0.627, a)
    const focusY = portrait ? mix(mix(0.619 + 0.028 * short, 0.547, a), 0.6 + 0.036 * short, b) : low ? 0.45 : 0.476
    cam.setViewOffset(w, h, w * (0.5 - focusX), h * (0.5 - focusY), w, h)
    cam.updateProjectionMatrix()
    this.uniforms.descent.value = a
    this.outer.visible = depth < 1.2
    this.canal.group.visible = depth < 2.99
    this.canal.dust.visible = depth > 0.35 && depth < 1.74
    this.canal.hairs.visible = depth < 1.6
    const u = this.uniforms
    u.nearDrum.value = b
    u.hz.value = this.state.hz
    u.phaseAir.value = airSpeed * this.state.hz * u.time.value
    u.excursion.value = b * umbo(this.state.hz, u.time.value)
    u.portal.value = ease((depth - 2.12) / 0.72)
    if (depth > 2) {
      if (!this.cochlea) {
        this.cochlea = new Cochlea(this.uniforms)
        this.cochlea.wave.excite([this.state.hz], false, this.state.calm)
      }
      const inner = this.cochlea
      inner.pose(w, h, clamp(depth - 3), approach, this.state.calm ? 0 : this.delta)
      this.gl.render(inner.scene, inner.camera)
      if (depth < 2.97) {
        this.gl.autoClear = false
        this.world.background = null
        this.gl.clearDepth()
        this.gl.render(this.world, cam)
        this.gl.autoClear = true
        this.world.background = this.backdrop
      }
    } else {
      this.gl.render(this.world, cam)
    }
  }
  level(v: number) {
    this.uniforms.level.value = v
    this.wake()
  }
  notes(frequencies: number[], instant: boolean) {
    // A fast forward can reach a chord before the camera has entered the cochlea.
    this.cochlea ??= new Cochlea(this.uniforms)
    this.cochlea.wave.excite(frequencies, instant, this.state.calm, 800)
    this.wake()
  }
  glide(hz: number) {
    if (this.state.view === 'wave') this.set({ ...this.state, hz })
  }
  pitch(x: number, y: number, grab = false) {
    return this.cochlea?.pitch(x, y, grab)
  }
  snapshot() {
    this.draw()
    return this.canvas.toDataURL('image/jpeg', 0.9)
  }
  dispose() {
    this.dead = true
    cancelAnimationFrame(this.frame)
    this.resize.disconnect()
    document.removeEventListener('visibilitychange', this.wake)
    dispose(this.world)
    this.uniforms.grain.value.dispose()
    if (this.cochlea) {
      dispose(this.cochlea.scene)
      this.cochlea.dispose()
    }
    this.gl.dispose()
  }
}
