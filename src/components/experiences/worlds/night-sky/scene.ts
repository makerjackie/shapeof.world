import type { Annotations } from './annotations'
import { grab, interpolate, unproject, type View } from './camera'
import { bounds, civil, local, type Site } from './calendar'
import { clamp, lightsAt, SIDEREAL_MS, skyAt, wrap, type Sky } from './model'
import { cityAzimuth } from './pollution'
import { thubanYear } from './precession'
import { Renderer, type Appearance, type Exposure, type Trace } from './renderer'
import type { Session } from './state'
import { flightLight, frameVisit } from './visits'
import {
  appearance,
  betweenSkies,
  blend,
  daysInYear,
  ease,
  newest,
  oldest,
  startingPoint,
  tourLens,
  tourSky,
  type Chapter,
  type Moment,
  type Options,
  type Waypoint,
} from './tour'

type Point = [number, number]
type Hand = Waypoint & { x: number; y: number; last: number; span: number; view: View; moved: boolean; zoom?: boolean }
type Move = { view: View; sky: Sky; lights: Lights; look: Appearance; old: Exposure; t0: number }
type Demo = { t0: number; initial: boolean; point: Waypoint; duration: number }
type Lights = ReturnType<typeof lightsAt>
const clear = (step: Chapter): Exposure => ({
  start: 0,
  end: 0,
  fade: 0,
  stack: Number(step !== 'tonight' && step !== 'free'),
})
const durations: Record<Chapter, number> = {
  tonight: 0,
  lights: 2950,
  trails: 4290,
  south: 5540,
  seasons: 4380,
  ages: 3610,
  free: 0,
}

/** One sky, one lens. React owns the controls. The scene coalesces all
 * input to a frame and only runs a clock during actual motion. */
export class Scene {
  private sky: Sky
  private lights: Lights
  private readonly origin: Sky
  private readonly ambient: Lights
  private renderer: Renderer
  private labels?: Annotations
  private orbit?: { right: number; bottom: number }
  private firstLight = 0
  private view: View
  private look: Appearance
  private exposure: Exposure
  private move?: Move
  private demo?: Demo
  private release?: { time: number; fade: number }
  private remnant?: Trace & { time: number; initial: number }
  private hand?: Hand
  private tap?: { x: number; y: number; at: number }
  private pauseTimer = 0
  private pointers = new Map<number, Point>()
  private w = 1
  private h = 1
  private frame = 0
  private observer: ResizeObserver
  private controller = new AbortController()
  private seconds = 0
  private labelOpacity = 1
  private hiddenSince?: number
  private currentYear: number
  private state: Session
  private cityFacing?: number
  private available = false
  private manualCamera = false
  private publish = false

  constructor(
    private canvas: HTMLCanvasElement,
    private annotation: HTMLCanvasElement,
    initial: Session,
    private english: boolean,
    private reduced: () => boolean,
    private update: (state: Session) => void,
    private onError: (error: unknown) => void,
  ) {
    this.state = { ...initial }
    const { site, ms } = initial.origin
    this.currentYear = civil(local(site, ms).day).year
    this.sky = this.origin = skyAt(new Date(ms), site.lat, site.lon)
    this.lights = this.ambient = lightsAt(this.origin)
    this.renderer = new Renderer(canvas, this.sky, this.lights)
    this.prepareLabels()
    this.resizeCanvas()
    this.setSky()
    this.view = initial.view ?? this.home()
    this.manualCamera = !!initial.view
    this.look = this.appearance()
    this.exposure = { ...clear(this.step), ...initial.trail }
    const { signal } = this.controller
    this.renderer.ready
      .then(() => {
        if (signal.aborted) return
        this.available = true
        if (this.step === 'lights') this.view = this.home()
        this.prepareLights()
        if (initial.mask && this.step === 'lights') this.renderer.districts.restore(initial.mask)
        if (initial.previewing) this.preview()
        this.paint()
        this.emit()
        canvas.dataset.ready = 'true'
        // The shell confirms two consecutive frames before lifting the
        // opening photograph. WebGL may discard a presented back buffer.
        this.firstLight = performance.now() + 190
        this.wake()
      })
      .catch(e => {
        if (!signal.aborted) onError(e)
      })
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(canvas)
    canvas.addEventListener('pointerdown', this.down, { signal })
    canvas.addEventListener('pointermove', this.drag, { signal })
    canvas.addEventListener('lostpointercapture', this.up, { signal })
    canvas.addEventListener('pointerup', this.up, { signal })
    canvas.addEventListener('pointercancel', this.up, { signal })
    canvas.addEventListener('wheel', this.wheel, { passive: false, signal })
    canvas.addEventListener('keydown', this.key, { signal })
    document.addEventListener('visibilitychange', this.visibility, { signal })
  }
  private get step() {
    return this.state.step
  }
  private get tall() {
    return this.w / this.h < 0.9
  }
  private get movable() {
    return this.step === 'tonight' || this.step === 'free'
  }
  private get lastDay() {
    return daysInYear(this.currentYear) - 1
  }

