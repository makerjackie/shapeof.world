import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { balance, clamp, MAGNIFICATION, passed, PRESSURE_SWING, screwFrom, screwTo, shield, TABLE_X } from './model'
import { lamps, rubble, section, Spoil, steam, TURN } from './cut'
import { finish, type Uniforms } from './finish'
import { geometry, grainMap } from './load'
import { plum } from './porcelain'
import { Focus, Morning } from './lighting'

export const VIEWS = ['street', 'balance', 'through'] as const
export type StepId = (typeof VIEWS)[number]
export type Position = { step: StepId; speed: number; calm: boolean; pull: number | null }

const { lerp, smoothstep } = T.MathUtils
const TABLE_EFFECT = passed(TABLE_X)
const axis = new T.Vector3(1, 0, 0)
const groups = [
  'table',
  'bowl',
  'breakfast',
  'cat',
  'houses',
  'road',
  'tree',
  'spoke',
  'hub',
  'shell',
  'works',
  'jack',
  'lining',
  'offsetLining',
  'gantry',
  'flight',
  'screwCase',
  'lamps',
  'pit',
] as const
type Name = (typeof groups)[number]

function repeat(geometry: T.BufferGeometry, mat: T.Material, poses: T.Matrix4[]) {
  const instance = new T.InstancedMesh(geometry, mat, poses.length)
  poses.forEach((m, i) => instance.setMatrixAt(i, m))
  return instance
}

/** Measured in metres throughout, from the centre of the cutterhead.
 * The opening, the cut and the receiving eye share one perspective camera. */
export class Stage {
  private host: HTMLDivElement
  private gl: T.WebGLRenderer
  private camera = new T.PerspectiveCamera(32, 1, 0.02, 170)
  private scene = new T.Scene()
  private city = new T.Group()
  private close = new T.Group()
  private machine = new T.Group()
  private cutter = new T.Group()
  private screw = new T.Group()
  private pit = new T.Group()
  private morning = new Morning()
  private focus = new Focus()
  private grain = grainMap()
  private porcelain = plum()
  private uniforms: Uniforms = this.morning.light({
    displaced: { value: 0 },
    roadHeight: { value: 0 },
    seconds: { value: 0 },
    arrival: { value: 0 },
    table: { value: new T.Vector2(TABLE_X, 0) },
    grain: { value: this.grain },
    porcelain: { value: this.porcelain },
    cutterAngle: { value: 0 },
  })
  private machinery = finish(this.uniforms, 'MACHINE')
  private soil = new T.Mesh(new T.BufferGeometry(), finish(this.uniforms, 'SOIL'))
  private settlements = finish(this.uniforms, 'CITY')
  private concrete = finish(this.uniforms, 'PIT')
  private spoil = new Spoil(this.machinery)
  private stop = new AbortController()
  private observer: ResizeObserver
  private loaded = false
  private tick = 0
  private last = 0
  private t = 0
  private view = 0
  private from = 0
  private framed = false
  private goal = 0
  private progress = 1
  private speed = 0
  private revolutions = 0
  private fill = 0
  private w = 0
  private h = 0
  private cutHeight = 0
  private roadHeight = 0
  private state: Position
  private portrait = false
  private low = false

