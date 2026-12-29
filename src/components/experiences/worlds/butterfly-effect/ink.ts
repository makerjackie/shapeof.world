/** Draws the desk, the paper and the ink. The page tells it which moment to show; it moves there and keeps things going. */
import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, DynamicDrawUsage, GLSL3, InterleavedBuffer, InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace,
  Matrix4, Mesh, NoBlending, NormalBlending, PlaneGeometry, Points, Quaternion, RawShaderMaterial, Scene, SrcColorFactor, Texture, Vector2, Vector3, Vector4, WebGLRenderer, ZeroFactor, Camera, type IUniform,
} from 'three'

import { Fine } from '~/lib/fine-screen'
import { STEP, type Run } from './lorenz'
import { DROP_FRAGMENT, DROP_VERTEX, HOLES_FRAGMENT, HOLES_VERTEX, LINE_FRAGMENT, LINE_VERTEX, PLATE_FRAGMENT, PLATE_VERTEX, SHEET_FRAGMENT, SHEET_VERTEX } from './shaders'
import { between, deskPose, HALF, HEAD, lift, paperLength, PITCH, PLATES, project, REACH, RISE, ROLL, TOP, WINGS, wingsPose, YAW, type Kind, type Page, type Pose } from './view'

const BLACK = new Vector3(.085, .075, .085), RED = new Vector3(.70, .10, .065)
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (v: number) => v * v * (3 - 2 * v)
/** Fast first, then slow. */
const settle = (v: number) => 1 - (1 - v) ** 3

type Uniforms = Record<string, IUniform>

/** The two edges of the paper, from far off the page to the typewriter. */
function edges() {
  const across = [-HALF, -1.28, 1.28, HALF], along = 72, from = -14, to = .06, spots: number[] = [], index: number[] = []
  for (let i = 0; i <= along; i += 1) for (const y of across) spots.push(from + (to - from) * i / along, y, 0)
  for (let i = 0; i < along; i += 1) for (const j of [0, 2]) { const a = i * 4 + j; index.push(a, a + 4, a + 1, a + 1, a + 4, a + 5) }
  const geometry = new BufferGeometry(); geometry.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3)); geometry.setIndex(index); return geometry
}

