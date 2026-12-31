/** Runs the picture: where the eye is, what time it is there, and what the visitor's hand does. */
import { film } from '~/components/experiences/world-kit/film'
import { BOX, Crossing } from './crossing'
import { dance, END, type Dance } from './dance'
import { Earth } from './earth'
import { FUTURES, future, type Future } from './odds'
import type { V3 } from './orbit'
import { turn } from './orbit'
import { Painter, type Mood, type View } from './painter'
import { Paths } from './paths'
import { add, cross, dot, frameAt, openAt, stand, unit, viewFrom, type Stand } from './stand'
import { bandAt, dustAt, greatNight, LAST_NIGHT, meltAt, slideAt, timeAt, torn, wholeAt, youngAt } from './story'
import { strain } from '~/lib/frame-pace'

export type ModeId = 'sky' | 'space' | 'odds' | 'stars' | 'photos'
export type Hand = { yaw: number; pitch: number; zoom: number }
export const still = (): Hand => ({ yaw: 0, pitch: 0, zoom: 1 })
export type Live = {
  mode: ModeId
  /** Billions of years from now. */
  time: number
  playing: boolean
  /** Sideways speed of Andromeda in the simulation, km/s. */
  across: number
  /** Sideways speed and its error on the page with many futures. */
  odds: number; error: number
  /** How many times too large the stars are drawn, as a power of ten. */
  grown: number
  hand: Hand
  still: boolean
}
export const ART = { band: '/assets/black-hole-flyby/v1/sky.webp', stars: '/assets/solar-system/v2/stars.bin' }
/** Where the Sun is when they meet, picked so that there is much to see; nobody can know the real place. */
const PHASE = 352 * Math.PI / 180
const RAD = Math.PI / 180, clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a: number, b: number, k: number) => a + (b - a) * k, smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
const damp = (a: number, b: number, rate: number, delta: number) => mix(a, b, 1 - Math.exp(-rate * delta))

