/** Runs the picture: which scene is on, what the visitor's hand does, and how sharp the machine can afford to be. */
import * as T from 'three'
import { film } from '~/components/experiences/world-kit/film'
import { still, Store, type Act, type Files, type Hand, type Moment, type Tools } from './act'
import { BurnAct, ClimbAct, CoastAct, OrbitAct, StageAct } from './acts-earth'
import { EntryAct } from './acts-entry'
import { HomeAct, MeetAct } from './acts-return'
import { PadAct } from './launch'
import { viewTurn, MoonAct, SiteAct } from './acts-moon'
import { PartsAct, stopAt } from './acts-parts'
import { handover, type Flight } from './lander'
import { clamp, mix, RAD } from './math'
import { chapterAt, chapters, clockAt, LANDED, type ChapterId } from './mission'
import { newBodies, PICTURES, Planets } from './planets'
import { Stage } from './stage'
import { strain } from '~/lib/frame-pace'

export type ModeId = 'ride' | 'fly' | 'apart'
export type Live = {
  mode: ModeId
  /** The first picture, before the visitor sets off. */
  open: boolean
  tracking: boolean
  tower: boolean
  detail: boolean
  slowMotion: boolean
  /** Place on the ride, 0 to 1. */
  ride: number
  /** Which part comes off next, 0 to 1. */
  strip: number
  hand: Hand
  playing: boolean
  still: boolean
  flight: Flight | null
  /** The visitor has taken the controls. */
  flying: boolean
  demo: boolean
  aided: boolean
}
type Scene = 'open' | ChapterId | 'fly' | 'apart'

export class Theatre {
  readonly stage: Stage
  readonly tools: Tools
  /** The previous frame stays up when the next scene is not ready. */
  private waiting = 0
  onBuffer: (state: 'ready' | 'loading' | 'slow') => void = () => {}
  onTick: (delta: number) => void = () => {}
  private acts = new Map<Scene, Act>()
  private light: boolean
  private planets: Planets
  private raf = 0
  private last = 0
  private slow = 0
  private counted = 0
  private lastPaint = ''
  private steady = 0
  private crisp = false
  private warm = false
  private quality = 1
  private wide = 1
  private tall = 1
  private alive = 0
  private scene: Scene | '' = ''
  private closed = false
  private watch: ResizeObserver
  private stopHands: () => void

