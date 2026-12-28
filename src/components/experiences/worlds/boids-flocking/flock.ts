/** The flock, the falcon and the evening, from the first texture to the last pixel. */
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { FULL, isBuilt, makeFrame, makeProgram, makeTexture, use, type Program } from './gl'
import { AWAY, EYE, ROWS, WIDE, agreement, rowsFor, viewFor, type Rules, type StepId, type View } from './model'
import { BIRD_V, HAWK_V, INK_F, LINK_V, REED_F, REED_V, SCENE_F, SKY_F } from './paint.glsl'
import { ATLAS, BIN_F, BIN_V, FLY_F, LOOK_F, NEWS_F } from './rules.glsl'
import { FALCON, STARLING, STARLING_NEAR, dice, reeds, type Shape } from './shapes'

type V3 = [number, number, number]
type Drawn = { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number }
const PROGRAMS = {
  bin: [BIN_V, BIN_F], look: [FULL, LOOK_F], fly: [FULL, FLY_F], news: [FULL, NEWS_F], sky: [FULL, SKY_F],
  bird: [BIRD_V, INK_F], hawk: [HAWK_V, INK_F], link: [LINK_V, INK_F], reed: [REED_V, REED_F], scene: [FULL, SCENE_F],
} as const
type Name = keyof typeof PROGRAMS

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** The one warm colour: the bird you follow, and the main button. */
const GLOW = [0.93, 0.29, 0.11] as const
/** Where the falcon goes when it shows by itself, in metres from the middle of the flock. */
const PATH: readonly V3[] = [[74, 34, 0], [44, 19, 0], [10, 1, 0], [-22, -6, 0], [-40, 4, 0], [-30, 15, 0], [-6, 5, 0], [20, -5, 0], [44, 6, 0], [82, 30, 0]]
const FILM = 6.4

export class Flock {
  readonly canvas = document.createElement('canvas')
  /** Numbers to play with while tuning. */
  readonly k = { follow: 26, stay: 17, space: 17, room: 1.2, cruise: 10, wander: 20, gust: 13, delay: 0.1, swing: 1, wide: 1, size: 0.76, haze: 0.42, pace: 1 }
  private gl: WebGL2RenderingContext
  private programs = {} as Record<Name, Program>
  private ready = false
  private pos: WebGLTexture[] = []; private vel: WebGLTexture[] = []; private body: WebGLFramebuffer[] = []
  private na: WebGLTexture[] = []; private nb: WebGLTexture[] = []; private seven: WebGLFramebuffer[] = []
  private heard: WebGLTexture[] = []; private told: WebGLFramebuffer[] = []
  private cells: WebGLTexture; private bins: WebGLFramebuffer
  private at = 0; private atSeven = 0; private atNews = 0
  private skyMap: WebGLTexture | null = null
  private layer: { texture: WebGLTexture; frame: WebGLFramebuffer; soft: WebGLRenderbuffer; samples: WebGLFramebuffer; w: number; h: number } | null = null
  private shapes = {} as Record<'far' | 'near' | 'hawk' | 'reed', Drawn>; private bare: WebGLVertexArrayObject
  private tier = 0; private finer = 1
  private width = 1; private height = 1; private pixel = 1
  private view: View; private shown = { x: 0.6, y: 0.44 }; private step: StepId
  private rules: Rules = { follow: true, space: true, stay: true }
  private strength = { follow: 1, space: 1, stay: 1 }
  /** 1 just after they are told to stay together again, 0 once they have had time to. */
  private gather = 0
  private time = 40; private frameAt = 0; private raf = 0; private seed = 1
  private watch: ResizeObserver
  /** The last look at some of the birds, a few frames old. */
  private sample = { pos: new Float32Array(WIDE * 4), vel: new Float32Array(WIDE * 4), one: new Float32Array(8), at: 0, fresh: false, middle: [0, 0, 0] as V3 }
  private asked: { sync: WebGLSync; at: number; row: number; focus: number } | null = null
  private mail: WebGLBuffer; private row = 0; private turnToRead = 0
  private hawk = { mode: 'none' as 'none' | 'hand' | 'film' | 'away', p: [90, 40, 0] as V3, v: [0, 0, 0] as V3, dir: [-1, 0, 0] as V3, goal: [0, 0, 0] as V3, bank: 0, beat: 0, film: 0, still: 0, reach: 0 }
  private close = { on: false, k: 0, focus: -1, at: [0, 0, 0] as V3, v: [0, 0, 0] as V3, links: 0 }
  private quiet = { box: [0, 0, 0, 0], goal: [0, 0, 0, 0], head: 60, wait: 0 }
  private news = { at: -1, reset: false, from: 0, way: [0, 0, 1] as V3, out: 0 }
  private slow = { sum: 0, n: 0, skip: 50 }

