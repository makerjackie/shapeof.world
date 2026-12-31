/** Runs the picture: the clock of the cell, the camera and the hand. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Fine } from '~/lib/fine-screen'
import { strain } from '~/lib/frame-pace'
import { barrels, Flesh, Tissue } from './flesh'
import { Glass, lens, Outline } from './glass'
import { HALF, poles, readLife, smooth, type Life, type Moment } from './life'
import { Strings } from './strings'
import { Yarn } from './yarn'
import { chart, type Chart, type Label } from './chart'
import { Round } from './catch'
import { Sea } from './sea'

export const modes = ['watch', 'rope', 'count', 'now'] as const
export type ModeId = typeof modes[number]
export type Live = { mode: ModeId; started: boolean; still: boolean; /** Place on the time slider, 0 to 1. */ at: number; playing: boolean; /** Chromosomes to be caught in this round. */ loose: number; /** Before the division, or both daughters. */ set: 'one' | 'two'; /** How far out, 0 one cell to 1 all of them. */ out: number }
export type View = { yaw: number; pitch: number; roll: number; far: number; at: [number, number, number]; fov: number; x: number; y: number }
type Frame = { width: number; height: number; tall: boolean; small: boolean }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Seconds of the cell's life for places on the slider: the few minutes in which everything comes apart get more room. */
export const stops: [number, number][] = [[0, -1200], [0.14, -120], [0.2, 60], [0.42, 640], [0.52, 1080], [0.6, 1500], [0.78, 1960], [0.88, 2300], [1, 3900]]
export const secondAt = (at: number) => { for (let i = 1; i < stops.length; i++) if (at <= stops[i][0]) { const [a, s] = stops[i - 1], [b, t] = stops[i]; return s + (t - s) * (at - a) / (b - a) } return stops[stops.length - 1][1] }
export const placeOf = (second: number) => { for (let i = 1; i < stops.length; i++) if (second <= stops[i][1]) { const [a, s] = stops[i - 1], [b, t] = stops[i]; return a + (b - a) * (second - s) / (t - s) } return 1 }

// Only the chart belongs to both the recording and the visitor's division.
// It can show a finished round, or hold an unfinished one until the visitor returns.
export function roundFor(mode: ModeId, round: Round | null) {
  if (mode === 'count' || (mode === 'rope' && round?.phase !== 'done')) return round
  return null
}

export class Theatre {
  readonly glass: Glass; readonly camera = new T.PerspectiveCamera(28, 1, 5, 260)
  readonly scenes = { far: new T.Scene(), solid: new T.Scene(), shell: new T.Scene(), light: new T.Scene() }
  life: Life | null = null; yarn: Yarn | null = null; strings: Strings | null = null
  readonly flesh: Flesh; readonly tissue = new Tissue(); readonly outline = new Outline(); readonly barrels = barrels()
  time = 0; ready = false; readyAt = 0; gone = false
  readonly turn = { yaw: 0, pitch: 0, far: 1 }; private want = { yaw: 0, pitch: 0, far: 1 }
  view: View | null = null; /** Set by a film script to hold the camera. */ held: View | null = null
  now: Moment | null = null
  round: Round | null = null; private rounds = Math.floor(Math.random() * 40); private plan: Chart | null = null; private planKey = ''; private lay = 0; private mixed = new Float32Array(0); private sea: Sea | null = null
  shown: ModeId; private veil = 1; private pointer: { x: number; y: number; side: 0 | 1 } | null = null
  /** Called every frame: poles and loose hooks on screen, in pixels, while the visitor is the rope. */
  onMarks: (poles: number[][], hooks: { id: number; x: number; y: number }[]) => void = () => {}
  onRound: () => void = () => {}
  /** Labels of the chart, on screen. */
  labels: (Label & { sx: number; sy: number })[] = []; heads: { x: number; y: number; side: number }[] = []
  onTick: (dt: number) => void = () => {}
  private raf = 0; private last = 0; private ratio = 0; private slow = 1 / 60; frame: Frame = { width: 1, height: 1, tall: false, small: false }; private fade = 0
  private watch: ResizeObserver; private undo: (() => void)[] = []; private fingers = new Map<number, { x: number; y: number }>()