  constructor(private canvas: HTMLCanvasElement, private host: HTMLElement, files: Files, readonly live: Live) {
    this.light = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600
    this.stage = new Stage(canvas, this.light); this.stage.fade = 0; this.planets = new Planets(this.light)
    this.tools = { store: new Store(this.stage, this.planets, files, this.light), stage: this.stage, planets: this.planets, bodies: newBodies() }
    void fetch(PICTURES.stars).then(a => a.ok ? a.arrayBuffer() : Promise.reject(new Error('stars'))).then(data => { if (!this.closed) { this.planets.plant(new Uint8Array(data)); this.tools.store.revision++ } }).catch(() => {})
    this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(host); this.stopHands = this.hands(); this.fit(); this.last = performance.now()
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); if (document.hidden) { this.last = now; return } this.step(now) }
    this.raf = requestAnimationFrame(loop)
  }
  get narrow() { return !this.short && (this.wide < 720 || this.wide / this.tall < 0.9) }
  get short() { return this.tall <= 510 && this.wide > this.tall }
  /** The scene on show has everything it needs. */
  get ready() { const s = this.now(); return this.act(s).ready }
  get site() { return this.act('fly') as SiteAct }
  /** What the visitor's hands do in the cabin: stick to the right, stick forward, engine. Follows the way the eye looks. */
  steer(right: number, ahead: number, burn: boolean) { const a = this.live.hand.yaw * RAD - viewTurn(this.narrow), p = this.site.input, x = -ahead, z = -right; p.x = x * Math.cos(a) + z * Math.sin(a); p.z = z * Math.cos(a) - x * Math.sin(a); p.burn = burn }

  private now(): Scene { const l = this.live; return l.mode === 'ride' ? (l.open ? 'open' : chapterAt(l.ride).chapter.id) : l.mode }
  /** Scenes are built the first time they are needed. */
  private act(s: Scene): Act {
    const own = this.acts.get(s); if (own) return own
    const t = this.tools
    const make = (key: Scene): Act => {
      switch (key) {
        case 'open': return this.act('pad')
        case 'pad': return new PadAct(t)
        case 'climb': return new ClimbAct(t)
        case 'stage': return new StageAct(t)
        case 'orbit': return new OrbitAct(t)
        case 'tli': return new BurnAct(t)
        case 'coast': return new CoastAct(t)
        case 'moon': return new MoonAct(t)
        case 'land': return new SiteAct(t)
        case 'fly':
        case 'lift': return this.act('land')
        case 'meet': return new MeetAct(t)
        case 'home': return new HomeAct(t)
        case 'entry': return new EntryAct(t)
        case 'apart': return new PartsAct(t)
      }
    }
    const made = make(s)
    this.acts.set(s, made); return made
  }

  private fit() {
    const box = this.host.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return
    this.wide = box.width; this.tall = box.height; this.lastPaint = ''
    // Reduce from the actual full-size buffer. On a small display even a
    // reduced pixel budget may still exceed the device's full resolution.
    const budget = this.light ? 1.35e6 : 3e6
    const full = Math.min(clamp(window.devicePixelRatio || 1, 1.5, 2), Math.sqrt(budget / (box.width * box.height)))
    this.stage.resize(box.width, box.height, full * (this.crisp ? 1 : Math.sqrt(this.quality)))
  }
  private step(now: number) {
    const delta = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (delta <= 0) return
    const l = this.live
    if (this.ready) this.onTick(delta)
    // A paused photograph only needs repainting after the user moves, the frame
    // changes size, or an optional texture arrives. Do keep the next scene warm.
    const idle = l.mode === 'fly'
      ? !!l.flight && (!l.flying || (l.flight.state !== 'flying' && l.flight.since > 6))
      : l.open ? l.still : !l.playing
    const filmActive = '__film' in globalThis
    if (idle && this.stage.fade === 1 && !filmActive) {
      const key = [this.now(), l.flight?.state, l.flight?.time, l.ride, l.strip, l.tracking, l.tower, l.detail, l.hand.yaw, l.hand.pitch, l.hand.zoom, this.tools.store.revision].join('/')
      if (this.lastPaint === key && this.waiting === 0) {
        this.steady += delta
        // Once the playhead stops moving, resolve one sharp still even if playback
        // needed a smaller buffer. Keep the measured playback budget for resume.
        if (this.steady < 0.32 || this.quality === 1 || this.crisp) { this.prepare(); return }
        this.crisp = true
        this.fit()
      } else this.steady = 0
      this.lastPaint = key
    } else {
      this.lastPaint = ''
      if (this.crisp) { this.crisp = false; this.fit() }
    }
    // Exclude downloads, tab switching and the first shader compilations.
    if (this.waiting === 0 && !idle && this.stage.fade >= 1) {
      this.slow = mix(this.slow || strain(delta), strain(delta), 0.05); this.counted++
      // Keep brief, hot close-ups (F-1 engines and the reentry plasma) at
      // full size above 32 fps. Reallocating the render targets mid-shot
      // costs more than a few marginally slower frames.
      const frameBudget = this.scene === 'pad' || this.scene === 'entry' ? 1 / 32 : .026
      if (this.counted > (this.slow > .065 ? 24 : 80) && this.slow > frameBudget && this.quality > 0.3) {
        this.quality = Math.max(.3, this.quality * .72); this.counted = 0; this.slow = 0; this.fit()
      }
    }
    this.paint(delta, idle)
  }
  private paint(delta: number, idle: boolean) {
    const l = this.live, { stage } = this, s = this.now(), act = this.act(s)
    if (s !== this.scene) {
      const from = this.scene
      if (from && this.act(from) !== act) this.act(from).leave?.()
      // Cut directly between adjacent cameras. The previous picture stays up during a fetch.
      if (!from) stage.fade = 0
      this.scene = s
      this.warm = false
      // The last scene ran smoothly, so this one may try a sharper picture again.
      if (this.quality < 1 && this.slow > 0 && this.slow < 0.0176) { this.quality = Math.min(1, this.quality / 0.72); this.fit() }
      this.counted = 0; this.slow = 0
    }
    if (!l.still && (s === 'open' || s === 'fly' || l.playing)) this.alive += delta * (l.mode === 'ride' && l.slowMotion ? 0.25 : 1)
    if (!act.ready) {
      const before = this.waiting
      this.waiting += delta
      if (before < 0.55 && this.waiting >= 0.55) this.onBuffer('loading')
      if (before < 9 && this.waiting >= 9) this.onBuffer('slow')
      return
    }
    if (this.waiting >= 0.55) this.onBuffer('ready')
    this.waiting = 0; stage.fade = Math.min(1, stage.fade + delta / 0.6)
    const site = s === 'fly' || s === 'land' || s === 'lift' ? this.site : null; if (site) { if (s === 'fly' && !l.flight) l.flight = handover(); const f = s === 'fly' ? l.flight : null; if (site.flight !== f) site.restart(f, l.aided); if (f && l.flying) site.step(delta, l.demo, l.aided) }
    if (act instanceof PartsAct) act.stop = stopAt(l.strip)
    const at = s === 'open' || l.mode !== 'ride' ? 0 : chapterAt(l.ride).seconds, get = s === 'open' ? -12 : l.mode === 'ride' ? clockAt(l.ride) : LANDED
    // Seen from the Moon the lights of the cities are far too faint.
    this.planets.uniforms.uAirglow.value = s === 'home' || s === 'entry' ? 1 : 0
    this.planets.uniforms.uNightGain.value = s === 'open' || s === 'moon' || s === 'coast' ? 0 : 1
    stage.begin()
    act.frame({ at, get, delta, alive: this.alive, tracking: l.tracking, detail: l.detail, tower: s === 'pad' && l.tower, short: l.mode === 'ride' && this.short, compact: this.tall < 705, hand: l.hand, narrow: this.narrow, aspect: this.wide / this.tall, calm: l.still || (s === 'fly' && idle), placed: near => film({ camera: near.camera, near, live: l, at, get, stage, bodies: this.tools.bodies, delta }) })
    stage.show(); this.prepare()
  }
  /** Fetches what the next part of the ride needs while this one plays. */
  private prepare() {
    if (this.warm || this.stage.fade < 1 || this.live.mode !== 'ride') return
    const i = this.live.open ? -1 : chapters.findIndex(c => c.id === this.scene)
    const next = chapters[i + 1]
    if (!next) { this.warm = true; return }
    const upcoming = this.act(next.id)
    const prepared = upcoming.prepare?.(3) ?? upcoming.ready
    this.warm = prepared && (upcoming.prime?.() ?? true)
  }

  onViewChange = () => {}
  releaseView = () => {}
  private hands() {
    const { canvas } = this, down = new Map<number, { x: number; y: number }>(); let gap = 0
    const scale = (k: number) => { const h = this.live.hand; h.zoom = clamp(h.zoom * k, 0.6, 2.4) }
    const press = (e: PointerEvent) => { down.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); gap = 0 }
    const move = (e: PointerEvent) => {
      const before = down.get(e.pointerId); if (!before) return
      down.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (gap) scale(d / gap); gap = d; return }
      const h = this.live.hand; h.yaw = ((((h.yaw - (e.clientX - before.x) * 0.3) + 540) % 360) + 360) % 360 - 180; h.pitch = clamp(h.pitch + (e.clientY - before.y) * 0.25, -80, 80)
    }
    const lift = (e: PointerEvent) => { if (!down.delete(e.pointerId)) return; gap = 0; if (!down.size) this.onViewChange() }, wheel = (e: WheelEvent) => { e.preventDefault(); scale(Math.exp(-e.deltaY * 0.0012)); this.onViewChange() }
    this.releaseView = () => {
      for (const id of down.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
      down.clear()
      gap = 0
    }
    canvas.addEventListener('lostpointercapture', lift)
    window.addEventListener('blur', this.releaseView)
    canvas.addEventListener('pointerdown', press); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', wheel, { passive: false })
    return () => { window.removeEventListener('blur', this.releaseView); canvas.removeEventListener('lostpointercapture', lift); canvas.removeEventListener('pointerdown', press); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', lift); canvas.removeEventListener('pointercancel', lift); canvas.removeEventListener('wheel', wheel) }
  }
  /** Which picture is being shown, for checks. */
  get report() { return { scene: this.scene, quality: this.crisp ? 1 : this.quality, ready: this.ready, size: `${this.canvas.width}x${this.canvas.height}` } }
  snapshot(): string | null { try { this.paint(0, false); return this.canvas.toDataURL('image/jpeg', 0.92) } catch { return null } }
  dispose() { this.closed = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.stopHands(); for (const a of new Set(this.acts.values())) a.dispose(); this.tools.store.dispose(); this.planets.dispose(); this.stage.dispose() }
}
export { still }