  constructor(private host: HTMLElement, step: StepId, private onLost: () => void) {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('The flock needs WebGL 2 with float textures')
    this.gl = gl; this.step = step
    for (const name of Object.keys(PROGRAMS) as Name[]) this.programs[name] = makeProgram(gl, name, PROGRAMS[name][0], PROGRAMS[name][1])
    for (let i = 0; i < 2; i++) {
      this.pos.push(makeTexture(gl, WIDE, ROWS[0], gl.RGBA32F)); this.vel.push(makeTexture(gl, WIDE, ROWS[0], gl.RGBA32F))
      this.na.push(makeTexture(gl, WIDE, ROWS[0], gl.RGBA16UI)); this.nb.push(makeTexture(gl, WIDE, ROWS[0], gl.RGBA16UI))
      this.heard.push(makeTexture(gl, WIDE, ROWS[0], gl.R32F))
      this.body.push(makeFrame(gl, [this.pos[i], this.vel[i]])); this.seven.push(makeFrame(gl, [this.na[i], this.nb[i]])); this.told.push(makeFrame(gl, [this.heard[i]]))
    }
    this.cells = makeTexture(gl, ATLAS[0], ATLAS[1], gl.R16UI); this.bins = makeFrame(gl, [this.cells])
    this.bare = gl.createVertexArray()!
    this.shapes = { far: this.shape(STARLING, 3, 2), near: this.shape(STARLING_NEAR, 3, 2), hawk: this.shape(FALCON, 3, 2), reed: this.shape({ points: new Float32Array(6), count: 0 }, 4, 2) }
    this.mail = gl.createBuffer()!; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.mail); gl.bufferData(gl.PIXEL_PACK_BUFFER, (WIDE * 2 + 2) * 16, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    this.canvas.setAttribute('aria-hidden', 'true'); this.canvas.className = 'bf-canvas'
    // The browser checks look at the birds through this.
    Object.assign(this.canvas, { flock: this })
    const box = host.getBoundingClientRect(); this.width = box.width || 1; this.height = box.height || 1
    this.tier = rowsFor(this.width, this.height, matchMedia('(pointer: coarse)').matches)
    this.view = viewFor(this.width, this.height, this.count, step); this.shown = { x: this.view.x, y: this.view.y }
    this.scatter()
    host.appendChild(this.canvas)
    this.canvas.addEventListener('webglcontextlost', this.lost)
    document.addEventListener('visibilitychange', this.idle)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.fit()
    this.raf = requestAnimationFrame(this.frame)
  }

  get count() { return WIDE * ROWS[this.tier] }
  /** How far the birds agree on a direction, from a row of them. */
  get order() { return agreement(this.sample.vel) }

  /** Sets the scene for a step. */
  set(step: StepId, rules: Rules) {
    if (step !== this.step && this.step === 'seven') { this.close.on = false; this.news.at = -1 }
    if (rules.stay && !this.rules.stay) this.gather = 1
    this.step = step; this.rules = rules; this.quiet.wait = 0
  }

  /** Flies up to one bird in the middle of the flock. */
  join() {
    this.news.at = -1; this.news.out = 0; this.leave()
    if (!this.close.on || this.close.focus < 0) this.close.focus = -1
    this.close.on = true; this.close.links = 0
  }