  readonly live: Live; private canvas: HTMLCanvasElement; private host: HTMLElement
  constructor(canvas: HTMLCanvasElement, host: HTMLElement, url: string, live: Live) {
    this.canvas = canvas; this.host = host; this.live = live; this.shown = live.mode; this.glass = new Glass(canvas); this.measure(); const fine = !this.frame.small
    this.flesh = new Flesh(fine); this.scenes.far.add(this.tissue.mesh); this.scenes.shell.add(this.flesh.shell); this.scenes.light.add(this.flesh.light); this.scenes.solid.add(this.barrels.group)
    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize()
    const on = <K extends keyof HTMLElementEventMap>(name: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { canvas.addEventListener(name, f, o); this.undo.push(() => canvas.removeEventListener(name, f)) }
    on('pointerdown', e => this.down(e)); on('pointermove', e => this.move(e)); on('pointerup', e => this.up(e)); on('pointercancel', e => this.up(e))
    on('wheel', e => { e.preventDefault(); this.want.far = clamp(this.want.far * Math.exp(e.deltaY * 0.0011), 0.35, 1.8) }, { passive: false })
    readLife(url).then(life => {
      if (this.gone) return; this.life = life; this.yarn = new Yarn(life.chains, fine); this.strings = new Strings(this.yarn.own.uMarks.value, fine ? 1 : 0.34, fine); this.scenes.solid.add(this.yarn.group); this.scenes.light.add(this.strings.mesh); for (const scene of Object.values(this.scenes)) this.glass.gl.compile(scene, this.camera); this.ready = true
    }).catch(e => { console.error(e); this.onBroken() })
    this.raf = requestAnimationFrame(this.run)
  }
  onBroken: () => void = () => {}
  private measure() { const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight); this.frame = { width, height, tall: width <= 720 || width / height < 0.9, small: Math.min(width, height) <= 520 } }
  private fine = new Fine(0.6)
  private resize() { this.measure(); const { width, height, small } = this.frame, dpr = Math.min(window.devicePixelRatio || 1, 2); if (!this.ratio) this.ratio = small ? Math.min(dpr, 1.7) : clamp(dpr, 1.25, 1.6); this.glass.resize(width, height, this.fine.ratio(width, height, this.ratio)) }
  private spot(e: PointerEvent) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  private down(e: PointerEvent) {
    this.canvas.setPointerCapture(e.pointerId); const p = this.spot(e); this.fingers.set(e.pointerId, p)
    if (this.shown === 'rope' && this.round?.phase === 'catch' && this.fingers.size === 1) { const [a, b] = [0, 1].map(s => this.project(...this.polesNow()[s])); this.pointer = { ...p, side: Math.hypot(p.x - a.x, p.y - a.y) < Math.hypot(p.x - b.x, p.y - b.y) ? 0 : 1 }; this.round.hand.last = -1 } else this.pointer = null
  }
  private polesNow() { return poles(this.now?.time ?? 0, this.now?.half ?? HALF) }
  /** A place in the cell, in pixels on the page. */
  project(x: number, y: number, z: number) { const v = new T.Vector3(x, y, z).project(this.camera); return { x: (v.x + 1) / 2 * this.frame.width, y: (1 - v.y) / 2 * this.frame.height, z: -new T.Vector3(x, y, z).applyMatrix4(this.camera.matrixWorldInverse).z } }
  private move(e: PointerEvent) {
    const old = this.fingers.get(e.pointerId), p = this.spot(e); if (!old) return
    if (this.pointer && this.fingers.size === 1) { Object.assign(this.pointer, p); this.fingers.set(e.pointerId, p); return }
    if (this.fingers.size === 2) { const [a, b] = [...this.fingers.entries()].map(([id, v]) => id === e.pointerId ? p : v), [c, d] = [...this.fingers.values()]; this.want.far = clamp(this.want.far * Math.hypot(c.x - d.x, c.y - d.y) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 0.35, 1.8) }
    else { this.want.yaw -= (p.x - old.x) * 0.0052; this.want.pitch = clamp(this.want.pitch + (p.y - old.y) * 0.0042, -1.3, 1.2) }
    this.fingers.set(e.pointerId, p)
  }
  private up(e: PointerEvent) { this.fingers.delete(e.pointerId); this.pointer = null }
  straighten() { Object.assign(this.want, { yaw: 0, pitch: 0, far: 1 }) }

