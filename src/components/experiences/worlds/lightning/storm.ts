import {
  clamp,
  exposure,
  mix,
  realDuration,
  SLOW,
  smooth,
  START,
  tips,
  movedLayout,
  strokeLight,
  random,
  type Layout,
  type Site,
  type Point,
} from './model'
import { lens, personScale, project, type Lens, type SceneId } from './view'
import type { Moment } from './channel'
import type { Result, Trial } from './worker'
import { Renderer } from './renderer'
import { subscribeWorldPlayback } from '~/lib/world-playback'

type Grab = 'rod' | 'tree' | 'person'
export type Readout = {
  phase: SceneId
  winner?: Site
  tried: boolean
  held?: Grab
  lastMoved?: Grab
  history: number
}
type Grip = {
  id: number
  x: number
  y: number
  target?: Grab
  before: Layout
  time: number
  running: boolean
  moved: boolean
}
const nowAt = (p: number, q: number) => Math.abs(p - q) < 0.00001

export class Storm {
  private artist: Renderer
  private worker: Worker
  private serial = 0
  private sent = 0
  private consumed = 0
  private seed = 210
  private nextSeed = random(this.seed)
  private layout = { ...START }
  private m: Moment = {
    calm: false,
    flare: 0,
    phase: 'cloud',
    progress: 0,
    time: 0,
    power: 0,
    cloudLight: 0.85,
    flash: null,
    traces: [],
  }
  private lens: Lens = lens(1, 1, 0, 0)
  private transition = { wide: 0, zoom: 0, elapsed: 1 }
  private raf = 0
  private last = 0
  private leadIn = 0
  private hold = 0
  private playing = false
  private tried = false
  private grip?: Grip
  private observer: ResizeObserver
  private unsub: () => void
  private disposed = false
  private lastMoved?: Grab
  private result?: Site
  private demo = 0

