import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { atWhale, clamp, CUP_TRIAL, depthAt, ease, MAX_DEPTH, SEDIMENT_TIME, STOPS, stopAt, TOUCH_TIME, travel, type Stop } from './model'

export type Place = Stop | 'compare' | 'return'
type Phase = 'water' | 'landing' | 'floor' | 'compare' | 'ascent' | 'home'
export type View = {
  depth: number
  deepest: number
  phase: Phase
  lamp: boolean
  seen: boolean
  beam: number
  aimed: boolean
  target?: Stop
}

export function here(v: View): Place {
  if (v.target) return v.target
  if (v.phase === 'compare') return 'compare'
  if (v.phase === 'home' || v.phase === 'ascent') return 'return'
  return stopAt(v.depth)
}

export function restore(query: Record<string, string>): View {
  const step = readOption(query, 'step', [...Object.keys(STOPS), 'compare', 'return'] as Place[], 'surface')
  const z = step === 'compare' ? MAX_DEPTH : step === 'return' ? 0 : STOPS[step]
  const depth = readNumber(query, 'z', z, { min: 0, max: MAX_DEPTH })
  const phase: Phase = step === 'return' ? depth === 0 ? 'home' : 'ascent'
    : depth === MAX_DEPTH ? step === 'compare' ? 'compare' : 'floor' : 'water'
  const deepest = phase === 'ascent' || phase === 'home' ? MAX_DEPTH
    : readNumber(query, 'max', depth, { min: depth, max: MAX_DEPTH })
  const stop = stopAt(depth)
  const lamp = stop === 'red' || stop === 'stars' ? readBoolean(query,'lit',stop === 'stars') : stop !== 'surface'
  return {
    depth, deepest, phase, lamp, seen: readBoolean(query,'seen',stop === 'red' ? lamp : stop === 'stars' && !lamp),
    beam: readNumber(query, 'beam', .19, { min: 0, max: 1 }), aimed: readBoolean(query,'aimed',false),
  }
}

export function share(v: View) {
  // Links describe the place in the water, including retained foam deformation.
  // A shared landing reopens with the sediment settled.
  const step = v.phase === 'compare' ? 'compare' : v.phase === 'ascent' || v.phase === 'home' ? 'return' : stopAt(v.depth)
  return {
    step, z: +v.depth.toFixed(3), max: +v.deepest.toFixed(3), lit: v.lamp, seen: v.seen,
    ...(step === 'plain' ? { beam: +v.beam.toFixed(3), aimed: v.aimed } : {}),
  }
}

type Move = { from: number; end: number; t: number; duration: number; after?: 'back' | 'home' }
type Sweep = { start: number; end: number; t: number }
const UP_TIME = 9.3

/** One continuous reversible route. A gesture takes over at the current point,
 * including partway through a guided move. The cup remembers maximum pressure. */
export class Journey {
  view: View
  touchdown = -1
  comparison = 0
  release = -1
  private flight?: Move
  private sweep?: Sweep
  private lookUp = false
  private returnPending = false
  private drawBack = false
  private pendingLamp?: boolean

  constructor(initial: View) {
    this.view = { ...initial }
    if (initial.depth === MAX_DEPTH) this.touchdown = TOUCH_TIME
    if (initial.phase === 'compare') this.comparison = 1
    if (initial.phase === 'home') this.release = UP_TIME + 2
    if (initial.phase === 'ascent') {
      this.release = 1
      this.move(0, UP_TIME*travel(initial.depth), 'home')
    }
  }

  get moving() {
    return !!(this.flight || this.sweep || this.view.phase === 'landing' || this.view.phase === 'ascent'
      || this.lookUp || this.returnPending || this.drawBack || (this.view.phase === 'compare' && this.comparison < 1))
  }

  private move(end: number, duration = 1.28, after?: Move['after']) {
    this.flight = { from: travel(this.view.depth), end, t: 0, duration, after }
  }

  private place(z: number) {
    const v = this.view, old = stopAt(v.depth), current = stopAt(z)
    v.depth = z
    v.deepest = Math.max(v.deepest, z)
    if (current !== old) {
      v.lamp = current !== 'surface' && current !== 'red'
      v.seen = false
      v.aimed = false
      v.beam = .19
    }
    if (v.target === current && this.pendingLamp != null) {
      this.light(this.pendingLamp)
      this.pendingLamp = undefined
    }
    if (v.phase === 'ascent') return
    if (z === MAX_DEPTH) {
      if (this.touchdown < 0) {
        this.release = -1
        this.touchdown = 0
        v.phase = 'landing'
      }
    } else {
      this.touchdown = -1
      v.phase = 'water'
    }
  }

