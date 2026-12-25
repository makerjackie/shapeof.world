/** Runs the picture: the hole in the visitor's hand, the star, the eye, and how much the machine can take. */
import { film } from '~/components/experiences/world-kit/film'
import { BENDS, bendTable, ROWS, seenTable, TURNS } from './bend'
import { fillTexture, FULL, isBuilt, makeNoise, makeProgram, makeTexture, openGl, useProgram, type Program } from './gl'
import { NOISE } from './looks'
import { SPACE } from './space'
import { Stage } from './stage'
import { Swarm, type Values } from './swarm'
import { ANGLES, len, outline, Tracers, type Env, type V3 } from './tide'

export const MOMENTS = ['none', 'edge', 'flood'] as const
export type Moment = (typeof MOMENTS)[number]
export type Live = { moment: Moment; calm: boolean }
export type News = { mass: number; far: number; held: boolean; moved: boolean; /** Where the hole is on the page, in pixels. */ at: [number, number] }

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
  flood: { way: [[0, -1.77, 1.25], [0.7, -0.95, 0.80], [9, -0.9, 0.74]], stop: 1.35, eye: { far: 5.0, shift: [0.14, -0.1], at: [0, 0, 0] } },
}
export type Eye = { yaw: number; pitch: number; far: number; fov: number; shift: [number, number]; at: V3 }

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
  readonly rate0 = RATE
  readonly eye: Eye = { yaw: 0, pitch: 0, far: 7.45, fov: 27, shift: [0.52, -0.2], at: [0, 0, 0] }
  readonly env: Env = { hole: [-3, 1, 0], pull: HAND.pull, rs: HAND.rs, mass: 1, body: 1, axis: [0, 0, 1], spin: 0, core: HAND.core }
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
  private star = 1
  private held = false
  /** False while a film moves the eye itself. */
  guided = true
  private moved = false
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private level = 0
  private wide = 1
  private tall = 1
  private bare = false
  private closed = false
  private ready = false
  private watch: ResizeObserver
  private stopHands: () => void
  readonly small: boolean
  onReady: () => void = () => {}
  onNews: (news: News) => void = () => {}

  constructor(private host: HTMLElement, readonly live: Live) {
    this.small = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    // Its own canvas each time: a page that is shown twice in a row must not find a used one.
    const canvas = this.canvas = document.createElement('canvas'), gl = openGl(canvas); if (!gl) throw new Error('no float targets'); canvas.setAttribute('aria-hidden', 'true'); host.appendChild(canvas); this.gl = gl; gl.bindVertexArray(gl.createVertexArray())
    this.stage = new Stage(gl); this.swarm = this.small ? new Swarm(gl, 512, 320) : new Swarm(gl, 1024, 640); this.space = makeProgram(gl, 'space', FULL, SPACE)
    this.bend = makeTexture(gl, BENDS, 1, gl.R16F, gl.LINEAR, bendTable()); this.seen = makeTexture(gl, TURNS, ROWS, gl.R16F, gl.LINEAR, seenTable()); this.noise = makeNoise(gl, NOISE); this.outline = makeTexture(gl, ANGLES, 1, gl.R32F, gl.NEAREST, this.shape)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.again()
    this.last = performance.now(); const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.frame(now) }; this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; const budget = (this.small ? 0.9e6 : 2.6e6) * [1, 0.72, 0.5, 0.34][this.level], ratio = Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height)))
    this.canvas.width = Math.round(box.width * ratio); this.canvas.height = Math.round(box.height * ratio); this.stage.resize(this.canvas.width, this.canvas.height); this.swarm.rows = Math.round(this.swarm.down * [1, 0.8, 0.6, 0.45][this.level])
  }

  /** A whole new star, and the hole back at its place. */
  again() {
    this.swarm.reset(); this.tracers.reset(); Object.assign(this.env, { mass: 1, body: 1 }); this.star = this.ready ? 0 : 1; this.feeding = true; this.held = this.moved = false; this.sinceWhole = 0; this.pace = 1; this.spill = 0; this.shape.fill(1); this.speed.fill(0); this.holeV = [0, 0, 0]
    this.want = this.place(this.narrow ? [-0.35, 0.02] : [-0.04, 0.53]); this.env.hole = [...this.want]; this.settle(1e9)
  }
  /** The place in the plane of the star, facing the eye, under a point of the picture (−1 to 1). */
  private place(at: [number, number]): V3 {
    const { eye, F, R, U, tan } = this.view(), d = unit(plus(plus(F, R, (at[0] - this.eye.shift[0]) * tan[0]), U, (at[1] - this.eye.shift[1]) * tan[1])); return plus(eye, d, -dot(eye, F) / dot(d, F))
  }
  private spot(p: V3): [number, number] { const { eye, F, R, U, tan } = this.view(), d = plus(p, eye, -1), z = Math.max(0.01, dot(d, F)); return [((dot(d, R) / (z * tan[0]) + this.eye.shift[0]) * 0.5 + 0.5) * this.wide, (0.5 - (dot(d, U) / (z * tan[1]) + this.eye.shift[1]) * 0.5) * this.tall] }
  private view() {
    const { yaw, pitch, far, fov, at } = this.eye, back: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], eye = plus(at, back, far), F: V3 = [-back[0], -back[1], -back[2]], R = unit(cross(F, [0, 1, 0])), U = cross(R, F), half = Math.tan((fov * Math.PI) / 360) * clamp(1.35 / (this.wide / this.tall), 1, 2.2)
    return { eye, F, R, U, tan: [(half * this.wide) / this.tall, half] as [number, number] }
  }
  /** The plane of the disc turns with the hole, always seen a little from above. */
  private settle(delta: number) {
    const { F } = this.view(), e = this.env, toEye: V3 = [-F[0], -F[1], -F[2]], D = Math.max(0.3, len(e.hole)), out = unit(e.hole), side = cross(toEye, out), n = unit(plus([toEye[0] * Math.cos(HAND.slant), toEye[1] * Math.cos(HAND.slant), toEye[2] * Math.cos(HAND.slant)], side, Math.sin(HAND.slant) * -1)), k = 1 - Math.exp(-delta * 5)
    e.axis = unit(plus(e.axis, plus(n, e.axis, -1), k)); this.lean = unit(plus(this.lean, plus(out, this.lean, -1), 1 - Math.exp(-delta * 8))); e.spin = HAND.turning * Math.sqrt((e.pull + 1) / Math.max(1.5, D) ** 3) * ease(0.1, 0.8, e.mass)
  }
  /** Moves everything on by `span` units of star time. */
  private advance(span: number, seconds: number) {
    if (span <= 0) return; const e = this.env, parts = clamp(Math.ceil(span / 0.0115), 1, 6), dt = span / parts, s = seconds / parts
    for (let i = 0; i < parts; i++) {
      // The hole follows the hand like something heavy on a short string.
      for (let k = 0; k < 3; k++) { const w = this.held ? 15 : 9; this.holeV[k] += (w * w * (this.want[k] - e.hole[k]) - 2 * w * this.holeV[k]) * s } const fast = len(this.holeV), most = 16; if (fast > most) this.holeV = this.holeV.map(v => (v * most) / fast) as V3; e.hole = plus(e.hole, this.holeV, s)
      this.clock += dt; if (!this.feeding && e.mass > 0) { this.tracers.step(e, dt); const left = this.tracers.left(e.core), q = 1 - Math.exp(-dt * 5); e.mass = left.mass < 0.05 ? Math.max(0, e.mass - dt * 0.5) : mix(e.mass, left.mass, q); e.body = Math.max(0.02, mix(e.body, left.body, q)) }
      this.swarm.step({ ...this.physics(), uHoleV: this.holeV.map(v => (v * s) / dt), uFeed: this.feeding ? 0.8 : 0, uTime: this.clock }, dt)
    }
    this.settle(seconds)
    // The outline swings into its new shape like jelly.
    const open = outline(this.goal, e); this.spill = mix(this.spill, open, 1 - Math.exp(-seconds * 6)); const steps = Math.max(1, Math.ceil(seconds / 0.012)), h = seconds / steps
    for (let j = 0; j < steps; j++) for (let i = 0; i < ANGLES; i++) { this.speed[i] += ((this.goal[i] - this.shape[i]) * 46 - this.speed[i] * 7) * h; this.shape[i] += this.speed[i] * h }
    fillTexture(this.gl, this.outline, ANGLES, 1, this.shape)
  }
  private physics(): Values { const e = this.env; return { uHole: e.hole, uAxis: e.axis, uPull: e.pull, uRs: e.rs, uMass: e.mass, uBody: e.body, uSpin: e.spin, uCore: e.core, uReach: mix(Math.min(HAND.reach, Math.max(0.5, len(e.hole) * 0.56)), 1.9, 1 - ease(0.02, 0.5, e.mass)), uNoise: this.noise } }

  private frame(now: number) {
    const delta = Math.min(0.05, (now - this.last) / 1000); this.last = now; if (delta <= 0 || this.closed) return
    if (!this.ready) { if (![this.space, ...this.stage.programs, ...this.swarm.programs].every(p => isBuilt(this.gl, p))) return; this.begin(); return }
    if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    this.slow = mix(this.slow || delta, delta, 0.05); if (this.counted > 90 && this.slow > 0.0225 && this.level < 3) { this.level++; this.counted = -20; this.slow = 0; this.fit() }
    this.seconds += delta; this.stage.fade = Math.min(1, this.stage.fade + delta / 0.9); this.star = Math.min(1, this.star + delta / 0.8)
    if (this.show) { this.show.t += delta; this.want = along(this.show.way, this.show.t); if (this.show.t > 5) this.show = null }
    this.follow(delta)
    film({ theatre: this, eye: this.eye, env: this.env, live: this.live })
    // Time runs slower while the star comes apart: that is the part to look at.
    this.pace = mix(this.pace, this.moved ? mix(1, 0.42, ease(0.02, 0.2, 1 - this.env.mass) * ease(0, 1.4, this.pace && this.sinceWhole < 9 ? 1.4 : 0)) : 1, 1 - Math.exp(-delta * 4)); if (this.env.mass < 0.97) this.sinceWhole += delta
    this.advance(delta * this.rate * this.pace, delta); this.draw()
    this.onNews({ mass: this.env.mass, far: len(this.env.hole), held: this.held, moved: this.moved, at: this.spot(this.env.hole) })
  }
  /** The eye stays on the star while there is one, and then on the hole. */
  private follow(delta: number) {
    if (!this.guided) return; const gone = 1 - ease(0.05, 0.6, this.env.mass), k = 1 - Math.exp(-delta * (this.held ? 0.8 : 1.4)), slab = this.narrow, open = !this.moved
    const at: V3 = [this.env.hole[0] * gone * 0.8, this.env.hole[1] * gone * 0.8, this.env.hole[2] * gone * 0.8], shift: [number, number] = slab ? [0, -0.1] : open ? [0.52, -0.2] : [0.3 * (1 - gone) + 0.04, -0.08 * (1 - gone)]
    this.eye.at = plus(this.eye.at, plus(at, this.eye.at, -1), k); this.eye.shift = [mix(this.eye.shift[0], shift[0], k), mix(this.eye.shift[1], shift[1], k)]
  }
  /** Lets the first stream run before anybody looks. */
  private begin() { for (let k = 0; k < 260; k++) this.advance(0.022, 0.0176); if (this.live.moment !== 'none') this.freeze(PULLS[this.live.moment]); this.ready = true; this.onReady() }
  /** Runs a pull up to one moment and lets time almost stop there. */
  freeze({ way, stop, eye }: Pull) { this.feeding = false; this.held = this.moved = true; Object.assign(this.eye, eye); this.guided = false; for (let t = 0; t < stop; t += 1 / 60) { this.want = along(way, t); this.advance(RATE / 60, 1 / 60) } this.rate = 0.12; this.held = false }
  /** Does it once by itself, for whoever would rather watch. */
  private show: { t: number; way: [number, number, number][] } | null = null
  play() { if (this.env.mass < 0.9) this.again(); this.feeding = false; this.moved = true; this.guided = true; this.rate = RATE; this.show = { t: 0, way: [[0, this.env.hole[0], this.env.hole[1]], [1.1, -1.0, 0.82], [2.6, -0.92, 0.72], [3.4, -0.55, 0.36], [5, -0.6, 0.3]] } }

  draw() {
    const { gl, stage, swarm } = this, v = this.view(), e = this.env, w = stage.light.width, h = stage.light.height
    const all: Values = { ...this.physics(), uEye: v.eye, uF: v.F, uR: v.R, uU: v.U, uTan: v.tan, uShift: this.eye.shift, uBend: this.bend, uSeen: this.seen, uOutline: this.outline, uLean: this.lean, uTime: this.clock, uSize: [w, h], uShutter: 0.024, uPixel: (2 * v.tan[1]) / h, uTop: Math.max(...this.shape) * 1.01, uSpill: this.spill, uBorn: this.star, uBare: 0.2 * (1 - e.body), uStar: ease(0.02, 0.24, e.mass), uSky: 1 }
    stage.space.bind(); gl.disable(gl.BLEND); useProgram(gl, this.space, all); gl.drawArrays(gl.TRIANGLES, 0, 3)
    const many = swarm.across * swarm.rows, share = 655360 / many
    stage.gas.bind(true); const small: Values = { ...all, uSize: [stage.gas.width, stage.gas.height], uGain: 0.034 * Math.sqrt(share), uThin: 0.22 * share }; swarm.drawGas(small, 1); swarm.drawGas({ ...small, uThin: small.uThin as number * 3 }, -1, 0.33)
    stage.sparks.bind(true); const fine: Values = { ...all, uGain: 0.10 * share }; swarm.drawStreaks(fine, 1); swarm.drawStreaks({ ...fine, uGain: fine.uGain as number * 3 }, -1, 0.33)
    stage.show(this.noise, this.clock, 1)
  }

  private hands() {
    const el = this.canvas, held = new Map<number, [number, number]>(); let gap = 0, off: V3 = [0, 0, 0]
    const at = (e: PointerEvent): [number, number] => { const box = el.getBoundingClientRect(); return [((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2] }
    const over = (e: PointerEvent) => { const p = this.place(at(e)), d = len(plus(p, this.env.hole, -1)); return d < Math.max(0.62, this.env.rs * 4.2) }
    const down = (e: PointerEvent) => { if (e.button) return; el.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; if (held.size === 1 && over(e)) { this.show = null; if (this.live.moment !== 'none') { this.guided = true; this.live.moment = 'none' } this.rate = RATE; this.held = this.moved = true; this.feeding = false; off = plus(this.env.hole, this.place(at(e)), -1) } }
    const move = (e: PointerEvent) => {
      const old = held.get(e.pointerId); if (!old) { el.style.cursor = over(e) ? 'grab' : 'default'; return } const dx = e.clientX - old[0], dy = e.clientY - old[1]; held.set(e.pointerId, [e.clientX, e.clientY]); el.style.cursor = 'grabbing'
      if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / d); gap = d; return }
      if (this.held) this.want = plus(this.place(at(e)), off); else { this.eye.yaw -= (dx / this.wide) * 3; this.eye.pitch = clamp(this.eye.pitch + (dy / this.tall) * 2, -1.2, 1.2) }
    }
    const up = (e: PointerEvent) => { held.delete(e.pointerId); gap = 0; if (!held.size) this.held = false }
    const zoom = (k: number) => { this.eye.far = clamp(this.eye.far * k, 3, 16) }, wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0011)) }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false })
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel) }
  }
  /** For checking: how many specks are alive, out of the star, near the hole. */
  census() { const { gl, swarm } = this, w = swarm.across, h = swarm.rows, d = new Float32Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, (swarm as unknown as { now: { frame: WebGLFramebuffer } }).now.frame); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, d); let alive = 0, out = 0, near = 0, bad = 0; const H = this.env.hole; for (let i = 0; i < d.length; i += 4) { if (Number.isNaN(d[i])) bad++; if (!(d[i + 3] >= 0)) continue; alive++; if (Math.hypot(d[i], d[i + 1], d[i + 2]) > 1.15) out++; if (Math.hypot(d[i] - H[0], d[i + 1] - H[1], d[i + 2] - H[2]) < 1) near++ } return { all: w * h, alive, out, near, bad } }
  snapshot() { try { this.draw(); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() {
    this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.canvas.remove(); const { gl } = this; this.stage.dispose(); this.swarm.dispose(); for (const t of [this.bend, this.seen, this.noise, this.outline]) gl.deleteTexture(t); gl.deleteProgram(this.space.program); gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
