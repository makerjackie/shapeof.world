import { haptic } from '~/lib/app-bridge'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { strain } from '~/lib/frame-pace'
import {
  bead, coast, crossing, DEEPEST, DESCENT, dive, fly, framing, ease, gesture, INLET, laps, period, pointAt,
  project, SPIRAL, STAR, trace, TRIANGLE, type Camera, type Chapter, type Frame, type Point,
} from './mandelbrot-model'
import { real } from './precision'
import { places, type Arrival } from './places'
import { CoastRenderer, type Marble } from './renderer'
import { CoastSound } from './sound'
import { FINISH, Spray } from './spray'

const examples = [TRIANGLE, STAR, SPIRAL, { x: -.02, y: -.89 }]
type Landing = 'ready' | 'moving' | 'triangle' | 'star' | 'near' | 'away'
export type State = Arrival & {
  shown: boolean
  result: Landing
  depth: number
  moving: boolean
  auto: boolean
  lost: boolean
  rain: 'empty' | 'sowing' | 'bright' | 'paused' | 'grown'
}
export const initial: State = {
  chapter: 'coast', shown: false, result: 'ready', depth: 0, moving: false,
  auto: false, lost: false, rain: 'empty', camera: undefined, seed: undefined, marked: false,
}
type Flight = { from: Camera; to: Camera; started: number; duration: number; via?: Camera; dissolve: boolean }

function orbit(c: Point, frame?: Frame) {
  const { points, escaped } = trace(c, 28)
  const cycle = period(c)
  let jumps = !frame ? 0 : cycle ? Math.min(24, cycle * 3) : Math.min(31, points.length - 1)
  // Stop drawing once a certified escaping orbit leaves the screen.
  // Otherwise chords joining two distant iterates would cut across the island.
  if (frame && escaped) {
    const view = bead(frame)
    for (let i = Math.max(1, escaped - 1); i < jumps; i++) {
      const p = project(frame, view, points[i])
      if (p.x < -24 || p.x > frame.w + 24 || p.y < -24 || p.y > frame.h + 24) {
        jumps = i
        break
      }
    }
  }
  const result: Landing = escaped ? 'away' : cycle === 3 ? 'triangle' : cycle === 5 ? 'star' : 'near'
  return { points, cycle, jumps, laps: laps(points, cycle), result, elapsed: 0, landed: 0 }
}

function fingers(points: Map<number, Point>) {
  const [a, b] = points.values()
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) }
    : { ...a, distance: 1 }
}

/** Event driven. Flights, the bead and the two still-image refinements
 * wake the same clock. There is no animation frame pending at rest. */
export class Coast {
  private renderer: CoastRenderer
  private sound: CoastSound
  private state = { ...initial }
  private frame: Frame
  private view: Camera
  private flight?: Flight
  private bead = orbit(TRIANGLE)
  private example = 0
  private path = new Float32Array(64)
  private rain?: Spray
  private pressed = new Map<number, Point>()
  private tap?: Point
  private animation = 0
  private last = 0
  private time = 0
  private join = 0
  private outline = 0
  private landOnArrival = false
  private skyClock = 0
  private breeze = 9
  private cloudFrame = 0
  private settle = 0
  private dirty = true
  private observer: ResizeObserver
  private abort = new AbortController()
  private calm = worldPrefersReducedMotion()
  private unwatch: () => void
  private lastReadout = 0
  private quality = .825
  private frameTime = 0
  private frameCount = 0
  private smoothWindows = 0
  private refined = false
  private firstPaint = true

