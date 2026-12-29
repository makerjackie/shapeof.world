import { camera, grab, interpolate, unproject, type View } from './camera'
import { clamp, lightsAt, SIDEREAL_MS, skyAt } from './model'
import { Renderer, type Exposure, type Trace } from './renderer'
import type { tonight } from './tonight'

type Point = [number, number]
type Turn = { from: View; to: View; t0: number; old: Exposure; interrupted?: boolean }
type Hand = { x: number; y: number; span: number; view: View; drawing?: boolean }
const ease = (v: number) => v*v*(3-2*v)
const clear = (): Exposure => ({ start: 0, end: 0, fade: 0, stack: 0 })

/** One camera for both views. Request another frame only for input, a camera
 * move, the demonstration or a developing/fading exposure. */
export class Scene {
  private sky
  private lights
  private renderer: Renderer
  private view: View
  private exposure = clear()
  private move?: Turn
  private playing?: number
  private release?: { time: number; fade: number }
  private remnant?: Trace & { time: number; initial: number }
  private trails = false
  private pointers = new Map<number, Point>()
  private hand?: Hand
  private w = 1
  private h = 1
  private frame = 0
  private holdTimer = 0
  private observer: ResizeObserver
  private controller = new AbortController()
  private seconds = 0

  constructor(private canvas: HTMLCanvasElement, place: ReturnType<typeof tonight>, private reduced: () => boolean,
    private update: (minutes: number) => void, onError: (error: unknown) => void) {
    this.sky = skyAt(place.date, place.lat, place.lon)
    this.lights = lightsAt(this.sky)
    this.view = this.home()
    this.renderer = new Renderer(canvas, this.sky, this.lights)
    const { signal } = this.controller
    this.renderer.ready.then(() => {
      if (!signal.aborted) { this.paint(); canvas.dataset.ready = 'true' }
    }).catch(e => { if (!signal.aborted) onError(e) })
    const resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight
      if (w < 1 || h < 1) return
      const reframe = this.w === 1 || (this.w / this.h < .9) !== (w / h < .9)
      this.w = w
      this.h = h
      if (reframe) { this.view = this.home(); this.move = undefined; this.exposure.stack = Number(this.trails) }
      this.renderer.resize(w,h)
      this.wake()
    }
    resize()
    this.observer = new ResizeObserver(resize)
    this.observer.observe(canvas)
    canvas.addEventListener('pointerdown', this.down, { signal })
    canvas.addEventListener('pointermove', this.drag, { signal })
    canvas.addEventListener('lostpointercapture', this.up, { signal })
    canvas.addEventListener('pointerup', this.up, { signal })
    canvas.addEventListener('pointercancel', this.up, { signal })
    canvas.addEventListener('wheel', this.wheel, { passive: false, signal })
    document.addEventListener('visibilitychange', this.wake, { signal })
  }

  private home() { return camera(this.sky, this.lights, this.w / this.h < .9, this.trails) }
  private paint() { this.renderer.draw(this.view, this.exposure, this.seconds, this.remnant) }
  private wake = () => {
    if (this.holdTimer) { clearTimeout(this.holdTimer); this.holdTimer = 0 }
    if (!this.frame && !document.hidden) this.frame = requestAnimationFrame(this.tick)
  }
  private tick = (now: number) => {
    this.frame = 0
    if (document.hidden) return
    if (this.move) {
      const { from, to, t0, old } = this.move
      const k = this.reduced() ? 1 : ease(clamp((now-t0)/1240,0,1))
      this.view = interpolate(from,to,k)
      this.exposure.stack = (1-k) * old.stack + k * Number(this.trails)
      if (!this.move.interrupted) {
        this.exposure.fade = old.fade * (1-k)
        this.exposure.start = old.start * (1-k)
        this.exposure.end = old.end * (1-k)
      }
      if (k === 1) this.move = undefined
    }
    if (this.playing !== undefined) {
      const q = this.reduced() ? 1 : clamp((now-this.playing)/4300,0,1)
      this.expose(SIDEREAL_MS * ease(q))
      if (q === 1) { this.playing = undefined; this.release = { time: now + 1750, fade: 1 } }
    }
    if (this.release !== undefined) {
      const k = clamp((now-this.release.time)/3200,0,1)
      this.exposure.fade = this.release.fade * (1 - ease(k))
      if (k === 1) this.release = undefined
    }
    if (this.remnant) {
      const k = clamp((now-this.remnant.time)/420,0,1)
      this.remnant.fade = this.remnant.initial * (1 - ease(k))
      if (k === 1) this.remnant = undefined
    }
    if (!this.reduced()) this.seconds = now*.001
    this.paint()
    if (this.move || this.remnant || this.playing !== undefined) this.wake()
    else if (this.release) {
      if (this.release.time > now) this.holdTimer = window.setTimeout(this.wake, this.release.time - now)
      else this.wake()
    }
  }
  enter(trails: boolean) {
    this.hand = this.release = this.playing = this.remnant = undefined
    this.pointers.clear()
    this.trails = trails
    // Returning home should never rewind the sky by a whole revolution.
    const old = { ...this.exposure }
    const turns = Math.round(old.end / SIDEREAL_MS) * SIDEREAL_MS
    old.end -= turns
    old.start -= turns
    this.move = { from: this.view, to: this.home(), t0: performance.now(), old }
    this.update(0)
    this.wake()
  }
  demonstrate() {
    if (this.move) this.move.interrupted = true
    this.remnant = this.release = this.hand = undefined
    this.exposure = { ...clear(), stack: this.exposure.stack }
    this.playing = performance.now()
    this.wake()
  }
  private expose(ms: number) {
    const e = this.exposure
    e.end = e.start + clamp(ms, -SIDEREAL_MS, SIDEREAL_MS)
    e.fade = Math.min(1,Math.abs(ms) / 150000)
    this.update(Math.round(Math.abs(e.end - e.start) / 60000))
  }
  private place(e: MouseEvent): Point {
    const rect = this.canvas.getBoundingClientRect()
    return [e.clientX - rect.left, e.clientY - rect.top]
  }
  private hold(): Hand {
    const [[x,y],b] = Array.from(this.pointers.values())
    const [u,v] = b ?? [x,y]
    return { x: (x+u)/2, y: (y+v)/2, span: Math.hypot(x-u,y-v), view: this.view }
  }
  private down = (e: PointerEvent) => {
    if (e.button !== 0 || this.pointers.size >= (this.trails ? 1 : 2)) return
    this.canvas.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, this.place(e))
    if (this.trails) this.playing = this.release = undefined
    else if (this.move) {
      this.exposure = clear()
      this.move = undefined
    }
    this.hand = this.hold()
    this.wake()
  }
  private drag = (e: PointerEvent) => {
    if (!this.hand || !this.pointers.has(e.pointerId)) return
    this.pointers.set(e.pointerId, this.place(e))
    const { x,y,span } = this.hold(), hand = this.hand
    if (this.trails) {
      if (!hand.drawing) {
        if (x === hand.x) return
        // Each drag starts at the last position, even after a full circle.
        // Keep the old exposure briefly, at its current brightness.
        const { start, end, fade } = this.exposure
        if (fade > .005) this.remnant = { start, end, fade, initial: fade, time: performance.now() }
        if (this.move) this.move.interrupted = true
        this.exposure.start = end - Math.round(end / SIDEREAL_MS) * SIDEREAL_MS
        hand.drawing = true
      }
      this.expose((x-hand.x) / (.74*this.w) * SIDEREAL_MS)
    } else {
      const view = { ...hand.view }
      if (hand.span > 0) view.focal = clamp(view.focal * span / hand.span,.42,3.2)
      this.view = grab(view, unproject(hand.view,this.w,this.h,hand.x,hand.y), unproject(view,this.w,this.h,x,y))
    }
    this.wake()
  }
  private up = (e: PointerEvent) => {
    if (!this.pointers.delete(e.pointerId)) return
    this.hand = this.pointers.size ? this.hold() : undefined
    if (this.trails && this.exposure.fade > 0) {
      this.release = { time: performance.now(), fade: this.exposure.fade }
      this.wake()
    }
  }
  private wheel = (e: WheelEvent) => {
    if (this.trails || e.deltaY === 0) return
    e.preventDefault()
    const [x,y] = this.place(e)
    this.move = undefined
    this.exposure = clear()
    const view = { ...this.view, focal: clamp(this.view.focal * Math.exp(-e.deltaY * (e.deltaMode ? .035 : .0014)),.42,3.2) }
    this.view = grab(view,unproject(this.view,this.w,this.h,x,y),unproject(view,this.w,this.h,x,y))
    this.wake()
  }
  snapshot() {
    this.paint()
    return this.canvas.toDataURL('image/jpeg',.96)
  }
  dispose() {
    this.controller.abort()
    this.observer.disconnect()
    cancelAnimationFrame(this.frame)
    clearTimeout(this.holdTimer)
    this.renderer.dispose()
  }
}
