/** Draws both galaxies, seen from anywhere, into one bright picture and brings it to the screen. */
import { axes, dice, fill, galaxies, type Swarm } from './galaxies'
import { drop, fullVertex, openGl, program, target, use, type GL, type Program, type Target, type Value } from './gl'
import type { V3 } from './orbit'
import { STEP, type Dance } from './dance'
import * as S from './shaders'
import { torn } from './story'
import { Mover } from './swarm'

export type View = { eye: V3; right: V3; over: V3; ahead: V3; /** Half the picture as a slope, across and up. */ slope: [number, number]; /** Moves the middle of the picture, in half pictures. */ shift: [number, number] }
export type Mood = {
  time: number
  /** Brightness of old starlight, of new stars, and how much dust. */
  light: number; young: number; dust: number
  /** Share of the dust still floating around. */
  left: number
  /** Things closer than this fade away, for a camera inside a disc. */
  near: number
  /** How visible each galaxy is. */
  fade: [number, number]
  /** How much of each galaxy is still drawn as one undisturbed disc instead of star by star. */
  whole: [number, number]
  /** Inside the dust of our own galaxy. */
  inside: boolean
  /** Draws whole discs this many times too large. */
  size?: number
  gain: number; bloom: number; eyes: number; show: number
}

export class Painter {
  readonly gl: GL
  swarm: Swarm | null = null
  mover: Mover | null = null
  light!: Target
  private dusts!: [Target, Target]
  /** One texture with room for a full picture and three small ones. */
  private sheet!: Target; private rooms = new Float32Array(16)
  /** Share of the stars that is drawn, for machines that cannot keep up. */
  share = 1
  haze: Target[] = []
  private plans: Target[]; private wisps: Target; private threads: Target
  private marks: WebGLBuffer; private drawn: WebGLVertexArrayObject[] = []; private bare: WebGLVertexArrayObject; private feedback: WebGLTransformFeedback
  private far: { v: WebGLVertexArrayObject; n: number }
  private readonly P: Record<'dust' | 'light' | 'spark' | 'far' | 'rooms' | 'down' | 'up' | 'finish' | 'mark' | 'whole', Program>
  private frames = galaxies.map(g => new Float32Array(axes(g).flat()))
  private marked = -1
  dance!: Dance
  /** Step at which the discs begin to tear. */
  tear = 0
  W = 2; H = 2