  /** The bird you follow turns, and the turn runs through the flock while the camera draws back. */
  turn() {
    const { v } = this.close, l = Math.hypot(v[0], v[2]) || 1, a = v[2] > 0 ? 1.9 : -1.9
    const x = v[0] / l, z = v[2] / l
    this.news = { at: 0, reset: true, from: Math.max(0, this.close.focus), way: [x * Math.cos(a) - z * Math.sin(a), 0.12, x * Math.sin(a) + z * Math.cos(a)], out: 0.3 }
    this.close.links = 7
  }

  /** The falcon goes where the finger is, in pixels of the page. */
  point(clientX: number, clientY: number) {
    const box = this.canvas.getBoundingClientRect(), { hawk, view } = this
    const goal: V3 = [(clientX - box.left - this.shown.x * this.width) / view.metre, -(clientY - box.top - this.shown.y * this.height) / view.metre, 0]
    if (hawk.mode === 'none' || hawk.mode === 'away' && Math.abs(hawk.p[0]) > 60) { hawk.p = [goal[0] + (goal[0] > 0 ? 26 : -26), goal[1] + 20, 0]; hawk.v = [0, 0, 0] }
    hawk.mode = 'hand'; hawk.goal = goal; hawk.still = 0
  }

  /** The falcon flies through the flock by itself, twice. */
  fly() { const { hawk } = this; if (hawk.mode === 'none') hawk.p = [...PATH[0]]; hawk.mode = 'film'; hawk.film = 0 }

  /** The falcon loses interest. */
  leave() { if (this.hawk.mode !== 'none') { this.hawk.mode = 'away'; this.hawk.goal = [this.hawk.p[0] + (this.hawk.dir[0] >= 0 ? 130 : -130), this.hawk.p[1] + 52, 0] } }

  snapshot() { if (!this.ready) return null; this.draw(); return this.canvas.toDataURL('image/jpeg', 0.92) }