  private resizeCanvas() {
    this.w = Math.max(1, this.canvas.clientWidth)
    this.h = Math.max(1, this.canvas.clientHeight)
    this.renderer.resize(this.w, this.h)
    this.labels?.resize(this.w, this.h)
  }
  private resize = () => {
    if (!this.canvas.clientWidth || (this.canvas.clientWidth === this.w && this.canvas.clientHeight === this.h)) return
    // Finish the in-flight rotation before recomputing the new aspect.
    // Otherwise the GPU can retain a partly interpolated sidereal frame.
    const preview = this.move && this.hasIntro
    this.finishMove()
    this.resizeCanvas()
    this.hand = undefined
    this.pointers.clear()
    if (preview) this.preview()
    this.state.selected = undefined
    this.labelOpacity = 1
    if (this.step === 'ages') this.setSky()
    if (!this.manualCamera) this.view = this.home()
    this.look = this.appearance()
    this.exposure.stack = clear(this.step).stack
    this.prepareLights()
    this.wake(true)
  }
  private setSky() {
    if (this.step === 'free') {
      const { ms, site } = this.state.free
      this.sky = skyAt(new Date(ms), site.lat, site.lon)
      this.lights = lightsAt(this.sky)
    } else {
      this.sky =
        this.step === 'south' || this.step === 'ages' || this.step === 'seasons'
          ? tourSky(this.state, this.currentYear, this.tall)
          : this.origin
      this.lights = this.ambient
    }
    this.renderer.update(this.sky, this.lights)
  }
  private home() {
    const { visit } = this.state.free
    if (this.step === 'free' && visit && visit !== 'birth') return frameVisit(visit, this.sky, this.lights, this.tall)
    const view = tourLens(this.state, this.sky, this.lights, this.w / this.h, this.h)
    if (this.step === 'lights' && this.renderer.field) {
      this.cityFacing ??= cityAzimuth(this.origin, this.renderer.field.trails)
      view.az = this.cityFacing
    }
    return view
  }
  private appearance() {
    const look = appearance(this.state, this.state.options, this.tall, this.h)
    if (this.step === 'free' && this.state.free.visit === 'quito' && !look.city) look.relief = 0.54
    return look
  }
  private get hasIntro() {
    return this.step === 'trails' || this.step === 'ages'
  }
  private prepareLabels() {
    if (this.labels || !['south', 'seasons', 'ages', 'free'].includes(this.step)) return
    import('./annotations').then(({ Annotations }) => {
      if (this.controller.signal.aborted || this.labels) return
      this.labels = new Annotations(this.annotation, this.english, this.currentYear)
      this.labels.orbit = this.orbit
      this.labels.resize(this.w, this.h)
      this.wake()
    }).catch(this.onError)
  }
  // Measure the text, not the whole column (it can contain the orbit model).
  // Leave the sky's colour and texture untouched under the letters.
  watchCaption() {
    const root = this.canvas.parentElement!
    const page = root.closest('.experience-page')
    const words = Array.from(root.querySelectorAll('.wk-title > :is(h1,h2,p), .night-day-message, .night-visit'))
    const measure = () => {
      const rect = this.canvas.getBoundingClientRect()
      const blocks = words.map(node => node.getBoundingClientRect()).filter(b => b.width && b.height)
      const area = this.renderer.textArea
      const orbit = root.querySelector('.night-orbit figcaption')?.getBoundingClientRect()
      this.orbit = orbit?.width ? { right: orbit.right - rect.left, bottom: orbit.bottom - rect.top } : undefined
      if (this.labels) this.labels.orbit = this.orbit
      if (!rect.width || !rect.height || !blocks.length || page?.getAttribute('data-overlays-hidden') === 'true') {
        area.fill(0)
        this.annotation.style.maskImage = ''
      } else {
        const top = (Math.min(...blocks.map(b => b.top)) - rect.top) / rect.height
        const bottom = (Math.max(...blocks.map(b => b.bottom)) - rect.top) / rect.height
        const right = (Math.max(...blocks.map(b => b.right)) - rect.left) / rect.width
        area.set([right, top, bottom])
        const falloff = Math.min(3.5, 1900 / rect.height)
        this.annotation.style.maskImage =
          `linear-gradient(90deg, transparent ${right * 100}%, black ${right * 100 + 6}%),` +
          `linear-gradient(black ${top * 100 - falloff}%, #0002 ${top * 100}% ${bottom * 100}%, black ${bottom * 100 + falloff}%)`
      }
      this.wake()
    }
    const resize = new ResizeObserver(measure)
    for (const node of [...words, this.canvas]) resize.observe(node)
    const hidden = new MutationObserver(measure)
    if (page) hidden.observe(page, { attributeFilter: ['data-overlays-hidden'] })
    const title = root.querySelector('.wk-title')
    // The globe loads separately. Its absolute positioning on phones does
    // not change the size of the title when it arrives.
    if (title) hidden.observe(title, { childList: true })
    measure()
    return () => {
      resize.disconnect()
      hidden.disconnect()
    }
  }
  private prepareLights() {
    const { field, districts } = this.renderer
    if (!field) return
    if (this.step === 'lights') {
      districts.prepare(field.trails, this.origin, this.home(), this.w / this.h)
    }
    if (this.step === 'lights' || (this.step === 'free' && this.state.options.city)) {
      this.renderer
        .city()
        .then(() => this.wake())
        .catch(e => {
          if (!this.controller.signal.aborted) this.onError(e)
        })
    }
  }
  private emit() {
    const { count, fraction, mask } = this.renderer.districts
    const previewing = this.hasIntro && !!(this.move || this.demo?.initial)
    this.update({
      ...this.state,
      previewing,
      view: this.move && this.movable ? this.home() : this.view,
      trail: { ...this.exposure },
      mask,
      count,
      fraction,
      sunAlt: this.lights.sun.alt,
    })
    this.publish = false
  }
  private paint() {
    if (!this.available || !this.renderer.field) return
    const trip = this.step === 'free' ? this.state.free.visit : undefined
    const trace = trip === 'quito' && this.labelOpacity > 0
      ? { start: -40 * 60_000, end: 0, fade: 0.64 * this.labelOpacity }
      : this.remnant
    this.renderer.draw(this.view, this.exposure, this.seconds, trace, this.look)
    this.labels?.draw(
      this.renderer.frameSky,
      this.view,
      this.renderer.field,
      this.state,
      this.state.options,
      this.labelOpacity,
      this.state.selected,
      this.reduced() ? undefined : this.seconds * 1000,
      this.renderer.textArea,
      trip,
    )
  }
  private wake = (publish = false) => {
    this.publish ||= publish
    if (!this.frame && !document.hidden && !this.controller.signal.aborted)
      this.frame = requestAnimationFrame(this.tick)
  }
  private visibility = () => {
    const now = performance.now()
    if (document.hidden) {
      this.hiddenSince = now
      if (this.step === 'trails' && this.hand?.moved && this.exposure.fade > 0) {
        this.release = { time: now, fade: this.exposure.fade }
      }
      this.pointers.clear()
      this.hand = undefined
      cancelAnimationFrame(this.frame)
      this.frame = 0
      return
    }
    const paused = now - (this.hiddenSince ?? now)
    if (this.move) this.move.t0 += paused
    if (this.demo) this.demo.t0 += paused
    if (this.release) this.release.time += paused
    if (this.remnant) this.remnant.time += paused
    this.labels?.resume(paused)
    this.hiddenSince = undefined
    this.wake(true)
  }
  private tick = (now: number) => {
    this.frame = 0
    if (document.hidden || !this.available) return
    if (this.move) {
      const { view, sky, look, t0, old, lights } = this.move
      const next = this.home(),
        target = this.appearance()
      const k = this.reduced() ? 1 : ease((now - t0) / 1220)
      this.view = interpolate(view, next, k)
      this.look = {
        city: blend(look.city, target.city, k),
        relief: blend(look.relief, target.relief, k),
        galaxy: blend(look.galaxy, target.galaxy, k),
        offset: blend(look.offset, target.offset, k),
      }
      this.labelOpacity = this.step === 'free' ? ease((k - 0.89) / 0.11) : ease((k - 0.49) * 2)
      const { stack } = clear(this.step)
      this.exposure = {
        stack: blend(old.stack, stack, k),
        fade: old.fade * (1 - k),
        start: old.start * (1 - k),
        end: old.end * (1 - k),
      }
      const rotation = betweenSkies(sky.rotation, this.sky.rotation, k)
      this.renderer.update({ ...this.sky, rotation }, flightLight(lights, this.lights, k))
      if (k === 1) {
        this.move = undefined
        this.publish = true
        if (this.hasIntro) this.preview()
      }
    }
    window.clearTimeout(this.pauseTimer)
    const wait = this.demo && this.step === 'ages' && !this.reduced() ? this.demo.t0 + 900 - now : 0
    if (this.demo && wait <= 0) this.play(now)
    if (this.release) {
      const k = this.reduced() ? 1 : ease((now - this.release.time) / 3100)
      this.exposure.fade = this.release.fade * (1 - k)
      if (k === 1) {
        this.release = undefined
        this.publish = true
      }
    }
    if (this.remnant) {
      const k = ease((now - this.remnant.time) / 400)
      this.remnant.fade = this.remnant.initial * (1 - k)
      if (k === 1) this.remnant = undefined
    }
    if (!this.reduced()) this.seconds = now * 0.001
    else if (this.step === 'lights') this.renderer.districts.settle()
    this.paint()
    if (this.publish) this.emit()
    const dimming = this.step === 'lights' && !this.reduced() && this.seconds < this.renderer.districts.settlingUntil
    if (this.move || this.remnant || this.release || dimming || this.labels?.drawing || now < this.firstLight) this.wake()
    else if (wait > 0) this.pauseTimer = window.setTimeout(this.wake, wait)
    else if (this.demo) this.wake()
  }
  private finishMove() {
    if (!this.move) return
    this.move = undefined
    this.view = this.home()
    this.look = this.appearance()
    this.renderer.update(this.sky, this.lights)
    this.exposure = clear(this.step)
    this.labelOpacity = 1
  }
  private depart() {
    this.tap = this.hand = this.release = this.demo = this.remnant = undefined
    this.pointers.clear()
    const old = { ...this.exposure },
      turns = Math.round(old.end / SIDEREAL_MS) * SIDEREAL_MS
    old.start -= turns
    old.end -= turns
    this.move = { view: this.view, sky: this.renderer.frameSky, lights: this.renderer.frameLights, old, look: this.look, t0: performance.now() }
    this.manualCamera = false
    this.labelOpacity = 0
  }
  enter(step: Chapter) {
    this.depart()
    Object.assign(this.state, startingPoint(step, this.currentYear), { shown: step === 'ages', selected: undefined })
    this.renderer.districts.reset()
    this.setSky()
    this.prepareLabels()
    this.prepareLights()
    this.emit()
    this.wake()
  }
  private preview() {
    const duration = this.step === 'ages' ? durations.ages : 2540
    this.demo = { t0: performance.now(), duration, point: { ...this.state }, initial: true }
    this.wake()
  }
  demonstrate() {
    this.finishMove()
    this.hand = this.release = this.remnant = undefined
    if (this.step === 'ages') this.state.year = this.currentYear
    this.state.shown = true
    this.demo = { t0: performance.now(), duration: durations[this.step], point: { ...this.state }, initial: false }
    this.wake(true)
  }
  private play(now: number) {
    const { t0, duration, point, initial } = this.demo!
    const k = this.reduced() ? 1 : ease((now - t0) / duration)
    switch (this.step) {
      case 'trails':
        this.expose(SIDEREAL_MS * (initial ? k / 6 : blend(1 / 6, 1, k)))
        break
      case 'lights': {
        const changed = this.renderer.districts.wipe(0, k, 0.012, this.reduced() ? -10 : now / 1000)
        if (!changed && k < 1) return
        break
      }
      case 'south':
        this.state.lat = blend(point.lat, -54, k)
        this.reframe()
        break
      case 'seasons':
        this.state.day = Math.round(blend(point.day, 204, k))
        this.reframe()
        break
      case 'ages': {
        const part = this.reduced() ? 1 : ease((now - t0 - 900) / (duration - 900))
        this.state.year = Math.round(blend(point.year, thubanYear, part))
        this.reframe()
        break
      }
    }
    this.publish = true
    if (k === 1) this.demo = undefined
  }
  private expose(ms: number) {
    const e = this.exposure
    e.end = e.start + clamp(ms, -SIDEREAL_MS, SIDEREAL_MS)
    e.fade = Math.min(1, Math.abs(ms) / 150000)
  }
  private reframe() {
    this.setSky()
    this.view = this.home()
    this.look = this.appearance()
  }
  private place(e: MouseEvent): Point {
    const rect = this.canvas.getBoundingClientRect()
    return [e.clientX - rect.left, e.clientY - rect.top]
  }
  private hold(): Hand {
    const [[x, y], b] = Array.from(this.pointers.values())
    const [u, v] = b ?? [x, y]
    const { step, lat, year, day } = this.state
    return {
      step,
      lat,
      year,
      day,
      x: (x + u) / 2,
      y: (y + v) / 2,
      last: x,
      span: Math.hypot(x - u, y - v),
      view: this.view,
      moved: !!b,
    }
  }
  private down = (e: PointerEvent) => {
    if (!this.available || e.button !== 0 || this.pointers.size >= (this.movable ? 2 : 1)) return
    this.finishMove()
    this.demo = this.release = undefined
    this.canvas.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, this.place(e))
    this.hand = this.hold()
    if (this.movable && this.tap && this.pointers.size === 1 && e.pointerType === 'touch') {
      const { x, y, at } = this.tap
      this.hand.zoom = e.timeStamp - at < 330 && Math.hypot(this.hand.x - x, this.hand.y - y) < 32
    }
    this.tap = undefined
    this.state.selected = undefined
    if (this.step === 'lights') this.wipe(this.hand.x, this.hand.x, this.hand.y)
    this.wake(true)
  }
  private wipe(a: number, b: number, y: number) {
    const changed = this.renderer.districts.wipe(a / this.w, b / this.w, clamp(32 / this.w, 0.034, 0.102),
      this.reduced() ? -10 : performance.now() / 1000, y / this.h)
    this.state.shown = this.renderer.districts.fraction === 0
    return changed
  }
  private drag = (e: PointerEvent) => {
    if (!this.hand || !this.pointers.has(e.pointerId)) return
    this.pointers.set(e.pointerId, this.place(e))
    const { x, y, span } = this.hold(),
      hand = this.hand,
      dx = (x - hand.x) / this.w
    const first = !hand.moved
    // Allow for the movement of a fingertip while tapping a star.
    const slop = this.movable && e.pointerType === 'touch' ? 6 : 2
    if (first && Math.hypot(x - hand.x, y - hand.y) < slop) return
    hand.moved = true
    this.state.shown = true
    if (this.step === 'lights') {
      const changed = this.wipe(hand.last, x, y)
      hand.last = x
      if (changed) this.wake(true)
      return
    }
    if (this.step === 'trails') {
      if (first) {
        const { start, end, fade } = this.exposure
        if (fade > 0.005 && !this.reduced()) this.remnant = { start, end, fade, initial: fade, time: performance.now() }
        this.exposure.start = end - Math.round(end / SIDEREAL_MS) * SIDEREAL_MS
      }
      this.expose((dx / 0.74) * SIDEREAL_MS)
    }
    if (this.step === 'south') {
      const lat = hand.lat + (200 * (y - hand.y)) / this.h
      this.state.lat = Math.abs(lat) < 1.1 ? 0 : clamp(lat, -90, 90)
      this.reframe()
    }
    if (this.step === 'seasons') {
      this.state.day = clamp(Math.round(hand.day + dx * 483), 0, this.lastDay)
      this.reframe()
    }
    if (this.step === 'ages') {
      let year = Math.round(hand.year + dx * 27200)
      for (const target of [thubanYear, this.currentYear, 13597]) if (Math.abs(year - target) < 153) year = target
      this.state.year = clamp(year, oldest, newest)
      this.reframe()
    }
    if (this.movable) {
      const view = { ...hand.view }
      // On the second tap, a vertical drag gives the same reach as a
      // pinch. Keep the initial point under the thumb fixed in the sky.
      if (hand.zoom) view.focal = clamp(view.focal * Math.exp((y - hand.y) / (this.h * 0.24)), 0.42, 3.2)
      else if (hand.span > 0) view.focal = clamp((view.focal * span) / hand.span, 0.42, 3.2)
      this.view = grab(
        view,
        unproject(hand.view, this.w, this.h, hand.x, hand.y),
        unproject(view, this.w, this.h, hand.zoom ? hand.x : x, hand.zoom ? hand.y : y),
      )
      this.manualCamera = true
    }
    hand.last = x
    this.wake(true)
  }
  private up = (e: PointerEvent) => {
    if (!this.pointers.delete(e.pointerId)) return
    const moved = this.hand?.moved
    this.hand = this.pointers.size ? this.hold() : undefined
    if (this.hand) this.hand.moved = true
    if (this.step === 'trails' && this.exposure.fade > 0 && moved) {
      this.release = { time: performance.now(), fade: this.exposure.fade }
    }
    if (this.movable && !moved && e.type === 'pointerup') {
      const [x, y] = this.place(e)
      if (e.pointerType === 'touch') this.tap = { x, y, at: e.timeStamp }
      if (this.step === 'free') this.select({ x, y })
    }
    this.wake(true)
  }
  private wheel = (e: WheelEvent) => {
    if (!this.movable || e.deltaY === 0) return
    e.preventDefault()
    this.finishMove()
    const [x, y] = this.place(e)
    const view = {
      ...this.view,
      focal: clamp(this.view.focal * Math.exp(-e.deltaY * (e.deltaMode ? 0.035 : 0.0014)), 0.42, 3.2),
    }
    this.view = grab(view, unproject(this.view, this.w, this.h, x, y), unproject(view, this.w, this.h, x, y))
    this.manualCamera = true
    this.state.selected = undefined
    this.wake(true)
  }
  private select(finger?: { x: number; y: number }) {
    if (!this.renderer.field) return
    const covered = this.renderer.foreground(this.w, this.h, finger)
    this.state.selected = this.labels?.pick(
      this.renderer.field,
      this.sky,
      this.lights,
      this.view,
      this.w,
      this.h,
      this.state.options.city,
      finger,
      covered,
    )
    this.wake(true)
  }
  clearTarget() {
    this.state.selected = undefined
    this.wake(true)
  }
  private key = (event: KeyboardEvent) => {
    const { key } = event
    if (event.ctrlKey || event.metaKey || event.altKey || !this.available) return
    if (key === 'Escape') {
      this.clearTarget()
      return
    }
    if (key === 'Enter') {
      this.finishMove()
      if (this.step === 'free') this.select()
      else if (!this.movable) this.demonstrate()
      else {
        this.view = this.home()
        this.manualCamera = false
      }
      event.preventDefault()
      this.wake(true)
      return
    }
    const first = key === 'Home',
      last = key === 'End'
    const d = key === 'ArrowRight' || key === 'ArrowUp' ? 1 : key === 'ArrowLeft' || key === 'ArrowDown' ? -1 : 0
    const zoom = key === '+' || key === '=' ? 1 : key === '-' ? -1 : 0
    if (!first && !last && !d && (!zoom || !this.movable)) return
    event.preventDefault()
    this.finishMove()
    this.demo = this.release = this.remnant = undefined
    this.state.shown = true
    const k = event.shiftKey ? 4 : 1
    if (this.movable) {
      if (first || last) {
        this.view = this.home()
        this.manualCamera = false
      } else {
        const horizontal = key === 'ArrowRight' || key === 'ArrowLeft'
        this.view = {
          ...this.view,
          az: wrap(this.view.az + (horizontal ? 5 * k * d : 0)),
          alt: clamp(this.view.alt + (!horizontal ? 5 * k * d : 0), 7, 89.9),
          focal: clamp(this.view.focal * 1.17 ** zoom, 0.42, 3.2),
        }
        this.manualCamera = true
      }
      this.state.selected = undefined
    } else if (this.step === 'trails') {
      const e = this.exposure
      this.expose(first ? 0 : last ? SIDEREAL_MS : e.end - e.start + (SIDEREAL_MS * d * k) / 24)
    } else if (this.step === 'lights') {
      const { districts } = this.renderer,
        off = 1 - districts.fraction
      districts.reset()
      const edge = first ? 0 : last ? 1 : clamp(off + (d * k) / 12, 0, 1)
      if (edge > 0) districts.wipe(0, edge, 0)
      this.state.shown = districts.fraction === 0
    } else {
      const s = this.state
      if (this.step === 'south') s.lat = first ? 90 : last ? -90 : clamp(Math.round(s.lat) - d * k * 5, -90, 90)
      if (this.step === 'seasons') s.day = first ? 0 : last ? this.lastDay : clamp(s.day + d * 30 * k, 0, this.lastDay)
      if (this.step === 'ages') s.year = first ? oldest : last ? newest : clamp(s.year + d * k * 100, oldest, newest)
      this.reframe()
    }
    this.wake(true)
  }
  flyTo(destination: Moment) {
    if (this.step !== 'free') return
    this.depart()
    this.state.free = destination
    this.state.selected = undefined
    const orion = destination.visit === 'sydney'
    this.state.options = {
      ...this.state.options, city: false, galaxy: true, lines: orion, western: orion || this.state.options.western,
    }
    this.setSky()
    this.emit()
    this.wake()
  }
  changeMoment(ms: number, site = this.state.free.site, recenter = false) {
    this.finishMove()
    const { min, max } = bounds(site)
    this.state.free = { ms: clamp(Math.round(ms), min, max), site }
    this.state.selected = undefined
    if (this.step === 'free') {
      this.setSky()
      this.look = this.appearance()
      if (recenter) {
        this.view = this.home()
        this.manualCamera = false
      }
    }
    this.wake(true)
  }
  identifySite(site: Site) {
    const moment = this.state.free
    if (moment.site.zh || !site.zh || Math.abs(site.lat - moment.site.lat) >= 1e-5 ||
      Math.abs(site.lon - moment.site.lon) >= 1e-5) return
    // Only restore the display names from the local directory. Keep the
    // exact coordinates and clock carried by the link.
    this.state.free = { ...moment, site: { ...moment.site, zh: site.zh, en: site.en } }
    this.emit()
  }
  chooseSite(site: Site) {
    this.changeMoment(this.state.free.ms, site, true)
  }
  settings(options: Options) {
    this.finishMove()
    this.state.options = options
    this.look = this.appearance()
    this.state.selected = undefined
    if (this.step === 'free' && options.city) this.prepareLights()
    this.wake(true)
  }
  aim(az: number, alt: number) {
    if (this.step !== 'free') return
    this.finishMove()
    this.manualCamera = true
    const heading = wrap(az), pitch = clamp(alt, 0, 90)
    const v = this.view
    if (v.az === heading && v.alt === pitch && v.x === 0.5 && v.y === 0.5 && v.focal === 0.78) return
    this.view = { az: heading, alt: pitch, x: 0.5, y: 0.5, focal: 0.78 }
    this.state.selected = undefined
    this.wake(true)
  }
  snapshot() {
    if (!this.available) return null
    this.finishMove()
    if (this.step === 'free' && this.state.free.visit === 'birth') {
      // The MomentCard photograph is 1080 × 918. Render that field directly
      // so the observer and tent survive even a very wide or very tall phone.
      const area = this.renderer.textArea.slice()
      try {
        this.renderer.textArea.fill(0)
        this.renderer.resize(1080, 918, { scale: 1.6, near: 1.08 })
        this.renderer.draw({ ...this.view, x: 0.53 }, this.exposure, this.seconds, undefined,
          { ...this.look, offset: 0.009 })
        return this.canvas.toDataURL('image/jpeg', 0.97)
      } finally {
        this.renderer.textArea.set(area)
        this.renderer.resize(this.w, this.h)
        this.paint()
      }
    }
    this.paint()
    const merged = document.createElement('canvas')
    merged.width = this.canvas.width
    merged.height = this.canvas.height
    const context = merged.getContext('2d')!
    context.drawImage(this.canvas, 0, 0)
    const layer = this.canvas.parentElement?.querySelector<HTMLCanvasElement>('.night-marks')
    if (layer) context.drawImage(layer, 0, 0, merged.width, merged.height)
    return merged.toDataURL('image/jpeg', 0.96)
  }
  dispose() {
    window.clearTimeout(this.pauseTimer)
    this.controller.abort()
    this.observer.disconnect()
    cancelAnimationFrame(this.frame)
    this.renderer.dispose()
  }
}
