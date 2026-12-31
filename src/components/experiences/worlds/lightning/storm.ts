import { haptic } from '~/lib/app-bridge'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import { acousticMap, type Location } from './acoustics'
import type { Moment } from './channel'
import { Input, type Grab } from './input'
import { clamp, mix, movedLayout, random, smooth, START, type Layout, type Point, type Site } from './model'
import { between, clearing, CURRENT_SECONDS, FIRST, SPOTS, type Spot } from './places'
import { Renderer } from './renderer'
import { countAt } from './sequence'
import type { Snapshot } from './share'
import { advance, frame, lift, light, projection, stageLimit } from './timeline'
import { lens, type SceneId } from './view'
import { WeatherSound } from './weather-sound'
import type { Result, Trial } from './worker'

export type Readout = Snapshot & {
  winner?: Site
  held?: Grab
  keys?: Grab
  playing: boolean
  tried: boolean
  heard: boolean
  delay: number
  seconds: number
  attempts: number
}
export function initial(state: Snapshot): Readout {
  return {
    ...state,
    playing: false,
    tried: false,
    progress: Math.max(0, state.progress),
    heard: false,
    delay: 0,
    seconds: -1,
    attempts: 0,
  }
}

export class Storm {
  private artist: Renderer
  private sound: WeatherSound
  private worker: Worker
  private input: Input
  private serial = 0
  private sent = 0
  private consumed = 0
  private seed: number
  private nextSeed: () => number
  private past: number[] = []
  private held?: Grab
  private lastMoved: Snapshot['last'] = 'none'
  private demo = 0
  private tried = false
  private disposed = false
  private observer: ResizeObserver
  private detach: () => void
  private raf = 0
  private last = 0
  private nextReport = 0
  private lead = 0
  private hold = 0
  private heldStill = false
  private seconds = 0
  private shot = false
  private heard = false
  private target: Location = { ...FIRST }
  private attempts = 0
  private walking?: { from: Point; to: Point; elapsed: number }
  private opened = 0.68
  private movingFrom = projection('cloud')
  private transition = 1
  public keys?: Grab
  public layout: Layout
  public lens = lens(1, 1, 0, 0)
  public playing = false
  readonly m: Moment = {
    phase: 'cloud',
    progress: 0,
    time: 0,
    power: 0,
    adaptation: 0,
    grip: 0,
    cloudLight: 0.85,
    flare: 0,
    calm: false,
    flash: null,
    fork: null,
    traces: [],
    inside: 0,
    opening: 0.49,
    charged: 0.07,
    current: 0,
    updraft: 0,
    map: 0,
    soundMap: null,
    elapsed: -1,
    previous: [],
    shelter: 0,
    spot: 'tree',
    actor: null,
    pulse: 0,
    clear: 0,
  }
  constructor(
    private canvas: HTMLCanvasElement,
    private calm: boolean,
    private report: (r: Readout) => void,
    start: Snapshot,
  ) {
    this.layout = { ...start.layout }
    this.seed = start.seed
    this.nextSeed = random(this.seed)
    this.past = start.trails
    this.artist = new Renderer(canvas, this.invalidate)
    this.sound = new WeatherSound()
    this.input = new Input(canvas, this)
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }: MessageEvent<Result>) => {
      this.consumed = data.request
      if (data.request !== this.serial) {
        this.send()
        return
      }
      const m = this.m
      m.flash = data.flash
      m.fork = data.fork
      if (data.traces) m.traces = data.traces
      if (this.risk && (m.phase === 'return' || m.phase === 'repeat')) {
        this.go('shelter')
        return
      }
      if (m.phase === 'reach') m.progress = Math.min(m.progress, stageLimit(m))
      if (m.phase === 'thunder' && this.shot && !m.soundMap) this.strike(this.target, true)
      this.notify()
      this.invalidate()
    }
    this.observer = new ResizeObserver(this.invalidate)
    this.observer.observe(canvas)
    this.detach = subscribeWorldPlayback({ onResume: this.resume })
    document.addEventListener('visibilitychange', this.resume)
    const m = this.m
    this.target = start.target
    this.opened = m.opening = start.opening
    m.charged = start.charge
    m.spot = start.spot
    this.lastMoved = start.last
    m.phase = start.phase
    this.movingFrom = projection(start.phase)
    Object.assign(m, {
      inside: this.movingFrom.inside,
      map: this.movingFrom.map,
      shelter: this.movingFrom.shelter,
      clear: this.movingFrom.clear,
    })
    m.calm = calm
    this.playing = this.timed()
    if (start.progress >= 0 && this.playing) {
      m.progress = start.progress
      this.playing = false
      this.hold = m.progress === 1 ? start.hold : 0
      this.heldStill = this.hold === 0
    }
    this.tried = this.past.length > 0 || start.last !== 'none' || start.charge >= 0.55
    this.input.reset()
    this.request()
    this.notify()
  }
  private get risk() {
    return this.m.flash?.reach.joined === 'person'
  }
  private get ready() {
    return this.consumed === this.serial && !!this.m.flash
  }
  private timed() {
    return ['air', 'reach', 'return', 'repeat'].includes(this.m.phase)
  }
  private send() {
    const trial: Trial = { request: this.serial, seed: this.seed, layout: this.layout }
    if (this.past.length && this.m.traces.length === 0) trial.trails = this.past
    this.worker.postMessage(trial)
    this.sent = this.serial
  }
  private request() {
    this.serial++
    if (this.sent === this.consumed) this.send()
    this.invalidate()
  }
  private notify() {
    const m = this.m,
      stage = m.phase
    if (this.disposed) return
    const winner =
      stage === 'reach' && this.ready && m.progress >= stageLimit(m) && !this.held ? m.flash?.reach.joined : undefined
    const tried =
      stage === 'thunder' ? this.attempts >= 3 : stage === 'shelter' ? m.spot === 'car' || m.spot === 'house' : this.tried
    this.report({
      phase: stage,
      layout: { ...this.layout },
      winner,
      held: this.held,
      keys: this.keys,
      last: this.lastMoved,
      seed: this.seed,
      progress: m.progress,
      hold: this.hold,
      opening: m.opening,
      charge: m.charged,
      playing: this.playing,
      tried,
      spot: m.spot,
      target: this.target,
      detail: -1,
      trails: this.past,
      heard: this.heard,
      delay: m.soundMap?.seconds ?? 0,
      seconds: m.elapsed,
      attempts: this.attempts,
    })
  }
  private resume = () => {
    this.last = 0
    this.invalidate()
  }
  private invalidate = () => {
    if (!this.raf && !this.disposed && !document.hidden) this.raf = requestAnimationFrame(this.tick)
  }
  private moveCamera(dt: number) {
    const { canvas, m } = this
    this.transition = this.calm ? 1 : clamp(this.transition + dt / 1.12)
    const { wide, zoom } = frame(m, this.movingFrom, this.transition)
    this.lens = lens(canvas.clientWidth, canvas.clientHeight, wide, zoom, m.inside, m.clear)
  }
  private tick = (now: number) => {
    this.raf = 0
    if (document.hidden || !this.canvas.clientWidth || !this.canvas.clientHeight) return
    const real = this.last ? Math.max(0, (now - this.last) * 0.001) : 0,
      dt = Math.min(0.055, real)
    this.last = now
    this.moveCamera(dt)
    const m = this.m,
      phase = m.phase
    m.calm = this.calm
    m.grip = this.held === 'person' ? 1 : 0
    this.seconds += dt
    let live = false,
      changes = false
    if (phase === 'cloud' && !m.calm) {
      m.time += dt
      live = true
    }
    if (phase === 'clear' && !m.calm && this.seconds < 8.7) {
      m.time += dt
      live = true
    }
    if (phase === 'charge') {
      live = lift(m, dt, this.opened, this.seconds)
      if (live && !m.calm) m.time += dt * 0.89
      changes = live && (m.updraft > 0 || m.opening !== this.opened || this.seconds < 1)
    }
    if (phase === 'thunder') {
      if (!this.shot && this.ready && m.map > 0.96) this.strike(this.target, true)
      if (!this.shot) live = true
      if (m.soundMap) {
        const before = m.elapsed
        m.elapsed = Math.min(
          m.elapsed + (before === 0 ? Math.min(real, 0.016) : real),
          // Audio continues independently. The last visible ripple fades 1.29 s after arrival.
          Math.max(m.calm ? 3.12 : 1.2, m.soundMap.seconds + 1.29),
        )
        if (!this.heard && m.elapsed >= m.soundMap.seconds) {
          haptic('thud', 0.66)
          this.heard = true
          this.notify()
        } else if (!this.heard && Math.floor(before) !== Math.floor(m.elapsed)) {
          this.notify()
        }
        live = before !== m.elapsed
      }
    }
    if (phase === 'shelter') {
      if (this.walking) {
        const path = this.walking
        path.elapsed = this.calm ? 1 : clamp(path.elapsed + dt / 0.63)
        if (path.elapsed === 1) {
          m.actor = null
          this.walking = undefined
          m.pulse = 0
        } else m.actor = between(path.from, path.to, smooth(path.elapsed))
        live = true
      }
      if (!m.actor && m.pulse < CURRENT_SECONDS) {
        m.pulse = this.calm ? CURRENT_SECONDS : Math.min(CURRENT_SECONDS, m.pulse + dt)
        live = m.pulse < CURRENT_SECONDS
      }
    }
    if (this.demo > 0) {
      this.demo = m.calm ? 0 : Math.max(0, this.demo - dt)
      const k = smooth(1 - this.demo)
      this.layout = { ...START, rodX: mix(START.rodX, -9, k), rodHeight: mix(START.rodHeight, 15, k) }
      if (!this.demo) {
        this.request()
        this.playing = true
        this.lead = 0
      }
      live = true
    }
    if (this.playing && this.timed() && this.ready) {
      if (this.lead > 0) this.lead -= dt
      else {
        const before = m.progress
        advance(m, dt)
        this.cues(before, m.progress)
        changes = true
        if (m.progress >= stageLimit(m)) {
          this.playing = false
          this.notify()
          changes = false
        }
      }
    }
    const rest = phase === 'return' && m.progress === 1 && !this.heldStill
    this.hold = rest ? Math.min(3, this.hold + dt) : 0
    if (rest) changes = true
    const lighting = light(m, dt, this.hold, this.heldStill)
    if (changes && now >= this.nextReport) {
      this.nextReport = now + (phase === 'repeat' ? 32 : 92)
      this.notify()
    }
    if (rest && !lighting && this.hold >= 1.94) this.notify()
    if (!live && phase === 'charge' && !this.heldStill) {
      this.notify()
      this.heldStill = true
    }
    const moving = live || this.transition < 1 || this.playing || lighting
    const hiss = phase === 'reach' && this.ready && m.progress < stageLimit(m) && m.progress > 0.26 ? m.progress : 0
    this.sound.update(hiss, phase === 'clear')
    this.artist.draw(this.lens, m, this.layout, moving || !!this.held)
    if (moving) this.invalidate()
    else this.last = 0
  }
  private cues(before: number, after: number) {
    const m = this.m
    if (!m.flash || this.risk || after <= before) return
    if (m.phase === 'reach' && before < 1 && after >= 1) haptic('tap', 0.85)
    if (m.phase === 'return' && before < 0.072 && after >= 0.072) {
      haptic('thud', 0.52)
      this.sound.strike(acousticMap(m.flash, { east: 82, north: -74 }), m.flash.seed, 0.88, 0.41)
    }
    if (m.phase === 'repeat' && countAt(after) > countAt(before)) {
      haptic('thud', countAt(after) === 1 ? 0.66 : 0.44)
      if (countAt(after) === 1) this.sound.strike(acousticMap(m.flash, { east: 300, north: -132 }), m.flash.seed, 0.52)
    }
  }
  snapshot() {
    if (this.disposed || !this.lens.width) return null
    this.artist.draw(this.lens, this.m, this.layout, false)
    return this.canvas.toDataURL('image/jpeg', 0.92)
  }
  reduce(value: boolean) {
    this.calm = value
    this.invalidate()
  }
  focus(value?: Grab) {
    this.keys = value
    this.notify()
  }

  go(wanted: SceneId, byFinger = false) {
    const m = this.m,
      phase = this.risk && (wanted === 'return' || wanted === 'repeat') ? 'shelter' : wanted
    this.movingFrom = {
      wide: this.lens.wide,
      zoom: this.lens.zoom,
      inside: m.inside,
      map: m.map,
      shelter: m.shelter,
      clear: m.clear,
    }
    this.transition = 0
    this.interrupt()
    if (m.phase !== 'return' || phase !== 'repeat') this.sound.cancel()
    this.held = undefined
    this.keys = undefined
    this.heldStill = false
    this.hold = this.seconds = 0
    m.progress = 0
    m.phase = phase
    this.shot = false
    this.heard = false
    this.attempts = 0
    m.elapsed = -1
    m.previous = []
    m.soundMap = null
    m.actor = null
    m.pulse = 0
    this.walking = undefined
    if (!byFinger) this.input.reset()
    if (phase === 'charge') {
      this.opened = 0.64
      m.opening = 0.1
      m.charged = 0.079
      m.updraft = 0.19
      this.tried = false
    }
    if (phase === 'shelter') m.spot = 'tree'
    if (phase === 'thunder') this.target = { ...FIRST }
    if (phase === 'reach') this.tried = !!this.past.length || this.lastMoved !== 'none'
    if (phase === 'cloud') {
      this.wipe()
      this.tried = false
      this.lastMoved = 'none'
      this.layout = { ...START }
      this.reroll()
    }
    this.lead = this.calm ? 0 : phase === 'return' ? 0.75 : phase === 'reach' ? 0.52 : phase === 'repeat' ? 0.17 : 0.12
    this.playing = this.timed()
    this.notify()
    this.invalidate()
  }
  demonstrate() {
    switch (this.m.phase) {
      case 'charge':
        this.stir()
        break
      case 'reach': {
        if (this.risk) {
          this.go('shelter')
          return
        }
        this.tried = true
        this.playing = false
        this.demo = 1
        this.m.progress = 0
        this.lastMoved = 'rod'
        this.wipe()
        break
      }
      case 'thunder': {
        const point = this.attempts < 2 ? { east: -214, north: 96 } : { east: -1095, north: -913 }
        this.strike(point)
        break
      }
      case 'shelter':
        this.takeShelter('car')
        break
    }
    this.notify()
    this.invalidate()
  }
  interrupt() {
    if (this.demo) {
      this.demo = 0
      this.request()
    }
  }
  private wipe() {
    this.m.traces = []
    this.past = []
  }
  private reroll() {
    this.seed = (this.nextSeed() * 4294967296) >>> 0
    this.request()
  }
  repeat() {
    const m = this.m
    if (m.phase === 'reach' && this.ready && m.flash && m.progress === 1 && !this.risk) {
      this.tried = true
      this.past = [m.flash.seed, ...this.past].slice(0, 3)
      m.traces = [m.flash.reach, ...m.traces].slice(0, 3)
    }
    this.demo = 0
    if (m.phase === 'air') this.wipe()
    if (m.phase === 'air' || m.phase === 'reach') this.reroll()
    this.sound.cancel()
    this.heldStill = false
    this.playing = true
    m.progress = 0
    this.hold = 0
    this.lead = m.phase === 'return' ? 0.47 : 0
    this.notify()
    this.invalidate()
  }
  toggle() {
    if (this.m.progress >= stageLimit(this.m)) {
      this.repeat()
      return
    }
    this.playing = !this.playing
    this.heldStill = false
    this.notify()
    this.invalidate()
  }
  grab(target?: Grab) {
    this.playing = false
    this.held = target
    this.heldStill = true
    this.notify()
    this.invalidate()
  }
  moveThing(start: Layout, target: Grab, dx: number, dy: number) {
    const p = movedLayout(start, target, dx, dy)
    if ((Object.keys(p) as (keyof Layout)[]).every((k) => p[k] === this.layout[k])) return
    this.tried = true
    this.lastMoved = target
    this.wipe()
    this.layout = p
    this.m.progress = 0.62
    this.request()
    this.notify()
  }
  release(target: Grab | undefined, moved: boolean, running: boolean, time: number) {
    this.held = undefined
    if (target && moved) {
      this.m.progress = 0.037
      this.lead = 0
      this.playing = true
    } else if (!moved) {
      if (time >= stageLimit(this.m)) {
        this.m.progress = 0
        this.lead = this.m.phase === 'return' ? 0.47 : 0
      }
      this.playing = !running
    }
    this.heldStill = !this.playing
    this.notify()
    this.invalidate()
  }
  seek(value: number) {
    if (!this.timed()) return
    const before = this.m.progress
    this.m.progress = clamp(value, 0, stageLimit(this.m))
    this.playing = false
    this.heldStill = true
    this.hold = 0
    this.lead = 0
    if (this.m.phase === 'repeat' || this.m.phase === 'reach') this.cues(before, this.m.progress)
    this.notify()
    this.invalidate()
  }
  spread(open: number, wind: number) {
    this.opened = clamp(open, 0.31, 1)
    if (wind > 0.038) {
      this.tried = true
      this.m.updraft = Math.max(wind * 1.35, this.m.updraft)
      this.opened = Math.max(this.opened, 0.88)
    }
    this.heldStill = false
    this.seconds = 0
    this.notify()
    this.invalidate()
  }
  stir() {
    this.spread(1, 1)
    this.m.charged = Math.max(this.m.charged, 0.11)
  }
  strike(point: Location, automatic = false) {
    const m = this.m
    if (!automatic && m.soundMap) m.previous = [this.target, ...m.previous].slice(0, 2)
    this.target = point
    this.shot = true
    if (!m.flash) return
    this.heard = false
    m.elapsed = 0
    m.soundMap = acousticMap(m.flash, this.target)
    this.attempts = Math.min(3, m.previous.length + 1)
    this.sound.strike(m.soundMap, m.flash.seed)
    this.notify()
    this.invalidate()
  }
  listenAt(dx: number, dy: number, key: string) {
    const n = Number(key)
    const options = [{ east: -214, north: 96 }, FIRST, { east: -1095, north: -913 }]
    const { east, north } = this.target
    this.strike(options[n - 1] ?? { east: clamp(east + dx * 290, -1300, 1300), north: clamp(north - dy * 290, -1060, 1240) })
  }
  walk(point: Point) {
    this.walking = undefined
    const v = clearing(this.lens.width, this.lens.height)
    const p = v.ground(point)
    p.y = Math.min(p.y, (v.bank(p.x) - 0.31) / 0.546)
    this.m.actor = p
    this.m.spot = v.near(p)
    this.m.pulse = 0
    this.notify()
    this.invalidate()
  }
  takeShelter(spot: Spot) {
    const m = this.m
    const v = clearing(this.lens.width, this.lens.height)
    const from = m.actor ?? v.targets[m.spot]
    m.spot = spot
    this.walking = { from, to: v.targets[spot], elapsed: 0 }
    m.pulse = 0
    this.notify()
    this.invalidate()
  }
  nextSpot(dir: number) {
    this.takeShelter(SPOTS[(SPOTS.indexOf(this.m.spot) + dir + SPOTS.length) % SPOTS.length])
  }
  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.worker.terminate()
    this.observer.disconnect()
    this.detach()
    document.removeEventListener('visibilitychange', this.resume)
    this.input.dispose()
    this.sound.dispose()
    this.artist.dispose()
  }
}
