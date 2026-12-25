/** Runs the picture: the hole in the visitor's hand, the star, the eye, and how much the machine can take. */
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { BENDS, bendTable, ROWS, seenTable, TURNS } from './bend'
import { Flight, MILLION, NEAR, type Eye, type Phase, type View } from './flight'
import { fillTexture, FULL, isBuilt, makeNoise, makeProgram, makeTexture, openGl, useProgram, type Program } from './gl'
import { NOISE } from './looks'
import { SPACE } from './space'
import { Stage } from './stage'
import { Swarm, type Values } from './swarm'
import { ANGLES, len, outline, Tracers, type Env, type V3 } from './tide'

export const MOMENTS = ['none', 'edge', 'flood'] as const
export type Moment = (typeof MOMENTS)[number]
/** near: closest distance of the thrown Sun, in its own radii. suns: weight of the hole on the page of holes. */
export type Live = { view: View; moment: Moment; near: number; suns: number; calm: boolean }
export type News = {
  mass: number; far: number; held: boolean; moved: boolean
  /** Where the hole is on the page, in pixels. */
  at: [number, number]
  phase: Phase; days: number; share: number; closest: number; curve: number
}
/** Lines and places for the drawing on top of the picture, in pixels. */
export type Marks = { ring: string; way: string; star: [number, number]; hole: [number, number]; /** A place on the tearing line for its name. */ edge: [number, number]; ends: [number, number][]; /** Where the star is that got away with a part of itself, too small to be seen from so far. */ rest?: [number, number] }

/** The first picture. Lengths in star radii, masses in star masses. The hole is drawn far too large; see SOURCE.md. */
export const HAND = { pull: 3, rs: 0.1, core: 6, turning: 0.75, slant: 1.31, reach: 1.2 }
const RATE = 1.25

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const along = (way: [number, number, number][], t: number): V3 => { let k = 0; while (k < way.length - 2 && t > way[k + 1][0]) k++; const a = way[k], b = way[k + 1], x = ease(a[0], b[0], t); return [mix(a[1], b[1], x), mix(a[2], b[2], x), 0] }
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]

/** Where the eye is: turned round the star, looking at it, with the star moved aside on the picture. */
/** Ways of the hole for the two frozen moments and for the button: seconds, then the place in star radii. */
type Pull = { way: [number, number, number][]; stop: number; eye: Partial<Eye> }
const PULLS: Record<Exclude<Moment, 'none'>, Pull> = {
  edge: { way: [[0, -1.77, 1.25], [0.7, -1.5, 1.05], [9, -1.5, 1.05]], stop: 1.1, eye: { far: 6.4, shift: [0.36, -0.2], at: [0, 0, 0] } },
  flood: { way: [[0, -1.77, 1.25], [0.7, -1.02, 0.86], [9, -0.98, 0.80]], stop: 2.9, eye: { far: 4.9, shift: [0.06, 0], at: [-0.5, 0.36, 0] } },
}

