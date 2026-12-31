/** Runs the picture: the camera around the brain, the pen on its wire, and the firing that moves it. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { Chips, MIDDLE, PLACES } from './chips'
import type { Cortex, Region } from './cortex'
import { Ink, layTalk, layWord, strokeOf, Wire, type Stroke } from './ink'
import { BINS, ELECTRODES, imagine, REPEATS, reread, type Letter, type Mind, type Path, type Point, type Talk } from './mind'
import { Studio, Wall } from './studio'
import { Tissue } from './tissue'
import { between, shots, type ModeId, type Shot } from './view'

export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** Letter being thought of in the first view. */
  letter: string
  word: string
  /** How many of his 27 attempts are averaged. */
  repeats: number
  /** How many electrodes are switched on. */
  heard: number
  /** How far in: 0 is the whole brain, 1 the tip of one needle. */
  deep: number
  playing: boolean
  /** In the deep view: he is told to do nothing, instead of writing. */
  resting: boolean
  hand: Hand
  still: boolean
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const FOV = 24, TAN = Math.tan((FOV * Math.PI) / 360)
/** Letters that follow each other in the first view. */
export const TOUR = 'hemdcwbrlnuk'
/** The writing is shown at about half its real pace. */
export const PACE = 0.55
/** The needle one listens to: 10 spikes a second while he rests, 56 while he writes. */
export const NEEDLE = 185
/** From here to there the glaze gives way to what is under it. */
const THROUGH = [0.44, 0.52] as const

