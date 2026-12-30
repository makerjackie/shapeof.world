import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { clamp, balance, shield, PRESSURE_SWING, MAGNIFICATION, screwFrom, screwTo, TABLE_X } from './model'
import { breakthroughAngle, part, clodAt, travelTime, finaleTime, reachBowl } from './drive'
import { section, steam, TURN } from './cut'
import { finish, type Uniforms } from './finish'
import { geometry, grainMap, repeat, type MeshSource } from './load'
import { Focus, Morning, Overlap } from './lighting'
import { plum } from './porcelain'
import { Journey, type Place, type Reading, type StepId } from './journey'
import { Director, connect, turn, type Shot, type Framing } from './shot'
import { Plant, plantMeshes, cutterDetail, screwDetail } from './plant'
import { Lining, liningMeshes } from './lining'
import { Shaft } from './shaft'
import { Metro, railMeshes } from './metro'
import { Foley } from './sound'
import { Tabby } from './coat'
import { prepare } from './prepare'

const town = ['houses', 'road', 'tree', 'table', 'bowl', 'breakfast', 'sleeping']
type Contact = {
  id: number
  start: T.Vector2
  prev: T.Vector2
  speed: number
  time: number
  angle: number
  steer: number
  wasPlaying: boolean
  moved: boolean
  path: readonly [T.Vector2, T.Vector2]
}

/** A single perspective camera travels from the table to the excavated face,
 * along the screw and back up to the awning. Distances are in metres. */