  private run = (now: number) => {
    this.raf = requestAnimationFrame(this.run); const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60; this.last = now
    if (this.ready && this.fine.tick(dt)) { this.slow = 0; this.resize() }
    // Draw fewer pixels when the frames come slowly.
    this.slow = mix(this.slow, strain(dt), 0.04); if (this.slow > 1 / 32 && !this.fine.on && this.ratio > 1 && this.time > 4 && this.ready) { this.ratio = Math.max(1, this.ratio * 0.84); this.slow = 0; this.resize() }
    this.step(dt)
  }
  /** Where the eye would like to be. */
  aim(): View {
    const { live, frame } = this, late = this.now ? smooth(60, 700, this.now.since) : 0, mode = this.shown, short = !frame.tall && frame.height < 700, flat = !frame.tall && frame.height < 450
    if (!live.started) return frame.tall ? { yaw: 0.42, pitch: 0.2, roll: 0.62, far: 74, at: [0, 0, 0], fov: 28, x: 0.03, y: 0.12 } : { yaw: 0.42, pitch: 0.2, roll: -0.16, far: 45, at: [0, 0, 0], fov: 28, x: 0.185, y: 0 }
    if (mode === 'count') {
      const c = this.plan, half = Math.tan(T.MathUtils.degToRad(14)), w = c?.width ?? 30, h = c?.height ?? 26, two = live.set === 'two', odd = two && !!c?.labels.some(l => l.count !== 2), room = frame.tall ? [0.94, odd ? 0.49 : two ? 0.55 : 0.52] : [w > 40 ? 0.66 : 0.6, flat ? 0.6 : short ? 0.64 : 0.68]
      return { yaw: 0, pitch: 0, roll: 0, far: Math.max(h / 2 / half / room[1], w / 2 / half / (frame.width / frame.height) / room[0]), at: [0, 0, 0], fov: 28, x: frame.tall ? 0 : w > 40 ? 0.135 : 0.08, y: frame.tall ? (odd ? 0.13 : two ? 0.1 : 0.06) : flat ? 0.01 : 0.02 }
    }
    if (mode === 'now') { const o = live.out ** 1.15, far = 50 * Math.exp(o * Math.log(frame.tall ? 42 : 37)); return { yaw: 0.3 * (1 - o), pitch: mix(0.2, frame.tall ? 0.62 : 0.41, Math.min(1, o * 1.6)), roll: frame.tall ? 0.4 * (1 - o) : 0, far, at: [0, 0, 0], fov: 28, x: frame.tall ? 0 : 0.08 * (1 - o), y: frame.tall ? 0.1 : -0.035 + 0.115 * o } }
    if (mode === 'rope') return frame.tall ? { yaw: 0, pitch: 0, roll: 1.36, far: 70 + 30 * late, at: [0, 0, 0], fov: 28, x: 0, y: 0.045 } : { yaw: 0, pitch: 0, roll: 0, far: (flat ? 50 : short ? 48 : 43) + 20 * late, at: [0, 0, 0], fov: 28, x: (frame.width < 1100 ? 0.1 : 0.06) + 0.06 * late, y: -0.035 }
    return frame.tall ? { yaw: 0.35, pitch: 0.16, roll: 0.75, far: 84 + 16 * late, at: [0, 0, 0], fov: 28, x: 0, y: 0.05 } : { yaw: 0.35, pitch: 0.16, roll: -0.1, far: (flat ? 62 : short ? 54 : 50) + 13 * late, at: [0, 0, 0], fov: 28, x: (frame.width < 1100 ? 0.12 : 0.06) + 0.06 * late, y: flat ? -0.09 : -0.05 }
  }
  /** Starts another cell with so many chromosomes still to be caught. */
  newRound(loose: number) { this.live.loose = loose; this.pointer = null; if (this.life) { this.round = new Round(this.life, loose, ++this.rounds); this.mine = new Set(this.round.strays); this.round.onPluck = (c, tight) => this.onPluck(c, tight) } this.onRound() }
  onPluck: (chromosome: number, tight: boolean) => void = () => {}
  private mine: ReadonlySet<number> = new Set()
  /** Which copy went where: from the round just played, or from the recorded cell. */
  private sides(): number[] { const { life, round, live } = this; if (live.set === 'one' || !life) return life!.chains.map(() => 0); if (round && round.phase === 'done') return round.sides(); return life.chains.map(c => Math.sign(this.ends![(c.start + c.waist) * 3])) }
  private ends: Float32Array | null = null