export class Theatre {
  readonly painter: Painter
  dance!: Dance
  onTick: (delta: number) => void = () => {}
  /** The futures on show, in the order they were worked out. */
  futures: Future[] = []
  onOdds: () => void = () => {}
  onStars: () => void = () => {}
  crossing: Crossing | null = null
  private stand!: Stand
  private earth: Earth | null = null
  private paths: Paths | null = null
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private quality = 1
  private wide = 1
  private tall = 1
  private ratio = 1
  private light: boolean
  private seconds = 0
  private fade = 0
  private frames = 0
  private shown = ''
  private far = 0
  private spin = 0
  private drift = 0
  private closed = false
  private oddsKey = ''
  private grown = 0
  /** Years along the threads that are lit so far. */
  private thread = 0
  private passing = 0
  private watch: ResizeObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, readonly live: Live, private marks: ReadonlyMap<string, HTMLElement>) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.painter = new Painter(canvas, this.light ? 150000 : 460000, this.light ? 0.6 : 0.7); this.follow(live.across)
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit()
    this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden || this.live.mode === 'photos') { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return this.wide < 720 || this.wide / this.tall < 0.9 }
  /** Last moment of the time slider in this mode. */
  get end() { return this.live.mode === 'sky' ? LAST_NIGHT : END }
  get slide() { return slideAt(this.dance, Math.min(this.live.time, this.end), this.end) }
  timeOf(slide: number) { return timeAt(this.dance, slide, this.end) }
  /** Lets both galaxies move along the path that belongs to this sideways speed. */
  follow(across: number) { this.dance = dance(across); this.stand = stand(this.dance, PHASE, 50); this.painter.follow(this.dance) }
  /** The view from the ground needs a landscape, a photograph of the band and a list of stars. */
  private ground() {
    if (this.earth) return this.earth
    const e = this.earth = new Earth(this.painter, this.light)
    const image = new Image(); image.crossOrigin = 'anonymous'; image.onload = () => { if (!this.closed) e.hang(image) }; image.src = ART.band
    fetch(ART.stars).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('stars'))).then(b => { if (!this.closed) e.plant(new Uint8Array(b), turn) }).catch(() => {})
    return e
  }

  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height
    const budget = (this.light ? 1.15e6 : 2.7e6) * this.quality; this.ratio = Math.min(clamp(window.devicePixelRatio || 1, 1, 2), Math.sqrt(budget / (box.width * box.height)))
    this.painter.resize(Math.round(box.width * this.ratio), Math.round(box.height * this.ratio))
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    // A machine that cannot keep up gets a softer picture instead of a jerky one.
    this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); this.counted++
    if (this.counted > 60 && this.slow > 0.0225) {
      const p = this.painter, l = this.live, crowded = (l.mode === 'sky' || l.mode === 'space') && wholeAt(this.dance, l.time) < 1
      if (crowded && p.share > 0.3) p.share *= 0.72; else if (this.quality > 0.3) { this.quality *= 0.75; this.fit() }
      this.counted = 0; this.slow = 0
    }
    this.onTick(delta); this.paint(delta)
  }

  private paint(delta: number) {
    const l = this.live, p = this.painter
    if (l.mode !== this.shown) { this.shown = l.mode; this.fade = this.frames ? 0 : 1; this.far = 0; this.thread = 0 }
    this.fade = Math.min(1, this.fade + delta / 0.6); if (!l.still) this.seconds += delta
    // The first picture shows whole discs only. The single stars are made right after it.
    if (++this.frames === 3) p.crowd()
    if (l.mode === 'sky') this.sky(delta); else if (l.mode === 'space') this.space(delta); else if (l.mode === 'odds') this.chances(delta); else if (l.mode === 'stars') this.stars(delta)
  }
  /** Moves the stars to `time`. While they are still on their way, the picture waits for them. */
  private ready(time: number) { const { dance: d, painter: p } = this; return wholeAt(d, time) === 1 || p.advance(time, this.light ? 220 : 480, t => meltAt(d, t)) }
  private mood(time: number, whole = wholeAt(this.dance, time)): Mood { const d = this.dance; return { time, light: 1, young: youngAt(d, time), dust: 1, left: dustAt(d, time), near: 0.01, fade: [1, 1], whole: [whole, whole], inside: false, gain: 1, bloom: 0.085, eyes: 0, show: this.fade } }

  private sky(delta: number) {
    const l = this.live, p = this.painter, e = this.ground(), d = this.dance, time = clamp(l.time, 0, LAST_NIGHT), n = this.narrow, h = l.hand, open = openAt(d, time); e.resize()
    this.ready(time)
    const f = frameAt(this.stand, time, n ? 29 : 29, n ? 2 : 13), view = viewFrom(f, clamp((n ? 17 + 9 * open : 13.5 + 10 * open) + h.pitch, -12, 85), h.yaw, clamp((n ? 80 + 10 * open : 62 + 14 * open) / h.zoom, 14, 100), this.wide / this.tall, [0, 0])
    const own = p.place(0, time), band = bandAt(d, time), mood: Mood = { ...this.mood(time), near: 2.2, inside: true, fade: [1 - band, 1] }
    this.drift += l.playing ? delta * 0.05 : l.still ? 0 : delta * 0.004
    const air = { time, clock: this.seconds, band, centre: Math.atan2(own[1] - f.eye[1], own[0] - f.eye[0]), drift: this.drift }
    film({ view, live: l, mood, air, painter: p, frame: f, delta })
    p.clear(); e.heaven(view, f.up, air, Math.max(1, p.H / 900)); p.paint(view, mood); p.show(mood, e.ground(view, f, air, [n ? -0.10 : -0.17, 20, 2]))
    // A name goes under its galaxy while that galaxy stands alone above the horizon.
    const meet = torn(d) ? d.passes[0].time : 99, apart = time > meet + 0.045 && (d.merged === null || time < (d.passes[1]?.time ?? d.merged) - 0.05)
    const name = (id: string, at: V3, on: boolean, kpc: number) => { const to = add(at, f.eye, -1), far = Math.hypot(...to); this.mark(id, view, at, on && dot(to, f.up) > far * 0.12, Math.min(this.tall * 0.24, 20 + kpc / far / view.slope[1] * this.tall / 2)) }
    name('andromeda', p.place(1, time), time < meet - 0.35 || apart, 7); name('milkyway', own, apart && open > 0.7, 7)
  }
  private space(delta: number) {
    const l = this.live, p = this.painter, d = this.dance, time = clamp(l.time, 0, END), n = this.narrow, h = l.hand; this.ready(time)
    const a = p.place(0, time), b = p.place(1, time), gap = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), hit = torn(d) ? d.passes[0].time : 99
    // While they are far apart we look past the Milky Way towards Andromeda. When they meet, the camera draws back to hold both.
    const out = unit(add(b, a, -1)), near = !torn(d) ? 1 - smooth(130, 270, gap) : time < hit ? smooth(hit - 0.12, hit - 0.005, time) : 1 - smooth(280, 440, gap), back = (92 + Math.min(gap, 900) * 1.12 + (d.merged === null ? 55 : 85) * smooth(hit, hit + 0.16, time) - 50 * smooth((d.merged ?? 99) + 0.4, (d.merged ?? 99) + 2, time)) * (n ? 1.75 : 1)
    const goal = mix(n ? 128 : 84, back, near); this.far = this.far && !l.still ? damp(this.far, goal, 5, delta) : goal
    if (!l.still) this.spin += delta * 0.7
    const past = Math.atan2(-out[1], -out[0]) / RAD - 7, round = 40 + this.spin, yaw = past + ((round - past + 540) % 360 - 180) * near, tip = mix(Math.asin(-out[2]) / RAD + (n ? 7 : 9), 30, near)
    const loose = this.orbit([0, 0, 0], (yaw + h.yaw) * RAD, clamp(tip + h.pitch, -88, 88) * RAD, 1, 40, n ? [0, mix(-0.06, 0.06, near)] : [0.2, 0]), shoulder = add(a, loose.over, this.far * Math.tan((n ? 7 : 9) * RAD)), mid = add(a, add(b, a, -1), 0.5), at = add(shoulder, add(mid, shoulder, -1), near), view = { ...loose, eye: add(at, loose.ahead, -this.far / h.zoom) }, mood = this.mood(time)
    film({ view, live: l, mood, painter: p, delta })
    p.clear(); p.behind(view, 1.7); p.paint(view, mood); p.show(mood)
    const both = d.merged === null || time < (d.passes[1]?.time ?? d.merged) - 0.08; const under = (o: V3, kpc: number) => 14 + kpc / Math.max(1, dot(add(o, view.eye, -1), view.ahead)) / view.slope[1] * this.tall / 2; this.mark('andromeda', view, b, both, under(b, mix(12, 21, near))); this.mark('milkyway', view, a, both, under(a, mix(12, 13, near)))
    const i = Math.min(this.stand.sun.length / 3 - 1, Math.round(time / 0.002)) * 3, s = this.stand.sun; this.mark('sun', view, [s[i], s[i + 1], s[i + 2]], this.far < 420, 0)
  }
  private orbit(at: V3, yaw: number, pitch: number, far: number, fov: number, shift: [number, number]): View {
    const ahead: V3 = [-Math.cos(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch)], right: V3 = [-Math.sin(yaw), Math.cos(yaw), 0], s = Math.tan(fov * RAD / 2)
    return { eye: add(at, ahead, -far), right, over: cross(right, ahead), ahead, slope: [s * this.wide / this.tall, s], shift }
  }
  private chances(delta: number) {
    const l = this.live, p = this.painter, h = l.hand, n = this.narrow, key = `${l.odds}|${l.error}`; this.paths ??= new Paths(p.gl)
    if (key !== this.oddsKey) { this.oddsKey = key; this.futures = []; this.thread = Math.min(this.thread, 4.2) }
    if (this.futures.length < FUTURES) { const start = performance.now(); while (this.futures.length < FUTURES && performance.now() - start < 9) { const i = this.futures.length, f = future(l.odds, l.error, i); this.futures.push(f); this.paths.put(i, f) } this.onOdds() }
    this.thread = l.still ? 10 : Math.min(10, this.thread + delta * 2.3)
    // Andromeda is at the top, we are below, and paths that miss go by on the right.
    const a = p.place(0, 0), out = unit(add(p.place(1, 0), a, -1)), swing = this.sideways, side = unit(add(swing, out, -dot(swing, out))), ahead = cross(out, side), c = Math.cos(h.yaw * RAD), s = Math.sin(h.yaw * RAD), right = add([side[0] * c, side[1] * c, side[2] * c], ahead, s), deep = cross(out, right), e = (h.pitch - 24) * RAD, over = add([out[0] * Math.cos(e), out[1] * Math.cos(e), out[2] * Math.cos(e)], deep, -Math.sin(e)), front = cross(over, right)
    const slope = Math.tan(20 * RAD), far = (n ? 3700 : 2150) / h.zoom, mid = add(a, out, n ? 300 : 330), view: View = { eye: add(mid, front, -far), right, over, ahead: front, slope: [slope * this.wide / this.tall, slope], shift: n ? [-0.24, -0.18] : [0.14, -0.02] }, mood: Mood = { ...this.mood(0, 1), size: 2.6 }
    film({ view, live: l, mood, painter: p, delta })
    p.clear(); p.behind(view, 0.9); p.paint(view, mood); p.gl.bindFramebuffer(p.gl.FRAMEBUFFER, p.light.f); p.gl.viewport(0, 0, p.W, p.H)
    this.paths.draw({ ...view, eye: add(view.eye, a, -1) }, [p.W / 2, p.H / 2], this.thread, Math.max(1, p.H / 1000) * 1.5, 0.16); p.show({ ...mood, bloom: 0.12 })
    this.mark('andromeda', view, p.place(1, 0), true, n ? 40 : 48); this.mark('milkyway', view, a, true, n ? 24 : 38)
  }
  /** The way Andromeda drifts across the sky, for the camera of the page with many futures. */
  private get sideways(): V3 { const o = this.drifted ??= (() => { const x = dance(120).path, i = 1500 * 6; return [0, 1, 2].map(k => x[i + 3 + k] - x[i + k]) as V3 })(); return o }
  private drifted: V3 | null = null

  /** The page can only count the hits once the two crowds are there. */
  private meet() { const c = new Crossing(this.painter.gl); queueMicrotask(this.onStars); return c }
  private stars(delta: number) {
    const l = this.live, p = this.painter, h = l.hand, n = this.narrow, c = this.crossing ??= this.meet()
    this.grown = l.still ? l.grown : damp(this.grown, l.grown, 9, delta); if (!l.still) this.passing += delta * 2.6
    const view = this.orbit([0, 0, 0], (56 + h.yaw) * RAD, clamp(11 + h.pitch, -80, 80) * RAD, 32 / h.zoom, n ? 62 : 50, n ? [0, 0.04] : [0.08, 0]), mood = this.mood(0, 1)
    film({ view, live: l, crossing: c, painter: p, delta })
    p.clear(); p.gl.bindFramebuffer(p.gl.FRAMEBUFFER, p.light.f); p.gl.viewport(0, 0, p.W, p.H); c.draw(view, 10 ** this.grown, this.passing % (BOX.long * 2), p.H, Math.max(1, p.H / 850)); p.show({ ...mood, bloom: 0.11 })
  }

  /** Puts a name under a thing in the picture. */
  private mark(id: string, v: View, at: V3, on: boolean, by: number) {
    const el = this.marks.get(id); if (!el) return
    const d = add(at, v.eye, -1), z = dot(d, v.ahead), x = (dot(d, v.right) / z / v.slope[0] + v.shift[0] + 1) / 2 * this.wide, y = (1 - (dot(d, v.over) / z / v.slope[1] + v.shift[1] + 1) / 2) * this.tall
    const seen = on && z > 0 && x > 20 && x < this.wide - 20 && y > this.tall * (this.narrow ? 0.3 : 0.1) && y + by < this.tall * (this.live.mode === 'sky' ? 0.8 : 0.76)
    el.style.opacity = seen ? '1' : '0'; if (seen) el.style.transform = `translate(${x.toFixed(1)}px, ${(y + by).toFixed(1)}px)`
  }

  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0
    const swing = (dx: number, dy: number) => {
      const l = this.live, h = l.hand, per = l.mode === 'sky' ? (this.narrow ? 80 : 62) / h.zoom / this.tall : 0.28
      if (l.mode === 'odds') { h.yaw = clamp(h.yaw + dx * per, -70, 70); h.pitch = clamp(h.pitch + dy * per, -60, 60); return }
      h.yaw = ((h.yaw - dx * per + 540) % 360 + 360) % 360 - 180; h.pitch = clamp(h.pitch + dy * per, l.mode === 'sky' ? -12 : -118, l.mode === 'sky' ? 66 : 58)
    }
    const scale = (k: number) => { const h = this.live.hand; h.zoom = clamp(h.zoom * k, this.live.mode === 'sky' ? 0.75 : 0.4, this.live.mode === 'space' ? 5 : 4) }
    const press = (e: PointerEvent) => { down.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); gap = 0 }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId); if (!before) return
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) scale(d / gap); gap = d; return }
      swing(e.clientX - before.x, e.clientY - before.y)
    }
    const lift = (e: PointerEvent) => { down.delete(e.pointerId); gap = 0 }, wheel = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.0012)) }
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel) }
  }
  snapshot(): string | null { try { this.paint(0); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); this.painter.dispose() }
}
export { greatNight }