  constructor(private canvas: HTMLCanvasElement, private onState: (next: State) => void, fail: () => void, arrival: Arrival = initial) {
    this.frame = framing(canvas.clientWidth, canvas.clientHeight)
    this.renderer = new CoastRenderer(canvas, () => this.invalidate(), fail)
    this.sound = new CoastSound()
    this.view = coast(this.frame)
    this.restore(arrival)
    this.observer = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = canvas
      if (!w || !h || (w === this.frame.w && h === this.frame.h)) return
      this.frame = framing(w, h)
      if (this.flight) this.view = this.flight.to
      this.flight = undefined
      if (this.rain) {
        this.view = coast(this.frame)
        this.rain = new Spray(this.frame, this.rain)
      } else if (this.state.chapter === 'bead') this.view = bead(this.frame)
      else if (this.state.chapter === 'coast' && !this.state.shown) this.view = coast(this.frame)
      this.position()
      this.invalidate()
    })
    this.observer.observe(canvas)
    const signal = this.abort.signal
    canvas.addEventListener('pointerup', () => { if (this.state.chapter !== 'coast') this.sound.wake() }, { signal })
    canvas.addEventListener('pointerdown', this.down, { signal })
    canvas.addEventListener('pointermove', this.move, { signal })
    canvas.addEventListener('pointerup', this.up, { signal })
    canvas.addEventListener('pointercancel', this.up, { signal })
    canvas.addEventListener('lostpointercapture', this.up, { signal })
    canvas.addEventListener('wheel', this.wheel, { signal, passive: false })
    canvas.addEventListener('keydown', this.key, { signal })
    canvas.addEventListener('keyup', e => { if (e.key === 'Enter') this.hold(false) }, { signal })
    canvas.addEventListener('contextmenu', e => e.preventDefault(), { signal })
    window.addEventListener('blur', this.release, { signal })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.release()
        cancelAnimationFrame(this.animation)
        this.animation = this.last = 0
      } else this.invalidate()
    }, { signal })
    this.unwatch = observeWorldReducedMotion(() => {
      this.calm = worldPrefersReducedMotion()
      if (this.calm) {
        if (this.flight) this.view = this.flight.to
        this.flight = undefined
        this.hold(false)
        this.invalidate()
      }
    })
    this.invalidate()
  }

  private restore(arrival: Arrival) {
    const { chapter, camera, seed, marked } = arrival
    this.state = { ...initial, ...arrival }
    if (chapter === 'bead') {
      this.view = bead(this.frame)
      if (seed) {
        const b = this.bead = orbit(seed, this.frame)
        b.elapsed = 1 + b.jumps*.44
        b.landed = b.jumps
        this.tell({ shown: true, result: b.result })
      }
    } else if (chapter === 'scatter') {
      this.rain = new Spray(this.frame)
      if (marked) {
        this.rain.fill()
        this.rain.tick(0,true)
        this.tell({ shown: true, marked: true, rain: 'grown' })
      }
    } else if (chapter === 'islet') {
      this.view = dive(DEEPEST)
      this.outline = marked ? 1 : 0
      this.tell({ shown: !!marked, depth: DEEPEST })
    } else if (camera) {
      this.view = camera
      this.tell({ depth: camera.depth, shown: true })
    }
    this.onState(this.state)
  }

  private position() {
    const { chapter, shown } = this.state
    if (chapter === 'free' || chapter === 'dive' || (chapter === 'coast' && shown)) {
      this.tell({ camera: this.view, depth: this.view.depth })
    }
  }

  private tell(change: Partial<State>) {
    this.state = { ...this.state, ...change }
    this.onState(this.state)
  }

  private request() {
    if (!this.animation && !document.hidden) this.animation = requestAnimationFrame(this.tick)
  }

  private invalidate() {
    this.dirty = true
    this.request()
  }

  private travel(to: Camera, duration: number, via?: Camera) {
    const from = this.view
    if (this.state.chapter === 'free' || (this.state.chapter === 'coast' && this.state.shown)) {
      this.tell({ camera: to, depth: to.depth })
    }
    const distance = Math.hypot(real(to.center.re-from.center.re), real(to.center.im-from.center.im))
    // Never pan through a featureless ocean between remote locations.
    // Both cameras are evaluated at their own exact addresses.
    const dissolve = !via && ((!!this.rain && from.depth>1) || Math.abs(from.depth-to.depth)>4 ||
      Math.min(from.depth,to.depth)>1 && distance*10**Math.min(from.depth,to.depth)>1.4)
    if (this.calm || (!distance && from.depth===to.depth && from.flat===to.flat)) {
      this.flight = undefined
      this.view = to
      this.position()
    } else this.flight = { from, to, started: performance.now(), duration, via, dissolve }
    this.invalidate()
  }

  go(chapter: Chapter) {
    this.release()
    const arrived = (this.state.chapter === 'dive' || this.state.chapter === 'islet') && this.view.depth === DEEPEST
    this.landOnArrival = chapter === 'islet' && !arrived
    this.breeze = 9
    this.join = this.outline = 0
    this.rain = chapter === 'scatter' ? new Spray(this.frame) : undefined
    this.example = 0
    this.bead = orbit(TRIANGLE)
    const target = chapter === 'bead' ? bead(this.frame)
      : chapter === 'dive' ? dive(DESCENT)
      : chapter === 'islet' || (chapter === 'free' && arrived) ? dive(DEEPEST)
      : chapter === 'free' ? places[0].camera : coast(this.frame)
    this.tell({ ...initial, chapter, depth: target.depth, camera: chapter === 'free' || chapter === 'dive' ? target : undefined })
    // The island step starts on the exact frame where the dive ended.
    // Advancing the caption needs no lower-resolution pass.
    if (arrived && (chapter === 'islet' || chapter === 'free') && !this.flight && !this.dirty && !this.settle) {
      this.renderer.display(this.frame, undefined, this.skyClock)
      return
    }
    this.travel(target, Math.abs(this.view.depth-target.depth)>1 ? 1.55 : 1.1)
  }

  show() {
    if (this.state.chapter === 'coast') {
      const via = this.state.lost ? coast(this.frame) : undefined
      this.tell({ shown: true, lost: false })
      this.travel(dive(INLET), 1.6, via)
    } else if (this.state.chapter === 'bead') this.demonstrate()
    else if (this.rain) this.fill()
    else if (this.state.chapter === 'islet') this.compare()
    else if (this.state.chapter === 'free') this.visit(this.view.depth === places[0].camera.depth ? 1 : 0)
    else if (this.calm) this.advance()
    else this.hold(true, true)
  }

  compare() {
    this.tell({ shown: true, marked: !this.state.marked })
    this.request()
  }

  visit(index: number) {
    const target = places[index]?.camera
    if (this.state.chapter !== 'free' || !target) return
    this.release()
    this.tell({ shown: true, lost: false })
    this.travel(target, 1.21)
  }

  thumbnail(target: HTMLCanvasElement, index: number) {
    const f = framing(198,124)
    f.anchor = { x: f.w*.53, y: f.h*.45 }
    f.scale = 48
    return this.renderer.thumbnail(target, places[index].camera, f)
  }

  capture() {
    this.release()
    this.finishApproach()
    // A photo can be requested during a flight or between the motion
    // and final passes. Never stamp a target address on the previous frame.
    if (this.firstPaint || this.dirty || this.settle || this.join) {
      this.join = 0
      if (!this.renderer.draw(this.frame, this.view, 1, this.time, false, undefined, !!this.rain)) return null
    }
    this.renderer.display(this.frame, this.state.chapter === 'bead' ? this.marble() : undefined,
      this.skyClock, this.rain, 1, ease(this.outline))
    return this.canvas
  }

  private finishApproach() {
    if (!this.flight) return
    this.view = this.flight.to
    this.flight = undefined
    this.position()
    this.invalidate()
  }

  fill() {
    if (!this.rain) return
    if (this.state.rain === 'paused') {
      this.rain.develop()
      this.tell({ shown: true })
      this.request()
      return
    }
    if (this.rain.filledAt !== undefined) return
    this.finishApproach()
    this.rain.fill(this.calm)
    this.sound.sprinkle()
    this.tell({ shown: !this.calm, rain: 'sowing' })
    this.request()
  }

  demonstrate() {
    this.drop(examples[this.example++ % examples.length])
  }

  private drop(c: Point) {
    this.sound.wake()
    this.breeze = 12
    this.bead = orbit(c, this.frame)
    this.sound.tap(0)
    this.tell({ shown: true, result: 'moving', seed: c })
    this.request()
  }

  private advance() {
    const depth = Math.min(DEEPEST, (this.flight?.to.depth ?? this.view.depth) + 1)
    this.flight = undefined
    this.view = dive(depth)
    this.landOnArrival = depth === DEEPEST && this.state.depth !== DEEPEST
    this.tell({ shown: true, depth, camera: this.view })
    this.invalidate()
  }

  private hold(on: boolean, auto = false) {
    if (this.state.chapter !== 'dive' || on === this.state.moving) return
    if (on) {
      this.finishApproach()
      if (this.view.depth >= DEEPEST) return
      this.sound.wake()
    }
    this.sound.dive(on)
    this.tell({ moving: on, auto, shown: on || this.state.shown, depth: this.view.depth, camera: this.view })
    this.invalidate()
  }

  release = () => {
    this.pressed.clear()
    this.tap = undefined
    this.hold(false)
  }

  private pointer(e: MouseEvent) {
    const r = this.canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  private down = (e: PointerEvent) => {
    if (e.button !== 0 || this.pressed.size >= 2) return
    const p = this.pointer(e)
    this.canvas.setPointerCapture(e.pointerId)
    if (e.pointerType === 'mouse') this.canvas.focus({ preventScroll: true })
    this.pressed.set(e.pointerId, p)
    if (this.state.chapter === 'bead') {
      if (this.pressed.size > 1) return
      this.finishApproach()
      const c = pointAt(this.frame, this.view, p), seed = project(this.frame, this.view, TRIANGLE)
      if (!this.state.shown && Math.hypot(p.x - seed.x, p.y - seed.y) < 24) this.demonstrate()
      else this.drop({ x: real(c.re), y: real(c.im) })
    } else if (this.rain && this.rain.filledAt === undefined) {
      this.finishApproach()
      this.rain.brush(p)
      this.sound.sprinkle()
      this.tell({ rain: 'sowing' })
      this.request()
    } else if (this.rain) return
    else if (this.state.chapter === 'islet') this.compare()
    else if (this.state.chapter === 'dive') {
      if (this.pressed.size > 1) return
      if (this.calm) this.advance()
      else this.hold(!this.state.moving)
    } else {
      this.flight = undefined
      this.tap = this.pressed.size === 1 ? p : undefined
    }
  }

  private move = (e: PointerEvent) => {
    const old = this.pressed.get(e.pointerId)
    if (!old) return
    const p = this.pointer(e)
    if (this.rain) {
      if (this.rain.filledAt !== undefined) return
      this.rain.brush(p, old)
      this.pressed.set(e.pointerId, p)
      this.request()
      return
    }
    if (this.state.chapter !== 'coast' && this.state.chapter !== 'free') return
    if (this.tap && Math.hypot(p.x - this.tap.x, p.y - this.tap.y) < 4) return
    this.tap = undefined
    const from = fingers(this.pressed)
    this.pressed.set(e.pointerId, p)
    const to = fingers(this.pressed)
    this.view = gesture(this.frame, this.view, from, to, to.distance / from.distance)
    this.moved()
  }

  private up = (e: PointerEvent) => {
    if (!this.pressed.delete(e.pointerId)) return
    if (this.state.chapter === 'dive' && this.pressed.size === 0) this.hold(false)
    if (this.tap && e.type === 'pointerup') {
      const p = this.tap
      if (!this.state.shown) this.tell({ shown: true })
      this.travel(gesture(this.frame, this.view, p, p, 3.5), .86)
    }
    this.tap = undefined
  }

  private moved() {
    this.flight = undefined
    if (this.state.chapter === 'free') this.tell({ shown: true, camera: this.view, depth: this.view.depth })
    else if (this.view.depth > .11 && !this.state.shown) this.tell({ shown: true })
    if (this.state.chapter === 'coast' && this.view.depth < .01 && this.state.shown) this.tell({ shown: false, lost: false, camera: undefined })
    if (this.state.chapter === 'coast') this.position()
    this.invalidate()
  }

  private wheel = (e: WheelEvent) => {
    if ((this.state.chapter !== 'coast' && this.state.chapter !== 'free') || e.metaKey) return
    e.preventDefault()
    const p = this.pointer(e)
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.frame.h : 1)
    const factor = Math.exp(-Math.max(-180, Math.min(180, delta)) * (e.ctrlKey ? .011 : .004))
    this.view = gesture(this.frame, this.view, p, p, factor)
    this.moved()
  }

  private key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Home') this.go(this.state.chapter)
    else if (e.key === 'Enter') {
      if (e.repeat) return
      if (this.state.chapter === 'dive' && this.state.moving) this.hold(false)
      else this.show()
    } else if (this.state.chapter === 'free' && e.key.startsWith('Arrow')) {
      const { anchor, w, h } = this.frame
      const dx = e.key === 'ArrowRight' ? -.105 : e.key === 'ArrowLeft' ? .105 : 0
      const dy = e.key === 'ArrowDown' ? -.105 : e.key === 'ArrowUp' ? .105 : 0
      this.view = gesture(this.frame, this.view, anchor, { x: anchor.x+dx*w, y: anchor.y+dy*h }, 1)
      this.moved()
    } else if ((this.state.chapter === 'coast' || this.state.chapter === 'free') && ['+', '=', '-', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      const p = this.frame.anchor
      const factor = e.key === '-' || e.key === 'ArrowDown' ? .625 : 1.6
      this.view = gesture(this.frame, this.view, p, p, factor)
      this.moved()
    } else return
    e.preventDefault()
  }

  private marble(): Marble {
    const b = this.bead
    const u = Math.min(b.jumps, Math.max(0, (b.elapsed - .16) / .44))
    const i = Math.floor(u), t = Math.max(0, (u - i - .16) / .84)
    for (let j = 0; j <= i; j++) {
      const p = project(this.frame, this.view, b.points[j])
      this.path[2 * j] = p.x
      this.path[2 * j + 1] = p.y
    }
    const end = project(this.frame, this.view, b.points[Math.min(i + 1, b.jumps)])
    const x = this.path[i * 2], y = this.path[i * 2 + 1]
    return { path: this.path, count: i + 1, x: x + (end.x - x) * t, y: y + (end.y - y) * t,
      lift: 4 * t * (1 - t), pulse: b.jumps ? Math.min(1, Math.max(0, (b.elapsed - .16 - i * .44) / .38)) : 1 }
  }

  private jump(dt: number) {
    const b = this.bead
    if (!b.jumps || b.elapsed >= .6 + .44 * b.jumps) return false
    b.elapsed = this.calm ? .61 + .44 * b.jumps : b.elapsed + dt
    const landed = Math.min(b.jumps, Math.floor((b.elapsed - .16) / .44))
    if (landed > b.landed) {
      b.landed = landed
      this.sound.tap(b.laps[landed])
      const revealAt = b.result === 'away' ? b.jumps : b.cycle ?? 6
      if (landed >= revealAt && this.state.result === 'moving') {
        this.tell({ result: b.result })
      }
    }
    return true
  }

  private tick = (now: number) => {
    this.animation = 0
    if (document.hidden) return
    const dt = this.last ? Math.min(.06, (now - this.last) / 1000) : 0
    this.last = now
    const flight = this.flight
    let fade = 1
    let switchView: { other: Camera; weight: number } | undefined
    if (flight) {
      // A long frame must not keep the next step in transit. Reserve the
      // capped timestep for the held dive and for individual bead landings.
      const t = Math.max(0, (now - flight.started) / (1000 * flight.duration))
      if (flight.dissolve && t < 1) {
        const weight = 1-ease(t)
        switchView = { other: flight.from, weight }
        this.view = { ...flight.to, depth: Math.max(0, flight.to.depth-.53*weight) }
      } else this.view = !flight.via ? fly(flight.from, flight.to, t) : t < .5
        ? fly(flight.from, flight.via, 2 * t) : fly(flight.via, flight.to, 2 * t - 1)
      if (t >= 1) { this.flight = undefined; this.position() }
      if (this.rain) fade = ease(t)
      if (this.state.chapter === 'dive' && (!this.flight || now - this.lastReadout > 90)) {
        this.lastReadout = now
        this.position()
      }
      this.dirty = true
    } else if (this.state.moving) {
      const depth = Math.min(DEEPEST, this.view.depth + 1.07 * dt)
      this.view = dive(depth)
      if (depth >= DEEPEST) { this.landOnArrival = true; this.hold(false) }
      else if (now - this.lastReadout > 90) {
        this.lastReadout = now
        this.position()
      }
      this.dirty = true
    }

    const transition = this.state.chapter === 'dive' && !this.flight && !this.calm ? crossing(this.view.depth) : undefined
    const before = this.join
    this.join = !transition ? 0 : this.state.moving ? Math.min(1, before + 5*dt) : Math.max(0, before - 5*dt)
    if (this.join !== before) this.dirty = true
    let drawn = false
    if (this.dirty) {
      // Change resolution only after a sustained change in cadence. Input
      // gaps and initial shader compilation say little about GPU throughput.
      if ((flight || this.state.moving) && dt > 0) {
        this.frameTime += Math.min(.034, strain(dt))
        if (++this.frameCount === 18) {
          const mean = this.frameTime / this.frameCount
          const budget = this.frame.w < 760 || this.frame.h < 520 ? .0197 : .0169
          if (mean > budget) {
            this.quality = Math.max(.51, this.quality - .105)
            this.smoothWindows = 0
          } else if (mean < budget - .0025 && ++this.smoothWindows >= 7) {
            this.quality = Math.min(.825, this.quality + .105)
            this.smoothWindows = 0
          }
          this.frameTime = this.frameCount = 0
        }
      } else this.frameTime = this.frameCount = this.smoothWindows = 0
      this.time += dt
      this.settle = now + 64
      this.refined = false
      if (transition) transition.weight *= this.join
      drawn = this.renderer.draw(this.frame, this.view, this.quality, this.time, false, switchView ?? (this.join ? transition : undefined), !!this.rain, this.state.moving && !flight)
      this.dirty = false
    } else if (this.settle && now >= this.settle) {
      drawn = this.renderer.draw(this.frame, this.view, 1, this.time, !this.refined, undefined, !!this.rain)
      this.settle = this.refined ? 0 : now + 112
      if (!this.settle && drawn) this.firstPaint = false
      this.refined = true
      if (this.settle && this.state.chapter === 'coast' && this.state.shown) {
        const camera = this.view
        this.renderer.locate(this.frame, camera, lost => {
          if (this.view === camera && !this.flight && lost !== this.state.lost) this.tell({ lost })
        })
      }
    }
    if (drawn && this.landOnArrival && !this.flight) {
      haptic('thud', .62)
      this.landOnArrival = false
    }
    const target = this.state.chapter === 'islet' && this.state.marked && !this.flight ? 1 : 0
    const compare = this.outline !== target
    if (compare) this.outline = this.calm ? target : this.outline + Math.sign(target-this.outline)*Math.min(dt/.86,Math.abs(target-this.outline))
    const raining = !!this.rain?.active
    if (raining && this.rain) {
      this.rain.tick(dt, this.calm)
      const full = this.rain.full
      if (full >= FINISH - 1e-6) this.tell({ rain: 'grown', marked: true })
      else if (!this.rain.active && full >= 0) this.tell({ rain: 'paused' })
      else if ((full >= 2.54 || !this.rain.active) && this.state.rain !== 'bright') this.tell({ rain: 'bright' })
    }
    const beadView = this.state.chapter === 'bead' && !this.flight
    const jumping = beadView && this.jump(dt)
    // Drift a bank of clouds across the glass, then let the sky settle.
    // Reuse the cached terrain and stop requesting frames when at rest.
    const breeze = !this.calm && this.breeze > 0 && (beadView || this.state.chapter === 'coast' && !this.state.shown)
    const clouds = breeze && now >= this.cloudFrame
    if (breeze) {
      this.breeze -= dt
      this.skyClock += dt * Math.min(1, this.breeze * .5)
      if (clouds) this.cloudFrame = now + 1000 / 24
    }
    // The shell checks two consecutive frames before fading out its poster.
    // Keep the cached picture present through the first two refinements.
    if (drawn || clouds || jumping || raining || compare || this.firstPaint) {
      this.renderer.display(this.frame, beadView ? this.marble() : undefined, this.skyClock, this.rain, fade, ease(this.outline))
    }
    if (this.settle || this.flight || this.state.moving || this.join || jumping || compare || this.rain?.active || breeze) this.request()
    else this.last = 0
  }

  dispose() {
    this.abort.abort()
    this.observer.disconnect()
    this.unwatch()
    cancelAnimationFrame(this.animation)
    this.sound.dispose()
    this.renderer.dispose()
  }
}