export class Theatre {
  private canvas: HTMLCanvasElement
  private gl: WebGL2RenderingContext
  private stage: Stage
  private swarm: Swarm
  private tracers = new Tracers()
  private space: Program
  private bend: WebGLTexture
  private seen: WebGLTexture
  private noise: WebGLTexture
  private outline: WebGLTexture
  private shape = Float32Array.from({ length: ANGLES }, () => 1)
  private speed = new Float32Array(ANGLES)
  private goal = new Float32Array(ANGLES)
  private ownEye: Eye = { yaw: 0, pitch: 0, far: 7.45, fov: 27, shift: [0.52, -0.2], at: [0, 0, 0] }
  private ownEnv: Env = { hole: [-3, 1, 0], pull: HAND.pull, rs: HAND.rs, mass: 1, body: 1, axis: [0, 0, 1], spin: 0, core: HAND.core }
  /** The star that flies by itself, on the other two pages. */
  readonly flight = new Flight()
  get flying() { return this.live.view !== 'tear' }
  get eye() { return this.flying ? this.flight.eye : this.ownEye }
  get env() { return this.flying ? this.flight.env : this.ownEnv }
  holeV: V3 = [0, 0, 0]
  /** Where the hand wants the hole. */
  want: V3 = [-3, 1, 0]
  /** Units of star time for each second. */
  rate = RATE
  clock = 0
  private pace = 1
  private sinceWhole = 0
  private seconds = 0
  /** Until somebody takes hold, the star does not run out of gas. */
  private feeding = true
  private lean: V3 = [1, 0, 0]
  private spill = 0
  /** 1 while the hole is near the middle of the star, and wearing off after that. */
  private round = 0
  private star = 1
  private held = false
  /** False while a film moves the eye itself. */
  guided = true
  /** Until the visitor brings the picture nearer or farther by hand. */
  private auto = true
  private moved = false
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private level = 0; private fine = new Fine(0.7)
  private wide = 1
  private tall = 1
  private closed = false
  private ready = false
  private watch: ResizeObserver
  private stopHands: () => void
  readonly small: boolean
  onReady: () => void = () => {}
  onNews: (news: News) => void = () => {}
  onMarks: (marks: Marks) => void = () => {}
  /** The visitor has let go of a star that was aimed. */
  onAim: (near: number, thrown: boolean) => void = () => {}

