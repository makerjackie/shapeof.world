/** Runs the picture: the clock, the camera on its one long way, the hand, and what stands where. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { Blood, CORE, STAR } from './blood'
import { BUILD_RATE, LONG, outcome, START, THE_ONE, WRITE_RATE, type Change } from './gene'
import { Growth } from './growth'
import { Nucleus } from './nucleus'
import { Packed } from './packed'
import { airs } from './palette'
import { blend, light, Press, shine, type Air, type Sheet } from './press'
import { Ribosome } from './ribosome'
import { GAP, GATE, HELD, YARD } from './road'
import { soft } from './strand'

export type Files = { nucleus: string; pore: string; ribosome: string; blood: string }
/** Where the eye stands: around a point, turned and raised, so far away. `x` and `y` move the subject off the middle, in shares of the picture. */
export type View = { yaw: number; pitch: number; far: number; at: [number, number, number]; fov: number; x: number; y: number }
export const modes = ['letters', 'copy', 'make', 'change', 'blood'] as const
export type ModeId = typeof modes[number]
export type Live = {
  mode: ModeId; started: boolean; still: boolean; /** The letter of the gene under the eye, counted from 1. */ letter: number
  /** While the chain is made: does it run, at the speed it has in life, and is the machine cut open. */ run: boolean; real: boolean; open: boolean
  change: Change; /** In the blood: changed copies of the gene, oxygen, the parasite, and whether the eye is inside a cell. */ copies: 0 | 1 | 2; oxygen: number; malaria: boolean; inside: boolean
}
export type Frame = { width: number; height: number; tall: boolean; small: boolean }
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Stations on the way, in the order of the story. */
const stops: Record<ModeId | 'inside' | 'front', number> = { letters: 0, copy: 1, make: 2, change: 3, inside: 3.7, front: 3.945, blood: 4 }
/** Seconds the way takes up to each place. */
const clock: [number, number][] = [[0, 0], [1, 3.4], [2, 9.4], [3, 12], [3.28, 16.4], [3.46, 20.6], [3.62, 24.4], [3.76, 27.2], [4, 32]]
const along = (v: number, a: 0 | 1, b: 0 | 1) => { let i = 1; while (i < clock.length - 1 && clock[i][a] < v) i++; const p = clock[i - 1], q = clock[i]; return p[b] + (q[b] - p[b]) * clamp((v - p[a]) / (q[a] - p[a])) }
const together = (u: number) => clamp((u - 3.27) / 0.17), SICKLE: Change = { at: THE_ONE, letter: 'T' }
/** Seconds one amino acid takes when slowed down, so that every step can be followed. */
export const SLOW = 6
/** Letters a second that are copied while it is slowed down. */
export const COPY = 3
/** Where the finished haemoglobin floats, seen from the ribosome. */
const AFLOAT = new T.Vector3(...YARD).add(new T.Vector3(2, 40, 16))
type Key = { u: number; view: () => View }

