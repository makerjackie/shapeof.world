import { advance, clamp, CREST, ENTRY, G, hills, LIFT_SPEED, load, loop, mix, predict, SECOND, smooth, type Motion } from './model'

export const INITIAL = -13.2
export type Page = 'lift' | 'drop' | 'loops' | 'top'
export type Chapter = Exclude<Page, 'top'>
type Auto = 'climb' | 'raise' | 'pinch' | 'slow' | 'fast'
const duration = { climb: 1.58, raise: 1.12, pinch: 3.32, slow: 2.63, fast: 1.48 }
export const loopView = (page: Page) => page === 'loops' || page === 'top'
export const limit = (v: number) => clamp(v, 4, 13)

function trial(shape: number, side = 1) {
  const rail = loop(shape, side),
    forecast = predict(rail, ENTRY)
  return { rail, peak: forecast.peak, top: forecast.top!, train: { s: forecast.peak.s, v: forecast.peak.v } }
}

/** The hand and StepBar operate exactly the same experiments. */
export class Ride {
  page: Page = 'lift'
  course = hills()
  circle = trial(0)
  droplet = trial(1, -1)
  shape = 1
  train: Motion = { s: INITIAL, v: 0 }
  crownSpeed = this.droplet.top.v
  fall = 0
  held = false
  playing = false
  finished = false
  shown = false
  rewind = false
  paused = false
  calm = false
  time = 0
  elapsed = 0
  private auto: { kind: Auto; t: number; start: number } | null = null

