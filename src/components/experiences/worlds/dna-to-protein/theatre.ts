/**
 * Runs the picture. Two worlds of very different size are kept going: the molecules (nanometres) and the blood
 * (thousandths of a millimetre). They stand side by side with a soft seam between them, one of them fills the page, or
 * the eye draws back out of the first into the second without a cut.
 */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Blood, CORE, STAR } from './blood'
import { FILM, madeAt, placeAt, wroteAt } from './film'
import { letterAt, LONG, outcome, START, THE_ONE } from './gene'
import { Growth } from './growth'
import { Nucleus } from './nucleus'
import { Packed } from './packed'
import { airs } from './palette'
import type { Live, StepId } from './place'
import { blend, light, Press, shine, type Air, type Seam, type Sheet } from './press'
import { Ribosome } from './ribosome'
import { GAP, GATE, HELD, YARD } from './road'
import { soft } from './strand'
import { strain } from '~/lib/frame-pace'

export type Files = { nucleus: string; pore: string; ribosome: string; blood: string }
/** Where the eye stands: around a point, turned and raised, so far away. `x` and `y` move the subject off the middle, in shares of the picture. */
export type View = { yaw: number; pitch: number; far: number; at: [number, number, number]; fov: number; x: number; y: number }
export type Frame = { width: number; height: number; tall: boolean; low: boolean; small: boolean }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Fast at first, then settling. */
const settle = (t: number) => 1 - (1 - clamp(t)) ** 3
const together = (u: number) => clamp((u - 3.27) / 0.17)
/** Seconds for a move of the eye, for the seam to cross the page, and for the way out of a cell; what the way out looks like at each moment. */
const MOVE = 1.5, SEAM = 1.1, OUT = 4.4
const out: [number, number][] = [[0, 3.7], [0.3, 3.76], [1, 4]]
/** Where the finished haemoglobin floats, seen from the ribosome. */
const AFLOAT = new T.Vector3(...YARD).add(new T.Vector3(2, 40, 16))
type Key = { u: number; view: () => View }