/** Lines of ink in one mesh. Each point is two corners; a corner finds its neighbours by reading the same buffer a little earlier and later. */
class Lines {
  readonly mesh: Mesh<BufferGeometry, RawShaderMaterial>
  private data: InterleavedBuffer
  private room: number
  constructor(readonly uniforms: Uniforms, points: number, private strands: number) {
    this.room = points
    const stored = (points + 2) * strands, geometry = new BufferGeometry()
    this.data = new InterleavedBuffer(new Float32Array((stored + 2) * 8), 4); this.data.setUsage(DynamicDrawUsage)
    geometry.setAttribute('prev', new InterleavedBufferAttribute(this.data, 4, 0))
    geometry.setAttribute('cur', new InterleavedBufferAttribute(this.data, 4, 8))
    geometry.setAttribute('next', new InterleavedBufferAttribute(this.data, 4, 16))
    const index = new Uint32Array((points - 1) * strands * 6)
    let i = 0
    for (let s = 0; s < strands; s += 1) for (let k = 0; k < points - 1; k += 1) {
      const a = (s * (points + 2) + k) * 2
      index.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i); i += 6
    }
    geometry.setIndex(new BufferAttribute(index, 1))
    this.mesh = new Mesh(geometry, new RawShaderMaterial({
      glslVersion: GLSL3, uniforms, vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, side: DoubleSide, depthTest: false, depthWrite: false, transparent: true,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
    }))
    this.mesh.frustumCulled = false
  }
  /** Writes one run, or one for each strand. Shorter runs stay on their last point. */
  write(runs: readonly Run[], step: number, from = 0) {
    const array = this.data.array as Float32Array, room = this.room
    for (let s = 0; s < this.strands; s += 1) {
      const run = runs[s], last = run.length / 3 - 1
      let at = s * (room + 2) * 8
      for (let k = -1; k <= room; k += 1) {
        const p = clamp(k, 0, last), q = p * 3, t = from + p * step
        const x = run[q], y = run[q + 1], z = run[q + 2]
        array[at] = array[at + 4] = x; array[at + 1] = array[at + 5] = y; array[at + 2] = array[at + 6] = z; array[at + 3] = array[at + 7] = t
        at += 8
      }
    }
    this.data.needsUpdate = true
  }
  /** Only the part between two times, for a mesh of one line. */
  between(from: number, to: number, step: number) {
    const a = clamp(Math.floor(from / step) - 1, 0, this.room - 1), b = clamp(Math.ceil(to / step) + 1, 0, this.room - 1)
    this.mesh.geometry.setDrawRange(a * 6, Math.max(0, b - a) * 6)
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

export type Moment =
  /** The machine prints the same weather twice from the same start. */
  | { at: 'open' }
  /** It begins again from the shortened number. */
  | { at: 'copy'; days: number }
  /** The whole stretch at once, with the copy taken to more places. */
  | { at: 'more'; days: number; parts: number }
  /** The lines leave the paper. */
  | { at: 'wings' }
  /** Many forecasts of one day, `units` of model time long. */
  | { at: 'cast'; units: number }
export type At = Moment['at']

export type InkOptions = {
  plates: Record<Kind, string>
  /** The most points a line will ever have. */
  room: number
  /** Model days in one unit of time. */
  dayLength: number
  reduced: boolean
  /** Called after every picture, so that the words on the paper can move with it. */
  onDraw: (ink: Ink) => void
  /** A day has gone through the machine. */
  onDay: (day: number) => void
  /** The copy has been printed to the end. */
  onPrinted: () => void
}

/** Units of model time a second: while the machine idles, and while the butterfly is drawn. */
const IDLE = .82, DRAWING = 2.6
/** The butterfly keeps this much of each line. */
const KEEP = 78
/** Where the ink goes under the roll. */
const UNDER = .28 - ROLL
/** A little blank paper after the last day of the forecasts, so that they end in view. */
const SPARE = 1.05

export class Ink {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new Camera()
  private fine = new Fine()
  private matrix = new Matrix4()
  private size = new Vector2(1, 1)
  private shared: Uniforms
  private plateUniforms: Uniforms
  private sheet: Mesh<PlaneGeometry, RawShaderMaterial>
  private plate: Mesh<PlaneGeometry, RawShaderMaterial>
  private holes: Mesh<BufferGeometry, RawShaderMaterial>
  private black!: Lines
  private red!: Lines
  private shadows: Mesh<BufferGeometry, RawShaderMaterial>[] = []
  private many: Lines | null = null
  private drops: Points<BufferGeometry, RawShaderMaterial>
  private runs: { black: Run; red: Run } | null = null
  private page: Page = { width: 1, height: 1 }
  private desk!: Pose & { kind: Kind; scale: number }
  private long = 9
  private pose: Pose = { target: new Vector3(), turn: new Quaternion(), far: 20, focal: 1000, cx: 0, cy: 0 }
  private loaded: Partial<Record<Kind, Texture>> = {}
  private moment: Moment = { at: 'open' }
  private clock = 0
  private frame = 0
  private last = 0
  private slow = 0
  private dirty = true
  /** The time at the typewriter, and how much time lies on the paper. */
  private right = 16
  private span = 14.35
  private move: { t: number; long: number; right: [number, number]; span: [number, number]; back?: number } | null = null
  private printed = true
  /** 0 on the desk, 1 when the lines stand. */
  private stand = 0
  private end = 16
  private show = { black: 1, red: 1, many: 0 }
  private reveal = { red: 1e3, many: 1e3 }
  private parts = 0
  private yaw = YAW
  private pitch = PITCH
  private zoom = 1
  private touched = false
  private sway = 0
  private spin = 0
  reduced: boolean

  constructor(private canvas: HTMLCanvasElement, private options: InkOptions) {
    this.reduced = options.reduced
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = LinearSRGBColorSpace
    this.renderer.autoClear = false
    this.shared = {
      uCamera: { value: this.matrix }, uSize: { value: this.size }, uCentre: { value: new Vector3() }, uRight: { value: 0 }, uPer: { value: 1 }, uHead: { value: HEAD },
      uScale: { value: .054 }, uFold: { value: 0 }, uRise: { value: 0 }, uLift: { value: new Vector2(RISE, TOP) }, uLamp: { value: new Vector2(-.5, -.34) }, uAge: { value: 0 }, uCross: { value: 0 },
    }
    this.plateUniforms = { uPlate: { value: null }, uBox: { value: new Vector4(0, 0, 1, 1) }, uReady: { value: 0 } }
    const flat = { glslVersion: GLSL3, depthTest: false, depthWrite: false } as const
    this.plate = new Mesh(new PlaneGeometry(2, 2), new RawShaderMaterial({ ...flat, uniforms: this.plateUniforms, vertexShader: PLATE_VERTEX, fragmentShader: PLATE_FRAGMENT, blending: NoBlending }))
    this.sheet = new Mesh(new PlaneGeometry(2, 2), new RawShaderMaterial({ ...flat, uniforms: { uCamera: this.shared.uCamera, uCentre: this.shared.uCentre, uSize: this.shared.uSize, uShow: { value: 0 } }, vertexShader: SHEET_VERTEX, fragmentShader: SHEET_FRAGMENT, transparent: true, blending: NormalBlending }))
    this.holes = new Mesh(edges(), new RawShaderMaterial({ ...flat, side: DoubleSide, uniforms: { ...this.shared, uShow: { value: 0 }, uClip: { value: new Vector2(-1e3, 0) } }, vertexShader: HOLES_VERTEX, fragmentShader: HOLES_FRAGMENT, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: SrcColorFactor }))
    const dots = new BufferGeometry()
    dots.setAttribute('position', new BufferAttribute(new Float32Array(6), 3)); dots.setAttribute('ink', new BufferAttribute(new Float32Array([...BLACK.toArray(), ...RED.toArray()]), 3))
    this.drops = new Points(dots, new RawShaderMaterial({ ...flat, uniforms: { uCamera: this.shared.uCamera, uSizePx: { value: 10 }, uAlpha: { value: 0 } }, vertexShader: DROP_VERTEX, fragmentShader: DROP_FRAGMENT, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: SrcColorFactor }))
    ;[this.plate, this.holes, this.sheet, this.drops].forEach((mesh, i) => { mesh.frustumCulled = false; mesh.renderOrder = [0, .5, 1, 6][i]; this.scene.add(mesh) })
    this.resize()
    this.tick = this.tick.bind(this)
    this.frame = requestAnimationFrame(this.tick)
  }

  private lines(ink: Vector3, order: number, points: number, strands = 1) {
    const own: Uniforms = { ...this.shared, uInk: { value: ink }, uAlpha: { value: 1 }, uWidth: { value: 2 }, uShadow: { value: 0 }, uTime: { value: new Vector2(0, 1e3) }, uClip: { value: new Vector2(-1e3, 0) } }
    const lines = new Lines(own, points, strands); lines.mesh.renderOrder = order; this.scene.add(lines.mesh); return lines
  }

  /** The two lines. They may be the same numbers. */
  write(black: Run, red: Run) {
    if (!this.black) {
      this.red = this.lines(RED, 3, this.options.room); this.black = this.lines(BLACK, 4, this.options.room)
      for (const line of [this.black, this.red]) {
        const uniforms: Uniforms = { ...line.uniforms, uShadow: { value: 1 }, uInk: { value: new Vector3(.52, .4, .27) }, uAlpha: { value: 0 }, uWidth: { value: 9 } }
        const shadow = new Mesh(line.mesh.geometry, line.mesh.material.clone()); shadow.material.uniforms = uniforms
        shadow.frustumCulled = false; shadow.renderOrder = 2; this.shadows.push(shadow); this.scene.add(shadow)
      }
    }
    if (this.runs?.black !== black) this.black.write([black], STEP)
    if (this.runs?.red !== red) this.red.write([red], STEP)
    this.runs = { black, red }; this.dirty = true
  }
  /** The bundle of forecasts. */
  writeMany(runs: readonly Run[], step: number) {
    if (!this.many) this.many = this.lines(BLACK, 5, runs[0].length / 3, runs.length)
    this.many.write(runs, step); this.reveal.many = this.reduced ? 1e3 : 0; this.dirty = true
  }

  private units(days: number) { return days / this.options.dayLength }

  go(next: Moment, still = false) {
    const before = this.moment, quick = still || this.reduced
    this.moment = next; this.dirty = true; this.printed = true; this.move = null
    const to = (right: number, span: number, long: number) => {
      if (quick) { this.right = right; this.span = span } else this.move = { t: 0, long, right: [this.right, right], span: [this.span, span] }
    }
    this.reveal.red = 1e3
    if (next.at === 'open') to(Math.max(16, before.at === 'open' ? this.right : 16), this.units(75), .7)
    if (next.at === 'copy') {
      const whole = this.units(next.days)
      if (quick) to(whole, whole, 0)
      else { this.printed = false; this.move = { t: 0, long: 5.6, back: .5, right: [Math.min(this.right, whole * 1.35), whole], span: [this.span, whole] } }
    }
    if (next.at === 'more') { to(this.units(next.days), this.units(next.days), .9); this.part(next.parts, quick) }
    if (next.at === 'wings') { this.end = Math.min(this.right, KEEP); if (quick) this.end = KEEP; if (before.at !== 'wings') this.upright() }
    if (next.at === 'cast') { to(next.units * SPARE, next.units * SPARE, .8); this.reveal.many = quick ? 1e3 : -.5 }
    if (quick) { this.stand = next.at === 'wings' ? 1 : 0; this.show = this.wanted() }
  }
  /** The place where the copy leaves the first run has moved: draw the red line afresh from there. */
  part(day: number, quick = this.reduced) {
    const at = this.units(day)
    this.reveal.red = quick ? 1e3 : Math.min(at, this.parts || at); this.parts = at; this.dirty = true
  }
  private wanted() { const many = this.moment.at === 'cast'; return { black: many ? 0 : 1, red: many ? 0 : 1, many: many ? 1 : 0 } }

  /** Turning the butterfly by hand. */
  turn(dx: number, dy: number) { this.touched = true; this.yaw -= dx * .0062; this.spin = -dx * .0062; this.pitch = clamp(this.pitch + dy * .005, .3, 1.4); this.dirty = true }
  closer(by: number) { this.touched = true; this.zoom = clamp(this.zoom * by, .6, 3.2); this.dirty = true }
  upright() { this.touched = false; this.sway = 0; this.yaw = YAW; this.pitch = PITCH; this.zoom = 1; this.dirty = true }
  get standing() { return this.stand }

  /** Where a day appears on the page, and how far the paper has passed it. `cross` runs from -1 to 1 over the width of the paper. */
  spot(day: number, cross: number, dayLength = this.options.dayLength): { x: number; y: number; on: boolean } {
    const a = HEAD - (this.right - day / dayLength) * this.long / this.span
    const [x, y] = project(this.desk, a, cross * 1.45, lift(a))
    return { x, y, on: a <= HEAD + .02 && a >= (this.desk.kind === 'tall' ? .31 - ROLL : -13) }
  }
  get kind() { return this.desk.kind }
  /** The day at the typewriter, and how many days lie on the paper. */
  day(dayLength: number) { return this.right * dayLength }
  view(dayLength: number) { return this.span * dayLength }

  resize() {
    const width = Math.max(1, this.canvas.clientWidth), height = Math.max(1, this.canvas.clientHeight)
    this.page = { width, height }
    const usual = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(this.fine.ratio(width, height, usual)); this.renderer.setSize(width, height, false)
    this.renderer.getDrawingBufferSize(this.size)
    this.desk = deskPose(this.page); this.long = paperLength(this.page, this.desk)
    this.load(this.desk.kind); this.dirty = true
  }

  private load(kind: Kind) {
    const ready = this.loaded[kind]
    if (ready) { this.plateUniforms.uPlate.value = ready; return }
    const texture = new Texture(), image = new Image()
    texture.minFilter = LinearMipmapLinearFilter; texture.magFilter = LinearFilter; texture.generateMipmaps = true
    image.decoding = 'async'; image.crossOrigin = 'anonymous'
    image.onload = () => { texture.image = image; texture.needsUpdate = true; if (this.desk.kind === kind) this.plateUniforms.uPlate.value = texture; this.dirty = true }
    image.src = this.options.plates[kind]; this.loaded[kind] = texture
  }

  private tick(now: number) {
    this.frame = requestAnimationFrame(this.tick)
    const delta = clamp((now - this.last) / 1000, 0, .05); this.last = now
    if (document.hidden || !this.black) return
    if (this.fine.tick(delta)) this.resize()
    if (this.advance(delta) || this.dirty) { this.dirty = false; this.draw() }
  }

  /** Moves everything on. False when nothing on the page would change. */
  private advance(dt: number) {
    const { at } = this.moment, want = this.wanted()
    let busy = false
    this.clock += dt
    const near = (a: number, b: number, rate: number) => { if (Math.abs(a - b) < .004) return b; busy = true; return a + (b - a) * (1 - Math.exp(-dt * rate)) }
    this.show.black = near(this.show.black, want.black, 7); this.show.red = near(this.show.red, want.red, 7); this.show.many = near(this.show.many, want.many, 7)
    if (this.plateUniforms.uPlate.value && this.plateUniforms.uReady.value < 1) { this.plateUniforms.uReady.value = this.reduced ? 1 : Math.min(1, this.plateUniforms.uReady.value + dt * 3); busy = true }

    const goal = at === 'wings' ? 1 : 0
    if (this.stand !== goal) { this.stand = clamp(this.stand + Math.sign(goal - this.stand) * dt / (goal ? 1.9 : 1.1)); busy = true }

    const before = this.right
    if (this.move) {
      busy = true
      const m = this.move; m.t += dt
      if (m.back && m.t < m.back) { this.right = m.right[0] * (1 - ease(m.t / m.back)); this.span = m.span[0] + (m.span[1] - m.span[0]) * ease(m.t / m.back) } else {
        const k = clamp((m.t - (m.back ?? 0)) / (m.long - (m.back ?? 0))), way = m.back ? k + .16 * Math.sin(k * Math.PI) * (1 - k) : settle(k)
        this.right = (m.back ? 0 : m.right[0]) + (m.right[1] - (m.back ? 0 : m.right[0])) * way; this.span = m.back ? m.span[1] : m.span[0] + (m.span[1] - m.span[0]) * way
        if (k >= 1) { this.move = null; if (!this.printed) { this.printed = true; this.options.onPrinted() } }
      }
    } else if (at === 'open' && !this.reduced) {
      busy = true
      this.right += dt * IDLE
      if (this.runs && this.right > this.runs.black.length / 3 * STEP - 1) this.right = 16
    }
    if ((at === 'open' || at === 'copy') && this.right > before) {
      const a = Math.floor(before * this.options.dayLength), b = Math.floor(this.right * this.options.dayLength)
      if (b > a) this.options.onDay(b)
    }
    for (const key of ['red', 'many'] as const) if (this.reveal[key] < 1e3) {
      busy = true
      this.reveal[key] += dt * (key === 'red' ? 46 : 1.9)
      if (this.reveal[key] > this.span + 1) this.reveal[key] = 1e3
    }
    // Folding back into the paper, the part of the line that was never printed goes first.
    if (at !== 'wings' && this.stand > 0) this.end += (this.right - this.end) * (1 - Math.exp(-dt * 9))
    if (at === 'wings') {
      if (!this.reduced) {
        busy = true
        this.end += dt * DRAWING * clamp((this.stand - .35) * 2)
        if (this.runs && this.end > this.runs.black.length / 3 * STEP - 1) this.end = KEEP
        if (this.touched) { this.yaw += this.spin * .5; this.spin *= Math.exp(-dt * 6) } else { this.sway += dt; this.yaw = YAW + Math.sin(this.sway * .24) * .3 }
      }
    }
    return busy
  }

  private draw() {
    const { renderer, shared, page, desk } = this, kind = desk.kind, k = this.stand, pose = this.pose
    const turning = ease(k), wings = wingsPose(page, this.yaw, this.pitch, this.zoom)
    between(desk, wings, turning, pose)
    // From "where the target is on the page and how steep a pixel is" to an ordinary camera matrix.
    const near = .5, far = 400, { width, height } = page
    const l = -pose.cx / pose.focal * near, r = (width - pose.cx) / pose.focal * near, t = pose.cy / pose.focal * near, b = -(height - pose.cy) / pose.focal * near
    const projection = new Matrix4().makePerspective(l, r, t, b, near, far)
    const eye = new Vector3(0, 0, pose.far).applyQuaternion(pose.turn).add(pose.target)
    const world = new Matrix4().compose(eye, pose.turn, new Vector3(1, 1, 1))
    this.matrix.multiplyMatrices(projection, world.invert())

    const ratio = this.size.x / width, plate = PLATES[kind]
    const w = plate.across * desk.scale / width, h = plate.high * desk.scale / height
    ;(this.plateUniforms.uBox.value as Vector4).set(desk.cx / width - w / 2, 1 - desk.cy / height - h / 2, 1 / w, 1 / h)
    this.plate.visible = this.holes.visible = k < .4; this.sheet.visible = k > 0
    this.holes.material.uniforms.uShow.value = this.plateUniforms.uReady.value; (this.holes.material.uniforms.uClip.value as Vector2).x = kind === 'tall' ? UNDER : -1e3
    this.sheet.material.uniforms.uShow.value = ease(clamp(k / .34))

    ;(shared.uCentre.value as Vector3).copy(WINGS[kind])
    shared.uRight.value = this.right; shared.uPer.value = this.long / this.span; shared.uScale.value = REACH[kind] / 20
    shared.uFold.value = ease(clamp((k - .16) / .84)); shared.uRise.value = ease(clamp((k - .04) / .8)); shared.uAge.value = ease(clamp((k - .5) * 2))
    ;(shared.uLamp.value as Vector2).set(-.5, -.34)

    const dense = clamp((this.span - 16) / 18), pen = clamp(desk.scale / 124, .8, 1.5) * ratio
    const wide = (1 - k) * (2.2 - .4 * dense) * pen + k * 1.75 * clamp(width / 1100, .8, 1.4) * ratio
    const from = k > 0 ? Math.max(0, this.end - KEEP) : 0, to = k > 0 ? this.end : this.right + .01
    const strip = Math.max(from, k > 0 ? 0 : this.right - (this.span / this.long) * 14)
    for (const [i, line] of [this.black, this.red].entries()) {
      const u = line.uniforms, red = i === 1, seen = red ? this.show.red : this.show.black
      u.uWidth.value = wide * (red ? 1 + .42 * (1 - k) : 1); u.uAlpha.value = seen * (red ? .94 : 1)
      ;(u.uTime.value as Vector2).set(from, red ? Math.min(to, this.reveal.red) : to); (u.uClip.value as Vector2).x = kind === 'tall' ? UNDER : -1e3
      line.mesh.visible = seen > .005; line.between(strip, to, STEP)
      const shadow = this.shadows[i]
      shadow.visible = k > .1 && seen > .005
      shadow.material.uniforms.uAlpha.value = .05 * ease(clamp((k - .1) * 1.6)) * seen; shadow.material.uniforms.uWidth.value = 8.5 * ratio * clamp(width / 1100, .7, 1.4)
    }
    if (this.many) {
      const u = this.many.uniforms
      u.uWidth.value = 1.55 * pen; u.uAlpha.value = .5 * this.show.many; (u.uTime.value as Vector2).set(-1, this.reveal.many); (u.uClip.value as Vector2).x = kind === 'tall' ? UNDER : -1e3
      this.many.mesh.visible = this.show.many > .005 && k < .3
    }
    this.drops.visible = k > .6 && !!this.runs
    if (this.drops.visible && this.runs) {
      const spots = this.drops.geometry.attributes.position as BufferAttribute, scale = shared.uScale.value as number
      ;[this.runs.black, this.runs.red].forEach((run, i) => {
        const p = clamp(Math.floor(this.end / STEP), 0, run.length / 3 - 1) * 3
        spots.setXYZ(i, WINGS[kind].x + run[p + 1] * scale, run[p] * scale, .1 + run[p + 2] * scale)
      })
      spots.needsUpdate = true
      this.drops.material.uniforms.uSizePx.value = 11 * ratio * clamp(width / 1100, .85, 1.3); this.drops.material.uniforms.uAlpha.value = clamp((k - .6) * 3)
    }
    renderer.render(this.scene, this.camera)
    this.fine.show(renderer)
    this.options.onDraw(this)
  }

  /** The picture as it is now, for the share card. */
  picture() { if (!this.black) return null; this.draw(); return this.canvas.toDataURL('image/jpeg', .92) }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.black?.dispose(); this.red?.dispose(); this.many?.dispose(); for (const s of this.shadows) s.material.dispose()
    for (const m of [this.plate, this.holes, this.sheet, this.drops]) { m.geometry.dispose(); m.material.dispose() }
    for (const t of Object.values(this.loaded)) t?.dispose()
    this.renderer.dispose()
  }
}