  private takeOver() {
    this.flight = undefined
    this.sweep = undefined
    this.view.target = undefined
    this.pendingLamp = undefined
    this.lookUp = this.returnPending = false
    this.drawBack = this.comparison > 0
    if (this.view.phase === 'ascent' || this.view.phase === 'compare' || this.view.phase === 'home') {
      this.view.phase = this.view.depth === MAX_DEPTH ? 'floor' : 'water'
    }
  }

  drag(z: number) {
    this.takeOver()
    this.place(clamp(z,0,MAX_DEPTH))
  }

  enter(to: Stop) {
    const fresh = this.view.phase === 'home' && (to === 'surface' || to === 'red')
    this.takeOver()
    const v = this.view
    if (fresh) { v.deepest = 0; this.release = -1 }
    if (to === 'bottom' && v.depth === MAX_DEPTH) return
    v.target = to
    v.seen = v.aimed = false
    v.beam = .19
    if (stopAt(v.depth) === to) v.lamp = to !== 'surface' && to !== 'red'
    this.move(STOPS[to], to === 'bottom' ? 1.6 : 1.29)
  }

  light(on: boolean) {
    const v = this.view
    if (here(v) !== 'red' && here(v) !== 'stars') return
    // An early second press may arrive while the camera is still in the last
    // chapter. Apply the switch on entry without ever jumping to the stop.
    if (v.target && v.target !== stopAt(v.depth)) { this.pendingLamp = on; return }
    v.lamp = on
    if (on === (here(v) === 'red')) v.seen = true
  }

  sample() {
    this.takeOver()
    this.view.target = 'cup'
    this.move(CUP_TRIAL,1.42,'back')
  }

  aim(value?: number) {
    const v = this.view
    if (!atWhale(v.depth)) { this.enter('plain'); return }
    this.sweep = undefined
    if (value == null) this.sweep = { start: v.beam, end: v.beam > .58 ? .18 : .89, t: 0 }
    else v.beam = clamp(value)
    v.aimed = true
  }

  compare() {
    if (this.view.depth !== MAX_DEPTH) {
      this.enter('bottom')
      this.lookUp = true
    } else if (this.view.phase === 'landing') this.lookUp = true
    else {
      this.takeOver()
      this.view.phase = 'compare'
      this.drawBack = false
    }
  }

  ascend() {
    if (this.view.phase === 'ascent') { this.move(0,1.4,'home'); return }
    if (this.view.phase !== 'compare' && this.view.phase !== 'floor') {
      this.compare()
      this.returnPending = true
      return
    }
    this.takeOver()
    this.view.phase = 'ascent'
    this.release = -1
  }

  tick(dt: number, reduced: boolean, comparisonReady = true) {
    const v = this.view
    if (this.drawBack) {
      this.comparison = reduced ? 0 : Math.max(0, this.comparison-dt/1.28)
      this.drawBack = this.comparison > 0
    }
    if (v.phase === 'landing') {
      // Start the three seconds on the first actually settled frame, even
      // when the previous frame crossed the end of the sediment animation.
      const next = this.touchdown+dt
      this.touchdown = this.touchdown < SEDIMENT_TIME && next >= SEDIMENT_TIME-1e-9
        ? SEDIMENT_TIME : next
      if (this.touchdown >= TOUCH_TIME-1e-9) v.phase = 'floor'
    }
    if (v.phase === 'floor' && this.lookUp && this.touchdown >= TOUCH_TIME+1.1) {
      this.lookUp = false
      v.phase = 'compare'
    } else if (v.phase === 'floor' && this.lookUp) this.touchdown += dt
    if (v.phase === 'compare' && comparisonReady) {
      this.comparison = reduced ? 1 : Math.min(1,this.comparison+dt/1.54)
      if (this.comparison === 1 && this.returnPending) this.ascend()
    }
    if (this.drawBack) return
    if (v.phase === 'ascent') {
      this.touchdown = -1
      this.release = Math.max(0,this.release)+dt
      if (!this.flight && (reduced || this.release > .74)) this.move(0, UP_TIME, 'home')
    }
    if (this.sweep) {
      const s = this.sweep
      s.t = reduced ? 1 : Math.min(1,s.t+dt/1.51)
      v.beam = s.t === 1 ? s.end : s.start+(s.end-s.start)*ease(0,1,s.t)
      if (s.t === 1) this.sweep = undefined
    }
    const f = this.flight
    if (!f) return
    f.t = reduced ? 1 : f.t+dt/f.duration
    // Do not round-trip an endpoint through the inverse scale. Even a few
    // ulps on that last frame could move the retained maximum past the stop.
    if (f.t > 1-1e-9) f.t=1
    const t = ease(0,1,f.t)
    this.place(f.t === 1 ? f.end : depthAt(f.from+(travel(f.end)-f.from)*t))
    if (f.t < 1) return
    this.flight = undefined
    if (f.after === 'back') { this.move(STOPS.cup,1.14); return }
    if (f.after === 'home') v.phase = 'home'
    v.target = undefined
  }
}