export class Theatre {
  readonly press: Press; readonly camera = new T.PerspectiveCamera(50, 1, 0.5, 4000); readonly scene = new T.Scene(); readonly growth = new Growth(); readonly ribosome: Ribosome; readonly nucleus: Nucleus; readonly packed: Packed; readonly blood: Blood; private second = new T.PerspectiveCamera(50, 1, 0.01, 900)
  time = 0; /** Set by a film script to hold the camera. */ held: View | null = null; blur = 0.5; onTick: (dt: number) => void = () => {}
  /** Place on the way of the molecules. */
  u = 0
  /** How much of the page belongs to the molecules: 0 none, 1 all. */
  private seam = 0; private from = 0; private goal = 0; private slide = 1
  /** What the molecules show: the gene beside the blood, or the shot. A change of that waits until they are out of sight. */
  private shows: 'gene' | 'shot' = 'gene'; private beside = 1
  /** The eye in the blood: where it came from and how far it has come. */
  private saw: View | null = null; private start: View | null = null; private come = 1; /** Seconds on the way out of the cell, or -1. */ private leaving = -1
  /** Runs the shot quickly to its end. */ hurry = false; private letter: number
  /** How far the visitor has turned the view and come closer. */
  readonly turn = { yaw: 0, pitch: 0, far: 1 }; private want = { yaw: 0, pitch: 0, far: 1 }
  private raf = 0; private last = 0; private ratio = 0; private slow = 1 / 60; private frame: Frame = { width: 1, height: 1, tall: false, low: false, small: false }; private watch: ResizeObserver; private undo: (() => void)[] = []; private fingers = new Map<number, { x: number; y: number }>()

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, files: Files, readonly live: Live) {
    this.press = new Press(canvas); shine('#5a5a9c', '#fff0cc'); this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize(); const { small } = this.frame
    this.blood = new Blood(this.growth, small); this.ribosome = new Ribosome(this.growth, files, small); this.ribosome.group.position.set(...YARD); this.nucleus = new Nucleus(this.growth, files, small); this.packed = new Packed(this.growth, files.blood, small); this.packed.group.position.copy(AFLOAT); this.scene.add(this.nucleus.group, this.ribosome.group, this.packed.group)
    this.letter = this.mark; this.shows = live.step === 'make' ? 'shot' : 'gene'; this.beside = this.shows === 'gene' ? 1 : 0; this.seam = this.goal = this.share(); this.nucleus.exchange(...this.exchanged(), true); this.tell(); this.blood.settle()
    const on = <K extends keyof HTMLElementEventMap>(name: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { canvas.addEventListener(name, f, o); this.undo.push(() => canvas.removeEventListener(name, f)) }
    on('pointerdown', e => this.down(e)); on('pointermove', e => this.move(e)); on('pointerup', e => this.up(e)); on('pointercancel', e => this.up(e)); on('wheel', e => { e.preventDefault(); this.want.far = clamp(this.want.far * Math.exp(e.deltaY * 0.0011), 0.45, 1.8) }, { passive: false })
    this.raf = requestAnimationFrame(this.run)
  }
  private resize() {
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2), small = Math.min(width, height) <= 520
    if (!this.ratio) this.ratio = small ? Math.min(dpr, 1.6) : clamp(dpr, 1.25, 1.6); this.frame = { width, height, tall: width / height < 0.9, low: height <= 510, small }; this.press.resize(width, height, this.ratio)
  }
  private place(e: PointerEvent) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  private down(e: PointerEvent) { this.canvas.setPointerCapture(e.pointerId); this.fingers.set(e.pointerId, this.place(e)) }
  private move(e: PointerEvent) {
    const old = this.fingers.get(e.pointerId), p = this.place(e); if (!old) return
    if (this.fingers.size === 2) { const [a, b] = [...this.fingers.entries()].map(([id, v]) => id === e.pointerId ? p : v), [c, d] = [...this.fingers.values()]; this.want.far = clamp(this.want.far * Math.hypot(c.x - d.x, c.y - d.y) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 0.45, 1.8) }
    else { this.want.yaw -= (p.x - old.x) * 0.0045; this.want.pitch = clamp(this.want.pitch + (p.y - old.y) * 0.0035, -0.9, 0.9) }
    this.fingers.set(e.pointerId, p)
  }
  private up(e: PointerEvent) { this.fingers.delete(e.pointerId) }

  // ---- what the page asks for
  private get mark() { return START + (this.live.step === 'free' ? this.live.at : THE_ONE) + 1 }
  /** The letter that is, or could be, another one: its place in the gene, and what stands there. */
  private exchanged(): [number, string] { const { change, step, at } = this.live, i = change?.at ?? (step === 'free' ? at : THE_ONE); return [START + i + 1, letterAt(i, change)] }
  /** The part of the page the molecules get at this step. */
  private share() { const { step } = this.live, { tall, low } = this.frame; return step === 'make' ? 1 : step === 'swap' ? tall ? 0.43 : 0.48 : step === 'free' ? tall || low ? 0 : 0.48 : 0 }
  /** A small phone held upright: the words reach far down there. */
  private get short() { return this.frame.tall && this.frame.height < 700 }
  private get close() { return this.live.step === 'open' || this.live.step === 'swap' || this.live.step === 'free' }
  /** Goes to the step that `live` names by now. */
  go(was: StepId) {
    const { live } = this; this.want.yaw = 0; this.want.pitch = 0; this.want.far = 1; this.hurry = false
    if (was === live.step) return; if (live.still) { this.leaving = -1; this.start = null; this.shows = live.step === 'make' ? 'shot' : 'gene'; this.beside = this.shows === 'gene' ? 1 : 0; this.seam = this.goal = this.share(); this.slide = 1; if (this.close) this.blood.call(); return }
    const eye = this.saw
    if (was === 'make' && !this.close && this.u > 3.45 && this.seam > 0.99) { this.leaving = 0; return }
    if (this.close && this.blood.hold < 0.5) this.blood.call()
    this.leaving = -1; if (was === 'make') { this.start = null; this.come = 1 } else { this.start = eye; this.come = 0 }
  }
  /** Is everything there that is seen from here? */
  private there(u: number) { return (u > 1.75 || this.nucleus.ready) && (u < 1.35 || u > 3.47 || this.ribosome.ready) && (u < 3.24 || u > 3.77 || this.packed.ready) && (u < 3.7 || this.blood.ready) }

  // ---- where the eye stands
  /** The way of the shot: views from one end to the other. */
  private keys: Key[] = (() => {
    const yard = (x: number, y: number, z: number): [number, number, number] => [YARD[0] + x, YARD[1] + y, YARD[2] + z], ride = (u: number, y: number): [number, number, number] => { const v = this.nucleus.rna.at((this.lead(u) - START - THE_ONE - 13) * GAP, this.p); return [v.x, v.y + y, v.z] }, tall = () => this.frame.tall, low = () => this.frame.low, float = (x: number, y: number, z: number): [number, number, number] => [AFLOAT.x + x, AFLOAT.y + y, AFLOAT.z + z], side = (n: number) => tall() ? 0 : n
    return [
      { u: 0, view: () => { const v = this.nucleus.letterAt(this.letter, this.p); return { yaw: 0.2, pitch: 0.16, far: tall() ? 15 : 12, at: [v.x, v.y - 0.3, v.z], fov: 42, x: side(0.08), y: tall() ? 0.08 : 0.04 } } },
      { u: 1, view: () => ({ yaw: 0.1, pitch: 0.06, far: tall() ? 50 : 31, at: [-0.5, 2, -1], fov: 42, x: side(0.1), y: tall() ? 0.06 : 0.02 }) },
      { u: 1.18, view: () => ({ yaw: 0.5, pitch: 0.1, far: 30, at: ride(1.18, 0), fov: 46, x: side(0.08), y: 0.02 }) },
      { u: 1.42, view: () => ({ yaw: 1.4, pitch: 0.12, far: 40, at: ride(1.42, 1), fov: 54, x: side(0.06), y: 0.02 }) },
      { u: 1.6, view: () => ({ yaw: 1.35, pitch: 0.06, far: 36, at: ride(1.6, 1), fov: 54, x: side(0.06), y: 0.02 }) },
      // Far enough out to see that several ribosomes work on one copy.
      { u: 1.82, view: () => { const [x, y, z] = ride(1.82, 0); return { yaw: 0.35, pitch: 0.14, far: tall() ? 150 : 104, at: [mix(x, YARD[0], 0.55), mix(y, YARD[1] + 4, 0.55), mix(z, YARD[2], 0.55)], fov: 44, x: side(0.08), y: 0.02 } } },
      { u: 2, view: () => ({ yaw: 0.1, pitch: 0.08, far: tall() ? 60 : 36, at: yard(0, tall() ? 1 : 1.6, -2), fov: 42, x: side(0.12), y: tall() ? 0.04 : low() ? -0.02 : 0 }) },
      { u: 3, view: () => ({ yaw: -0.3, pitch: -0.06, far: tall() ? 46 : low() ? 32 : 28, at: yard(0, -1, -2), fov: 42, x: side(0.14), y: tall() ? 0 : -0.04 }) },
      { u: 3.14, view: () => ({ yaw: 0.2, pitch: 0.05, far: 27, at: yard(0, 13, 1), fov: 42, x: side(low() ? 0.22 : 0.1), y: 0 }) },
      // With the chain on its way up, and round it while the others arrive.
      ...[[3.24, 0.24, 19], [3.29, 0.24, 15], [3.33, 0.18, 14.5], [3.37, 0.1, 15], [3.41, 0.04, 17], [3.45, 0, 21]].map(([u, yaw, far]) => ({ u, view: () => { const c = this.followed(u); return { yaw, pitch: 0.08, far: far * (tall() ? 1.35 : low() ? 1.3 : 1), at: [c.x, c.y, c.z], fov: 42, x: side(low() ? 0.26 : 0.08), y: this.short ? 0.12 : tall() ? 0.04 : low() ? 0.08 : 0 } as View } })),
      { u: 3.54, view: () => ({ yaw: 0, pitch: 0.04, far: 48, at: float(0, 0, 0), fov: 42, x: side(0.06), y: 0 }) },
      ...[0, 1, 2, 3, 4, 5].map(i => ({ u: 3.7 + i * 0.06, view: () => {
        // Pulling back from a fibre to the whole vessel: the farther away, the more the middle moves over to the vessel's own.
        const f0 = tall() ? 118 : 92, f1 = tall() ? 92e3 : 78e3, far = f0 * (f1 / f0) ** (i / 5), k = ((far - f0) / (f1 - f0)) ** 1.5, to = tall() ? [-1, 0] : [6, 0], over = (n: number) => k * n * 1000
        return { yaw: -0.16 * k, pitch: 0.1 * k, far, at: float(over(to[0] - CORE.x), over(to[1] - CORE.y), over(-1 - CORE.z)), fov: 42, x: 0, y: tall() ? 0.05 * k : -0.03 * k } as View } })),
    ]
  })()
  private p = new T.Vector3(); private q = new T.Vector3(); private c = new T.Vector3()
  /** How many letters the front of the message has come from where it is written. */
  private lead(u: number) { const { nucleus: n } = this, base = START + (Math.floor(this.ribosome.made) - 1) * 3, end = n.toYard + base + HELD * 2; return mix(Math.max(0, Math.floor(n.wrote)), end, soft((u - 1.04) / 0.86)) }
  private aim(u: number): View {
    const k = this.keys, i = clamp(k.findIndex(q => q.u > u) - 1, 0, k.length - 2) || (u >= k[k.length - 1].u ? k.length - 2 : 0), t = clamp((u - k[i].u) / (k[i + 1].u - k[i].u))
    if (t === 0) return k[i].view(); if (t === 1) return k[i + 1].view()
    const at = [k[Math.max(0, i - 1)], k[i], k[i + 1], k[Math.min(k.length - 1, i + 2)]], v = at.map(q => q.view()), d = at.map(q => q.u)
    // One smooth line through all of them that never swings past a view on its way; distances grow by shares, not by steps.
    const slope = (h0: number, s0: number, h1: number, s1: number) => s0 * s1 <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / s0 + (h1 + 2 * h0) / s1)
    const line = (a: number, b: number, c: number, e: number) => { const h = d[2] - d[1], s = (c - b) / h, m1 = d[1] > d[0] ? slope(d[1] - d[0], (b - a) / (d[1] - d[0]), h, s) : 0, m2 = d[3] > d[2] ? slope(h, s, d[3] - d[2], (e - c) / (d[3] - d[2])) : 0, q = t * t, r = q * t; return (2 * r - 3 * q + 1) * b + (r - 2 * q + t) * h * m1 + (-2 * r + 3 * q) * c + (r - q) * h * m2 }
    const of = (f: (w: View) => number) => line(f(v[0]), f(v[1]), f(v[2]), f(v[3]))
    return { yaw: of(w => w.yaw), pitch: of(w => w.pitch), far: Math.exp(of(w => Math.log(w.far))), at: [of(w => w.at[0]), of(w => w.at[1]), of(w => w.at[2])], fov: of(w => w.fov), x: of(w => w.x), y: of(w => w.y) }
  }
  private midway(a: View, b: View, t: number): View { const m = (x: number, y: number) => mix(x, y, t); return t <= 0 ? a : t >= 1 ? b : { yaw: m(a.yaw, b.yaw), pitch: m(a.pitch, b.pitch), far: Math.exp(m(Math.log(a.far), Math.log(b.far))), at: [m(a.at[0], b.at[0]), m(a.at[1], b.at[1]), m(a.at[2], b.at[2])], fov: m(a.fov, b.fov), x: m(a.x, b.x), y: m(a.y, b.y) } }
  /** The gene beside the cell. */
  private gene(): View { const { tall, low } = this.frame, v = this.nucleus.letterAt(this.letter, this.p); return { yaw: 0.12, pitch: 0.12, far: tall ? 12.5 : low ? 9.5 : 9, at: [v.x, v.y - 0.2, v.z], fov: 42, x: tall ? 0 : -0.24, y: tall ? 0.21 : low ? 0.16 : 0.09 } }
  /** The one cell this is about, or the whole vessel. */
  private near(): View {
    const { tall, low } = this.frame, { step } = this.live; if (!this.close) return this.aim(4)
    const s = this.q.copy(STAR).sub(CORE).multiplyScalar(1000).add(AFLOAT), at: [number, number, number] = [s.x, s.y, s.z]
    if (step === 'open') return { yaw: -0.1, pitch: 0.06, far: tall ? 42e3 : 25e3, at: [s.x, s.y + (tall ? 0 : 500), s.z], fov: 42, x: tall ? 0 : 0.17, y: tall ? 0.13 : 0.02 }
    if (step === 'swap') return { yaw: -0.06, pitch: 0.05, far: tall ? 43e3 : 25e3, at, fov: 42, x: tall ? 0 : 0.25, y: tall ? -0.1 : low ? 0 : 0 }
    const { short } = this; return { yaw: -0.06, pitch: 0.05, far: tall ? short ? 66e3 : 47e3 : low ? 34e3 : 27e3, at, fov: 42, x: tall ? 0 : low ? 0.24 : 0.25, y: tall ? short ? 0 : -0.03 : low ? 0.06 : -0.06 }
  }
  private eye(): View { return this.leaving >= 0 ? this.aim(this.u) : this.start ? this.midway(this.start, this.near(), settle(this.come)) : this.near() }

  private run = (now: number) => {
    this.raf = requestAnimationFrame(this.run); const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60; this.last = now
    // Draw fewer pixels when the frames come slowly.
    this.slow = mix(this.slow, strain(dt), 0.04); if (this.slow > 1 / 32 && this.ratio > 1 && this.time > 6) { this.ratio = Math.max(1, this.ratio * 0.84); this.slow = 0; this.resize() }
    this.step(dt)
  }
  step(dt: number) {
    const { live, camera, ribosome: r, nucleus: n, packed: p } = this; this.time += dt; light.uTime.value = this.time; this.letter = live.still ? this.mark : mix(this.letter, this.mark, 1 - Math.exp(-dt * 4))
    // The packed cell is a slab: seen from the side or from behind the eye would stand inside it.
    if (this.shows === 'shot' && this.u > 3.4) { this.want.yaw = clamp(this.want.yaw, -0.85, 0.85); this.want.pitch = clamp(this.want.pitch, -0.6, 0.6) }
    const t = 1 - Math.exp(-dt * 11); for (const key of ['yaw', 'pitch', 'far'] as const) this.turn[key] = live.still ? this.want[key] : mix(this.turn[key], this.want[key], t)
    this.come = Math.min(1, this.come + dt / MOVE); if (this.come >= 1) this.start = null

    // ---- how the page is shared
    const wants = live.step === 'make' ? 'shot' : 'gene', away = wants !== this.shows && !(wants === 'shot' && live.film < 0.7)
    if (!away && wants !== this.shows) this.shows = wants
    if (away && this.seam < 0.002 && this.leaving < 0) { this.shows = wants; this.beside = wants === 'gene' ? 1 : 0 }
    const goal = this.leaving >= 0 ? 1 : away ? 0 : n.ready || live.step === 'make' ? this.share() : 0; if (goal !== this.goal) { this.goal = goal; this.from = this.seam; this.slide = live.still ? 1 : 0 }
    this.slide = Math.min(1, this.slide + dt / (SEAM * Math.max(0.45, Math.abs(this.goal - this.from)))); this.seam = this.slide >= 1 ? this.goal : mix(this.from, this.goal, soft(this.slide))
    this.beside = live.still ? wants === 'gene' ? 1 : 0 : clamp(this.beside + (this.shows === 'gene' ? dt : -dt) / 1.3)

    // ---- where in the shot
    if (live.step === 'make' && this.seam > 0.6 && (live.run || this.hurry) && this.there(this.u + 0.06)) live.film = Math.min(FILM, live.film + dt * (this.hurry ? 7 : 1)); if (live.film >= FILM) { live.run = false; this.hurry = false }
    if (this.leaving >= 0) { this.leaving += dt; const s = soft(this.leaving / OUT), i = s < out[1][0] ? 0 : 1; this.u = mix(out[i][1], out[i + 1][1], (s - out[i][0]) / (out[i + 1][0] - out[i][0])); if (this.leaving >= OUT) { this.leaving = -1; this.u = 4; this.seam = this.goal = 0; this.slide = 1; this.shows = 'gene'; this.beside = 1 } }
    else this.u = this.shows === 'shot' ? placeAt(live.film) : 0
    const u = this.u, shot = this.shows === 'shot' ? live.film : 0
    n.wrote = this.leaving >= 0 ? 82 : wroteAt(shot); n.exchange(...this.exchanged(), live.still)
    r.change = live.change && outcome(live.change) !== 'none' ? live.change : null; r.open = 1; r.pace = 0; r.empty = false; r.made = u < 3.02 ? madeAt(shot) : mix(madeAt(FILM), LONG, soft((u - 3.02) / 0.15)); r.freed = u > 3.17 ? (u - 3.17) / 0.045 : -1; if (r.freed < 0) r.made = Math.min(r.made, LONG + 0.18); r.skinned = soft((u - 3.27) / 0.02)

    // ---- the two pictures
    const mixed = this.leaving >= 0 ? soft((u - 3.722) / 0.036) : 0, small = mixed < 1 && this.seam > 0.001, large = mixed > 0 || this.seam < 0.999, apart = soft(this.beside)
    if (small) {
      const view = this.held ?? (apart > 0 ? this.midway(this.aim(u), this.gene(), apart) : this.aim(u)); this.look(view, camera, 1 - 0.7 * apart); const lead = this.lead(u), focus = this.p.set(...view.at).clone()
      n.group.visible = focus.x > GATE[0] - 150 && u < 3.72; r.group.visible = focus.x < GATE[0] + 40 && u < 3.55
      n.lift = soft(1 - u / 0.4); if (n.group.visible) n.step(this.time, dt, camera, focus, lead, live.still, u < 1.04 ? this.letter : 0)
      r.late = Math.max(0, n.toYard + START + (Math.floor(r.made) - 1) * 3 + HELD * 2 - lead); if (r.group.visible) r.step(dt, this.time, camera, live.still)
      p.group.visible = u > 3.25 && u < 3.83; p.share = this.sick ? 1 : 0; p.oxygen = 0.2; p.joined = together(u); p.fill = clamp((u - 3.38) / 0.16); p.hooked = u > 3.59 ? 1 : 0; if (p.group.visible) { this.sees(view, focus); p.lay.copy(r.lay); p.step(dt, this.time, this.q.copy(r.heap).add(r.group.position).sub(AFLOAT), live.still) }
      this.far = view.far
    }
    if (large || this.time < 1) { this.tell(); this.blood.step(dt, this.second) }
    this.onTick(dt); film({ theatre: this, camera, live, time: this.time })
    this.saw = this.eye(); const over = large ? this.wide(this.held ?? this.saw) : null, under = small ? this.molecules() : null
    if (over) this.press.print(over, under, under ? mixed : 1, under && mixed <= 0 ? this.edge() : null); else if (under) this.press.print(under)
  }
  /** How much of the packed cell is in the picture, down to its far side, with some to spare for a turned view. */
  private sees(view: View, focus: T.Vector3) {
    const { turn, camera, packed } = this, half = (view.far * Math.max(1, turn.far) + 48) * Math.tan(T.MathUtils.degToRad(view.fov / 2)) * 1.12, slant = 1 / Math.max(0.3, Math.cos(turn.yaw) * Math.cos(turn.pitch))
    packed.reach.x = Math.abs(focus.x - AFLOAT.x) + half * camera.aspect * (1 + 2 * Math.abs(view.x)) * slant + 6; packed.reach.y = Math.abs(focus.y - AFLOAT.y) + half * (1 + 2 * Math.abs(view.y)) * slant + 6
  }
  private far = 10
  private get sick() { return outcome(this.live.change) === 'sickle' }
  /** Tells the blood what goes on. */
  private tell() {
    const { live, blood: b, u } = this, what = outcome(live.change), out_ = this.leaving >= 0
    b.hold = out_ ? soft((3.995 - u) / 0.05) : this.close || live.step === 'make' ? 1 : 0; b.cut = out_ ? soft((3.93 - u) / 0.06) : 0; b.face = live.step === 'swap' || live.step === 'free' ? 1 : 0; b.pale = this.close && live.step !== 'open' && (what === 'start' || what === 'stub') ? 1 : 0; b.apart = live.step === 'open' ? 1 : this.close ? 2 : 0; b.all = this.sick && this.close && live.step !== 'open'; b.malaria = live.malaria; b.pace = live.still || this.close ? 0.3 : 1
    if (live.step === 'open') { b.copies = 2; b.oxygen = 0.85; b.star = 1 } else if (this.close || live.step === 'make' || out_) { b.copies = this.sick ? 2 : 0; b.oxygen = 0.3; b.star = this.sick ? 1 : 0 } else { b.copies = live.copies; b.oxygen = live.oxygen; b.star = 0 }
  }
  /** Where the haemoglobin that is followed is by then. */
  private followed(u: number) { const { heap, group } = this.ribosome; return this.c.copy(heap).add(group.position).lerp(AFLOAT, soft(together(u))) }
  private edge(): Seam { const { tall } = this.frame, w = tall ? 0.09 : 0.11, s = mix(-0.5 - w - 0.06, 0.5 + w + 0.06, this.seam); return tall ? [0.05, 1, s, w] : [1, 0.12, s, w] }
  /** The blood, seen from the same place as the molecules: one of them is a thousandth of its length. */
  private wide(view: View): Sheet { const at = this.q.set(...view.at).sub(AFLOAT).multiplyScalar(0.001).add(CORE), v: View = { ...view, far: view.far / 1000, at: [at.x, at.y, at.z] }; this.look(v, this.second, 1); return { scene: this.blood.scene, camera: this.second, air: airs.blood, unit: 60 / (v.far * this.turn.far), focus: 60 / (60 / (v.far * this.turn.far)), blur: this.blur * (this.close && this.leaving < 0 ? this.frame.tall ? 3.6 : 2.4 : 0.8), grain: 2 } }
  private molecules(): Sheet { const far = this.far * mix(this.turn.far, 1, soft(this.beside)), full = soft((this.u - 3.4) / 0.14), air = full > 0 ? blend(airs.cell, airs.packed, full) : blend(this.air(this.camera.position.x), airs.beside, soft(this.beside)); return { scene: this.scene, camera: this.camera, air: full > 0 ? air : { ...air, from: Math.max(air.from, far * 0.9) }, unit: full > 0 ? mix(1, 60 / Math.max(far, 20), full) : 1, focus: far, blur: this.blur, grain: 1 } }
  private air(x: number): Air { const g = GATE[0]; return x > g ? blend(airs.gate, airs.nucleus, soft((x - g - 20) / 90)) : blend(airs.gate, airs.cell, soft((g - x - 10) / 90)) }
  /** `free` is how far the visitor's own turning counts here. */
  private look(view: View, camera: T.PerspectiveCamera, free: number) {
    const { frame, turn } = this, yaw = view.yaw + turn.yaw * free, pitch = clamp(view.pitch + turn.pitch * free, -1.4, 1.4), far = view.far * mix(1, turn.far, free > 0.9 ? 1 : 0), [x, y, z] = view.at
    camera.fov = view.fov; camera.aspect = frame.width / frame.height; camera.near = far * 0.05; camera.far = far * 20 + (camera === this.camera ? 900 : 60)
    camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * far, y + Math.sin(pitch) * far, z + Math.cos(yaw) * Math.cos(pitch) * far); if (camera === this.camera) this.clear(); camera.lookAt(x, y, z); camera.updateMatrixWorld()
    camera.setViewOffset(frame.width, frame.height, -view.x * frame.width, -view.y * frame.height, frame.width, frame.height); camera.updateProjectionMatrix()
  }
  /** Leads the eye round the other ribosomes on the road instead of through them. */
  private clear() { const { camera, ribosome: r } = this; if (this.u < 1.4 || this.u > 3.2) return; for (const n of r.others) { const v = this.q.copy(n.position).add(r.group.position).sub(camera.position), l = v.length() || 1, k = clamp((44 - l) / 44); if (k > 0) camera.position.addScaledVector(v, -k * k * 34 / l) } }
  /** Where on the page the letter stands that this is all about: to be tapped beside the cell, to be followed along the shot, there in the end as the amino acid it brought. */
  pin(): { x: number; y: number } | null {
    const { live, nucleus: n, ribosome: r, u } = this; let at: T.Vector3
    if (live.step === 'swap') { if (this.shows !== 'gene' || !n.sealed || Math.abs(this.seam - this.goal) > 0.12 || this.goal < 0.1) return null; at = this.c.copy(n.seal) }
    else if (live.step === 'make' && this.shows === 'shot' && this.seam > 0.9 && u < 3.2) { const reading = u > 1.86; if (reading ? !r.sealed || !r.group.visible : !n.sealed) return null; at = reading ? this.c.copy(r.seal).add(r.group.position) : this.c.copy(n.seal) }
    else return null
    const here = this.spot(at, this.camera), from = live.step + (u > 1.86) + (u > 1.86 && r.made >= THE_ONE / 3), k = Math.exp(-(this.time - this.ring.since) * 5); if (!here) return null
    // Where it goes over from one thing to the next, the mark glides instead of jumping.
    if (from !== this.ring.from) this.ring = { from, since: this.time, x: this.ring.from ? this.ring.at.x - here.x : 0, y: this.ring.from ? this.ring.at.y - here.y : 0, at: here }; else { here.x += this.ring.x * k; here.y += this.ring.y * k; this.ring.at = here }
    return here
  }
  private ring = { from: '', since: 0, x: 0, y: 0, at: { x: 0, y: 0 } }
  /** Where the followed cell is while it goes with the others, and how large, as long as the words leave room there. */
  hero(): { x: number; y: number } | null {
    const { live, blood: b, frame } = this; if ((live.step !== 'blood' && (live.step !== 'one' || frame.low)) || this.leaving >= 0 || b.hold > 0.5 || this.come < 1) return null
    const s = this.spot(this.c.copy(b.followed), this.second), top = frame.tall ? 0.34 : frame.low ? 0.52 : 0.12; if (!s || s.y < frame.height * top || s.y > frame.height * (frame.tall ? 0.76 : 0.74) || s.x > frame.width * 0.94 || s.x < frame.width * 0.05 || (!frame.tall && s.x < frame.width * 0.36 && s.y < frame.height * 0.4)) return null
    const size = 4.4 * frame.height / 2 / (Math.tan(T.MathUtils.degToRad(this.second.fov / 2)) * this.second.position.distanceTo(b.followed)); return { x: s.x, y: s.y - size }
  }
  private spot(at: T.Vector3, camera: T.Camera) { at.project(camera); const { width, height } = this.frame, x = (at.x + 1) / 2 * width, y = (1 - at.y) / 2 * height; return at.z < 1 && x > 0 && x < width && y > 0 && y < height ? { x, y } : null }
  /** True while the eye is still on its way out of the cell. */
  get out() { return this.leaving >= 0 }
  snapshot() { this.step(0); return this.canvas.toDataURL('image/jpeg', 0.92) }
  dispose() { cancelAnimationFrame(this.raf); this.watch.disconnect(); this.undo.forEach(f => f()); this.ribosome.dispose(); this.nucleus.dispose(); this.packed.dispose(); this.blood.dispose(); this.growth.dispose(); this.press.dispose() }
}