export class Theatre {
  readonly press: Press; readonly camera = new T.PerspectiveCamera(50, 1, 0.5, 4000); readonly scene = new T.Scene(); readonly growth = new Growth(); readonly ribosome: Ribosome; readonly nucleus: Nucleus; readonly packed: Packed; blood: Blood | null = null; private second = new T.PerspectiveCamera(50, 1, 0.01, 900)
  time = 0; /** Set by a film script to hold the camera. */ held: View | null = null; blur = 0.5; onTick: (dt: number) => void = () => {}
  /** Where on the way the eye is, and where it is going. */
  u = 0; private trip: { from: number; to: number; speed: number; t: number; long: number } | null = null; private pace = 0; private rested = 1; private far = false; private front = 0; private told = false; /** How far the eye has risen with the chain on top. */ private high = 0; private hurry = 1
  /** How far the visitor has turned the view and come closer. */
  readonly turn = { yaw: 0, pitch: 0, far: 1 }; private want = { yaw: 0, pitch: 0, far: 1 }
  private raf = 0; private last = 0; private ratio = 0; private slow = 1 / 60; private frame: Frame = { width: 1, height: 1, tall: false, small: false }; private watch: ResizeObserver; private undo: (() => void)[] = []; private fingers = new Map<number, { x: number; y: number }>()
  view!: View; private letter = 0

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, files: Files, readonly live: Live) {
    this.press = new Press(canvas); shine('#5a5a9c', '#fff0cc'); this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(host); this.resize(); const { small } = this.frame
    if (!live.started || live.mode === 'blood') this.blood = new Blood(this.growth, small)
    this.ribosome = new Ribosome(this.growth, files, small); this.ribosome.group.position.set(...YARD); this.nucleus = new Nucleus(this.growth, files, small); this.packed = new Packed(this.growth, files.blood, small); this.packed.group.position.copy(AFLOAT); this.scene.add(this.nucleus.group, this.ribosome.group, this.packed.group); this.u = stops[!live.started ? 'front' : live.mode === 'blood' && live.inside ? 'inside' : live.mode]; this.front = live.started ? 0 : 1; this.letter = live.letter
    const on = <K extends keyof HTMLElementEventMap>(name: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { canvas.addEventListener(name, f, o); this.undo.push(() => canvas.removeEventListener(name, f)) }
    on('pointerdown', e => this.down(e)); on('pointermove', e => this.move(e)); on('pointerup', e => this.up(e)); on('pointercancel', e => this.up(e)); on('wheel', e => { e.preventDefault(); this.want.far = clamp(this.want.far * Math.exp(e.deltaY * 0.0011), 0.35, 1.9) }, { passive: false })
    this.raf = requestAnimationFrame(this.run)
  }
  private resize() {
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight), dpr = Math.min(window.devicePixelRatio || 1, 2), small = Math.min(width, height) <= 520
    if (!this.ratio) this.ratio = small ? Math.min(dpr, 1.6) : clamp(dpr, 1.25, 1.6); this.frame = { width, height, tall: width / height < 0.9, small }; this.press.resize(width, height, this.ratio)
  }
  private spot(e: PointerEvent) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  private down(e: PointerEvent) { this.canvas.setPointerCapture(e.pointerId); this.fingers.set(e.pointerId, this.spot(e)) }
  private move(e: PointerEvent) {
    const old = this.fingers.get(e.pointerId), p = this.spot(e); if (!old) return
    if (this.fingers.size === 2) { const [a, b] = [...this.fingers.entries()].map(([id, v]) => id === e.pointerId ? p : v), [c, d] = [...this.fingers.values()]; this.want.far = clamp(this.want.far * Math.hypot(c.x - d.x, c.y - d.y) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 0.35, 1.9) }
    else { this.want.yaw -= (p.x - old.x) * 0.0045; this.want.pitch = clamp(this.want.pitch + (p.y - old.y) * 0.0035, -0.9, 0.9) }
    this.fingers.set(e.pointerId, p)
  }
  private up(e: PointerEvent) { this.fingers.delete(e.pointerId) }
  /** Back to where the place itself would stand. */
  straighten() { this.want.yaw = 0; this.want.pitch = 0; this.want.far = 1 }
  /** Travels to another place along the one way there is. */
  go(mode: ModeId | 'inside', now = false) {
    this.live.inside = mode === 'inside'; this.live.mode = mode === 'inside' ? 'blood' : mode; const to = stops[mode]; this.straighten()
    if (now || this.live.still) { this.u = to; this.trip = null; this.pace = 0; return }
    const from = along(this.u, 0, 1), end = along(to, 0, 1), way = Math.abs(end - from), story = this.u > 1.9 && to > 3.5 && !this.told; if (story) this.told = true
    // Asked twice, it hurries. The road from the chain to the blood is told in full once.
    if (this.trip && Math.abs(this.trip.to - end) < 0.01) { this.hurry = 5; return } this.hurry = 1; this.trip = { from, to: end, speed: this.pace, t: 0, long: Math.max(0.6, this.front ? 10 : story ? 1.4 + 0.86 * way : Math.min(8.5, 1.4 + 0.86 * way)) }
  }
  get travelling() { return !!this.trip }
  /** Is everything there that is seen from here? */
  private there(u: number) { return (u > 1.75 || this.nucleus.ready) && (u < 1.35 || u > 3.47 || this.ribosome.ready) && (u < 3.24 || u > 3.77 || this.packed.ready) && (u < 3.7 || !!this.blood?.ready) }

  /** The way: views from one end to the other. */
  private keys: Key[] = (() => {
    const yard = (x: number, y: number, z: number): [number, number, number] => [YARD[0] + x, YARD[1] + y, YARD[2] + z], ride = (u: number, back: number, y: number): [number, number, number] => { const v = this.nucleus.rna.at(this.lead(u) * GAP - back, this.p); return [v.x, v.y + y, v.z] }, tall = () => this.frame.tall, float = (x: number, y: number, z: number): [number, number, number] => [AFLOAT.x + x, AFLOAT.y + y, AFLOAT.z + z]
    return [
      { u: 0, view: () => { const v = this.nucleus.letterAt(this.letter, this.p); return { yaw: 0.42, pitch: 0.24, far: tall() ? 15 : 11.5, at: [v.x + 1.4, v.y + 0.2, v.z], fov: 42, x: tall() ? 0 : 0.1, y: tall() ? 0.04 : 0 } } },
      { u: 1, view: () => ({ yaw: 0.1, pitch: 0.06, far: tall() ? 52 : 31, at: [-0.5, 2, -1], fov: 42, x: tall() ? 0 : 0.08, y: tall() ? 0.06 : 0 }) },
      { u: 1.18, view: () => ({ yaw: 0.5, pitch: 0.1, far: 34, at: ride(1.18, 4, 0), fov: 46, x: 0, y: 0 }) },
      { u: 1.42, view: () => ({ yaw: 1.5, pitch: 0.12, far: 40, at: ride(1.42, 6, 1), fov: 56, x: 0, y: 0 }) },
      { u: 1.6, view: () => ({ yaw: 1.45, pitch: 0.06, far: 36, at: ride(1.6, 6, 1), fov: 56, x: 0, y: 0 }) },
      { u: 1.8, view: () => ({ yaw: 0.9, pitch: 0.12, far: 46, at: ride(1.8, 0, 2), fov: 48, x: 0, y: 0 }) },
      { u: 2, view: () => ({ yaw: 0.1, pitch: 0.08, far: (tall() ? 62 : 36) + this.high * 0.7, at: yard(0, (tall() ? 1 : 1.6) + this.high, -2), fov: 42, x: tall() ? 0 : 0.07, y: tall() ? 0 : -0.05 }) },
      { u: 3, view: () => ({ yaw: -0.4, pitch: -0.1, far: (tall() ? 46 : 26) + this.high, at: yard(0, -1 + this.high, -2), fov: 42, x: tall() ? 0 : 0.07, y: tall() ? -0.12 : -0.08 }) },
      { u: 3.14, view: () => ({ yaw: 0.2, pitch: 0.05, far: 27, at: yard(0, 13, 1), fov: 42, x: 0, y: 0 }) },
      // With the chain on its way up, and round it while the others arrive.
      ...[[3.24, 0.24, 19], [3.29, 0.24, 15], [3.33, 0.18, 14.5], [3.37, 0.1, 15], [3.41, 0.04, 17], [3.45, 0, 21]].map(([u, yaw, far]) => ({ u, view: () => { const c = this.followed(u); return { yaw, pitch: 0.08, far: tall() ? far * 1.35 : far, at: [c.x, c.y, c.z], fov: 42, x: 0, y: 0 } as View } })),
      { u: 3.54, view: () => ({ yaw: 0, pitch: 0.04, far: 48, at: float(0, 0, 0), fov: 42, x: 0, y: 0 }) },
      ...[0, 1, 2, 3, 4, 5].map(i => ({ u: 3.7 + i * 0.06, view: () => {
        // Pulling back from a fibre to the whole vessel: the farther away, the more the middle moves over to the vessel's own.
        const f0 = tall() ? 118 : 92, f1 = tall() ? 92e3 : 78e3, far = f0 * (f1 / f0) ** (i / 5), k = ((far - f0) / (f1 - f0)) ** 1.5, to = tall() ? [-1, 0] : [6, 0], over = (n: number) => k * n * 1000
        return { yaw: -0.16 * k, pitch: 0.1 * k, far, at: float(over(to[0] - CORE.x), over(to[1] - CORE.y), over(-1 - CORE.z)), fov: 42, x: 0, y: tall() ? 0.05 * k : -0.03 * k } as View } })),
    ]
  })()
  private p = new T.Vector3()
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
  private run = (now: number) => {
    this.raf = requestAnimationFrame(this.run); const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60; this.last = now
    // Draw fewer pixels when the frames come slowly.
    this.slow = mix(this.slow, dt, 0.04); if (this.slow > 1 / 32 && this.ratio > 1 && this.time > 6) { this.ratio = Math.max(1, this.ratio * 0.84); this.slow = 0; this.resize() }
    this.step(dt)
  }
  step(dt: number) {
    const { live, camera, ribosome: r, nucleus: n } = this; this.time += dt; light.uTime.value = this.time; this.letter = live.still ? live.letter : mix(this.letter, live.letter, 1 - Math.exp(-dt * 3))
    if (this.trip) {
      const q = this.trip, was = along(this.u, 0, 1), way = Math.sign(q.to - was) * 0.06; if (this.there(this.u + way) || this.live.still) q.t = Math.min(q.long, q.t + dt * this.hurry); const t = q.t / q.long, h = 10 * t ** 3 - 15 * t ** 4 + 6 * t ** 5; const s = mix(q.from, q.to, h) + q.speed * q.long * (t - 6 * t ** 3 + 8 * t ** 4 - 3 * t ** 5); this.u = along(s, 1, 0)
      if (dt > 0) this.pace = (s - was) / dt; if (q.t >= q.long) { this.u = along(q.to, 1, 0); this.trip = null; this.pace = 0 }
    }
    const t = 1 - Math.exp(-dt * 11); for (const key of ['yaw', 'pitch', 'far'] as const) this.turn[key] = live.still ? this.want[key] : mix(this.turn[key], this.want[key], t)
    this.front = live.started ? Math.max(0, live.still ? 0 : this.front - dt * 0.8) : 1; const { u } = this, view = this.view = this.held ?? (this.front ? this.cover(this.aim(u), soft(this.front)) : this.aim(u)); this.look(view, camera)
    const lead = this.lead(u), eye = this.p.set(...view.at), deep = u > 3.72; n.group.visible = eye.x > GATE[0] - 150 && !deep; r.group.visible = eye.x < GATE[0] + 40 && u < 3.55
    if (live.mode === 'copy' && live.still && n.wrote < 60) n.wrote = 60; if (live.mode === 'copy' && live.run) { n.wrote += dt * (n.wrote < 14 ? 22 : live.real ? WRITE_RATE : COPY); if (n.wrote > 1608) n.wrote = -20 } else if (live.mode === 'letters' && n.wrote > -26) n.wrote = live.still || n.wrote < -25.9 ? -26 : mix(n.wrote, -26, 1 - Math.exp(-dt * 4))
    n.lift = soft(1 - u / 0.4); if (n.group.visible) n.step(this.time, dt, camera, eye.clone(), lead, live.still, u < 0.45 ? this.letter : 0)
    this.work(dt); r.late = Math.max(0, n.toYard + START + (Math.floor(r.made) - 1) * 3 + HELD * 2 - lead); if (r.group.visible) r.step(dt, this.time, camera, live.still); this.inside(dt)
    this.onTick(dt); film({ theatre: this, camera, live, time: this.time })
    const mixed = this.blood?.ready ? soft((u - 3.722) / 0.036) : 0, under = mixed < 1 ? this.near(view) : null, over = mixed > 0 ? this.wide(view) : null
    if (over) this.press.print(over, under, mixed); else if (under) this.press.print(under)
  }
  /** Runs the chain back or on to amino acid `n`, quickly but in one go when it is not far. */
  rewind(n: number) { const r = this.ribosome; if (r.freed >= 0 || Math.abs(r.made - n) > 30 || this.live.still) { r.jump(n); this.back = 0 } else this.back = n }
  private back = 0
  /** What the ribosome is busy with. On the way to the blood the rest of the chain goes by quickly, let go and folds. */
  private work(dt: number) {
    const { live, ribosome: r, u } = this, what = outcome(live.change); r.open = live.open || u > 2.4 ? 1 : 0; r.empty = false; r.skinned = 0
    if (u > 3.01) {
      this.high = 0
      if (!this.far) { this.far = true; this.rested = r.freed >= 0 && !r.halted ? LONG : Math.min(r.made, LONG); r.jump(this.rested) }
      r.change = live.copies === 2 || this.front ? SICKLE : null; r.pace = 0; r.made = mix(this.rested, LONG, soft((u - 3.02) / 0.15)); r.freed = u > 3.17 ? (u - 3.17) / 0.045 : -1; if (r.freed < 0) r.made = Math.min(r.made, LONG + 0.18); r.skinned = soft((u - 3.27) / 0.02); return
    }
    if (this.far) { this.far = false; r.jump(this.rested) }
    this.high = mix(this.high, r.freed >= 0 && !r.halted ? 7 : 3 * soft((r.made - 45) / 100), live.still ? 1 : 1 - Math.exp(-dt * 1.6))
    r.change = u > 2.3 ? live.change : null; r.empty = what === 'start' && u > 2.3
    const first = live.change ? Math.floor(live.change.at / 3) + 1 : 7; r.pace = !live.run || this.trip ? 0 : live.mode === 'change' && !live.real ? (r.made < first + 1.4 ? 0.2 : Math.min(3, 0.3 + (r.made - first - 1.4) * 0.12)) : live.real ? BUILD_RATE : 1 / SLOW
    if (this.back) { r.pace = 0; const gap = this.back - r.made, by = dt * (4 + Math.abs(gap) * 5); if (Math.abs(gap) <= by) { r.made = this.back; this.back = 0 } else r.made += Math.sign(gap) * by }
    if (r.freed > 7 && dt > 0) r.jump(live.mode === 'change' ? Math.max(1, first - 1) : 1)
  }
  /** The first picture: one sickle among round cells, beside the title. */
  private cover(to: View, k: number): View {
    const { tall } = this.frame, s = this.q.copy(STAR).sub(CORE).multiplyScalar(1000).add(AFLOAT), m = (a: number, b: number) => mix(a, b, k), far = tall ? 42e3 : 25e3
    return { yaw: m(to.yaw, -0.1), pitch: m(to.pitch, 0.06), far: Math.exp(m(Math.log(to.far), Math.log(far))), at: [m(to.at[0], s.x), m(to.at[1], s.y + (tall ? 0 : 500)), m(to.at[2], s.z)], fov: 42, x: m(to.x, tall ? 0 : 0.17), y: m(to.y, tall ? 0.13 : 0.02) }
  }
  /** Everything after the chain: four become one, a cell fills up, fibres, and the blood. */
  private inside(dt: number) {
    const { live, packed: p, ribosome: r, u } = this; p.group.visible = u > 3.25 && u < 3.83; p.share = [0, 0.42, 1][live.copies]; p.oxygen = live.oxygen; p.joined = together(u); p.fill = clamp((u - 3.38) / 0.16)
    p.hooked = u > 3.59 && live.oxygen < 0.7 ? 1 : 0; if (p.group.visible) { p.lay.copy(r.lay); p.step(dt, this.time, this.q.copy(r.heap).add(r.group.position).sub(AFLOAT), live.still) }
    if (!this.blood && (u > 3 || (this.packed.ready && this.time > 5))) this.blood = new Blood(this.growth, this.frame.small)
    const b = this.blood; if (!b || u < 3.6) return
    b.copies = live.copies; b.oxygen = live.started || u < 3.9 ? live.oxygen : 0.85; b.malaria = live.malaria; b.pace = live.still ? 0.3 : live.started || u < 3.9 ? 1 : 0.4; b.hold = soft((3.995 - u) / 0.05); b.cut = soft((3.93 - u) / 0.06); b.star = live.copies === 2 && live.oxygen < 0.7 ? 1 : 0; b.step(dt, this.second)
  }
  private q = new T.Vector3(); private c = new T.Vector3()
  /** Where the haemoglobin that is followed is by then. */
  private followed(u: number) { const { heap, group } = this.ribosome; return this.c.copy(heap).add(group.position).lerp(AFLOAT, soft(together(u))) }
  /** The blood scene, seen from the same place as the molecules: one of them is a thousandth of its length. */
  private wide(view: View): Sheet { const at = this.q.set(...view.at).sub(AFLOAT).multiplyScalar(0.001).add(CORE), v: View = { ...view, far: view.far / 1000, at: [at.x, at.y, at.z] }; this.look(v, this.second); return { scene: this.blood!.scene, camera: this.second, air: airs.blood, unit: 60 / (v.far * this.turn.far), focus: 60 / (60 / (v.far * this.turn.far)), blur: this.blur * 0.8, grain: 2 } }
  private near(view: View): Sheet { const far = view.far * this.turn.far, full = soft((this.u - 3.4) / 0.14); return { scene: this.scene, camera: this.camera, air: full > 0 ? blend(airs.cell, airs.packed, full) : this.air(this.camera.position.x), unit: full > 0 ? mix(1, 60 / Math.max(far, 20), full) : 1, focus: far, blur: this.blur, grain: 1 } }
  private air(x: number): Air { const g = GATE[0]; return x > g ? blend(airs.gate, airs.nucleus, soft((x - g - 20) / 90)) : blend(airs.gate, airs.cell, soft((g - x - 10) / 90)) }
  private look(view: View, camera: T.PerspectiveCamera) {
    const { frame, turn } = this, yaw = view.yaw + turn.yaw, pitch = clamp(view.pitch + turn.pitch, -1.4, 1.4), far = view.far * turn.far, [x, y, z] = view.at
    camera.fov = view.fov; camera.aspect = frame.width / frame.height; camera.near = far * 0.05; camera.far = far * 20 + (camera === this.camera ? 900 : 60)
    camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * far, y + Math.sin(pitch) * far, z + Math.cos(yaw) * Math.cos(pitch) * far); if (camera === this.camera) this.clear(); camera.lookAt(x, y, z); camera.updateMatrixWorld()
    camera.setViewOffset(frame.width, frame.height, -view.x * frame.width, -view.y * frame.height, frame.width, frame.height); camera.updateProjectionMatrix()
  }
  /** Leads the eye round the other ribosomes on the road instead of through them. */
  private clear() { const { camera, ribosome: r } = this; if (this.u < 1.4 || this.u > 3.2) return; for (const n of r.others) { const v = this.q.copy(n.position).add(r.group.position).sub(camera.position), l = v.length() || 1, k = clamp((44 - l) / 44); if (k > 0) camera.position.addScaledVector(v, -k * k * 34 / l) } }
  snapshot() { this.step(0); return this.canvas.toDataURL('image/jpeg', 0.92) }
  dispose() { cancelAnimationFrame(this.raf); this.watch.disconnect(); this.undo.forEach(f => f()); this.ribosome.dispose(); this.nucleus.dispose(); this.packed.dispose(); this.blood?.dispose(); this.growth.dispose(); this.press.dispose() }
}
