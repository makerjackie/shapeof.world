import {
  BufferGeometry,
  Color,
  Group,
  LinearSRGBColorSpace,
  Material,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { clamp, ease, mix, umbo } from './model'
import { airSpeed, makeCanal } from './canal'
import { makeOuter } from './outer'
import { Leaves } from './leaves'
import { Cochlea } from './cochlea'
import { grain } from './surface'
import { MiddleEar } from './middle'
import { OrganOfCorti } from './hair'
import { Transition } from './transition'

export const VIEWS = [
  'ear',
  'canal',
  'drum',
  'bones',
  'couple',
  'coil',
  'wave',
  'brush',
  'tips',
  'noise',
  'listen',
  'leaf',
] as const
export type View = (typeof VIEWS)[number]
export type State = {
  view: View
  hz: number
  calm: boolean
  handle?: number
  bare?: boolean
  loss?: number
  filter?: number
  rate?: number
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
    dusk: { value: 0 },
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
  private middle = new MiddleEar(this.uniforms)
  private overlap = new Transition()
  private fitted = 1
  private fitStart = 0
  private fitFrom = 1
  private organ: OrganOfCorti | null = null
  private leaves: Leaves | null = null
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
  private confirmUntil = 0
  private confirmations = 0
  private prepareTimer = 0
  private prepared = new Set<Scene>()
  private shortcut = false
  private fade = -Infinity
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
    // Three's diagnostic mode reads two shader logs and a program log on
    // first use, synchronizing the GPU once per read even after compile().
    this.gl.debug.checkShaderErrors = false
    // All surface shaders already emit display RGB. Use the same program
    // for the canvas and the linear render target during a dissolve.
    this.gl.outputColorSpace = LinearSRGBColorSpace
    this.world.background = this.backdrop.convertLinearToSRGB()
    this.world.add(this.outer, this.canal.group)
    this.resize = new ResizeObserver(this.fit)
    this.resize.observe(canvas)
    this.fit()
    this.fitted = this.fitFrom = state.bare ? 0 : 1
    Promise.all([makeOuter(this.uniforms), this.middle.load()])
      .then(([model]) => {
        if (this.dead) {
          dispose(model)
          dispose(this.middle.scene)
          return
        }
        this.outer.add(model)
        this.canal.join((model.children[0] as Mesh).geometry)
        if (this.to === 0 && !this.state.calm) {
          this.firstLight = performance.now()
          this.uniforms.arrival.value = 0
        }
        this.draw()
        // The air tracers are hidden outside the canal. Queue their program
        // now so the move into the ear does not wait for the first points.
        this.gl.compile(this.canal.dust, this.camera, this.world)
        // The shared poster checks the non-preserved back buffer twice in
        // consecutive frames. Static deep links need that window as well.
        this.confirmUntil = performance.now() + 325
        this.confirmations = 9
        this.wake()
        ready()
        this.prepareNext()
      })
      .catch((e) => {
        if (!this.dead) {
          console.error(e)
          failed()
        }
      })
    document.addEventListener('visibilitychange', this.wake)
  }
  // Build only the next magnification while the present view is settled.
  // compile() submits the shader programs without rendering a hidden frame.
  private prepareNext() {
    window.clearTimeout(this.prepareTimer)
    if (this.to > 6 && (this.to !== 10 || this.leaves)) return
    this.prepareTimer = window.setTimeout(
      () => {
        if (this.dead || document.hidden) return
        if (this.to === 10) {
          this.gl.compile(this.canopy().group, this.camera, this.world)
          return
        }
        const unit =
          this.to < 3
            ? this.middle
            : this.to < 5
              ? (this.cochlea ??= new Cochlea(this.uniforms))
              : (this.organ ??= new OrganOfCorti(this.uniforms))
        if (this.prepared.has(unit.scene)) return
        this.gl.compile(unit.scene, unit.camera)
        if (unit === this.middle) this.overlap.prepare(this.gl)
        this.prepared.add(unit.scene)
      },
      this.state.calm ? 585 : 1450,
    )
  }
  private fit = () => {
    this.w = Math.max(1, this.canvas.clientWidth)
    this.h = Math.max(1, this.canvas.clientHeight)
    // Bound fill rate on high-DPI handsets. At 390 × 844 this is about 1.84 CSS samples per axis.
    const limit = this.w <= 900 && this.h <= 940 ? 1_120_000 : 2_000_000
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(limit / (this.w * this.h))))
    this.gl.setSize(this.w, this.h, false)
    this.uniforms.screen.value = this.canvas.height
    this.wake()
  }
  set(state: State) {
    if (this.cochlea && state.view === 'wave' && (this.state.hz !== state.hz || this.state.view !== state.view)) {
      this.cochlea.wave.excite([state.hz], this.state.view === state.view, state.calm)
    }
    if (!!this.state.bare !== !!state.bare) {
      this.fitStart = performance.now()
      this.fitFrom = this.fitted
    }
    this.state = state
    const next = VIEWS.indexOf(state.view)
    if (this.to !== next) {
      this.from = this.depth
      this.shortcut = !state.calm && (Math.abs(this.from - next) > 1.15 || this.fade > -Infinity)
      this.start = performance.now()
      this.to = next
      this.prepareNext()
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
    if (this.state.calm) {
      this.shortcut = false
      this.fade = -Infinity
    }
    if (this.shortcut) {
      // Redraw before the copy because the browser is free to clear the previous frame.
      this.draw()
      this.overlap.dissolve(this.gl, 1 - ease((t - this.fade) / 965))
      this.overlap.hold(this.gl)
      this.shortcut = false
      this.fade = t
      this.depth = this.from = this.to
      this.wake()
      return
    }
    const time = clamp((t - this.start) / 1370)
    this.depth = this.state.calm || time === 1 ? this.to : mix(this.from, this.to, ease(time))
    const target = this.state.bare ? 0 : 1
    this.fitted = this.state.calm ? target : mix(this.fitFrom, target, ease((t - this.fitStart) / 930))
    this.draw()
    if (this.confirmations > 0) this.confirmations--
    const fading = 1 - ease((t - this.fade) / 965)
    if (fading > 0) this.overlap.dissolve(this.gl, fading)
    else this.fade = -Infinity
    if (
      this.confirmations > 0 ||
      t < this.confirmUntil ||
      fading > 0 ||
      this.uniforms.arrival.value < 1 ||
      this.depth !== this.to ||
      (!this.state.calm &&
        (this.to === 1 ||
          this.to === 2 ||
          this.to === 4 ||
          (this.to === 11 && this.leaves?.moving) ||
          (this.to >= 7 && this.to <= 9 && this.organ?.moving) ||
          this.fitted !== target ||
          ((this.to === 6 || this.to === 10) && this.cochlea?.wave.moving)))
    )
      this.wake()
  }
  private draw() {
    const { camera: cam, w, h } = this
    const depth = this.depth > 10 ? 0.43 * (1 - ease(this.depth - 10)) : this.depth
    const ratio = w / h,
      portrait = ratio < 0.9,
      low = h <= 510 && !portrait
    const a = clamp(depth),
      b = clamp(depth - 1)
    const short = portrait ? ease((810 - h) / 175) : 0
    const openingHeight = portrait ? Math.max(119 + 24 * short, 48 / ratio) : low ? 94 : 83
    const from = new Vector3(-8 + openingHeight * 0.33, 10, 12 + openingHeight / 0.78)
    const target = new Vector3(-10, 5, 12)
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
    const focusY = portrait ? mix(mix(0.602 + 0.029 * short, 0.547, a), 0.6 + 0.036 * short, b) : low ? 0.45 : 0.476
    cam.setViewOffset(w, h, w * (0.5 - focusX), h * (0.5 - focusY), w, h)
    cam.updateProjectionMatrix()
    this.uniforms.descent.value = a
    this.outer.visible = depth < 1
    this.canal.group.visible = depth < 2.99
    this.canal.dust.visible = depth > 0.35 && depth < 1.74
    this.canal.hairs.visible = depth < 1.6
    const u = this.uniforms
    if (this.depth > 10) {
      u.dusk.value =
        ease((this.depth - 10) / 0.68) *
        this.canopy().pose(cam, this.last, ratio, focusX, focusY, position.distanceTo(aim), this.state.calm)
    } else if (this.leaves) {
      u.dusk.value = 0
      this.leaves.reset()
    }
    this.backdrop.setRGB(15 / 255, 9 / 255, 8 / 255).multiplyScalar(1 - u.dusk.value)
    u.nearDrum.value = b
    u.hz.value = this.state.hz
    u.phaseAir.value = airSpeed * this.state.hz * u.time.value
    u.excursion.value = b * umbo(this.state.hz, u.time.value)
    u.portal.value = ease((depth - 2.12) / 0.72)
    const gl = this.gl
    if (this.depth > 10 && this.depth < 11) {
      if (!this.cochlea) this.cochlea = new Cochlea(this.uniforms)
      const inner = this.cochlea
      inner.pose(w, h, 1 - ease(this.depth - 10), 1, 0)
      gl.render(inner.scene, inner.camera)
      this.overlap.blend(gl, ease((this.depth - 10.04) / 0.83), () => gl.render(this.world, cam))
      return
    }
    if (depth <= 2.12) {
      gl.render(this.world, cam)
      return
    }
    const toCoil = ease((depth - 4.17) / 0.72)
    if (toCoil < 1) {
      const unit = this.middle
      const pulse = this.state.calm ? 0.148 : u.time.value * 0.797
      const coupled = clamp(depth - 3)
      const drive = mix(this.state.handle ?? 0, Math.sin(pulse * 2 * Math.PI) * 0.86, ease(coupled))
      unit.pose(w, h, approach, coupled, clamp(depth - 4), this.fitted, drive, pulse)
      gl.render(unit.scene, unit.camera)
      if (depth < 2.97) {
        gl.autoClear = false
        this.world.background = null
        gl.clearDepth()
        gl.render(this.world, cam)
        gl.autoClear = true
        this.world.background = this.backdrop
      }
    }
    const toHair = ease((depth - 6.13) / 0.68) * (1 - ease((depth - 9.14) / 0.71))
    if (toHair < 1)
      this.overlap.blend(gl, toCoil, () => {
        if (!this.cochlea) {
          this.cochlea = new Cochlea(this.uniforms)
          this.cochlea.wave.excite(this.state.view === 'listen' ? [] : [this.state.hz], false, this.state.calm)
        }
        const inner = this.cochlea
        inner.wave.filter(depth > 9 ? (this.state.filter ?? 0) : 0, this.state.rate)
        const magnify = depth < 8 ? clamp(depth - 6) : clamp(10 - depth)
        inner.pose(
          w,
          h,
          clamp(depth - 5),
          ease(depth - 4),
          this.state.calm ? 0 : this.delta,
          magnify,
          depth < 8 ? this.state.hz : 4200,
        )
        gl.render(inner.scene, inner.camera)
      })
    if (toHair > 0) {
      const organ = (this.organ ??= new OrganOfCorti(this.uniforms))
      organ.pose(
        w,
        h,
        ease(depth - 6),
        clamp(1 - Math.abs(depth - 8)),
        ease(depth - 8),
        this.state.loss ?? 0,
        this.delta,
        this.state.calm,
      )
      this.overlap.blend(gl, toHair, () => gl.render(organ.scene, organ.camera), organ.lens)
    }
  }
  comb(x: number, y: number, grab = false) {
    return this.organ?.position(x, y, grab)
  }
  private canopy() {
    if (!this.leaves) {
      this.leaves = new Leaves(this.uniforms)
      this.world.add(this.leaves.group)
    }
    return this.leaves
  }
  rustle() {
    this.canopy().play(performance.now())
    this.wake()
  }
  contact(x: number) {
    this.organ?.contact(x, this.state.calm)
    this.wake()
  }
  release() {
    this.organ?.release()
    this.wake()
  }
  handle(x: number, y: number) {
    return this.middle.hit(x, y)
  }
  stroke(dx: number, dy: number) {
    return this.middle.drag(dx, dy)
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
    window.clearTimeout(this.prepareTimer)
    this.prepared.clear()
    this.resize.disconnect()
    document.removeEventListener('visibilitychange', this.wake)
    dispose(this.world)
    dispose(this.middle.scene)
    this.overlap.dispose()
    this.uniforms.grain.value.dispose()
    if (this.organ) {
      dispose(this.organ.scene)
      this.organ.roots.dispose()
    }
    if (this.cochlea) {
      dispose(this.cochlea.scene)
      this.cochlea.dispose()
    }
    this.gl.dispose()
  }
}