export class Stage {
  private host: HTMLDivElement
  private gl: T.WebGLRenderer
  private camera = new T.PerspectiveCamera(32, 1, 0.02, 180)
  private scene = new T.Scene()
  private city = new T.Group()
  private close = new T.Group()
  private cat?: Tabby
  private facade = new T.Group()
  private dough!: T.Mesh
  private morning = new Morning()
  private focus = new Focus()
  private grain = grainMap()
  private porcelain = plum()
  private director = new Director()
  private uniforms: Uniforms = this.morning.light({
    displaced: { value: 0 },
    roadHeight: { value: 0 },
    seconds: { value: 0 },
    arrival: { value: 0 },
    table: { value: new T.Vector2(TABLE_X, 0) },
    grain: { value: this.grain },
    porcelain: { value: this.porcelain },
    cutterAngle: { value: 0 },
    ripple: { value: -1 },
    planeEye: { value: new T.Vector2() },
    piston: { value: new T.Matrix4() },
    machineFrame: { value: new T.Matrix4().makeRotationY(-TURN) },
    advancing: { value: 0 },
    stride: { value: 0 },
    retract: { value: 0 },
    inspection: { value: 0 },
    closeUp: { value: 0 },
    follow: { value: new T.Vector3() },
  })
  private soil = new T.Mesh(new T.BufferGeometry(), finish(this.uniforms, 'SOIL'))
  private plan = new T.Mesh(new T.PlaneGeometry(106, 86), this.soil.material)
  private settlements = finish(this.uniforms, 'CITY')
  private plant?: Plant
  private lining?: Lining
  private shaft?: Shaft
  private metro?: Metro
  private loaded = false
  private extra?: Promise<void>
  private current?: Shot
  private from?: Shot
  private change = 1
  private length = 1.38
  private motion: Journey
  private notify: (r: Reading) => void
  private fail: () => void
  private played = 0
  private audio: Foley
  private tick = 0
  private preload = 0
  private handleState = ''
  private last = 0
  private t = 0
  private flight = 0
  private fill = 0
  private speed = 0
  private direction = 1
  private reported = 0
  private drag?: Contact
  private center = new T.Vector2()
  private path: readonly [T.Vector2, T.Vector2] = [new T.Vector2(), new T.Vector2()]
  private observer: ResizeObserver
  private stop = new AbortController()
  private overlap = new Overlap()
  private previous?: Reading & { pickup: number; retract: number }
  private pinned = false
  constructor(host: HTMLDivElement, state: Place, calm: boolean, notify: (r: Reading) => void, fail: () => void) {
    this.host = host
    this.notify = notify
    this.fail = fail
    this.speed = state.speed
    const gl = (this.gl = new T.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: calm || !['street', 'balance', 'bite'].includes(state.step) || state.tried,
    }))
    this.audio = new Foley()
    this.motion = new Journey(state, calm, this.audio.play)
    gl.domElement.className = 'ts-canvas'
    // All our fragment shaders already produce display values. Match the
    // offscreen path to avoid compiling a second version of each shader.
    gl.outputColorSpace = T.LinearSRGBColorSpace
    gl.info.autoReset = false
    host.insertBefore(gl.domElement, host.firstChild)
    this.scene.add(this.overlap.quad)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    document.addEventListener('visibilitychange', this.visibility, { signal: this.stop.signal })
    window.addEventListener('blur', this.cancel, { signal: this.stop.signal })
    this.load().catch(this.failed)
  }
  private failed = (e: unknown) => {
    if (this.stop.signal.aborted) return
    console.error(e)
    this.fail()
  }
  private async source(names: string[]) {
    const signal = this.stop.signal
    const loaded = await Promise.all(names.map(async (key) => [key, await geometry(key, signal)] as const))
    const all = Object.fromEntries(loaded)
    const mesh: MeshSource = (key, m) => new T.Mesh(all[key], m)
    return mesh
  }
  private async load() {
    const mesh = await this.source(town)
    if (this.stop.signal.aborted) return
    const s = this.settlements
    this.close.add(mesh('table', s), mesh('bowl', s), (this.dough = mesh('breakfast', s)), steam(this.uniforms))
    // The vertex shader can shift the tabletop farther than the size of a
    // bowl, well beyond its undeformed bounding sphere.
    this.close.traverse((node) => {
      node.frustumCulled = false
    })
    this.cat = new Tabby(mesh, this.uniforms)
    this.facade.add(mesh('houses', s))
    this.city.add(this.cat.group, this.facade, mesh('road', s))
    const trees = [
      [3.628, 0, -1.396, 0.876],
      [-8.425, 0, -1.328, 0.777],
      [13.94, 0, -2.028, 1.075],
    ]
    this.city.add(
      repeat(
        mesh('tree', s).geometry,
        s,
        trees.map(([x, y, z, k], idx) =>
          new T.Matrix4()
            .makeRotationY(idx * 2.49)
            .scale(new T.Vector3(k, k, k))
            .setPosition(x, y, z),
        ),
      ),
    )
    const sky = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        depthWrite: false,

        vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
        fragmentShader: `varying vec2 v;
        void main(){
          float blush=exp(-pow(abs(v.x-.68)*2.1,2.));
          float h=smoothstep(.938+blush*.014,1.02,v.y);
          vec3 horizon=mix(vec3(.975,.773,.726),vec3(1.,.88,.775),blush);
          gl_FragColor=vec4(mix(horizon,vec3(.571,.832,1.),h),1.);
        }`,
      }),
    )
    sky.frustumCulled = false
    sky.renderOrder = -3
    this.city.add(sky)
    sky.layers.set(1)
    this.camera.layers.enable(1)

    this.plan.rotation.y = TURN
    this.plan.position.copy(turn(-2, 0, -3.847))
    this.scene.add(this.city, this.close, this.soil, this.plan)
    if (this.motion.step !== 'street') await this.equipment()
    if (this.stop.signal.aborted) return
    this.loaded = true
    this.resize()
    this.host.dataset.ready = 'true'
    // Let the bowl draw first. A gesture or a shared view can start the
    // same promise immediately, even before this second frame.
    if (!this.extra)
      this.preload = requestAnimationFrame(() => {
        void this.equipment()
      })
  }
  private equipment() {
    if (!this.extra) this.extra = this.install().catch(this.failed)
    return this.extra
  }
  private async install() {
    const mesh = await this.source([
      ...plantMeshes,
      'wagon',
      ...liningMeshes,
      ...railMeshes,
      'pit',
      'cat',
      'head',
      'eyes',
    ])
    if (this.stop.signal.aborted) return
    const plant = new Plant(mesh, this.uniforms)
    plant.addWagon(mesh)
    // Split the expensive constructors only on speculative street loads.
    // Direct links to a later view should not wait for idle frames.
    if (this.motion.step === 'street') await new Promise(requestAnimationFrame)
    if (this.stop.signal.aborted) return
    const lining = new Lining(mesh, this.uniforms)
    if (this.motion.step === 'street') await new Promise(requestAnimationFrame)
    if (this.stop.signal.aborted) return
    const shaft = new Shaft(mesh, this.uniforms)
    const metro = new Metro(mesh, this.uniforms)
    this.cat!.install(mesh)
    this.plant = plant
    this.lining = lining
    this.shaft = shaft
    this.metro = metro
    const roots = [plant.group, lining.group, shaft.group, metro.group]
    for (const root of roots) root.visible = false
    this.scene.add(...roots)
    prepare(
      this.gl,
      this.camera,
      this.cat!,
      [this.soil, plant.group, this.plan, this.overlap.quad, lining.group, shaft.group, metro.group],
      this.stop.signal,
    )
    if (this.motion.step !== 'street' || this.motion.pull !== null) this.wake()
  }
  private resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight,
      d = this.director
    if (!w || !h || !this.loaded || (w === d.w && h === d.h)) return
    d.resize(w, h)
    const gl = this.gl
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, d.tall ? 2 : 1.5, Math.sqrt(2300000 / (w * h))))
    gl.setSize(w, h, false)
    this.camera.aspect = d.aspect
    this.uniforms.roadHeight.value = d.road
    const distance = (0.5 * d.height) / Math.tan((21 * Math.PI) / 360)
    this.uniforms.planeEye.value.set(Math.sin(0.034) * distance, Math.cos(0.034) * distance)
    this.soil.geometry.dispose()
    this.soil.geometry = section(d.road)
    this.facade.scale.set(0.962, clamp(d.height / 22.05, 0.757, 1), 1)
    this.facade.position.z = -0.78
    this.city.position.set(TABLE_X, d.road, 0)
    this.close.position.set(0, 0.75, 0)
    this.city.add(this.close)
    this.dough.visible = this.close.visible = this.city.visible = true
    this.cat?.pose(0, 0)
    this.morning.bake(gl, this.city, this.uniforms, new T.Vector3(TABLE_X, d.road + 0.79, 0))
    this.scene.add(this.close)
    this.close.position.set(TABLE_X, d.road + 0.75, 0)
    this.wake()
  }
  private update() {
    this.notify(this.motion.read())
    this.wake()
  }
  reduced(calm: boolean) {
    if (calm === this.motion.calm) return
    this.motion.setReduced(calm)
    this.update()
  }
  go(step: StepId) {
    this.drag = undefined
    // The chapter bar is live while the street is still loading. In that
    // case load() reads the selected step as soon as the awning exists.
    if (this.loaded && step !== 'street') void this.equipment()
    this.audio.reset()
    this.from = this.current
    this.previous = { ...this.motion.read(), pickup: this.motion.pickup, retract: this.motion.retract }
    this.pinned = false
    this.change = 0
    this.length =
      this.motion.step === 'street' && this.motion.pull !== null
        ? 0.92
        : step === 'street' || this.motion.step === 'street'
          ? 1.56
          : 1.41
    this.motion.enter(step)
    this.update()
  }
  show() {
    this.drag = undefined
    this.motion.play()
    this.update()
  }
  press(down: boolean) {
    if (this.motion.step === 'push' && (down || this.motion.held)) {
      this.motion.press(down)
      this.update()
    }
  }
  key(key: string) {
    const j = this.motion
    if (key === 'Enter' || key === ' ') {
      if (j.step === 'push') j.press(true)
      else if (j.grouting && !j.moving) j.play()
      else if (j.step === 'line' && !j.blocked) {
        j.playing = false
        j.place(true)
      } else if (j.step === 'through' || j.step === 'haul') {
        if (j.playing) j.playing = false
        else j.play()
      } else if (j.step === 'balance') j.balance(0)
      else if (j.step === 'bite') j.spin(-0.801)
      else return false
    } else {
      const direction =
        key === 'ArrowRight' || key === 'ArrowUp' ? 1 : key === 'ArrowLeft' || key === 'ArrowDown' ? -1 : 0
      const start = key === 'Home',
        end = key === 'End'
      if (!direction && !start && !end && key !== '0') return false
      if (j.step === 'balance') j.balance(end ? 1 : start ? -1 : key === '0' ? 0 : j.speed + direction * 0.1)
      else if (j.step === 'bite') {
        if (direction) j.spin(-direction * 0.627)
        else j.jump(end ? 1 : 0)
      } else if (j.step === 'push') {
        if (j.time < 1) j.steer = (this.director.tall ? -direction : direction) || 0
      } else if (j.step === 'line' && !j.blocked) {
        if (direction > 0 || end) j.place(true)
        else j.jump(Math.max(0, Math.ceil(j.time) - 1))
      } else if (j.step === 'haul' || j.step === 'through')
        j.jump(end ? (j.step === 'haul' ? travelTime : finaleTime) : start ? 0 : j.time + 0.391 * direction)
      else return false
    }
    this.update()
    return true
  }
  private pointer(x: number, y: number) {
    const r = this.host.getBoundingClientRect()
    return new T.Vector2(x - r.left, y - r.top)
  }
  down(id: number, x: number, y: number) {
    const j = this.motion
    if (this.drag || !this.loaded) return false
    if (j.step === 'street') void this.equipment()
    if (j.grouting && !j.moving) {
      this.show()
      return false
    }
    if (j.step === 'line' && j.blocked) return false
    const start = this.pointer(x, y)
    const at = Math.atan2(start.y - this.center.y, start.x - this.center.x)
    if (j.step === 'line' && this.change === 1) {
      const [a, b] = this.path
      // Let a finger catch either the block or the illuminated receiving edge.
      // Tapping an unrelated corner should never place a segment.
      const radius = Math.max(48, (1.584 * this.director.h) / (this.current?.height || 10))
      if (Math.min(start.distanceTo(a), start.distanceTo(b)) > radius) return false
    }
    this.drag = {
      id,
      start,
      prev: start,
      time: j.time,
      speed: j.speed,
      angle: at,
      steer: j.time >= 1 ? 0 : j.steer,
      wasPlaying: j.playing,
      moved: false,
      path: this.path,
    }
    j.playing = false
    j.dragging = true
    if (j.step === 'push') j.press(true)
    if (j.step === 'bite') j.tried = true
    this.update()
    return true
  }
  move(id: number, x: number, y: number) {
    const d = this.drag
    if (!d || d.id !== id) return
    const p = this.pointer(x, y),
      delta = p.clone().sub(d.start)
    const j = this.motion,
      { w, h } = this.director
    if (delta.length() > 3) d.moved = true
    if (!d.moved) return
    switch (j.step) {
      case 'street':
        if (!j.calm) j.pull = clamp(delta.y / Math.min(360, h * 0.42), 0, 1)
        break
      case 'balance':
        j.balance(d.speed + delta.x / Math.min(w * 0.32, 325))
        break
      case 'bite': {
        const angle = Math.atan2(p.y - this.center.y, p.x - this.center.x)
        const step = Math.atan2(Math.sin(d.angle - angle), Math.cos(d.angle - angle))
        j.spin(clamp(p.distanceTo(this.center) < 33 ? (d.prev.x - p.x) * 0.011 : step, -0.238, 0.238))
        d.angle = angle
        break
      }
      case 'push':
        if (j.held && delta.length() > 4) {
          const side = this.director.tall ? delta.x / Math.min(w * 0.247, 126) : delta.y / Math.min(h * 0.15, 126)
          j.steer = clamp(d.steer - side)
        }
        break
      case 'line': {
        if (!j.dragging) break
        const [a, b] = d.path,
          diff = b.clone().sub(a)
        const along = delta.dot(diff) / Math.max(1, diff.lengthSq()) + (d.time % 1)
        const proximity = p.distanceTo(b) < Math.max(15, Math.min(39, 0.243 * diff.length()))
        const across = Math.abs(delta.cross(diff)) / Math.max(1, diff.length())
        const near = across < Math.max(46, diff.length() * 0.705)
        j.dragPiece(proximity && delta.length() > 11 ? 1 : near ? along : Math.min(along, 0.534))
        break
      }
      case 'through':
      case 'haul':
        j.jump(d.time + (delta.x / Math.min(730, w * 0.83)) * (j.step === 'haul' ? travelTime : finaleTime))
        break
    }
    d.prev = p
    this.update()
  }
  up(id: number, cancelled = false) {
    const d = this.drag
    if (!d || d.id !== id) return
    this.drag = undefined
    const j = this.motion
    if (j.step === 'street') {
      const dy = d.prev.y - d.start.y
      if (!cancelled && dy > Math.min(86, this.director.h * 0.118)) {
        this.go(j.speed ? 'balance' : 'bite')
        return
      }
      if (j.pull !== null) {
        this.from = this.current
        this.change = 0
        this.length = 0.513
        j.pull = null
      }
    }
    if (j.step === 'push') j.press(false)
    if (!cancelled && !d.moved) {
      if (j.step === 'bite') j.spin(-0.733)
      if (j.step === 'line' && !j.blocked) j.place(true)
      if (j.step === 'through' || j.step === 'haul') {
        if (!d.wasPlaying) j.play()
      }
    } else if (j.step === 'line' && j.dragging && !j.blocked) j.place(!cancelled && j.time % 1 > 0.733)
    j.release(!cancelled && !d.moved)
    this.update()
  }
  private cancel = () => {
    if (this.drag) this.up(this.drag.id, true)
    if (this.motion.held) this.press(false)
  }
  private visibility = () => {
    this.last = 0
    if (document.hidden) this.cancel()
    else this.wake()
  }
  private handles() {
    const { step, time } = this.motion
    const d = this.director
    const state =
      step +
      ' ' +
      d.w +
      ' ' +
      d.h +
      ' ' +
      (step === 'bite' || step === 'haul' || step === 'line' || step === 'push' ? time : 0)
    if (state === this.handleState) return
    this.handleState = state
    const screen = d.screen(this.camera)
    const css = this.host.style
    const area = (at: T.Vector2, to: T.Vector2, h: number) => {
      const delta = to.clone().sub(at)
      css.setProperty('--ts-screw-x', at.x + 'px')
      css.setProperty('--ts-screw-y', at.y + 'px')
      css.setProperty('--ts-screw-w', Math.max(40, delta.length()) + 'px')
      css.setProperty('--ts-screw-h', Math.max(40, h) + 'px')
      css.setProperty('--ts-screw-a', delta.angle() + 'rad')
    }
    const button = (at: T.Vector2, h: number) => {
      const width = clamp(h, 46, Math.min(d.w * 0.682, d.h * 0.566))
      area(new T.Vector2(at.x - width * 0.5, at.y), new T.Vector2(at.x + width * 0.5, at.y), width)
    }
    this.center = screen(turn(0, 0, 0))
    if (step === 'balance') area(screen(turn(...screwFrom)), screen(turn(...screwTo)), (d.h * 1.07) / d.height)
    if (step === 'bite') button(this.center, (0.72 * d.h * shield.diameter) / (this.current?.height ?? d.height))
    if (step === 'haul') {
      const pos = clodAt(time)
      button(screen(turn(pos.x, pos.y, pos.z)), d.h * 0.084)
    }
    if (step === 'push') area(screen(turn(-6.777, 0, 0)), screen(turn(-3.69, 0, 0)), d.h * (d.tall ? 0.304 : 0.416))
    if (step === 'line' && this.lining) {
      this.path = this.lining.anchors(screen)
      button(this.path[0].clone().lerp(this.path[1], time % 1), d.h * 0.114)
    }
    if (step === 'through') button(new T.Vector2(d.w * (d.tall ? 0.5 : 0.646), d.h * 0.546), d.h * 0.279)
  }
  private setView(view: Shot, b: ReturnType<typeof balance>, dt: number) {
    const j = this.motion,
      u = this.uniforms,
      { step, time } = j
    this.director.apply(this.camera, view)
    const site = view.room === 'site',
      pit = view.room === 'pit',
      line = view.room === 'line',
      metro = view.room === 'metro'
    const { zoom, inspect, above } = view
    const old = this.change < 1 ? this.previous : undefined
    const rams = step === 'push' ? j : old?.step === 'push' ? old : null
    const readout = step === 'line' ? j : old?.step === 'line' ? old : null
    const trip = step === 'haul' ? time : old?.step === 'haul' ? old.time : 0
    const film = step === 'through' ? time : old?.step === 'through' ? old.time : 0
    const push =
      (old?.step === 'push' && line) || (old?.step === 'line' && step === 'push') || (step === 'line' && rams)
        ? 1
        : view.push
    u.arrival.value = pit ? 1 : 0
    u.retract.value = part(rams?.retract ?? 0, 0.16, 0.944)
    const ending = film >= 13.13 && site && view.above > 0.24
    this.city.visible =
      site && zoom <= cutterDetail && inspect <= screwDetail && push < 0.61 && zoom + inspect + push < 0.824
    this.close.visible = this.city.visible
    this.dough.visible = above > 0.206
    this.soil.visible = site && above < 0.86 && push < 0.621
    this.plan.visible = site && push > 0.3
    const lift = this.cat?.pose(ending ? film : 0, view.roof) ?? 0
    if (this.plant && this.lining && this.shaft && this.metro) {
      this.plant.group.visible = pit || (site && above < 0.204 && !ending)
      this.lining.group.visible = line
      this.shaft.group.visible = pit
      this.metro.group.visible = metro
      if (this.plant.group.visible)
        this.plant.update(
          pit ? breakthroughAngle(film) : j.angle,
          this.direction,
          this.flight,
          this.fill,
          (shield.pressureKPa - b.pressure) / PRESSURE_SWING,
          zoom,
          inspect,
          trip,
          push,
          rams?.time ?? 1,
          rams?.steer ?? 0,
          pit ? 1 : 0,
          dt,
        )
      if (line) this.lining.update(readout?.time ?? 7, readout?.pickup ?? 1)
      if (pit) this.shaft.update(film)
      if (metro) this.metro.update(film)
    }
    return lift
  }
  private render() {
    const { gl, current: s } = this
    if (!s) return
    gl.setClearColor(s.room === 'site' ? 0x261b14 : 0x0c0b0a)
    if (s.above > 0.594 && s.roof < 0.19)
      this.focus.draw(
        gl,
        this.scene,
        this.camera,
        this.close,
        part(s.above, 0.595, 0.96) * (1 - part(s.roof, 0.01, 0.19)),
        s.above === 1 && s.roof === 0 && this.change === 1 && this.speed === this.motion.speed
          ? this.motion.step + this.speed
          : undefined,
      )
    else gl.render(this.scene, this.camera)
  }
  capture = () => {
    if (!this.loaded) return null
    this.render()
    return this.gl.domElement.toDataURL('image/jpeg', 0.928)
  }
  private wake = () => {
    if (this.loaded && !this.tick && !document.hidden && !this.stop.signal.aborted)
      this.tick = requestAnimationFrame(this.draw)
  }
  private draw = (now: number) => {
    this.tick = 0
    if (document.hidden || this.stop.signal.aborted) return
    const j = this.motion
    const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.056) : 1 / 60
    this.last = now
    if (j.step !== 'street' && !this.plant) return
    const prev = j.angle,
      was = j.moving,
      wasPlaying = j.playing
    j.tick(dt)
    const { step, speed, calm, time } = j
    if (j.angle !== prev) this.direction = j.angle > prev ? -1 : 1
    if (!calm) this.t += dt
    this.speed = calm ? speed : T.MathUtils.damp(this.speed, speed, 10, dt)
    if (Math.abs(this.speed - speed) < 0.0005) this.speed = speed
    const b = balance(this.speed)
    if (!calm) {
      this.flight += (dt * b.screwRpm * Math.PI) / 30
      this.fill += (dt * b.screwRpm) / shield.screwRpm
    }
    const u = this.uniforms
    u.seconds.value = this.t
    u.displaced.value = b.peak * MAGNIFICATION
    u.ripple.value =
      step === 'through' ? (calm && time >= finaleTime ? 0.421 : Math.max(0, (time - reachBowl + 0.041) / 1.317)) : -1
    const d = this.director
    const target = d.at(j, u.displaced.value)
    this.change = calm || j.pull !== null || !this.from ? 1 : Math.min(1, this.change + dt / this.length)
    const ratio = part(this.change, 0, 1)
    let frame: Framing = this.from ? connect(this.from, target, ratio) : { view: target }
    if (this.change === 1 && step === 'through') frame = d.finale(time)
    if (this.from && this.change < 1) {
      const crossing = d.streetCrossing(this.from, target, this.change, u.displaced.value)
      if (crossing) frame = { view: crossing }
    }
    const { view, under, fraction = 1, rise } = frame
    this.current = view
    this.gl.info.reset()
    let heldFrame = false
    if (under) {
      // For ordered transitions animate both views of the same structure.
      // A non-adjacent jump can instead reuse the departing view.
      const sequence =
        this.change === 1 ||
        (under.room === 'line' && view.room === 'pit') ||
        (under.room === 'pit' && view.room === 'line') ||
        (under.push > 0 && view.push > 0)
      if (!this.pinned || sequence) {
        this.setView(under, b, 0)
        this.overlap.keep(this.gl, this.scene, this.camera)
        this.pinned = true
        heldFrame = !sequence
      }
    } else this.pinned = false
    // The first frame of a long jump needs only the departing scene.
    // Avoid drawing two complete cities for the same opaque pixel.
    this.overlap.reveal(heldFrame ? 0 : fraction, view.x, view.y, rise)
    const lift = heldFrame ? 0 : this.setView(view, b, calm ? 0 : dt)
    if (this.change === 1) this.handles()
    if (heldFrame) this.gl.render(this.overlap.quad, this.camera)
    else this.render()
    this.audio.mix(j, view.above)
    // Static captions do not need React updates for ambient motion.
    const progress = j.playing || (step === 'bite' && j.tried) || step === 'push' || step === 'line'
    if (
      was !== j.moving ||
      wasPlaying !== j.playing ||
      (progress && (now - this.played > 70 || this.reported !== Math.floor(time)))
    ) {
      this.played = now
      this.reported = Math.floor(time)
      this.notify(j.read())
    }
    film({
      camera: this.camera,
      scene: this.scene,
      gl: this.gl,
      ...j.read(),
      speed: this.speed,
      view,
      transition: this.change,
      handle: this.center,
      path: this.path,
      omega: j.omega,
      awake: lift,
    })
    if (
      j.moving ||
      this.change < 1 ||
      this.speed !== speed ||
      (!calm && this.plant?.group.visible && this.plant.shedding)
    )
      this.wake()
    else this.last = 0
  }
  dispose() {
    this.stop.abort()
    this.audio.dispose()
    cancelAnimationFrame(this.tick)
    cancelAnimationFrame(this.preload)
    this.observer.disconnect()
    const materials = new Set<T.Material>([this.settlements, this.soil.material])
    const geos = new Set<T.BufferGeometry>([this.soil.geometry])
    this.scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose()
      if (o instanceof T.Mesh) {
        geos.add(o.geometry)
        materials.add(o.material)
      }
    })
    materials.forEach((m) => m.dispose())
    geos.forEach((g) => g.dispose())
    this.overlap.dispose()
    this.focus.dispose()
    this.morning.dispose()
    this.cat?.dispose()
    this.grain.dispose()
    this.porcelain.dispose()
    this.gl.dispose()
    this.gl.domElement.remove()
  }
}