  constructor(
    private canvas: HTMLCanvasElement,
    private calm: boolean,
    private report: (s: Readout) => void,
  ) {
    this.artist = new Renderer(canvas, this.invalidate)
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }: MessageEvent<Result>) => {
      this.consumed = data.request
      if (data.request === this.serial) {
        this.m.flash = data.flash
        if (this.m.phase === 'reach' && this.m.progress === 1) this.notify()
        this.invalidate()
      } else this.dispatch()
    }
    this.request()
    this.observer = new ResizeObserver(this.invalidate)
    this.observer.observe(canvas)
    this.unsub = subscribeWorldPlayback({ onResume: this.resume })
    document.addEventListener('visibilitychange', this.resume)
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.release)
    canvas.addEventListener('pointercancel', this.release)
    this.invalidate()
  }
  private resume = () => {
    this.last = 0
    this.invalidate()
  }
  private dispatch() {
    const trial: Trial = { request: this.serial, seed: this.seed, layout: this.layout }
    this.worker.postMessage(trial)
    this.sent = this.serial
  }
  private request() {
    ++this.serial
    if (this.sent === this.consumed) this.dispatch()
    this.invalidate()
  }
  private notify() {
    this.result =
      this.m.phase === 'reach' && this.m.progress === 1 && this.consumed === this.serial
        ? this.m.flash?.reach.joined
        : undefined
    this.report({
      phase: this.m.phase,
      winner: this.result,
      tried: this.tried,
      held: this.grip?.target,
      lastMoved: this.lastMoved,
      history: this.m.traces.length,
    })
  }
  private invalidate = () => {
    if (!this.raf && !this.disposed && !document.hidden) this.raf = requestAnimationFrame(this.tick)
  }
  private tick = (now: number) => {
    this.raf = 0
    if (document.hidden) return
    const dt = this.last ? Math.min(0.05, (now - this.last) * 0.001) : 0
    this.last = now
    const { canvas, m } = this,
      { phase } = m
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w < 1 || h < 1) return
    const tr = this.transition
    tr.elapsed = this.calm ? 1 : clamp(tr.elapsed + dt / 1.12)
    const f = smooth(tr.elapsed)
    this.lens = lens(w, h, mix(tr.wide, +(phase !== 'cloud'), f), mix(tr.zoom, +(phase === 'reach'), f))
    m.calm = this.calm
    if (phase === 'cloud' && !this.calm) m.time += dt
    if (this.demo > 0) {
      this.demo = this.calm ? 0 : Math.max(0, this.demo - dt)
      const k = smooth(1 - this.demo)
      this.layout = { ...START, rodX: mix(START.rodX, -9, k), rodHeight: mix(START.rodHeight, 15, k) }
      if (this.demo === 0) {
        this.request()
        this.playing = true
        this.leadIn = 0
      }
    }
    if (this.playing && phase !== 'cloud' && m.flash && this.serial === this.consumed) {
      if (this.leadIn > 0) this.leadIn -= dt
      else {
        const duration = SLOW[phase] * realDuration(m.flash, phase) * 1e-6
        m.progress = clamp(m.progress + dt / duration)
        if (m.progress === 1) {
          this.playing = false
          this.notify()
        }
      }
    }
    const cloud = phase === 'cloud'
    const time = m.time
    const low = 0.53 + 0.45 * Math.exp(-Math.pow((((time + 1) % 8.4) - 2.92) / 1.31, 2))
    const need = cloud ? (this.calm ? 0.85 : low) : 0.19 + 0.07 * Math.sin(time)
    m.cloudLight = exposure(m.cloudLight, need, dt, this.calm)
    const resting = phase === 'return' && m.progress === 1
    this.hold = resting ? this.hold + dt : 0
    const power = phase === 'return' ? strokeLight(m.progress, this.hold, this.calm) : 0
    const flare = phase === 'return' ? m.progress : 0
    m.flare = exposure(m.flare, flare, dt, this.calm)
    m.power = exposure(m.power, power, dt, this.calm)
    const moving =
      (cloud && !this.calm) ||
      tr.elapsed < 1 ||
      this.playing ||
      this.demo > 0 ||
      (this.calm && resting && this.hold < 1.8) ||
      !nowAt(m.flare, flare) ||
      !nowAt(m.cloudLight, need) ||
      !nowAt(m.power, power)
    this.artist.draw(this.lens, m, this.layout, moving || !!this.grip?.moved)
    if (moving) this.invalidate()
    else this.last = 0
  }
  reduce(value: boolean) {
    this.calm = value
    this.invalidate()
  }
  go(phase: SceneId) {
    this.transition = { wide: this.lens.wide, zoom: this.lens.zoom, elapsed: 0 }
    this.interruptDemo()
    this.grip = undefined
    this.m.phase = phase
    this.hold = 0
    this.m.progress = 0
    this.leadIn = this.calm ? 0 : phase === 'reach' ? 0.54 : phase === 'return' ? 0.86 : 0.12
    this.playing = phase !== 'cloud'
    this.canvas.style.cursor = phase === 'cloud' ? 'default' : 'ew-resize'
    if (phase === 'cloud') {
      this.m.traces = []
      this.tried = false
      this.lastMoved = undefined
      this.layout = { ...START }
      this.reroll()
    }
    this.notify()
    this.invalidate()
  }
  private interruptDemo() {
    if (this.demo) {
      this.demo = 0
      this.request()
    }
  }
  demonstrate() {
    this.tried = true
    this.playing = false
    this.demo = 1
    this.m.progress = 0
    this.m.traces = []
    this.notify()
    this.invalidate()
  }
  private reroll() {
    this.seed = (this.nextSeed() * 4294967296) >>> 0
    this.request()
  }
  repeat() {
    const m = this.m
    if (m.phase === 'reach' && m.flash && m.progress === 1) {
      this.tried = true
      m.traces = [m.flash.reach, ...m.traces].slice(0, 3)
    }
    this.demo = 0
    if (m.phase === 'air') m.traces = []
    if (m.phase !== 'return') this.reroll()
    this.playing = true
    this.hold = 0
    m.progress = 0
    this.leadIn = m.phase === 'return' ? 0.47 : 0
    this.notify()
    this.invalidate()
  }
  private hit(x: number, y: number): Grab | undefined {
    if (this.m.phase !== 'reach') return
    const l = this.lens
    let best = Infinity,
      target: Grab | undefined
    for (const p of tips(this.layout)) {
      if (p.site === 'tower') continue
      const a = project(l, { x: p.x, y: p.y * (p.site === 'person' ? personScale(l) : 1) })
      const r = p.site === 'tree' ? Math.max(26, l.v * 7.5) : 24
      const bottom = p.site === 'tree' ? a.y + l.v * p.y * 0.89 : l.ground
      const d = Math.hypot(a.x - x, Math.max(0, a.y - y, y - bottom))
      if (d < r && d < best) {
        target = p.site as Grab
        best = d
      }
    }
    return target
  }
  private local(e: PointerEvent): Point {
    const box = this.canvas.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }
  private down = (e: PointerEvent) => {
    if (this.m.phase === 'cloud' || this.grip || e.button !== 0) return
    const { x, y } = this.local(e),
      target = this.hit(x, y)
    this.canvas.setPointerCapture(e.pointerId)
    this.interruptDemo()
    this.grip = {
      id: e.pointerId,
      target,
      x,
      y,
      before: this.layout,
      time: this.m.progress,
      running: this.playing,
      moved: false,
    }
    this.playing = false
    this.canvas.style.cursor = 'grabbing'
    this.notify()
    this.invalidate()
  }
  private move = (e: PointerEvent) => {
    const { x, y } = this.local(e),
      g = this.grip,
      l = this.lens
    if (!g) {
      if (this.m.phase !== 'cloud') this.canvas.style.cursor = this.hit(x, y) ? 'grab' : 'ew-resize'
      return
    }
    if (e.pointerId !== g.id) return
    const dx = x - g.x,
      dy = y - g.y
    if (!g.moved && Math.hypot(dx, dy) < 3) return
    g.moved = true
    if (g.target) {
      const next = movedLayout(g.before, g.target, dx / l.v, dy / l.v)
      if ((Object.keys(next) as (keyof Layout)[]).every((key) => next[key] === this.layout[key])) return
      this.tried = true
      this.lastMoved = g.target
      this.m.traces = []
      this.layout = next
      this.m.progress = 0.64
      this.request()
    } else {
      const d = Math.abs(dx) >= Math.abs(dy) ? dx / l.width : dy / l.height
      this.m.progress = clamp(g.time + d * 1.52)
    }
    this.notify()
    this.invalidate()
  }
  private release = (e: PointerEvent) => {
    const g = this.grip
    if (!g || e.pointerId !== g.id) return
    this.grip = undefined
    this.canvas.style.cursor = g.target ? 'grab' : 'ew-resize'
    if (g.target && g.moved) {
      this.m.progress = 0.04
      this.leadIn = 0
      this.playing = true
    } else if (!g.moved) {
      if (g.time === 1) {
        this.m.progress = 0
        this.leadIn = this.m.phase === 'return' ? 0.47 : 0
      }
      this.playing = !g.running
    }
    this.notify()
    this.invalidate()
  }
  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.worker.terminate()
    this.observer.disconnect()
    this.unsub()
    document.removeEventListener('visibilitychange', this.resume)
    this.canvas.removeEventListener('pointerdown', this.down)
    this.canvas.removeEventListener('pointermove', this.move)
    this.canvas.removeEventListener('pointerup', this.release)
    this.canvas.removeEventListener('pointercancel', this.release)
    this.artist.dispose()
  }
}