  dispose() {
    cancelAnimationFrame(this.raf); this.watch.disconnect()
    document.removeEventListener('visibilitychange', this.idle); this.canvas.removeEventListener('webglcontextlost', this.lost)
    this.canvas.remove(); this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private lost = (event: Event) => { event.preventDefault(); cancelAnimationFrame(this.raf); this.onLost() }
  private idle = () => { cancelAnimationFrame(this.raf); this.frameAt = 0; if (!document.hidden) this.raf = requestAnimationFrame(this.frame) }

  private shape(from: Shape, first: number, second: number): Drawn {
    const { gl } = this, vao = gl.createVertexArray()!, buffer = gl.createBuffer()!, stride = (first + second) * 4
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, from.points, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, first, gl.FLOAT, false, stride, 0)
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, second, gl.FLOAT, false, stride, first * 4)
    gl.bindVertexArray(null)
    return { vao, buffer, count: from.count }
  }

  /** A loose cloud, flying more or less one way. The first seconds of flight happen before anyone looks. */
  private scatter() {
    const { gl } = this, next = dice(7), many = WIDE * ROWS[0], pos = new Float32Array(many * 4), vel = new Float32Array(many * 4), names = new Uint16Array(many * 4).fill(65535)
    const far = this.view.reach
    for (let i = 0; i < many; i++) {
      let x = 1, y = 1, z = 1
      while (x * x + y * y + z * z > 1) { x = next() * 2 - 1; y = next() * 2 - 1; z = next() * 2 - 1 }
      pos.set([x * far[0] * 0.95, y * far[1] * 0.8, z * far[2] * 0.8, next()], i * 4)
      vel.set([9 + next() * 2, (next() - 0.5) * 2, z * 3 + next() - 0.5, 0], i * 4)
    }
    for (let i = 0; i < 2; i++) {
      const put = (texture: WebGLTexture, data: ArrayBufferView, format: number, type: number) => { gl.bindTexture(gl.TEXTURE_2D, texture); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, ROWS[0], format, type, data) }
      put(this.pos[i], pos, gl.RGBA, gl.FLOAT); put(this.vel[i], vel, gl.RGBA, gl.FLOAT); put(this.na[i], names, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT); put(this.nb[i], names, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT)
      put(this.heard[i], new Float32Array(many).fill(1e3), gl.RED, gl.FLOAT)
    }
  }

  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    const { gl } = this; this.width = box.width; this.height = box.height
    this.stand()
    const most = Math.sqrt(5.4e6 / (box.width * box.height)); this.pixel = Math.max(Math.min(1, devicePixelRatio), Math.min(devicePixelRatio || 1, 2, most) * this.finer)
    const w = Math.max(2, Math.round(box.width * this.pixel)), h = Math.max(2, Math.round(box.height * this.pixel))
    if (this.layer?.w === w && this.layer.h === h) return
    this.canvas.width = w; this.canvas.height = h
    if (this.layer) { gl.deleteTexture(this.layer.texture); gl.deleteFramebuffer(this.layer.frame); gl.deleteRenderbuffer(this.layer.soft); gl.deleteFramebuffer(this.layer.samples) }
    const texture = makeTexture(gl, w, h, gl.RGBA8, gl.LINEAR), frame = makeFrame(gl, [texture]), soft = gl.createRenderbuffer()!, samples = gl.createFramebuffer()!
    gl.bindRenderbuffer(gl.RENDERBUFFER, soft); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number), gl.RGBA8, w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, samples); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, soft)
    this.layer = { texture, frame, soft, samples, w, h }
    const upright = w / h < 0.9, lying = box.height <= 510, made = reeds(w / h, upright ? 0.25 : lying ? 0.3 : 0.36, upright ? 0.12 : lying ? 0.1 : 0.075)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shapes.reed.buffer); gl.bufferData(gl.ARRAY_BUFFER, made.points, gl.STATIC_DRAW); this.shapes.reed.count = made.count
    if (this.ready) this.draw()
  }

  /** Everything that is only needed once the shaders are there. */
  private begin() {
    const { gl } = this, big = this.width > 720 ? 2048 : 1024
    this.skyMap = makeTexture(gl, big, 1024, gl.RGBA16F, gl.LINEAR, 7)
    const frame = makeFrame(gl, [this.skyMap]); gl.viewport(0, 0, big, 1024); gl.disable(gl.BLEND); gl.bindVertexArray(this.bare)
    use(gl, this.programs.sky, { uRes: [big, 1024] }); gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.deleteFramebuffer(frame); gl.bindTexture(gl.TEXTURE_2D, this.skyMap); gl.generateMipmap(gl.TEXTURE_2D)
    // Find the words first, then fly until they are out in the open sky beside them.
    this.clear(10); this.shown = { x: this.view.x, y: this.view.y }
    for (let i = 0; i < 510; i++) this.live(1 / 30)
    this.ready = true
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    if (!this.ready) { if (!Object.values(this.programs).every(item => isBuilt(this.gl, item))) return; this.begin() }
    const passed = this.frameAt ? (now - this.frameAt) / 1000 : 1 / 60; this.frameAt = now
    this.pace(passed)
    const still = worldPrefersReducedMotion(), dt = Math.min(passed, 1 / 20) * this.k.pace * (still ? 0.45 : 1)
    this.guide(dt); this.look(Math.min(passed, 1 / 20), still)
    this.clear(dt)
    const parts = Math.max(1, Math.round(dt * 60)); for (let i = 0; i < parts; i++) this.live(dt / parts)
    this.read(); this.draw()
  }

  /** A device that cannot keep up gets fewer pixels first, then fewer birds. */
  private pace(seconds: number) {
    const { slow } = this
    if (seconds > 0.25) { slow.sum = slow.n = 0; slow.skip = 20; return }
    if (slow.skip-- > 0) return
    slow.sum += seconds; if (++slow.n < 50) return
    const mean = slow.sum / slow.n; slow.sum = slow.n = 0
    if (mean < 1 / 47) return
    if (this.finer > 0.6 && this.pixel > 1) this.finer *= 0.75; else if (this.tier < ROWS.length - 1) this.tier++; else return
    slow.skip = 40; this.fit()
  }

  /** One step of the flock: into the cells, look for the seven, fly. */
  private live(dt: number) {
    const { gl, programs, k } = this, rows = ROWS[this.tier], uCount = this.count, base = { uWide: WIDE, uCount }
    this.time += dt; this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    gl.disable(gl.BLEND); gl.bindVertexArray(this.bare)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bins); gl.viewport(0, 0, ATLAS[0], ATLAS[1]); gl.clearBufferuiv(gl.COLOR, 0, [0, 0, 0, 0])
    use(gl, programs.bin, { ...base, uPos: this.pos[this.at], uFirst: this.seed % uCount }); gl.drawArrays(gl.POINTS, 0, uCount)

    gl.viewport(0, 0, WIDE, rows)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.seven[1 - this.atSeven])
    use(gl, programs.look, { ...base, uPos: this.pos[this.at], uNa: this.na[this.atSeven], uNb: this.nb[this.atSeven], uCells: this.cells, uSeed: this.seed }); gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.atSeven = 1 - this.atSeven

    if (this.news.at >= 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.told[1 - this.atNews])
      use(gl, programs.news, { ...base, uNa: this.na[this.atSeven], uNb: this.nb[this.atSeven], uNews: this.heard[this.atNews], uNewsAt: this.news.at, uDelay: k.delay, uFrom: this.news.from, uReset: this.news.reset ? 1 : 0 }); gl.drawArrays(gl.TRIANGLES, 0, 3)
      this.atNews = 1 - this.atNews; this.news.reset = false; this.news.at += dt
    }

    for (const rule of ['follow', 'space', 'stay'] as const) this.strength[rule] = this.rules[rule] ? Math.min(1, this.strength[rule] + dt * 1.6) : Math.max(0, this.strength[rule] - dt * 5)
    const t = this.time, size = Math.cbrt(uCount / 16384), far = this.view.reach.map(r => r * k.wide), s = k.swing, loose = 1 - this.strength.stay, home = smooth(0, 0.6, this.gather)
    this.gather = Math.max(0, this.gather - dt / 4.2)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.body[1 - this.at])
    use(gl, programs.fly, {
      ...base, uPos: this.pos[this.at], uVel: this.vel[this.at], uNa: this.na[this.atSeven], uNb: this.nb[this.atSeven], uNews: this.heard[this.atNews],
      uDt: dt, uTime: t, uFollow: this.strength.follow, uSpace: this.strength.space, uStay: this.strength.stay, uCruise: k.cruise * Math.min(1, 0.35 + 0.65 * size) * (1 + home * 0.5), uNewsAt: this.news.at, uWander: k.wander, uGain: [k.follow, k.stay * (1 + home), k.space, k.room], uGust: k.gust * (1 - loose) * (1 - home * 0.6),
      uHome: [Math.sin(t * 0.21) * far[0] * 0.34 * s, Math.sin(t * 0.34 + 1) * far[1] * 0.3 * s, Math.cos(t * 0.27) * far[2] * 0.2 * s],
      uReach: far.map(r => r * (1 + loose * 0.5) * (1 - home * 0.4)), uOwn: mix(0.2, 1.05, loose), uHawk: [...this.hawk.p, this.hawk.reach], uHawkV: this.hawk.v, uWay: this.news.way,
      ...this.lens(), uPage: [this.width, this.height], uWords: [this.quiet.box[2] + 26, this.quiet.box[3] + 22], uShy: this.close.on ? 0 : 1 - this.close.k,
    })
    gl.drawArrays(gl.TRIANGLES, 0, 3); this.at = 1 - this.at
  }

  /** Moves the falcon. */
  private guide(dt: number) {
    const { hawk, sample } = this
    if (hawk.mode === 'none') { hawk.reach = 0; return }
    let goal = hawk.goal, pull = 95, brake = 17.5
    if (hawk.mode === 'film') {
      hawk.film += dt / FILM
      if (hawk.film >= 1) { this.leave(); goal = hawk.goal } else {
        const at = hawk.film * (PATH.length - 1), i = Math.floor(at), f = at - i, p = (n: number) => PATH[clamp(n, 0, PATH.length - 1)], size = this.view.reach[0] / 30
        goal = [0, 1, 2].map(a => { const [q, r, s, u] = [p(i - 1)[a], p(i)[a], p(i + 1)[a], p(i + 2)[a]]; return (0.5 * (2 * r + (s - q) * f + (2 * q - 5 * r + 4 * s - u) * f * f + (3 * r - q - 3 * s + u) * f * f * f)) * size + sample.middle[a] * (a === 2 ? 1 : 0.8) }) as V3
      }
    } else if (hawk.mode === 'hand') {
      // Waiting in one place, it wheels around the finger.
      hawk.still += dt; const r = 2.6 * smooth(0.15, 0.8, hawk.still); goal = [goal[0] + Math.cos(this.time * 2.6) * r, goal[1] + Math.sin(this.time * 5.2) * r * 0.3, sample.middle[2] + Math.sin(this.time * 2.6) * r]
    }
    if (hawk.mode === 'away') { pull = 1.6; brake = 1.1; if (Math.abs(hawk.p[0]) > 105 * Math.max(1, this.width / this.view.metre / 130)) { hawk.mode = 'none'; return } }
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n
    let ax = 0
    for (let j = 0; j < n; j++) for (let a = 0; a < 3; a++) { const f = (goal[a] - hawk.p[a]) * pull - hawk.v[a] * brake; hawk.v[a] += f * h; hawk.p[a] += hawk.v[a] * h; if (a === 0) ax = f }
    const speed = Math.hypot(...hawk.v), side = Math.abs(hawk.v[0]) > 2.5 ? Math.sign(hawk.v[0]) : Math.sign(hawk.dir[0]) || 1, ease = 1 - Math.exp(-dt * 9)
    const flat = Math.max(0.5, Math.abs(hawk.v[0]) / (speed || 1)), want: V3 = [side * flat, clamp(hawk.v[1] / (speed || 1), -0.72, 0.72), clamp(hawk.v[2] / (speed || 1), -0.5, 0.5)]
    for (let a = 0; a < 3; a++) hawk.dir[a] += (want[a] - hawk.dir[a]) * ease
    if (Math.abs(hawk.dir[0]) < 0.12) hawk.dir[0] = 0.12 * side
    // Belly to the shore, so that its shape can be read.
    hawk.bank += (clamp(-0.85 * hawk.dir[0] + ax * 0.0006, -1.1, 1.1) - hawk.bank) * ease
    hawk.beat += dt * mix(4.4, 1.6, smooth(18, 45, speed)); hawk.reach += (15 * Math.min(1, this.view.reach[0] / 27) - hawk.reach) * (1 - Math.exp(-dt * 6))
  }

  /** Moves the camera, and keeps up with the bird it follows. */
  private look(dt: number, still: boolean) {
    const { close, sample, view, news } = this, ease = still ? 1 : 1 - Math.exp(-dt * 3.4)
    this.shown.x += (view.x - this.shown.x) * ease; this.shown.y += (view.y - this.shown.y) * ease
    if (news.out > 0 && news.at >= 0 && (news.out -= dt) <= 0) close.on = false
    if (close.on && close.focus < 0 && sample.fresh && this.gather < 0.38) {
      // Somebody near the middle, on this side of the flock, with company around.
      let best = 1e9
      for (let i = 0; i < WIDE; i++) {
        const [x, y, z] = sample.pos.subarray(i * 4), near = Array.from({ length: WIDE }, (_, j) => Math.hypot(sample.pos[j * 4] - x, sample.pos[j * 4 + 1] - y, sample.pos[j * 4 + 2] - z)).sort((a, b) => a - b)
        const d = Math.hypot(x - sample.middle[0], (y - sample.middle[1]) * 1.6, z - sample.middle[2] - 4) * 0.6 + near[6] * 1.5
        if (d < best) { best = d; close.focus = this.row * WIDE + i; close.at = [x, y, z]; close.v = [...sample.vel.subarray(i * 4, i * 4 + 3)] as V3 }
      }
    }
    const ready = close.on && close.focus >= 0
    close.k = still ? Number(ready) : clamp(close.k + dt * (ready ? 1 / 2.1 : -1 / 2.4))
    if (close.k > 0) for (let a = 0; a < 3; a++) {
      const lead = sample.one[4 + a] * (this.time - sample.at), to = sample.one[a] + lead
      if (sample.one[7] !== 9e9 && sample.fresh && close.focus >= 0) { close.v[a] += (sample.one[4 + a] - close.v[a]) * (1 - Math.exp(-dt * 8)); close.at[a] += close.v[a] * dt * this.k.pace + (to - close.at[a]) * (1 - Math.exp(-dt * 7)) }
    }
    close.links = clamp(close.links + dt * (close.k > 0.86 ? 3.6 : 0), 0, 7)
    if (!close.on && close.k === 0 && news.at < 0) close.focus = -1
    if (news.at > 9) news.at = -1
  }

  /** Finds out where the words are. The flock flies around them, and thins out behind them. */
  private clear(dt: number) {
    const { quiet } = this
    if (quiet.wait-- <= 0) {
      const box = this.canvas.getBoundingClientRect(), words = this.host.parentElement?.querySelector('.wk-title')?.getBoundingClientRect()
      quiet.wait = 10; quiet.head = this.height <= 510 ? 42 : 56
      quiet.goal = words?.width ? [words.left - box.left, words.top - box.top, words.right - box.left, words.bottom - box.top] : [-400, -400, -300, -300]
      this.stand()
    }
    for (let i = 0; i < 4; i++) quiet.box[i] += (quiet.goal[i] - quiet.box[i]) * (1 - Math.exp(-dt * 5))
  }

  /** Where the flock belongs in the picture, now that the words are where they are. */
  private stand() { this.view = viewFor(this.width, this.height, this.count, this.step, Math.max(0, this.quiet.goal[3]), this.close.on) }

  /** The camera on the shore. It never turns, so the horizon stays where it is. */
  private lens() {
    const { view, shown } = this, uF = [2 * view.metre * AWAY / this.width, 2 * view.metre * AWAY / this.height], uShift = [shown.x * 2 - 1, 1 - 2 * view.horizon]
    return { uF, uShift, uEye: [0, -(1 - 2 * shown.y - uShift[1]) / uF[1] * AWAY, AWAY] }
  }

  /** Asks the graphics card where some of the birds are, without waiting for the answer. */
  private read() {
    const { gl, sample } = this
    if (this.asked) {
      const state = gl.clientWaitSync(this.asked.sync, 0, 0); if (state === gl.TIMEOUT_EXPIRED) return
      const got = new Float32Array((WIDE * 2 + 2) * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.mail); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, got); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      gl.deleteSync(this.asked.sync); const { at, focus } = this.asked; this.asked = null
      sample.pos.set(got.subarray(0, WIDE * 4)); sample.vel.set(got.subarray(WIDE * 4, WIDE * 8)); sample.at = at
      if (focus >= 0 && focus === this.close.focus) sample.one.set(got.subarray(WIDE * 8)); else if (this.close.focus >= 0) { const i = this.close.focus % WIDE; if (Math.floor(this.close.focus / WIDE) === this.row) { sample.one.set(sample.pos.subarray(i * 4, i * 4 + 4)); sample.one.set(sample.vel.subarray(i * 4, i * 4 + 4), 4) } }
      const middle: V3 = [0, 0, 0]; for (let i = 0; i < WIDE; i++) for (let a = 0; a < 3; a++) middle[a] += sample.pos[i * 4 + a] / WIDE
      for (let a = 0; a < 3; a++) sample.middle[a] = sample.fresh ? mix(sample.middle[a], middle[a], 0.3) : middle[a]
      sample.fresh = true
    }
    if (this.close.k === 0 && !this.close.on && this.turnToRead++ % 5) return
    const { focus } = this.close
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.body[this.at]); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.mail)
    for (let i = 0; i < 2; i++) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.readPixels(0, this.row, WIDE, 1, gl.RGBA, gl.FLOAT, i * WIDE * 16); if (focus >= 0) gl.readPixels(focus % WIDE, Math.floor(focus / WIDE), 1, 1, gl.RGBA, gl.FLOAT, (WIDE * 2 + i) * 16) }
    gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    this.asked = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, at: this.time, row: this.row, focus }; gl.flush()
  }

  private draw() {
    const { gl, programs, layer, view, close, hawk } = this; if (!layer || !this.skyMap) return
    const { uF, uShift } = this.lens()
    const rise = (1 - 2 * this.shown.y - uShift[1]) / uF[1], lake = -rise * AWAY - EYE, near = close.k * close.k * (3 - 2 * close.k)
    const away = AWAY * (Math.min(view.near, AWAY) / AWAY) ** near, to = smooth(0, 0.62, near)
    const at = close.at.map(v => v * to), uEye = [at[0], at[1] - rise * away, at[2] + away], camera = { uEye, uF, uShift }

    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.samples); gl.viewport(0, 0, layer.w, layer.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const flock = { uPos: this.pos[this.at], uVel: this.vel[this.at], uNa: this.na[this.atSeven], uNb: this.nb[this.atSeven], uWide: WIDE, uFocus: close.focus, uLinks: close.links, uNear: near }
    const shape = near > 0.45 ? this.shapes.near : this.shapes.far
    use(gl, programs.bird, { ...camera, ...flock, uNews: this.heard[this.atNews], uNewsAt: this.news.at, uTime: this.time, uSize: this.k.size * mix(1, 0.64, near), uFocusZ: away, uHaze: this.k.haze, uFar: AWAY, uQuiet: this.quiet.box, uPage: [this.width, this.height], uHead: this.quiet.head })
    gl.bindVertexArray(shape.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.count, this.count)
    if (near > 0.7 && close.focus >= 0) { use(gl, programs.link, { ...camera, ...flock, uRes: [layer.w, layer.h], uPixel: this.pixel }); gl.bindVertexArray(this.bare); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 7) }
    if (hawk.mode !== 'none' && near < 0.5) {
      const l = Math.hypot(...hawk.dir) || 1, speed = Math.hypot(...hawk.v), stoop = smooth(24, 52, speed)
      use(gl, programs.hawk, { ...camera, uAt: hawk.p, uDir: hawk.dir.map(v => v / l), uBank: hawk.bank, uBeat: Math.sin(hawk.beat * 6.283) * mix(0.75, 0.16, stoop), uFold: Math.sin(hawk.beat * 6.283 - 1) * 0.35 - stoop * 0.25, uSize: Math.max(4.3, 40 / view.metre), uShow: 1 })
      gl.bindVertexArray(this.shapes.hawk.vao); gl.drawArrays(gl.TRIANGLES, 0, this.shapes.hawk.count)
    }
    const drop = smooth(0, 0.35, near) * 0.45
    if (drop < 0.44) { use(gl, programs.reed, { uTime: this.time, uDrop: drop, uAspect: layer.w / layer.h }); gl.bindVertexArray(this.shapes.reed.vao); gl.drawArrays(gl.TRIANGLES, 0, this.shapes.reed.count) }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, layer.samples); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, layer.frame); gl.blitFramebuffer(0, 0, layer.w, layer.h, 0, 0, layer.w, layer.h, gl.COLOR_BUFFER_BIT, gl.NEAREST)

    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, layer.w, layer.h); gl.bindVertexArray(this.bare)
    use(gl, programs.scene, { uLayer: layer.texture, uSky: this.skyMap, uRes: [layer.w, layer.h], uF, uShift, uTime: this.time, uHeight: uEye[1] - lake, uNear: near, uPixel: this.pixel, uCalm: 1, uGlow: GLOW, uSlide: [uEye[0], uEye[2] - AWAY] })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