  constructor(private host: HTMLElement, readonly live: Live) {
    this.small = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    // Its own canvas each time: a page that is shown twice in a row must not find a used one.
    const canvas = this.canvas = document.createElement('canvas'), gl = openGl(canvas); if (!gl) throw new Error('no float targets'); canvas.setAttribute('aria-hidden', 'true'); host.appendChild(canvas); this.gl = gl; gl.bindVertexArray(gl.createVertexArray())
    this.stage = new Stage(gl); this.swarm = this.small ? new Swarm(gl, 512, 320) : new Swarm(gl, 1024, 640); this.space = makeProgram(gl, 'space', FULL, SPACE)
    this.bend = makeTexture(gl, BENDS, 1, gl.R16F, gl.LINEAR, bendTable()); this.seen = makeTexture(gl, TURNS, ROWS, gl.R16F, gl.LINEAR, seenTable()); this.noise = makeNoise(gl, NOISE); this.outline = makeTexture(gl, ANGLES, 1, gl.R32F, gl.NEAREST, this.shape)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.enter()
    this.last = performance.now(); const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.frame(now) }; this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; const budget = (this.small ? 0.9e6 : 2.6e6) * [1, 0.72, 0.5, 0.34][this.level], ratio = this.fine.ratio(box.width, box.height, Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height))))
    this.canvas.width = Math.round(box.width * ratio); this.canvas.height = Math.round(box.height * ratio); this.stage.resize(this.canvas.width, this.canvas.height); this.swarm.rows = Math.round(this.swarm.down * [1, 0.8, 0.6, 0.45][this.level])
  }

  /** Goes to the page that `live` names. */
  enter() { const f = this.flight; this.show = null; this.shape.fill(1); this.speed.fill(0); this.spill = this.round = 0; f.near = this.live.near; f.suns = this.live.view === 'heavy' ? this.live.suns : MILLION; f.narrow = this.narrow; if (this.flying) { f.enter(this.live.view, this.swarm); this.lean = unit(f.env.hole) } else { this.guided = this.auto = true; this.rate = RATE; this.again(); if (this.ready) this.warm(90) } if (this.ready) this.stage.fade = Math.min(this.stage.fade, 0.25) }
  /** The aim, or the weight of the hole, has been changed on the page. */
  aim(held = false) { const f = this.flight; f.near = this.live.near; f.suns = this.live.view === 'heavy' ? this.live.suns : MILLION; f.held = held; if (f.phase !== 'aim') { f.turn = [0, 0]; f.reset(this.swarm); this.shape.fill(1); if (f.view === 'throw') { f.settle(); this.stage.fade = 0.2 } } else f.aim(); f.seconds = 0 }
  throw() { const f = this.flight; if (f.phase !== 'aim') this.aim(); f.held = false; f.star = Math.max(f.star, 0.6); f.go() }
  /** A whole new star, and the hole back at its place. */
  again() {
    if (this.flying) { this.aim(); return }
    this.swarm.reset(); this.tracers.reset(); Object.assign(this.env, { mass: 1, body: 1 }); this.star = this.ready ? 0 : 1; this.feeding = true; this.held = this.moved = false; this.sinceWhole = 0; this.pace = 1; this.spill = this.round = 0; this.shape.fill(1); this.speed.fill(0); this.holeV = [0, 0, 0]
    this.want = this.place(this.narrow ? [-0.29, -0.09] : [-0.04, 0.53]); this.env.hole = [...this.want]; this.settle(1e9)
  }
  /** The place in the plane of the star, facing the eye, under a point of the picture (−1 to 1). */
  private place(at: [number, number]): V3 {
    const { eye, F, R, U, tan } = this.view(), d = unit(plus(plus(F, R, (at[0] - this.eye.shift[0]) * tan[0]), U, (at[1] - this.eye.shift[1]) * tan[1])); return plus(eye, d, -dot(eye, F) / dot(d, F))
  }
  private spot(p: V3): [number, number] { const { eye, F, R, U, tan } = this.view(), d = plus(p, eye, -1), z = Math.max(0.01, dot(d, F)); return [((dot(d, R) / (z * tan[0]) + this.eye.shift[0]) * 0.5 + 0.5) * this.wide, (0.5 - (dot(d, U) / (z * tan[1]) + this.eye.shift[1]) * 0.5) * this.tall] }
  private view() {
    const { yaw, pitch, far, fov } = this.eye, at = this.flying ? plus(this.eye.at, this.env.hole) : this.eye.at, back: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], eye = plus(at, back, far), F: V3 = [-back[0], -back[1], -back[2]], R = unit(cross(F, [0, 1, 0])), U = cross(R, F), half = Math.tan((fov * Math.PI) / 360) * clamp(1.35 / (this.wide / this.tall), 1, 2.2)
    return { eye, F, R, U, tan: [(half * this.wide) / this.tall, half] as [number, number] }
  }
  /** How many pixels the waiting star moves to the side when it aims one length farther out. */
  private get aimStep() { const a = this.spot([0, 0, 0]), b = this.spot([0, 0, 1 / 9]); return Math.max(1, Math.abs(b[0] - a[0])) * Math.sign(b[0] - a[0] || 1) }
  private line(points: V3[], close = false) { const h = this.env.hole; let out = '', pen = false; for (const q of points) { const p = plus(q, h), { eye, F } = this.view(); if (dot(plus(p, eye, -1), F) < 1) { pen = false; continue } const [x, y] = this.spot(p); if (Math.abs(x) > 9e3 || Math.abs(y) > 9e3) { pen = false; continue } out += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; pen = true } return close && out ? `${out}Z` : out }
  private marks(): Marks {
    const f = this.flight, h = this.env.hole, t = f.tearing, glow = f.phase === 'glow', round = Array.from({ length: 96 }, (_, i) => [Math.cos((i / 48) * Math.PI) * t, 0, Math.sin((i / 48) * Math.PI) * t] as V3)
    // The name of the line goes to its near side, right of the middle.
    let edge: [number, number] = [-999, 0]; const { eye, F } = this.view(); for (const q of round) { const p = plus(q, h); if (dot(plus(p, eye, -1), F) < 1) continue; const at = this.spot(p); if (at[0] > this.wide * 0.54 && at[0] < this.wide * (this.narrow ? 0.86 : 0.72) && at[1] > edge[1]) edge = at }
    return { ring: glow || f.phase === 'spread' ? '' : this.line(round, true), way: f.phase === 'aim' && f.view === 'throw' ? this.line(f.way.points) : '', star: this.spot([0, 1.35, 0]), hole: this.spot(h), edge, ends: f.phase === 'spread' ? this.tips(f.ends.map(e => this.spot(plus(e.p, h)))) : [], rest: f.phase === 'spread' && f.seconds > 0.6 && this.env.mass > 0.03 ? this.spot([0, 0, 0]) : undefined }
  }
  /** Names stand just past the two ends of the stream, once it is long enough to have two. */
  private tips([a, b]: [number, number][]): [number, number][] {
    const x = b[0] - a[0], y = b[1] - a[1], long = Math.hypot(x, y); if (long < Math.max(170, this.wide * 0.17)) return []
    const off = 12 + Math.min((this.narrow ? 34 : 40) / Math.max(0.01, Math.abs(x / long)), 11 / Math.max(0.01, Math.abs(y / long)))
    const out = (p: [number, number], k: number): [number, number] => { const q = p[0] + (x / long) * k * off, edge = clamp(q, 44, this.wide - 44); return [edge, p[1] + (y / long) * k * off - (Math.abs(q - edge) > 1 ? 26 : 0)] }
    return [out(a, -1), out(b, 1)]
  }
  /** The plane of the disc turns with the hole, always seen a little from above. */
  private settle(delta: number) {
    const { F } = this.view(), e = this.env, toEye: V3 = [-F[0], -F[1], -F[2]], D = Math.max(0.3, len(e.hole)), out = unit(e.hole), side = cross(toEye, out), n = unit(plus([toEye[0] * Math.cos(HAND.slant), toEye[1] * Math.cos(HAND.slant), toEye[2] * Math.cos(HAND.slant)], side, Math.sin(HAND.slant) * -1)), k = 1 - Math.exp(-delta * 5)
    // A hole that goes right through the middle is on the other side in an instant. The star is not swung round after
    // it: the same outline is read from its other end, and flows from there into its new shape.
    if (dot(out, this.lean) < 0) { this.lean = [-this.lean[0], -this.lean[1], -this.lean[2]]; this.shape.reverse(); this.speed.reverse() }
    e.axis = unit(plus(e.axis, plus(n, e.axis, -1), k)); this.lean = unit(plus(this.lean, plus(out, this.lean, -1), 1 - Math.exp(-delta * 8 * ease(0.1, 0.6, len(e.hole))))); e.spin = HAND.turning * Math.sqrt((e.pull + 1) / Math.max(1.5, D) ** 3) * ease(0.1, 0.8, e.mass)
  }
  /** The outline swings into its new shape like jelly. */
  private wobble(seconds: number) {
    // With the hole near the middle there is no side to lean to: what is left draws together into a ball, and has no tip for a while.
    const deep = this.flying ? 0 : 1 - ease(0.12, 0.5, len(this.env.hole)), ball = 0.72 * this.env.body; this.round = Math.max(deep, this.round - seconds * 0.6)
    const open = outline(this.goal, this.env, this.round); this.spill = mix(this.spill, open, 1 - Math.exp(-seconds * 6)); const steps = Math.max(1, Math.ceil(seconds / 0.012)), h = seconds / steps, grip = 1 - Math.exp(-h * 26 * deep)
    for (let j = 0; j < steps; j++) for (let i = 0; i < ANGLES; i++) { this.speed[i] += ((mix(this.goal[i], ball, deep) - this.shape[i]) * 46 - this.speed[i] * 7) * h; this.speed[i] *= 1 - grip; this.shape[i] += this.speed[i] * h + (ball - this.shape[i]) * grip }
    fillTexture(this.gl, this.outline, ANGLES, 1, this.shape)
  }
  /** Moves everything on by `span` units of star time. */
  private advance(span: number, seconds: number) {
    if (span <= 0) return; const e = this.env, parts = clamp(Math.ceil(span / 0.0115), 1, 6), dt = span / parts, s = seconds / parts
    for (let i = 0; i < parts; i++) {
      // The hole follows the hand like something heavy on a short string.
      for (let k = 0; k < 3; k++) { const w = this.held ? 15 : 9; this.holeV[k] += (w * w * (this.want[k] - e.hole[k]) - 2 * w * this.holeV[k]) * s } const fast = len(this.holeV), most = 16; if (fast > most) this.holeV = this.holeV.map(v => (v * most) / fast) as V3; e.hole = plus(e.hole, this.holeV, s)
      this.clock += dt; if (!this.feeding && e.mass > 0) { this.tracers.step(e, dt); const left = this.tracers.left(e.core), q = 1 - Math.exp(-dt * 5); e.mass = Math.max(e.mass - dt * 0.18, left.mass < 0.05 ? 0 : mix(e.mass, left.mass, q)); e.body = Math.max(0.02, mix(e.body, left.body ** 0.7, q)) }
      this.swarm.step({ ...this.physics(), uHoleV: this.holeV.map(v => (v * s) / dt), uFeed: this.feeding ? 0.8 : 0 }, dt)
    }
    this.settle(seconds)
    this.wobble(seconds)
  }
  private physics(): Values { const e = this.env, f = this.flight, flying = this.flying; return { uFree: e.free ? 1 : 0, uCalm: !flying ? 1 : f.phase === 'glow' ? 0.5 : 0.3, uHoleV: [0, 0, 0], ...(flying ? f.inlet() : { uInlet: [0, 0, 0, 0], uInletV: [0, 0, 0] }), uTime: this.clock, uHole: e.hole, uAxis: e.axis, uPull: e.pull, uRs: e.rs, uMass: e.mass, uBody: e.body, uSpin: e.spin, uCore: e.core, uReach: flying ? f.reach : mix(Math.min(HAND.reach, Math.max(0.5, len(e.hole) * 0.78)), 1.9, 1 - ease(0.02, 0.5, e.mass)), uBind: flying ? 1.1 : 3, uAge: flying && f.phase !== 'glow' ? 0.28 : 1, uNoise: this.noise } }

  private frame(now: number) {
    const delta = Math.min(0.05, (now - this.last) / 1000); this.last = now; if (delta <= 0 || this.closed) return
    if (!this.ready) { if (![this.space, ...this.stage.programs, ...this.swarm.programs].every(p => isBuilt(this.gl, p))) return; this.begin(); return }
    if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    this.counted++; this.slow = mix(this.slow || delta, delta, 0.05); if (this.counted > 90 && this.slow > 0.0225 && this.level < 3) { this.level++; this.counted = -20; this.slow = 0; this.fit() }
    this.seconds += delta; this.stage.fade = Math.min(1, this.stage.fade + delta / 0.9); this.star = Math.min(1, this.star + delta / 0.8)
    if (this.flying) {
      const f = this.flight; f.narrow = this.narrow; f.calm = this.live.calm; film({ theatre: this, flight: f, eye: this.eye, env: this.env, live: this.live }); f.update(delta, this.swarm, () => this.physics()); this.clock = f.clock; this.star = f.star; this.stage.flash = f.flash; const [hx, hy] = this.spot(this.env.hole); this.stage.flashAt = [hx / this.wide, 1 - hy / this.tall]
      this.lean = f.along; if (f.phase === 'fly' || f.phase === 'away') this.wobble(delta); this.draw(); this.fine.show(this.gl); this.onMarks(this.marks())
      this.onNews({ mass: this.env.mass, far: len(this.env.hole), held: f.held, moved: true, at: [0, 0], phase: f.phase, days: f.days, share: f.share, closest: f.way.falls ? 0 : f.way.closest, curve: f.curve }); return
    }
    this.stage.flash = 0
    if (this.show) { this.show.t += delta; this.want = along(this.show.way, this.show.t); if (this.show.t > 5) this.show = null }
    this.follow(delta)
    film({ theatre: this, eye: this.eye, env: this.env, live: this.live })
    // Time runs slower while the star comes apart: that is the part to look at.
    this.pace = mix(this.pace, this.moved ? mix(1, 0.42, ease(0.02, 0.2, 1 - this.env.mass) * ease(0, 1.4, this.pace && this.sinceWhole < 9 ? 1.4 : 0)) : 1, 1 - Math.exp(-delta * 4)); if (this.env.mass < 0.97) this.sinceWhole += delta
    this.advance(delta * this.rate * this.pace, delta); this.draw(); this.fine.show(this.gl)
    this.onNews({ mass: this.env.mass, far: len(this.env.hole), held: this.held, moved: this.moved, at: this.spot(this.env.hole), phase: 'aim', days: 0, share: 0, closest: 0, curve: 0 })
  }
  /** The eye stays on the star while there is one, and then on the hole. */
  private follow(delta: number) {
    if (!this.guided) return; const gone = 1 - ease(0.05, 0.6, this.env.mass), k = 1 - Math.exp(-delta * (this.held ? 0.8 : 1.4)), slab = this.narrow, open = !this.moved
    const at: V3 = [this.env.hole[0] * gone * 0.8, this.env.hole[1] * gone * 0.8, this.env.hole[2] * gone * 0.8], shift: [number, number] = slab ? [open ? 0.02 : 0, open ? -0.22 : -0.1] : open ? [0.52, -0.2] : [0.3 * (1 - gone) + 0.04, -0.08 * (1 - gone)]
    if (this.auto && !this.live.calm) this.eye.far = mix(this.eye.far, open ? 7.45 : mix(7.45, 5.4, ease(0.03, 0.5, 1 - this.env.mass)), k * 0.7); this.eye.at = plus(this.eye.at, plus(at, this.eye.at, -1), k); this.eye.shift = [mix(this.eye.shift[0], shift[0], k), mix(this.eye.shift[1], shift[1], k)]
  }
  /** Lets the first stream run before anybody looks. */
  private begin() { if (!this.flying) { const first = this.live.moment !== 'none' && PULLS[this.live.moment].way[0]; if (first) { this.want = [first[1], first[2], 0]; this.env.hole = [...this.want]; this.settle(1e9) } this.warm(260); if (this.live.moment !== 'none') { this.freeze(PULLS[this.live.moment]); this.stage.fade = 0.55 } } this.ready = true; this.onReady() }
  private warm(steps: number) { for (let k = 0; k < steps; k++) this.advance(0.022, 0.0176) }
  /** Runs a pull up to one moment and lets time almost stop there. */
  freeze({ way, stop, eye }: Pull) { this.feeding = false; this.held = this.moved = true; Object.assign(this.eye, eye); this.guided = false; for (let t = 0; t < stop; t += 1 / 60) { this.want = along(way, t); this.advance(RATE / 60, 1 / 60) } this.rate = 0.12; this.held = false }
  /** Does it once by itself, for whoever would rather watch. */
  private show: { t: number; way: [number, number, number][] } | null = null
  play() { if (this.env.mass < 0.9) this.again(); this.feeding = false; this.moved = true; this.guided = true; this.rate = RATE; this.show = { t: 0, way: [[0, this.env.hole[0], this.env.hole[1]], [1.1, -1.0, 0.82], [2.6, -0.92, 0.72], [3.4, -0.55, 0.36], [5, -0.6, 0.3]] } }

  draw() {
    const { gl, stage, swarm } = this, v = this.view(), e = this.env, w = stage.light.width, h = stage.light.height
    const f = this.flight, flying = this.flying, scale = !flying || f.phase === 'glow' ? 1 : (f.phase === 'spread' ? this.eye.far : Math.min(this.eye.far, len(v.eye))) / 7.45, idle = flying && (f.phase === 'aim' || f.phase === 'gone' || f.share < 0.002)
    const all: Values = { ...this.physics(), uEye: v.eye, uF: v.F, uR: v.R, uU: v.U, uTan: v.tan, uShift: this.eye.shift, uBend: this.bend, uSeen: this.seen, uOutline: this.outline, uLean: this.lean, uTime: this.clock, uSize: [w, h], uShutter: flying && f.phase !== 'glow' ? 0.007 : 0.024, uPixel: (2 * v.tan[1]) / h, uTop: Math.max(...this.shape) * 1.01, uSpill: this.spill * (flying ? 1 : ease(0.05, 0.6, len(e.hole))), uBorn: this.star, uBare: 0.2 * (1 - e.body), uStar: ease(0.02, 0.24, e.mass), uSky: 1, uStrand: flying && f.phase === 'fly' ? 0.92 : 0, uScale: scale, uDim: flying ? f.gleam(scale) : 1 }
    stage.space.bind(); gl.disable(gl.BLEND); useProgram(gl, this.space, all); gl.drawArrays(gl.TRIANGLES, 0, 3)
    const many = swarm.across * swarm.rows, share = 655360 / many
    stage.gas.bind(true); if (idle) { stage.sparks.bind(true); stage.show(this.noise, this.clock, 1); return } const small: Values = { ...all, uSize: [stage.gas.width, stage.gas.height], uGain: 0.034 * Math.sqrt(share) * (flying && f.view === 'heavy' ? 0.5 : 1), uThin: 0.22 * share }; swarm.drawGas(small, 1); swarm.drawGas({ ...small, uThin: small.uThin as number * 3 }, -1, 0.33)
    stage.sparks.bind(true); const fine: Values = { ...all, uGain: 0.10 * share }; swarm.drawStreaks(fine, 1); swarm.drawStreaks({ ...fine, uGain: fine.uGain as number * 3 }, -1, 0.33)
    stage.show(this.noise, this.clock, 1)
  }

  private hands() {
    const el = this.canvas, held = new Map<number, [number, number]>(); let gap = 0, off: V3 = [0, 0, 0], aimed: V3 = [0, 0, 1]
    const at = (e: PointerEvent): [number, number] => { const box = el.getBoundingClientRect(); return [((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2] }
    const over = (e: PointerEvent) => { const p = this.place(at(e)), d = len(plus(p, this.env.hole, -1)); return d < Math.max(0.62, this.env.rs * 4.2) }
    // On the page of the throw the star itself is taken by the hand, and let go.
    const onStar = (e: PointerEvent) => { if (this.live.view !== 'throw' || this.flight.phase !== 'aim') return false; const box = el.getBoundingClientRect(), [x, y] = this.spot([0, 0, 0]); return Math.hypot(e.clientX - box.left - x, e.clientY - box.top - y) < 46 }
    const down = (e: PointerEvent) => { if (e.button) return; el.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; if (this.flying) { if (held.size === 1 && onStar(e)) { this.flight.held = true; aimed = [this.live.near, e.clientX, this.aimStep] } return } if (held.size === 1 && over(e)) { this.show = null; if (this.live.moment !== 'none') { this.guided = true; this.live.moment = 'none' } this.rate = RATE; this.held = this.moved = true; this.feeding = false; off = plus(this.env.hole, this.place(at(e)), -1) } }
    const move = (e: PointerEvent) => {
      const old = held.get(e.pointerId); if (!old) { el.style.cursor = (this.flying ? onStar(e) : over(e)) ? 'grab' : 'default'; return } const dx = e.clientX - old[0], dy = e.clientY - old[1]; held.set(e.pointerId, [e.clientX, e.clientY]); el.style.cursor = 'grabbing'
      if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / d); gap = d; return }
      if (this.flying) { const f = this.flight; if (f.held) { this.live.near = Math.round(clamp(aimed[0] + (e.clientX - aimed[1]) / aimed[2], NEAR[0], NEAR[1])); this.aim(true); this.onAim(this.live.near, false) } else { f.turn[0] -= (dx / this.wide) * 3; f.turn[1] = clamp(f.turn[1] + (dy / this.tall) * 2, -0.9, 0.9) } return }
      if (this.held) this.want = plus(this.place(at(e)), off); else { this.eye.yaw -= (dx / this.wide) * 3; this.eye.pitch = clamp(this.eye.pitch + (dy / this.tall) * 2, -1.2, 1.2) }
    }
    const up = (e: PointerEvent) => { held.delete(e.pointerId); gap = 0; if (held.size) return; this.held = false; if (this.flying && this.flight.held) { this.throw(); this.onAim(this.live.near, true) } }
    const zoom = (k: number) => { if (this.flying) { this.flight.closer = clamp(this.flight.closer * k, 0.45, 2.2); return } this.auto = false; this.eye.far = clamp(this.eye.far * k, 3, 16) }, wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0011)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel) }
  }
  snapshot() { try { this.draw(); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.canvas.remove(); const { gl } = this; this.stage.dispose(); this.swarm.dispose(); for (const t of [this.bend, this.seen, this.noise, this.outline]) gl.deleteTexture(t); gl.deleteProgram(this.space.program); gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