  step(dt: number) {
    const { live, camera, glass, life, yarn, strings } = this; this.time += dt; lens.uTime.value = live.still ? 0 : this.time
    if (!life || !yarn || !strings) { this.onTick(dt); return }
    this.ends ??= life.seek(life.final).at.slice()
    // One place goes under in haze before the next comes out of it. Laying the chromosomes out needs no haze.
    if (this.shown !== live.mode) {
      const smoothly = live.mode === 'count' && (this.shown === 'watch' || this.round?.phase === 'done') || this.shown === 'count' && live.mode === 'watch'
      this.veil = smoothly || live.still ? 0 : Math.max(0, this.veil - dt * 3.6)
      if (this.veil === 0) {
        this.shown = live.mode
        if (smoothly || live.still) this.veil = 1
        if (!smoothly) { this.view = null; this.lay = 0 }
        this.straighten()
        if (!smoothly) Object.assign(this.turn, this.want)
        this.round = roundFor(live.mode, this.round)
        if (!this.round) { this.mine = new Set(); this.pointer = null }
      }
    } else this.veil = Math.min(1, this.veil + dt * (live.still ? 99 : 1.8))
    if (this.shown === 'rope' && !this.round) this.newRound(live.loose)
    if (live.playing) { live.at = Math.min(1, live.at + dt / 66); if (live.at >= 1) live.playing = false }
    const mode = this.shown, played = this.round
    let m: Moment
    if (mode === 'rope' && played) { this.pull(dt); played.step(live.still && played.phase !== 'catch' ? dt * 6 : dt); m = played.now() }
    else if (mode === 'count' && played?.phase === 'done' && live.set === 'two') m = played.now()
    else if (mode === 'count') m = life.seek(live.set === 'two' ? Math.max(secondAt(live.at), life.head.released + 560) : Math.min(secondAt(live.at), life.head.released - 60))
    else if (mode === 'now') m = life.seek(secondAt(0.5 + 0.42 * (0.5 - 0.5 * Math.cos(this.time * 0.14))))
    else m = life.seek(secondAt(live.at))
    this.now = m; const t = m.time, s = m.since

    const wantLay = mode === 'count' ? 1 : 0; this.lay = live.still ? wantLay : clamp(this.lay + Math.sign(wantLay - this.lay) * dt * 0.62)
    const sorted = this.sorted(m); this.show(sorted, this.lay); this.setHand()
    if (mode === 'now' || this.sea) { this.sea ??= this.sow(); const o = mode === 'now' ? smooth(0.05, 0.4, live.out) : 0; this.sea.own.uShow.value = o; this.sea.mesh.visible = o > 0.001 }
    const wide = mode === 'now' ? live.out : 0; this.tissue.mesh.visible = wide < 0.5; lens.uBlur.value = 0.35 * (1 - smooth(0, 0.25, wide)) * (1 - 0.85 * smooth(0.3, 1, this.lay)); glass.mood.uClear.value = smooth(0.05, 0.75, this.lay)
    strings.step(live.still ? 0 : dt * (mode === 'rope' ? 26 : 14), m.held); if (this.lay > 0.98) strings.mesh.visible = false; else strings.mesh.visible = true
    if (!this.readyAt) this.readyAt = this.time; this.fade = live.still ? 1 : Math.min(1, this.fade + dt * 0.9); const seen = Math.min(this.fade, this.veil); glass.mood.uFade.value = seen * seen * (3 - 2 * seen)
    const calls = mode === 'rope' && played ? (played.phase === 'catch' ? 0.35 + 0.65 * clamp(played.left / 4) : 0) : t > 0 && s < 0 ? smooth(0, 60, t) * clamp(life.waiting(t) / 8) : 0; glass.mood.uWait.value = mix(glass.mood.uWait.value, mode === 'now' || mode === 'count' ? 0 : calls, live.still ? 1 : 1 - Math.exp(-dt * 2.5))
    const aim = this.aim(), k = 1 - Math.exp(-dt * 2.2), q = 1 - Math.exp(-dt * 11); this.view ??= { ...aim, at: [...aim.at] }
    for (const key of ['yaw', 'pitch', 'roll', 'far', 'fov', 'x', 'y'] as const) this.view[key] = live.still ? aim[key] : mix(this.view[key], aim[key], mode === 'now' && key === 'far' ? q : k)
    this.view.at = this.view.at.map((v, i) => live.still ? aim.at[i] : mix(v, aim.at[i], k)) as View['at']
    for (const key of ['yaw', 'pitch', 'far'] as const) this.turn[key] = mix(this.turn[key], this.want[key], q)
    this.look(this.held ?? this.view); this.mark(); this.onTick(dt); film({ theatre: this, camera, live, time: this.time })
    glass.print(this.scenes, camera); if (dt) this.fine.show(glass.gl)
  }
  private sow() { const sea = new Sea(this.frame.small ? 12700 : 38200); this.scenes.light.add(sea.mesh); return sea }
  /** How many cells the wide view holds. */
  get crowd() { return this.frame.small ? 12700 : 38200 }