export class Theatre {
  readonly studio: Studio
  readonly wall = new Wall()
  readonly chips: Chips
  readonly wire = new Wire()
  readonly ink = new Ink()
  readonly camera = new T.PerspectiveCamera(FOV, 1, 4, 4000)
  private front = new T.PerspectiveCamera(FOV, 1, 4, 4000)
  private scene = new T.Scene()
  private air = new T.Scene()
  cortex: Cortex | null = null
  opening = false
  onTick: (delta: number) => void = () => {}
  onLetter: (letter: string) => void = () => {}
  onRegion: (region: Region | null, spot: [number, number] | null) => void = () => {}
  onElectrode: (e: number) => void = () => {}
  /** Every spike that was heard in this frame, for the ear. */
  onSpikes: (counts: Uint8Array, seconds: number, solo: number) => void = () => {}
  /** Moments, in the page's seconds, at which the needle heard a spike. */
  readonly heardAt: number[] = []
  tissue: Tissue | null = null
  wantLetter: (name: string) => void = () => {}
  readonly letters = new Map<string, Letter>()
  /** Seconds in the pen's own time. */
  clock = -0.4
  seconds = 0
  /** The path of each letter of the word, as it is heard at the moment. */
  private wordPaths: Path[] = []
  private wordStarts: number[] = []
  /** Size of what is written, in heights of a letter, and how far below its middle it stands. */
  private block = { wide: 1, high: 1, drop: 0 }
  /** The visitor's own line. */
  readonly chalk = new Ink(8)
  private mine: { points: Point[]; at: number[]; lifts: [number, number][]; down: boolean; quiet: number } | null = null
  private made: { speed: Float32Array; line: Point[]; takes: Uint8Array[]; lifts: [number, number][] } | null = null
  talkNow: Talk | null = null
  onDrawn: (state: 'empty' | 'drawing' | 'done') => void = () => {}
  private rest = 0
  private gone = 1
  private next = 0
  private take = 9
  private heardTo = 0
  private written = ''
  private aim: Shot | null = null
  private spin = still()
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1; private fine = new Fine()
  private wide = 1
  private tall = 1
  private light: boolean
  private bare = false
  private closed = false
  private depth = 0
  private tipNow = new T.Vector3()
  private lit = 0
  private lamp = 0
  private spot: T.Vector3 | null = null
  private watch: ResizeObserver
  private stopHands: () => void
  private heard = new Uint8Array(ELECTRODES)

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live, readonly mind: Mind) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.studio = new Studio(canvas, 4); this.chips = new Chips(mind.head.grid); this.scene.add(this.chips.group); this.air.add(this.wire.group, this.ink.mesh, this.chalk.mesh); this.chalk.uniforms.uChalk.value = 1; this.chalk.mesh.visible = false
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }; this.raf = requestAnimationFrame(loop)
  }
  place(cortex: Cortex) { this.cortex = cortex; this.scene.add(cortex.mesh) }
  get narrow() { return this.wide <= 720 || this.wide / this.tall < 0.9 }
  private fit() {
    const b = this.host.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return
    this.wide = b.width; this.tall = b.height; const budget = (this.light ? 1.5e6 : 3.7e6) * this.quality; this.studio.resize(b.width, b.height, this.fine.ratio(b.width, b.height, Math.min(clamp(window.devicePixelRatio || 1, 1.35, 2), Math.sqrt(budget / (b.width * b.height)))))
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    if (this.fine.tick(delta)) { this.counted = 0; this.slow = 0; this.fit() }
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); if (this.counted++ % 20 === 0) this.bare = this.host.closest('.experience-page')?.getAttribute('data-overlays-hidden') === 'true'
    if (this.counted > 90 && this.slow > 0.0235 && this.quality > 0.3) { this.quality *= 0.74; this.counted = 0; this.slow = 0; this.fit() }
    this.onTick(delta); this.paint(delta); this.fine.show(this.studio.gl)
  }

  /** Puts a letter, or a word, under the pen. */
  private set(strokes: Parameters<Ink['write']>[0], thick: number, from = -0.45) { this.ink.write(strokes, thick); this.clock = this.live.still ? this.ink.length : from; this.heardTo = 0; this.rest = 0; this.gone = 0; this.ink.uniforms.uShow.value = 1 }
  letter(name: string) { this.block = { wide: 1, high: 1, drop: 0 }; this.live.letter = name; this.written = name; this.set([strokeOf(this.mind.whole(name))], 0.036); this.wantLetter(name); this.take = (this.take + 4) % REPEATS; this.onLetter(name) }
  word(paths: Path[], names: string, again: boolean) {
    const { strokes, width, starts } = layWord(paths, names), at = this.clock, was = this.written === `${names} ` ; this.wordPaths = paths; this.wordStarts = starts; this.block = { wide: width, high: 1, drop: 0.42 }; this.written = `${names} `
    this.set(strokes, 0.036); if (!again && was) this.clock = at
  }
  replay() { this.clock = this.live.mode === 'talk' ? 6.6 : -0.45; this.heardTo = 0; this.rest = 0; this.gone = 0 }
  /** His answer to a question, at the pace at which he gave it. */
  tell(talk: Talk) {
    this.talkNow = talk; const { strokes, width, height } = layTalk(talk.chars.filter(([, c]) => c !== '~').map(([t, c]) => [(t - talk.go) / 100, c]), n => this.mind.whole(n), this.narrow ? 11 : 11); this.block = { wide: width, high: height, drop: 0 }; this.written = 'talk'; this.set(strokes, this.narrow ? 0.078 : 0.058, 6.6)
  }
  get talkLength() { return this.talkNow ? (this.talkNow.bins - this.talkNow.go) / 100 : 1 }
  seek(clock: number) { this.clock = clock; this.heardTo = 0 }
  /** Wipes the visitor's line. */
  wipe() { this.mine = null; this.made = null; this.chalk.mesh.visible = false; this.ink.write([]); this.clock = 0; this.block = { wide: 1, high: 1, drop: 0 }; this.written = 'draw'; this.onDrawn('empty') }
  /** Turns the line into the speed of a pen at his pace, lets the electrodes fire as they would, and reads that back. */
  private finish() {
    const m = this.mine; if (!m) return; m.down = false; const P = m.points, n = P.length; let long = 0; for (let i = 1; i < n; i++) long += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (n < 6 || long < 0.12) { this.wipe(); return }
    let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9; for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } const size = Math.max(x1 - x0, y1 - y0, 0.1), seconds = clamp((long / size) * 0.4, 0.55, 6), bins = Math.round(seconds * 100), whole = m.at[n - 1] || 1, line: Point[] = [], lifts: [number, number][] = m.lifts.map(([a, b]) => [Math.round((a / whole) * bins), Math.round((b / whole) * bins)])
    for (let t = 0, i = 0; t <= bins; t++) { const when = (t / bins) * whole; while (i < n - 2 && m.at[i + 1] < when) i++; const f = clamp((when - m.at[i]) / Math.max(1e-4, m.at[i + 1] - m.at[i])); line.push([mix(P[i][0], P[i + 1][0], f), mix(P[i][1], P[i + 1][1], f)]) }
    const soft = line.map((_, i) => { let x = 0, y = 0, w = 0; for (let k = -4; k <= 4; k++) { const q = line[Math.min(bins, Math.max(0, i + k))], g = Math.exp(-k * k / 8); x += q[0] * g; y += q[1] * g; w += g } return [x / w, y / w] as Point }), pad = 12, speed = new Float32Array((bins + pad * 2) * 2); let sum = 0; for (let t = 0; t < bins; t++) { const x = soft[t + 1][0] - soft[t][0], y = soft[t + 1][1] - soft[t][1]; speed[(t + pad) * 2] = x; speed[(t + pad) * 2 + 1] = y; sum += x * x + y * y } const k = 1.35 / Math.sqrt(sum / bins || 1); for (let i = 0; i < speed.length; i++) speed[i] *= k
    this.made = { speed, line: soft, takes: [], lifts }; this.again()
  }
  /** Lets him try the visitor's line once more: new noise, same line. */
  again() { const m = this.made; if (!m) return; m.takes = Array.from({ length: REPEATS }, () => imagine(this.mind, m.speed, Math.random)); this.reread(true) }
  reread(fresh: boolean) {
    const m = this.made; if (!m) return; const d = reread(this.mind, m.takes.slice(0, this.live.repeats), this.chips.on), pad = 12, n = m.line.length, p: Point[] = []; let x = 0, y = 0; for (let t = 0; t < n; t++) { x += d[(t + pad) * 2]; y += d[(t + pad) * 2 + 1]; p.push([x, y]) }
    // Same place and same size as the line it stands for.
    const mean = (q: Point[], k: 0 | 1) => q.reduce((s, v) => s + v[k], 0) / q.length, ax = mean(p, 0), ay = mean(p, 1), bx = mean(m.line, 0), by = mean(m.line, 1); let up = 0, low = 1e-6; for (let i = 0; i < n; i++) { up += Math.hypot(m.line[i][0] - bx, m.line[i][1] - by) ** 2; low += Math.hypot(p[i][0] - ax, p[i][1] - ay) ** 2 } const k = Math.sqrt(up / low), points = p.map(([u, v]) => [(u - ax) * k + bx, (v - ay) * k + by] as Point), stroke: Stroke = { points, at: points.map((_, i) => i / 100), lift: null, lifts: m.lifts }, at = this.clock; this.set([stroke], 0.022); if (!fresh) this.clock = Math.max(at, 0); this.onDrawn('done')
  }
  forget() { this.mine = null; this.made = null; this.chalk.mesh.visible = false; this.written = ''; this.cortex?.light(null); this.spot = null; this.onRegion(null, null) }

  /** Moves the pen on and lets the electrodes hear what they heard at that moment. */
  private write(delta: number) {
    const l = this.live, end = this.ink.length
    if (l.mode === 'dive' && l.deep > THROUGH[0]) { this.chatter(delta); this.chips.fade(delta); return }
    if (l.mode === 'think' || l.mode === 'dive') {
      if (this.written !== l.letter) this.letter(l.letter)
      if (this.clock < end) this.clock = Math.min(end, this.clock + delta * PACE); else if (!l.still) { this.rest += delta; if (this.rest > 1.7) { this.gone += delta / 0.5; this.ink.uniforms.uShow.value = clamp(1 - this.gone); if (this.gone >= 1) { this.next = (TOUR.indexOf(l.letter) + 1) % TOUR.length; this.letter(TOUR[this.next]) } } }
      this.listen(l.letter, this.take, this.mind.whole(l.letter).from, this.clock, PACE)
    } else if (l.mode === 'word' && this.wordPaths.length) {
      if (this.clock < end) this.clock = Math.min(end, this.clock + delta * 0.8)
      let k = 0; while (k < this.wordStarts.length - 1 && this.clock >= this.wordStarts[k + 1]) k++; const name = this.written.trim()[k]; if (name) this.listen(name, (this.take + k * 5) % l.repeats, this.wordPaths[k].from, this.clock - this.wordStarts[k], 0.8, k)
    }
    else if (l.mode === 'talk' && this.talkNow && this.written === 'talk') {
      const t = this.talkNow, was = Math.floor(this.clock * 100), len = this.talkLength; if (l.playing && this.clock < len) { this.clock = Math.min(len, this.clock + delta); const now = Math.floor(this.clock * 100); this.heard.fill(0); for (let i = Math.max(0, was + t.go); i < now + t.go && i < t.bins; i++) for (let e = 0; e < ELECTRODES; e++) this.heard[e] += t.counts[e * t.bins + i]; if (now > was) this.hear(delta) }
    } else if (l.mode === 'draw') {
      const m = this.mine; if (this.written !== 'draw') this.wipe(); if (m && !m.down && !this.made && (m.quiet += delta) > 0.75) this.finish()
      if (this.made && this.clock < end) { const was = Math.floor(this.clock * 100); this.clock = Math.min(end, this.clock + delta * 0.8); const now = Math.floor(this.clock * 100), k = this.made.takes[0], n = k.length / ELECTRODES; if (now > was) { this.heard.fill(0); for (let i = Math.max(0, was); i < now; i++) for (let e = 0; e < ELECTRODES; e++) if (this.chips.on[e]) this.heard[e] += k[e * n + Math.min(n - 1, i + 12)]; this.hear(delta) } }
    }
    this.chips.fade(delta)
  }
  private listen(name: string, take: number, from: number, at: number, pace: number, slot = 0) {
    const data = this.letters.get(name); if (!data || this.live.still) return
    const now = clamp(from + at * 100, 0, BINS - 1), key = slot * 1000 + now, was = this.heardTo; if (key <= was || Math.abs(key - was) > 12) { this.heardTo = key; return }
    this.heardTo = key; const a = Math.round(this.mind.bin(data, take, now - (key - was))), b = Math.round(this.mind.bin(data, take, now)); if (b <= a) return
    this.heard.fill(0); for (let e = 0; e < ELECTRODES; e++) if (this.chips.on[e]) for (let i = a + 1; i <= b; i++) this.heard[e] += this.mind.count(data, take, e, i)
    this.hear((b - a) / 100 / pace)
  }
  private talk = { letter: 0, take: 3, bin: 0, rest: false }
  /** Close to the needle everything runs at its real pace, one attempt after another. */
  private chatter(delta: number) {
    const l = this.live, c = this.talk; if (l.still) { this.pose(); return } if (c.rest !== l.resting) { c.rest = l.resting; c.bin = 0 }
    const name = c.rest ? 'rest' : TOUR[c.letter], data = this.letters.get(name); this.wantLetter(name); this.wantLetter(TOUR[(c.letter + 1) % TOUR.length]); this.wantLetter('rest'); if (!data) return
    const [a, b] = c.rest ? [55, 150] : this.mind.head.window[name]; if (c.bin < a) c.bin = a
    const from = Math.floor(c.bin); c.bin += delta * 100; const to = Math.floor(c.bin); this.heard.fill(0); for (let i = from; i < to; i++) { const bin = c.rest ? i : Math.round(this.mind.bin(data, c.take, i)); for (let e = 0; e < ELECTRODES; e++) this.heard[e] += this.mind.count(data, c.take, e, bin) }
    if (to > from) this.hear(delta); if (c.bin >= b) { c.bin = 0; c.take = (c.take + 1) % REPEATS; if (!c.rest) { c.letter = (c.letter + 1) % TOUR.length; l.letter = TOUR[c.letter]; this.onLetter(l.letter) } }
  }
  private posed = ''
  /** Moment at which the picture stands, when nothing moves. */
  stood: number | null = null
  /** Four seconds of the same recording, all at once, for people who asked for less movement. */
  private pose() {
    const rest = this.live.resting, names = rest ? ['rest'] : [...TOUR], key = `${rest}`; names.slice(0, 6).forEach(n => this.wantLetter(n)); if (this.posed === key || names.slice(0, 6).some(n => !this.letters.has(n))) return
    this.posed = key; this.heardAt.length = 0; let t = 0; for (let k = 0; t < 4; k++) { const name = names[k % Math.min(6, names.length)], data = this.letters.get(name)!, [a, b] = rest ? [55, 150] : this.mind.head.window[name]; for (let i = a; i < b && t < 4; i++, t += 0.01) for (let c = this.mind.count(data, k % REPEATS, NEEDLE, rest ? i : Math.round(this.mind.bin(data, k % REPEATS, i))); c > 0; c--) this.heardAt.push(t + c * 0.003) } this.stood = 4
  }
  private hear(seconds: number) {
    const deep = this.live.mode === 'dive' && this.live.deep > THROUGH[1]; for (let k = 0; k < this.heard[NEEDLE]; k++) { const at = this.seconds - Math.random() * seconds; this.heardAt.push(at); if (deep) this.tissue?.fire() } while (this.heardAt.length && this.heardAt[0] < this.seconds - 4) this.heardAt.shift()
    for (let e = 0; e < ELECTRODES; e++) if (this.heard[e]) { this.chips.hear(e, this.heard[e]); if (Math.random() < 0.014) this.wire.spike(e < 96 ? 0 : 1) } this.onSpikes(this.heard, seconds, deep ? NEEDLE : -1)
  }

  private paint(delta: number) {
    if (this.closed) return
    const l = this.live, gl = this.studio.gl, quick = l.still ? 1 : 0; this.seconds += delta; if (this.cortex) this.studio.fade = quick ? 1 : Math.min(1, this.studio.fade + delta / 1.1)
    const short = this.tall < 480, dive = l.mode === 'dive', wanted = shots(l.mode, this.narrow, this.opening, this.bare, short), to = dive ? between(shots('think', this.narrow, false, this.bare, short), wanted, smoothstep(0, 1, clamp(l.deep / THROUGH[1]))) : wanted, a = this.aim ??= { ...to, at: to.at.clone(), ink: [...to.ink] }, k = quick || 1 - Math.exp(-delta * (dive ? 3.4 : 1.9))
    a.far = Math.exp(mix(Math.log(a.far), Math.log(to.far), k)); for (const key of ['yaw', 'pitch', 'x', 'y'] as const) a[key] = mix(a[key], to[key], k); a.at.lerp(to.at, k); for (let i = 0; i < 4; i++) a.ink[i] = mix(a.ink[i], to.ink[i], k)
    const s = this.spin, e = quick || 1 - Math.exp(-delta * 7); s.yaw = mix(s.yaw, l.hand.yaw, e); s.pitch = mix(s.pitch, l.hand.pitch, e); s.zoom = mix(s.zoom, l.hand.zoom, e)
    const t = l.still ? 2 : this.seconds, near = clamp((Math.log(560) - Math.log(a.far)) / Math.log(560 / 100)), sway = mix(0.1, 0.02, near), yaw = a.yaw + s.yaw + sway * Math.sin(t * 0.21), pitch = clamp(a.pitch + s.pitch + sway * 0.4 * Math.sin(t * 0.17 + 1), -0.35, 1.45), far = a.far / s.zoom, c = this.camera, aspect = this.wide / this.tall
    c.position.set(-Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw)).multiplyScalar(far).add(a.at); c.up.set(0, 1, 0); c.lookAt(a.at)
    c.aspect = aspect; c.near = Math.max(1, far * 0.02); c.far = far * 6 + 400; c.updateProjectionMatrix(); c.projectionMatrix.elements[8] = -a.x; c.projectionMatrix.elements[9] = -a.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(); this.front.projectionMatrix.copy(c.projectionMatrix); this.front.projectionMatrixInverse.copy(c.projectionMatrixInverse)

    this.write(delta); this.pen(a, far, aspect, delta, t)
    const w = this.wall.uniforms; w.uAspect.value = aspect; w.uSpot.value.set(a.x, a.y, clamp(330 / far, 0.3, 1.4)); w.uNear.value = near; this.studio.begin(); this.wall.draw(gl)
    const through = dive ? smoothstep(THROUGH[0], THROUGH[1], this.depth = quick ? l.deep : mix(this.depth, l.deep, 1 - Math.exp(-delta * 5))) : (this.depth = 0); if (dive && !this.tissue && this.cortex) { this.tissue = new Tissue(this.light); this.tissue.warm(gl) }
    if (this.cortex && through < 1) { this.lit = mix(this.lit, this.spot ? 1 : 0, quick || 1 - Math.exp(-delta * 6)); this.cortex.uniforms.uLit.value = this.lit; this.lamp = mix(this.lamp, l.mode === 'draw' || l.mode === 'talk' ? 1 : l.mode === 'word' ? 0.96 : 0, quick || 1 - Math.exp(-delta * 1.7)); this.cortex.uniforms.uReach.value = this.narrow ? 8.6 : 11.5; this.cortex.uniforms.uLamp.value = Math.max(this.lamp, smoothstep(0.55, 1, near)); gl.render(this.scene, c); gl.render(this.air, this.front) }
    if (through > 0) this.tissue?.draw(gl, clamp((this.depth - THROUGH[0]) / (1 - THROUGH[0])), delta, through, aspect, [wanted.x, wanted.y], this.studio.light.height, s, l.still)
    if (this.spot) this.onRegion(null, this.toScreen(this.spot))
    film({ theatre: this, live: l, seconds: this.seconds, camera: c, aim: a, deep: this.depth, tissue: this.tissue }); this.studio.show()
  }
  /** Stands the writing in the air at its place on the screen and leads the wire to the pen. */
  private pen(a: Shot, far: number, aspect: number, delta: number, t: number) {
    const [x, y, tall, wide] = a.ink, m = this.ink.mesh, away = far * 0.86, half = TAN * away, room = (wide * half * aspect * 2) / this.block.wide, size = Math.min((tall * half * 2) / this.block.high, room), px = (x - a.x) * half * aspect, py = (y - a.y) * half
    m.position.set(px, py - size * this.block.drop, -away); m.scale.setScalar(size); const flat = this.live.mode === 'draw' ? 0 : 1; m.rotation.set(0.05 * flat * Math.sin(t * 0.33), 0.09 * flat * Math.sin(t * 0.27 + 1), 0); m.updateMatrix(); this.chalk.mesh.position.copy(m.position).setZ(-away * 1.004); this.chalk.mesh.scale.copy(m.scale); this.sheet = { x: px, y: py, size, half, aspect, ax: a.x, ay: a.y }; this.ink.uniforms.uPen.value = this.clock; this.ink.uniforms.uLift.value = this.live.mode === 'talk' ? (this.narrow ? 2.1 : 1.45) : this.live.mode === 'draw' ? 1.25 : this.live.mode === 'word' && this.narrow ? 1.3 : 1; m.visible = this.clock > 0
    const pen = this.live.mode === 'draw' && !this.made ? (this.mine?.points[this.mine.points.length - 1] ?? [0, 0]) : null, [tx, ty] = pen ?? this.ink.tip(this.clock), tip = new T.Vector3(tx, ty, 0).applyMatrix4(m.matrix); if (this.tipNow.lengthSq() === 0 || this.live.still) this.tipNow.copy(tip); else this.tipNow.lerp(tip, this.clock > 0 ? 1 - Math.exp(-delta * 40) : 1 - Math.exp(-delta * 6))
    const view = this.camera.matrixWorldInverse, up = new T.Vector3(0, 0, 0); for (const p of PLACES) up.addScaledVector(p.up, 0.5); up.normalize(); const reach = clamp(far * 0.04, 5, 17), knot = MIDDLE.clone().addScaledVector(up, reach).applyMatrix4(view), span = this.tipNow.distanceTo(knot), slack = 0.02 * Math.sin(t * 0.7)
    const over = new T.Vector3(knot.x + (this.tipNow.x - knot.x) * 0.16, knot.y + span * (0.34 + slack), knot.z + span * 0.05), last = new T.Vector3(this.tipNow.x - span * (0.16 + slack), Math.max(this.tipNow.y, over.y) + span * 0.13, this.tipNow.z - span * 0.04), r = far * 0.00125
    this.wire.lay(PLACES.map((p, i) => { const edge = new T.Vector3(i ? 1.2 : -1.2, -2, 0.1).applyMatrix4(this.chips.frames[i]), rise = edge.clone().addScaledVector(p.up, reach * 0.36); return [edge.applyMatrix4(view), rise.applyMatrix4(view), knot.clone().add(new T.Vector3((i ? 1 : -1) * r * 0.8, 0, 0)), over, last, this.tipNow.clone()] }), r); this.wire.run(this.live.still ? 0 : delta, r)
  }
  private sheet = { x: 0, y: 0, size: 1, half: 1, aspect: 1, ax: 0, ay: 0 }
  /** From the screen to the sheet the visitor writes on. */
  private onSheet(x: number, y: number): Point { const s = this.sheet; return [((x - s.ax) * s.half * s.aspect - s.x) / s.size, ((y - s.ay) * s.half - s.y) / s.size] }
  private began = 0
  private scribble(kind: 'down' | 'move' | 'up', x: number, y: number, now: number) {
    const p = this.onSheet(x, y); if (kind === 'down') { if (this.made || !this.mine) { this.wipe(); this.mine = { points: [], at: [], lifts: [], down: true, quiet: 0 }; this.began = now; this.onDrawn('drawing') } const m = this.mine!; m.down = true; m.quiet = 0; if (m.points.length) { const last = m.at[m.at.length - 1], q = m.points[m.points.length - 1], gap = Math.min(0.35, (now - this.began) / 1000 - last), hop = Math.max(0.08, Math.min(0.3, Math.hypot(p[0] - q[0], p[1] - q[1]) * 0.35)); this.began += Math.max(0, gap === 0.35 ? (now - this.began) - (last + hop) * 1000 : 0); m.lifts.push([last, last + hop]); m.points.push(p); m.at.push(last + hop); return } m.points.push(p); m.at.push(0); return }
    const m = this.mine; if (!m?.down) return; if (kind === 'up') { m.down = false; m.quiet = 0; return }
    const q = m.points[m.points.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.004) return; m.points.push(p); m.at.push(Math.max(m.at[m.at.length - 1] + 0.002, (now - this.began) / 1000)); if (m.points.length > 2) { this.chalk.write([{ points: m.points, at: m.at.map(() => 0), lift: null, lifts: m.lifts.map(([a, b]) => [m.at.findIndex(t => t >= a - 1e-6), m.at.findIndex(t => t >= b - 1e-6)] as [number, number]) }], 0.011); this.chalk.uniforms.uPen.value = 1; this.chalk.mesh.visible = true }
  }
  toScreen(p: T.Vector3): [number, number] { const v = p.clone().project(this.camera); return [((v.x + 1) / 2) * this.wide, ((1 - v.y) / 2) * this.tall] }
  private ray(x: number, y: number) { const o = new T.Vector3().setFromMatrixPosition(this.camera.matrixWorld), d = new T.Vector3(x, y, 0.5).unproject(this.camera).sub(o).normalize(); return new T.Ray(o, d) }
  private tap(x: number, y: number) {
    const ray = this.ray(x, y), e = this.chips.hit(ray)
    if (this.live.mode === 'word') { if (e >= 0) this.onElectrode(e); return }
    if (this.live.mode === 'dive' && this.live.deep > THROUGH[1]) { for (let i = 0; i < 4; i++) this.tissue?.fire(i); return }
    if (this.live.mode !== 'think' && this.live.mode !== 'dive') return
    const hit = this.cortex?.hit(ray); this.spot = hit ? hit.point.addScaledVector(hit.normal, 1.5) : null; this.cortex?.light(hit?.region ?? null); this.onRegion(e >= 0 ? 'none' : (hit?.region ?? null), this.spot ? this.toScreen(this.spot) : null)
  }
  private hands() {
    const c = this.canvas, held = new Map<number, { x: number; y: number }>(), l = this.live; let gap = 0, moved = 0, many = false
    const place = (e: PointerEvent): [number, number] => { const b = c.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2] }
    const down = (e: PointerEvent) => { if (l.mode === 'draw' && !held.size) this.scribble('down', ...place(e), performance.now()); held.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (held.size === 1) { moved = 0; many = false } else many = true; try { c.setPointerCapture(e.pointerId) } catch { /* already gone */ } }
    const move = (e: PointerEvent) => {
      const was = held.get(e.pointerId); if (!was) return
      if (l.mode === 'draw') { if (held.size === 1) this.scribble('move', ...place(e), performance.now()); held.set(e.pointerId, { x: e.clientX, y: e.clientY }); return }
      const dx = e.clientX - was.x, dy = e.clientY - was.y, soft = l.mode === 'think' ? 1 : 0.35; moved += Math.hypot(dx, dy)
      if (held.size === 1 && moved > 6) { l.hand.yaw = clamp(l.hand.yaw - (dx / this.tall) * 3 * soft, l.mode === 'think' ? -9 : -0.6, l.mode === 'think' ? 9 : 0.6); l.hand.pitch = clamp(l.hand.pitch + (dy / this.tall) * 2.4 * soft, l.mode === 'think' ? -0.85 : -0.35, l.mode === 'think' ? 0.9 : 0.4) }
      held.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) l.hand.zoom = clamp((l.hand.zoom * d) / gap, 0.75, 5); gap = d }
    }
    const up = (e: PointerEvent) => { const was = held.get(e.pointerId); held.delete(e.pointerId); gap = 0; if (l.mode === 'draw') { if (!held.size) this.scribble('up', 0, 0, performance.now()); return } if (was && moved < 7 && !many && e.type === 'pointerup') { const b = c.getBoundingClientRect(); this.tap(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2) } }
    const wheel = (e: WheelEvent) => { e.preventDefault(); l.hand.zoom = clamp(l.hand.zoom * Math.exp(-e.deltaY * 0.0014), 0.75, 5) }
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', wheel, { passive: false })
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); c.removeEventListener('wheel', wheel) }
  }
  /** For the share card: words away, picture in the middle, for one frame. */
  snapshot() {
    const { aim, bare } = this, fade = this.studio.fade, clock = this.clock; this.bare = true; this.aim = null; this.studio.fade = 1; this.clock = this.ink.length; this.paint(1e-4); const picture = this.canvas.toDataURL('image/jpeg', 0.92)
    this.aim = aim; this.bare = bare; this.studio.fade = fade; this.clock = clock; this.paint(1e-4); return picture
  }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.cortex?.dispose(); this.tissue?.dispose(); this.chips.dispose(); this.wire.dispose(); this.ink.dispose(); this.chalk.dispose(); this.wall.dispose(); this.studio.dispose() }
}