  get ready() {
    return this.page === 'lift' && this.train.s >= 0
  }
  get climbing() {
    return this.auto?.kind === 'climb'
  }
  get running() {
    return this.playing || !!this.auto || (this.page === 'top' && this.fall !== (this.weight < -0.001 ? 1 : 0))
  }
  get critical() {
    const r = this.droplet.rail
    return Math.sqrt(G / r.at(r.end / 2).k)
  }
  get weight() {
    const r = this.droplet.rail
    return load(r.at(r.end / 2), this.crownSpeed)
  }
  reading(side: typeof this.circle) {
    const { rail, train } = side
    return this.playing || this.finished ? load(rail.at(train.s), train.v) : side.peak.g
  }
  get status() {
    return {
      page: this.page,
      shown: this.shown,
      ready: this.ready,
      paused: this.paused,
      playing: this.playing,
      rewind: this.rewind,
      tall: this.course.height >= CREST - 0.02,
      passed: this.page === 'drop' && this.train.s > this.course.summit + 4.92,
      pressure: this.weight,
      shape: this.shape,
      finished: this.finished,
      g: [this.circle, this.droplet].map((side) => Number(this.reading(side).toFixed(1))),
      speed: this.crownSpeed,
    }
  }
  enter(step: Page) {
    // Retrying the crown changes the speed only. Keep the bend the visitor chose.
    const shape = this.page === 'top' || (this.page === 'loops' && step === 'top') ? this.shape : 1
    this.page = step
    this.shown = false
    this.finished = false
    this.rewind = false
    this.playing = false
    this.auto = null
    this.held = false
    this.paused = false
    this.elapsed = 0
    this.fall = 0
    if (step === 'lift' || step === 'drop') {
      if (this.course.height !== SECOND) this.course = hills()
      this.train = { s: INITIAL, v: 0 }
      if (step === 'drop') this.release()
    } else {
      this.reshape(shape)
      this.crownSpeed = this.droplet.top.v
      if (step === 'top') this.inspectTop(this.crownSpeed)
    }
  }
  demonstrate() {
    if (this.auto) return
    const kind: Auto = ({ lift: 'climb', drop: 'raise', loops: 'pinch', top: this.crownSpeed <= this.critical ? 'fast' : 'slow' } as const)[
      this.page
    ]
    const start = kind === 'climb' ? this.train.s : kind === 'raise' ? this.course.height : kind === 'pinch' ? this.shape : this.crownSpeed
    this.auto = { kind, t: 0, start }
    this.shown = true
    this.paused = false
    this.held = false
    if (kind !== 'climb') this.playing = false
    if (this.calm) this.animate(duration[kind])
  }
  take() {
    this.auto = null
    if (this.page === 'lift' && !this.ready) this.shown = false
  }
  lift(s: number) {
    this.train.s = clamp(s, this.train.s, 0)
    this.shown = this.ready || this.climbing
  }
  raise(height: number) {
    this.course = hills(height)
    this.train = { s: 0, v: LIFT_SPEED }
    this.playing = false
    this.paused = false
    this.shown = true
    this.rewind = false
  }
  release() {
    this.train = { s: 0, v: LIFT_SPEED }
    this.rewind = false
    this.held = false
    this.playing = true
    this.paused = false
    this.elapsed = 0
  }
  reshape(shape: number) {
    this.playing = false
    this.paused = false
    this.finished = false
    if (shape !== this.shape) this.droplet = trial((this.shape = clamp(shape)), -1)
    for (const side of [this.circle, this.droplet]) side.train = { s: side.peak.s, v: side.peak.v }
  }
  race() {
    this.take()
    this.finished = false
    this.playing = true
    this.paused = false
    this.elapsed = 0
    for (const side of [this.circle, this.droplet]) side.train = { s: 0, v: ENTRY }
  }
  inspectTop(v: number) {
    this.playing = false
    this.crownSpeed = limit(v)
    this.paused = false
    this.droplet.train = { s: this.droplet.rail.end / 2, v: this.crownSpeed }
  }
  private animate(dt: number) {
    const a = this.auto
    if (!a) return
    const t = clamp((a.t += dt) / duration[a.kind])
    if (a.kind === 'climb') this.lift(mix(a.start, 0, 0.54 * t + 0.46 * smooth(t)))
    if (a.kind === 'raise') this.raise(mix(a.start, CREST, smooth(t)))
    if (a.kind === 'pinch') this.reshape(t < 0.45 ? mix(a.start, 0, smooth(t / 0.43)) : smooth((t - 0.53) / 0.47))
    if (a.kind === 'slow')
      this.inspectTop(t < 0.43 ? mix(a.start, this.critical, smooth(t / 0.43)) : this.critical - 2.49 * smooth((t - 0.676) / 0.324))
    if (a.kind === 'fast') this.inspectTop(mix(a.start, this.droplet.top.v, smooth(t)))
    if (t === 1) {
      this.auto = null
      if (a.kind === 'raise') this.release()
    }
  }
  tick(seconds: number) {
    if (this.paused || this.held) return
    this.elapsed += seconds
    if (this.page === 'top') {
      const target = this.weight < -0.001 ? 1 : 0
      this.fall = this.calm ? target : clamp(this.fall + (target ? 1 : -1) * seconds * 3.74)
    }
    if (!this.calm) this.time += seconds
    if (this.auto) {
      this.animate(seconds)
      return
    }
    if (!this.playing) return
    if (this.page === 'drop') {
      const m = advance(this.course.rail, this.train, seconds)
      if (m.v < 0) this.rewind = true
      // Freeze with the tail clear, or on the return stroke. Keep the actual velocity for inspection.
      if (m.s >= this.course.summit + 7 || (this.rewind && m.s <= this.course.valley + 9) || this.elapsed > 24) this.playing = false
    } else if (this.page === 'loops') {
      let cleared = 0
      for (const { train, rail } of [this.circle, this.droplet]) {
        if (train.s < rail.end) {
          const s = train.s,
            v = train.v
          advance(rail, train, seconds)
          if (train.s >= rail.end) {
            train.v = mix(v, train.v, (rail.end - s) / (train.s - s))
            train.s = rail.end
          }
        }
        if (train.s === rail.end) cleared++
      }
      if (cleared === 2) {
        this.playing = false
        this.finished = true
      }
    }
  }
}