  constructor(host: HTMLDivElement, state: Position, onError: () => void) {
    this.host = host
    this.state = state
    this.view = this.goal = VIEWS.indexOf(state.step)
    this.speed = state.speed
    // The shared loading poster samples two frames. An initially stationary
    // view has no second render, so retain that single image until sampled.
    const gl = (this.gl = new T.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: state.calm || state.step === 'through',
    }))
    gl.domElement.className = 'ts-canvas'
    gl.setClearColor(0xffe3b2)
    gl.info.autoReset = false
    host.insertBefore(gl.domElement, host.firstChild)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    document.addEventListener('visibilitychange', this.wake)
    this.load().catch((error) => {
      if (!this.stop.signal.aborted) {
        console.error(error)
        onError()
      }
    })
  }

  private async load() {
    const signal = this.stop.signal
    const geos = await Promise.all(groups.map(async (key) => [key, await geometry(key, signal)] as const))
    if (signal.aborted) return
    const tiles = Object.fromEntries(geos) as Record<Name, T.BufferGeometry>
    const mesh = (key: Name, mat: T.Material = this.machinery) => new T.Mesh(tiles[key], mat)
    const s = this.settlements
    this.close.add(mesh('table', s), mesh('bowl', s), mesh('breakfast', s), steam(this.uniforms))
    // The vertex shader can shift the tabletop farther than the size of a
    // bowl, well beyond its undeformed bounding sphere.
    this.close.traverse((node) => {
      node.frustumCulled = false
    })
    const cat = mesh('cat', s)
    cat.frustumCulled = false
    cat.position.y = 0.75
    this.city.add(cat, mesh('houses', s), mesh('road', s))
    const trees = [
      [3.628, 0, -1.396, 0.876],
      [-8.425, 0, -1.328, 0.777],
      [13.94, 0, -2.028, 1.075],
    ]
    this.city.add(
      repeat(
        tiles.tree,
        s,
        trees.map(([x, y, z, k], idx) =>
          new T.Matrix4()
            .makeRotationY(idx * 2.49)
            .scale(new T.Vector3(k, k, k))
            .setPosition(x, y, z),
        ),
      ),
    )
    const spokes = Array.from({ length: 6 }, (_, i) => new T.Matrix4().makeRotationX((Math.PI * i) / 3))
    this.cutter.add(repeat(tiles.spoke, this.machinery, spokes), mesh('hub'))
    const jacks = Array.from({ length: shield.jacks / 2 }, (_, i) => (i * Math.PI * 4) / shield.jacks)
      .filter((a) => a < 0.79 || a > Math.PI - 0.79)
      .map((a) => new T.Matrix4().makeRotationX(a))
    const rings = (offset: number) =>
      Array.from({ length: 7 }, (_, i) =>
        new T.Matrix4().makeTranslation(-6.91 - shield.width * (2 * i + offset), 0, 0),
      )
    this.machine.add(
      repeat(tiles.jack, this.machinery, jacks),
      repeat(tiles.lining, this.machinery, rings(0)),
      repeat(tiles.offsetLining, this.machinery, rings(1)),
      mesh('shell'),
      mesh('works'),
      mesh('gantry'),
      mesh('lamps'),
      lamps(),
      this.cutter,
      this.spoil.mesh,
    )
    this.machine.rotation.y = TURN
    this.screw.add(mesh('flight'))
    const tube = new T.Group()
    const a = new T.Vector3(...screwFrom),
      b = new T.Vector3(...screwTo)
    tube.position.lerpVectors(a, b, 0.5)
    tube.quaternion.setFromUnitVectors(axis, b.sub(a).normalize())
    tube.add(this.screw, mesh('screwCase'))
    this.machine.add(tube)
    this.pit.rotation.y = TURN
    this.pit.add(mesh('pit', this.concrete), rubble(this.concrete), lamps(true))
    this.scene.add(this.city, this.close, this.machine, this.soil, this.pit)
    this.loaded = true
    this.resize()
    this.host.dataset.ready = 'true'
  }

  set(next: Position) {
    const goal = VIEWS.indexOf(next.step)
    if (next.pull !== null) {
      this.view = next.pull
      this.goal = goal
    } else if (goal !== this.goal || this.state.pull !== null) {
      this.from = this.view
      this.goal = goal
      this.progress = 0
    }
    this.state = next
    this.wake()
  }

  private resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight
    if (!w || !h || !this.loaded || (w === this.w && h === this.h)) return
    this.w = w
    this.h = h
    this.framed = false
    const gl = this.gl,
      aspect = w / h
    this.portrait = aspect < 0.9
    this.low = h <= 510 && !this.portrait
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.portrait ? 2 : 1.5, Math.sqrt(2300000 / (w * h))))
    gl.setSize(w, h, false)
    this.camera.aspect = aspect
    this.cutHeight = Math.max(this.low ? 18.39 : 16.18, (this.portrait ? 12.16 : 18.9) / aspect)
    this.roadHeight = this.cutHeight * (this.portrait ? 0.327 : 0.318)
    this.uniforms.roadHeight.value = this.roadHeight
    this.soil.geometry.dispose()
    this.soil.geometry = section(this.roadHeight)
    this.city.position.set(TABLE_X, this.roadHeight, 0)
    this.close.position.set(0, 0.75, 0)
    this.city.add(this.close)
    this.close.visible = true
    this.city.visible = true
    this.morning.bake(gl, this.city, this.uniforms, new T.Vector3(TABLE_X, this.roadHeight + 0.79, 0))
    this.scene.add(this.close)
    this.close.position.set(TABLE_X, this.roadHeight + 0.75, 0)
    this.wake()
  }

  private frameCamera() {
    const cam = this.camera,
      tall = this.portrait,
      low = this.low
    const u = clamp(this.view, 0, 1),
      v = Math.max(this.view - 1, 0)
    const initialW = tall ? 0.302 : 0.604
    const h0 = initialW / cam.aspect
    const h1 = this.cutHeight
    const h2 = Math.max(10.47, 9.244 / cam.aspect)
    // A continuous pull from the table. At the receiving eye the camera
    // passes close enough that the face alone fills the field of view.
    const pass = 0.57
    const enter = smoothstep(v / pass, 0, 1)
    const leave = smoothstep((v - pass) / (1 - pass), 0, 1)
    const crop = 5.04 / Math.hypot(1, cam.aspect * 1.22)
    const height = h0 * (h1 / h0) ** u * (crop / h1) ** enter * (h2 / crop) ** leave
    const track = u < 1 ? smoothstep((height - h0) / (h1 - h0), 0, 1) : 1
    const nearPitch = tall ? 0.347 : 0.305
    const pitch = lerp(nearPitch, 0.034, u) - 0.045 * enter - (tall ? 0.012 : 0.073) * leave
    const yaw = lerp(-0.547, 0, u) + 0.488 * enter + 0.081 * leave
    cam.fov = lerp(tall ? 52 : 41, 21, u) + 4 * enter + 17 * leave
    const r = (height * 0.5) / Math.tan((cam.fov * Math.PI) / 360)
    const center = new T.Vector3(
      TABLE_X * (1 - track),
      (this.roadHeight + 0.802 - TABLE_EFFECT * this.uniforms.displaced.value) * (1 - track),
      0,
    )
    cam.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(r)
      .add(center)
    cam.lookAt(center)
    const x0 = lerp(tall ? 0.476 : 0.692, tall ? 0.769 : low ? 0.738 : 0.762, u),
      y0 = lerp(tall ? 0.601 : 0.554, tall ? 0.623 : low ? 0.599 : 0.63, u)
    const screenX = lerp(lerp(x0, 0.5, enter), tall ? 0.5 : 0.65, leave)
    const screenY = lerp(lerp(y0, 0.5, enter), tall ? 0.555 : 0.476, leave)
    cam.setViewOffset(this.w, this.h, this.w * (0.5 - screenX), this.h * (0.5 - screenY), this.w, this.h)
    this.uniforms.arrival.value = smoothstep(v, 0.29, 0.945)
    this.city.visible = v < pass
    this.close.visible = this.city.visible
    this.soil.visible = u > 0.16 && v < pass
    this.pit.visible = v >= pass
    this.machine.visible = u > 0.16
    if (!this.framed && this.view === 1) {
      // Keep the keyboard focus outline on the physical conveyor at any aspect.
      cam.updateMatrixWorld()
      const screen = (p: readonly number[]) => {
        const q = new T.Vector3(...p).applyQuaternion(this.machine.quaternion).project(cam)
        return new T.Vector2((1 + q.x) * this.w * 0.5, (1 - q.y) * this.h * 0.5)
      }
      const a = screen(screwFrom),
        b = screen(screwTo),
        d = b.clone().sub(a)
      const css = this.host.style
      css.setProperty('--ts-screw-x', a.x + 'px')
      css.setProperty('--ts-screw-y', a.y + 'px')
      css.setProperty('--ts-screw-w', d.length() + 'px')
      css.setProperty('--ts-screw-a', d.angle() + 'rad')
      css.setProperty('--ts-screw-h', Math.max(40, (this.h * 1.07) / h1) + 'px')
      this.framed = true
    }
  }

  private wake = () => {
    if (!this.tick && this.loaded && !document.hidden && !this.stop.signal.aborted)
      this.tick = requestAnimationFrame(this.draw)
  }

  private draw = (now: number) => {
    this.tick = 0
    if (document.hidden || this.stop.signal.aborted) return
    const dt = Math.min(0.055, (now - this.last) / 1000)
    this.last = now
    const { calm, speed, pull } = this.state
    if (pull === null) {
      this.progress = calm
        ? 1
        : Math.min(
            1,
            this.progress +
              dt / (this.from > 1 || this.goal > 1 ? 1.56 : 1.37 * Math.max(0.47, Math.abs(this.from - this.goal))),
          )
      this.view = lerp(this.from, this.goal, smoothstep(this.progress, 0, 1))
    }
    this.speed = calm ? speed : T.MathUtils.damp(this.speed, speed, 10, dt)
    if (Math.abs(this.speed - speed) < 0.0005) this.speed = speed
    const b = balance(this.speed)
    const rate = calm ? 0 : 1 - smoothstep(this.view, 1.33, 1.96)
    this.t += dt * rate
    this.uniforms.seconds.value = this.t
    this.uniforms.displaced.value = b.peak * MAGNIFICATION
    this.revolutions += (dt * rate * b.screwRpm * Math.PI) / 30
    this.fill += (dt * rate * b.screwRpm) / shield.screwRpm
    this.uniforms.cutterAngle.value = this.cutter.rotation.x = 0.117 - (this.t * shield.cutterRpm * Math.PI) / 30
    this.screw.rotation.x = this.revolutions
    this.frameCamera()
    if (this.machine.visible) this.spoil.at(this.fill, (shield.pressureKPa - b.pressure) / PRESSURE_SWING)
    const gl = this.gl
    gl.info.reset()
    if (this.view < 0.41)
      this.focus.draw(gl, this.scene, this.camera, this.close, 1 - smoothstep(this.view, 0.05, 0.41))
    else gl.render(this.scene, this.camera)
    film({ camera: this.camera, scene: this.scene, gl, step: this.state.step, speed: this.speed, view: this.view })
    if (rate > 0 || (pull === null && this.progress < 1) || speed !== this.speed) this.wake()
  }

  dispose() {
    this.stop.abort()
    document.removeEventListener('visibilitychange', this.wake)
    cancelAnimationFrame(this.tick)
    this.observer.disconnect()
    const materials = new Set<T.Material>([this.machinery, this.settlements, this.concrete, this.soil.material])
    const geos = new Set<T.BufferGeometry>([this.soil.geometry, this.spoil.mesh.geometry])
    this.scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose()
      if (o instanceof T.Mesh) {
        geos.add(o.geometry)
        materials.add(o.material)
      }
    })
    geos.forEach((g) => g.dispose())
    materials.forEach((m) => m.dispose())
    this.focus.dispose()
    this.morning.dispose()
    this.grain.dispose()
    this.porcelain.dispose()
    this.gl.dispose()
    this.gl.domElement.remove()
  }
}