  /** Moves the chromosomes from where they are in the cell to their places in the chart. */
  private sorted(m: Moment): Moment {
    const { life } = this; if (this.lay <= 0 || !life) { this.labels = []; return m }
    const sides = this.shown === 'count' ? this.sides() : null, key = sides ? sides.join('') + this.frame.tall : this.planKey
    if (!this.plan || key !== this.planKey) { this.plan = chart(life.chains, life.head.beads, sides!, this.frame.tall); this.planKey = key }
    if (this.mixed.length !== m.at.length) this.mixed = new Float32Array(m.at.length); const { plan, mixed } = this
    life.chains.forEach((c, i) => { const k = smooth(plan.order[i] * 0.45, plan.order[i] * 0.45 + 0.55, this.lay); for (let j = c.start * 3; j < (c.start + c.count) * 3; j++) mixed[j] = mix(m.at[j], plan.at[j], k) })
    return { ...m, at: mixed }
  }
  /** The visitor's rope follows the finger and catches the hook it touches. */
  private pull(dt: number) {
    const r = this.round!, p = this.pointer; if (!p || r.phase !== 'catch') { r.release(dt); if (r.phase !== 'catch') this.pointer = null; return }
    let best = -1, near = this.frame.tall ? 40 : 34, depth = 3.5, close = 220; const h = r.hand
    for (const c of r.strays) for (const i of [c * 2, c * 2 + 1]) { const k = r.cell.hooks[i]; if (k.held[0] + k.held[1] > 0) continue; const [x, y, z] = r.cell.hookAt(i), v = this.project(x, y, z), d = Math.hypot(v.x - p.x, v.y - p.y); if (d < close) { close = d; depth = z } }
    const v = this.plane(p.x, p.y, depth); r.reach(p.side, v.x, v.y, v.z, dt); const tip = this.project(h.x, h.y, h.z)
    for (const c of r.strays) for (const i of [c * 2, c * 2 + 1]) { const k = r.cell.hooks[i], mate = r.cell.hooks[i ^ 1].held; if (k.held[0] + k.held[1] > 0 || h.last === (i ^ 1)) continue; const [x, y, z] = r.cell.hookAt(i), q = this.project(x, y, z), d = Math.hypot(q.x - tip.x, q.y - tip.y) + (Math.abs(x - r.cell.poleX(p.side)) > Math.abs(r.cell.hookAt(i ^ 1)[0] - r.cell.poleX(p.side)) && !mate[0] && !mate[1] ? 8 : 0); if (d < near) { near = d; best = i } }
    if (best >= 0) r.tie(best, p.side)
  }
  /** The point under the finger, at a given depth in the cell. */
  private plane(x: number, y: number, z: number) { const v = new T.Vector3(x / this.frame.width * 2 - 1, 1 - y / this.frame.height * 2, 0.5).unproject(this.camera), o = this.camera.position, d = v.sub(o), f = new T.Vector3(); this.camera.getWorldDirection(f); const far = (new T.Vector3(0, 0, z).sub(o).dot(f)) / d.dot(f); return o.clone().addScaledVector(d, far) }
  private setHand() { const o = this.strings!.own, h = this.round?.hand; if (this.shown === 'rope' && h?.out) { o.uHand.value.set(h.x, h.y, h.z, h.side ? 1 : -1) } else o.uHand.value.w = 0 }
  private mark() {
    const { round, plan } = this
    if (this.shown === 'rope' && round) { const ends = this.polesNow().map(p => { const v = this.project(...p); return [v.x, v.y] }), list: { id: number; x: number; y: number }[] = []; if (round.phase === 'catch' && round.strays.length <= 12) for (const c of round.strays) for (const i of [c * 2, c * 2 + 1]) { const h = round.cell.hooks[i].held; if (h[0] + h[1] === 0) { const v = this.project(...round.cell.hookAt(i) as [number, number, number]); list.push({ id: i, x: v.x, y: v.y }) } } this.onMarks(ends, list) }
    if (plan && this.lay > 0.9 && this.shown === 'count') { this.labels = plan.labels.map(l => { const v = this.project(l.x, l.y, 0); return { ...l, sx: v.x, sy: v.y } }); this.heads = plan.heads.map(h => { const v = this.project(h.x, h.y, 0); return { x: v.x, y: v.y, side: h.side } }) } else if (this.labels.length) this.labels = []
  }
  /** Hands one moment to everything that draws. */
  private show(m: Moment, lay: number) {
    const { yarn, strings, flesh, outline } = this, t = m.time, s = m.since; if (!yarn || !strings) return
    outline.set(m.shape); yarn.set(m, this.mine)
    const catching = this.shown === 'rope' && this.round?.phase === 'catch' && this.live.loose < 46 ? 1 : 0; yarn.own.uDim.value = strings.own.uDim.value = mix(yarn.own.uDim.value, catching, 0.05)
    const packed = smooth(-1250, 260, t) * (1 - 0.72 * smooth(560, 2400, s)); yarn.own.uPack.value = mix(packed, 1, smooth(0, 0.5, lay)); yarn.own.uSwell.value = 1 + 0.12 * smooth(-200, 500, t) * (1 - smooth(300, 900, s))
    const [left, right] = poles(t, m.half), o = strings.own; o.uHalf.value = Math.abs(right[0]) < 0.01 ? 0.01 : right[0]; o.uPoleY.value = right[1]; o.uUp.value = smooth(-20, 420, t); o.uSince.value = s; o.uGive.value = (0.55 + 0.45 * smooth(-100, 300, t)) * (1 - smooth(0, 0.35, lay)); o.uAster.value = 1 - 0.55 * smooth(900, 2400, s)
    this.barrels.group.children.forEach((c, i) => c.position.set(...(i ? right : left)))
    const w = flesh.own, wide = 1 - smooth(-1100, -100, t), again = smooth(900, 2600, s); w.uWall.value = 1 - smooth(-25, 110, t); w.uNew.value = smooth(420, 980, s); w.uNest.value = m.half - 1.7 + 0.5 * smooth(600, 1500, s); w.uNestSize.value = 3.05 + 0.75 * smooth(700, 1900, s); w.uPole.value = m.half; w.uSpindle.value = smooth(-20, 300, t) * (1 - smooth(500, 1000, s)); w.uRough.value = 0.25 + 0.6 * Math.max(wide, again) + 0.5 * smooth(120, 300, s) * (1 - smooth(500, 800, s))
    const bare = 1 - smooth(0, 0.4, lay); w.uWall.value *= bare; w.uNew.value *= bare; w.uCrowd.value = bare * (this.shown === 'rope' ? 0.6 : 1); this.barrels.group.visible = lay < 0.05
    const flat = 1 - 0.13 * wide - 0.1 * again; lens.uFlat.value.set(1 / Math.sqrt(flat), flat > 0.999 ? 1 : 1 / Math.sqrt(flat), flat)
  }
  private look(view: View) {
    const { camera, frame, turn } = this, yaw = view.yaw + turn.yaw, pitch = clamp(view.pitch + turn.pitch, -1.45, 1.45), far = view.far * turn.far, [x, y, z] = view.at
    camera.fov = view.fov; camera.aspect = frame.width / frame.height; camera.near = Math.max(1, far * (this.shown === 'now' ? 0.1 : 1) - (this.shown === 'now' ? 0 : 30)); camera.far = this.shown === 'now' ? far * 6 + 130 : far + 130
    camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * far, y + Math.sin(pitch) * far, z + Math.cos(yaw) * Math.cos(pitch) * far); camera.up.set(0, 1, 0); camera.lookAt(x, y, z); camera.rotateZ(view.roll); camera.updateMatrixWorld()
    camera.setViewOffset(frame.width, frame.height, -view.x * frame.width, -view.y * frame.height, frame.width, frame.height); camera.updateProjectionMatrix(); lens.uFocus.value = far - (this.shown === 'rope' && this.round?.phase === 'catch' ? 4 : this.lay > 0.5 ? 0 : 1.2)
  }
  snapshot() { this.step(0); return this.canvas.toDataURL('image/jpeg', 0.92) }
  dispose() { this.gone = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.undo.forEach(f => f()); this.yarn?.dispose(); this.strings?.dispose(); this.flesh.dispose(); this.tissue.dispose(); this.sea?.dispose(); this.outline.dispose(); this.barrels.dispose(); this.glass.dispose() }
}