  constructor(readonly canvas: HTMLCanvasElement, private budget: number, readonly fine: number) {
    const gl = this.gl = openGl(canvas), P = (v: string, f: string) => program(gl, v, f)
    this.P = { far: P(S.farVertex, S.farFragment), rooms: P(fullVertex, S.joinRooms), down: P(fullVertex, S.downFragment), up: P(fullVertex, S.upFragment), finish: P(fullVertex, S.finishFragment), whole: P(fullVertex, S.wholeFragment) } as Painter['P']
    this.bare = gl.createVertexArray()!; this.feedback = gl.createTransformFeedback()!
    // Pictures that are worked out once.
    const once = (source: string, size: number, format: number, values: Record<string, Value>) => { const p = P(fullVertex, source), t = target(gl, size, size, format, Math.log2(size) + 1); this.fill(t, p, values); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteProgram(p.program); return t }
    this.plans = galaxies.map((g, i) => once(S.planFragment, budget > 2.5e5 ? 2048 : 1024, gl.RGBA8, { uKind: i, uEdge: g.edge })); this.wisps = once(S.wispFragment, 512, gl.R8, {}); this.threads = once(S.threadFragment, 1024, gl.RGBA8, {})
    this.marks = gl.createBuffer()!
    const rnd = dice(77), n = 1500, data = new Float32Array(n * 8)
    for (let i = 0; i < n; i++) { const c = rnd() * 2 - 1, f = rnd() * 6.2831853, s = Math.sqrt(1 - c * c); data.set([s * Math.cos(f), s * Math.sin(f), c, 0.6 + 5.2 * rnd() ** 9, rnd(), rnd(), rnd(), rnd()], i * 8) }
    const v = gl.createVertexArray()!; gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16) }
    gl.bindVertexArray(null); this.far = { v, n }
  }

  /** Brings in the single stars. They are not needed for the first picture, and they take a moment. */
  crowd() {
    if (this.swarm) return
    const { gl, P } = this, swarm = this.swarm = fill(this.budget), mover = this.mover = new Mover(gl, swarm, 300)
    P.dust = program(gl, S.dustVertex, S.dustFragment); P.light = program(gl, S.lightVertex, S.lightFragment); P.spark = program(gl, S.sparkVertex, S.sparkFragment); P.mark = program(gl, S.markVertex, 'out vec4 o; void main() { o = vec4(0.); }', ['oMark'])
    gl.bindBuffer(gl.ARRAY_BUFFER, this.marks); gl.bufferData(gl.ARRAY_BUFFER, swarm.count * 4, gl.DYNAMIC_COPY)
    this.drawn = mover.buffers.map(b => mover.reader(b, () => { gl.bindBuffer(gl.ARRAY_BUFFER, this.marks); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 4, 0) }))
    if (this.dance) mover.start(this.dance)
  }
  follow(dance: Dance) { this.dance = dance; this.tear = Math.round((torn(dance) ? dance.passes[0].time - 0.10 : 99) / STEP); this.marked = -1; this.mover?.start(dance) }

  resize(w: number, h: number) {
    const { gl } = this; if (w === this.W && h === this.H && this.light) return
    this.W = this.canvas.width = w; this.H = this.canvas.height = h
    drop(gl, this.light, this.sheet, ...(this.dusts ?? []), ...this.haze)
    const f = (x: number) => Math.max(2, Math.round(x * this.fine)), a = f(w), b = f(h)
    this.light = target(gl, w, h); this.dusts = [target(gl, a, b), target(gl, a, b)]
    const small = [4, 13, 36].map(k => [Math.max(2, Math.ceil(a / k)), Math.max(2, Math.ceil(b / k))]); let top = 0; this.rooms.set([0, 0, a, b]); small.forEach(([x, y], i) => { this.rooms.set([a, top, x, y], i * 4 + 4); top += y }); this.sheet = target(gl, a + small[0][0], Math.max(b, top))
    this.haze = Array.from({ length: 6 }, (_, i) => target(gl, Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGBA16F))
  }
  fill(to: Target | null, p: Program, values: Record<string, Value>) { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f ?? null); gl.viewport(0, 0, to?.w ?? this.W, to?.h ?? this.H); use(gl, p, values); gl.bindVertexArray(this.bare); gl.drawArrays(gl.TRIANGLES, 0, 3) }

  /** Brings the stars to `time`. False while they still have some way to go. */
  advance(time: number, most: number, melt: (t: number) => number) {
    const { mover } = this; if (!mover) return false
    if (this.marked < 0 && time / STEP > this.tear) { const there = mover.go(this.tear * STEP + 1e-6, most, melt); if (!there) return false; this.remember() }
    return mover.go(time, most, melt)
  }
  private spot(g: number, i: number): V3 { const o = i * 6 + g * 3, p = this.dance.path; return [p[o], p[o + 1], p[o + 2]] }
  /** Where a galaxy is, between two steps. */
  place(g: number, time: number): V3 { const i = Math.min(this.dance.path.length / 6 - 2, Math.max(0, Math.floor(time / STEP))), k = Math.min(1, Math.max(0, time / STEP - i)), a = this.spot(g, i), b = this.spot(g, i + 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k] }
  private turn(g: number, time: number) { return (g ? 26 : 30) * (time - 4) * 0.35 }
  private remember() {
    const { gl, swarm, mover } = this; if (!swarm || !mover) return
    this.marked = mover.at; gl.bindVertexArray(mover.stars); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.enable(gl.RASTERIZER_DISCARD)
    for (const p of swarm.parts) {
      use(gl, this.P.mark, { uPlan: this.plans[p.galaxy].t, uDisc: this.frames[p.galaxy], uTurn: this.turn(p.galaxy, this.marked * STEP), uWide: galaxies[p.galaxy].edge, uHold: 0, uAge: 0, uHome: this.spot(p.galaxy, this.marked) })
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.feedback); gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.marks, p.from * 4, p.count * 4)
      gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, p.from, p.count); gl.endTransformFeedback(); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
    }
    gl.disable(gl.RASTERIZER_DISCARD); gl.bindVertexArray(null)
  }

  /** Paints the galaxies over whatever is in `light`. */
  paint(view: View, mood: Mood) {
    const { gl, mover, swarm, P } = this, step = mover?.at ?? 0, rest = Math.max(0, Math.min(STEP, mood.time - step * STEP)), lens = [view.slope[0], view.slope[1], view.shift[0], view.shift[1]], seeing = { uEye: view.eye, uRight: view.right, uOver: view.over, uAhead: view.ahead, uLens: lens, uRest: rest, uNear: mood.near }
    const hold = this.marked < 0 ? 0 : Math.max(0, Math.min(1, (mood.time / STEP - this.tear) / 45)), homes = [0, 1].map(g => this.spot(g, step)), early = mood.time < step * STEP, moves = homes.map((h, g) => early ? this.place(g, mood.time).map((x, k) => x - h[k]) : [0, 0, 0]), depth = homes.map((o, g) => o.map((x, k) => x + moves[g][k])).map(h => (h[0] - view.eye[0]) * view.ahead[0] + (h[1] - view.eye[1]) * view.ahead[1] + (h[2] - view.eye[2]) * view.ahead[2])
    const deep = [mood.inside ? 0 : depth[0], mood.inside ? 0 : 9, depth[1], 9], seen = mood.fade.map((f, g) => f * (1 - mood.whole[g])), parts = (swarm?.parts ?? []).filter(p => seen[p.galaxy] > 0.002)
    const own = (g: number) => ({ uPlan: this.plans[g].t, uDisc: this.frames[g], uTurn: this.turn(g, mood.time), uWide: galaxies[g].edge, uHold: hold, uAge: Math.max(0, Math.min(1.6, mood.time - this.tear * STEP)), uHome: homes[g], uMove: moves[g] })
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.ONE)
    for (const g of depth[0] > depth[1] ? [0, 1] : [1, 0]) {
      const k = mood.fade[g] * mood.whole[g]; if (k < 0.002) continue
      const w = galaxies[g], f = this.frames[g], home = this.place(g, mood.time), e = [0, 1, 2].map(i => (view.eye[i] - home[i]) / (mood.size ?? 1))
      this.fill(this.light, P.whole, { ...seeing, uFrom: [0, 3, 6].map(o => e[0] * f[o] + e[1] * f[o + 1] + e[2] * f[o + 2]), uDisc: f, uPlan: this.plans[g].t, uThread: this.threads.t, uTurn: this.turn(g, mood.time), uWide: w.edge, uLength: w.length, uThick: w.thick, uHeart: g ? 0.42 : 0.2, uBulge: w.bulge.s, uLight: mood.light * (g ? 4.2 : 3.2), uYoung: mood.young * (g ? 0.8 : 1.1), uDust: mood.dust * (g ? 3.4 : 2.6), uFade: k, uPixel: 2 * view.slope[1] / this.H, uSeed: 0 })
    }
    if (!mover || !parts.length) { gl.disable(gl.BLEND); return }
    const stars = this.drawn[mover.now]; gl.bindVertexArray(stars)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0, 0, 0, 0)
    const [a, b] = this.dusts
    const sheet = this.sheet, seats = { uRooms: this.rooms, uSheet: [sheet.w, sheet.h], uTall: this.rooms[3], uFewer: Math.sqrt(1 / this.share) }, some = (n: number) => Math.round(n * this.share)
    const begin = () => { gl.bindVertexArray(stars); gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.f); gl.viewport(0, 0, sheet.w, sheet.h); gl.enable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT) }
    for (const g of [0, 1]) {
      begin()
      for (const p of parts) if (p.galaxy === g && p.kind === 'dust') { use(gl, P.dust, { ...seeing, ...own(g), ...seats, uDeep: g ? [deep[2], deep[3], 0, 0] : deep, uDust: mood.dust * (g ? 1.2 : 0.5) * 8e3 / some(p.count) * seen[g], uLeft: mood.left, uWisps: this.wisps.t }); gl.drawArrays(gl.POINTS, p.from, some(p.count)) }
      gl.disable(gl.BLEND); this.fill(this.dusts[g], P.rooms, { uSheetOf: sheet.t, uRooms: this.rooms, uSheet: [sheet.w, sheet.h], uGain: 1 })
    }
    const dust = { uDustA: a.t, uDustB: b.t, uDeep: deep }
    begin()
    for (const p of parts) if (p.kind !== 'dust') { use(gl, P.light, { ...seeing, ...own(p.galaxy), ...dust, ...seats, uWhat: p.kind === 'old' ? 0 : 1, uLight: mood.light * (p.galaxy ? 1.25 : 0.62) * (p.kind === 'old' ? 180 : 420) / some(p.count), uYoung: mood.young, uFade: seen[p.galaxy] }); gl.drawArrays(gl.POINTS, p.from, some(p.count)) }
    gl.bindVertexArray(null); this.fillOver(this.light, P.rooms, { uSheetOf: sheet.t, uRooms: this.rooms, uSheet: [sheet.w, sheet.h], uGain: 1 })
    gl.bindVertexArray(stars)
    for (const p of parts) if (p.kind === 'young') { use(gl, P.spark, { ...seeing, ...own(p.galaxy), ...dust, uTall: this.H, uFewer: 1, uLight: mood.light * (p.galaxy ? 1.7 : 0.8) * 260 / some(p.count), uYoung: mood.young, uClock: mood.time, uFade: seen[p.galaxy] }); gl.drawArrays(gl.POINTS, p.from, some(p.count)) }
    gl.bindVertexArray(null); gl.disable(gl.BLEND)
  }
  private fillOver(to: Target, p: Program, values: Record<string, Value>) { this.gl.enable(this.gl.BLEND); this.fill(to, p, values) }
  clear() { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, this.light.f); gl.viewport(0, 0, this.W, this.H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT) }
  /** The deep field behind everything. */
  behind(view: View, gain: number) {
    const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, this.light.f); gl.viewport(0, 0, this.W, this.H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    use(gl, this.P.far, { uRight: view.right, uOver: view.over, uAhead: view.ahead, uLens: [view.slope[0], view.slope[1], view.shift[0], view.shift[1]], uTall: this.H, uGain: gain }); gl.bindVertexArray(this.far.v); gl.drawArrays(gl.POINTS, 0, this.far.n); gl.bindVertexArray(null); gl.disable(gl.BLEND)
  }
  /** Softer and softer copies of a picture. */
  spread(from: Target) { for (const g of this.haze) { this.fill(g, this.P.down, { uFrom: from.t, uPixel: [1 / from.w, 1 / from.h] }); from = g } }
  /** Adds the glow and sends the picture to the screen. */
  show(mood: Mood, picture = this.light) {
    const { gl, P } = this; this.spread(picture)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    for (let i = this.haze.length - 1; i > 0; i--) this.fill(this.haze[i - 1], P.up, { uFrom: this.haze[i].t, uPixel: [1 / this.haze[i].w, 1 / this.haze[i].h], uGain: 0.8 })
    gl.disable(gl.BLEND); this.fill(null, P.finish, { uLight: picture.t, uGlow: this.haze[0].t, uGain: mood.gain, uBloom: mood.bloom, uFade: mood.show, uSeed: (mood.time * 977) % 61, uEyes: mood.eyes })
  }
  dispose() { this.mover?.dispose(); setTimeout(() => { if (!this.canvas.isConnected) this.gl.getExtension('WEBGL_lose_context')?.loseContext() }) }
}
