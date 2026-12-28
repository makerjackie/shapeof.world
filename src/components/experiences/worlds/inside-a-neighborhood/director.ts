import { darkness } from './day'
import { EVENING, evening, homeShot, topRide, type Shot } from './evening'
import { gardenAt, trialSpeed, type Spot, type Surface } from './garden-replay'
import { bayDepth, bound, GENERATOR_DELAY, lerp, smooth, STORM_SECONDS, streetDepth, SUMP_L } from './model'
import { B1, DECK, floorY, HOME, LEVELS, type Frame } from './plan'
import { story, type StepId } from './story'
import { blend, liftedView, nearest, rideView, spotView, travel, viewFor, type View } from './view'
import { HIGH, levelAt } from './waterline'

export type Guide = {
  step: StepId
  /** Counts entries into a step, uses of its action and moves of its slider. */
  visit: number; trial: number; seek: number
  acted: boolean; running: boolean; detail: boolean
  /** Position of the slider: a fraction of the way home, seconds of rain, or the hour. */
  t: number
  soil: Surface; spot: Spot
  hold?: View
}
/** A day passes in this many seconds when it plays by itself. */
export const DAY = 30
export const timed = (step: StepId) => step === 'evening' || step === 'storm' || step === 'night'
export const limitOf = (step: StepId) => step === 'evening' ? 1 : step === 'storm' ? STORM_SECONDS : 24
const paceOf = (step: StepId) => step === 'evening' ? 1 / EVENING : step === 'storm' ? trialSpeed : 24 / DAY
export const startOf = (step: StepId) => step === 'night' ? story.night.hour : 0

export const start = (step: StepId, visit = 0): Guide => ({
  step, visit, trial: 0, seek: 0, acted: false, running: timed(step), detail: false, t: startOf(step), soil: 0, spot: 'site',
})
/** Seconds each action takes in the picture. */
const takes: Partial<Record<StepId, number>> = { water: 3.4, lift: 11, garden: 2.8, parcel: 5, waste: 5.2, windows: .5 }

export type Live = {
  step: StepId; hour: number; t: number; done: boolean
  action: number; level: number; pumped: number; power: number; cut: number
  shot?: Shot; moving: boolean
}

const frame = (): Frame => ({
  time: 0, dt: 0, step: 'home', place: 'site', focus: '', selected: '', floor: HOME, y: DECK, mask: 0, ghost: false, night: 0,
  cut: 0, explode: 0, corner: 0, peel: 0, roof: 0, rise: 0, liftY: floorY(1), doors: 0, homeDoor: 0, rider: 0, drive: 1,
  camera: [0, 30, 200], target: [0, 0, 0], distance: 200, mobile: false, paused: false,
  grid: true, emergency: true, backup: false, battery: 1, pump: true, fan: true,
  powered: { lights: false, ac: false, tv: false, hair: false, heater: false, hob: false, kettle: false, washer: false, router: true, fridge: true },
  evs: 24, rain: 0, wet: 0, street: 0, sump: .3, pumping: false, drainPower: true, flood: 0, pressure: .3,
  flows: { sink: 0, shower: 0, washer: 0, toilet: 0, tub: 0, basin: 0 }, flushL: 0, bathL: 0, drainLps: 0, clog: 0, seal: 1,
  router: 'living', network: true, wifi: -48, bell: false, entryReply: false, video: false, tvVideo: true, ontPowered: true, gateSignal: 0,
  load: 0, furniture: 0, force: 0, person: 0, progress: 0,
})

/** Everything that moves by itself. React only says what the visitor asked for. */
export class Director {
  view: View
  aspect = 1.6
  readonly f = frame()
  readonly live: Live
  private from: View; private along = 1
  private visit: number; private trial: number; private seek: number
  private hour: number; private t: number; private stay = 0
  private action = 0; private cut = 0; private rain = 0
  private inside = false
  private held?: View; private grip = false
  constructor(p: Guide, reduced: boolean) {
    this.view = this.from = viewFor(p.step, this.aspect)
    this.visit = p.visit; this.trial = p.trial; this.seek = p.seek
    this.t = p.t
    this.hour = this.goal(p)
    this.action = p.acted ? 1 : 0
    this.live = { step: p.step, hour: this.hour, t: p.t, done: false, action: 0, level: HIGH, pumped: 1, power: 1, cut: 0, moving: true }
    if (p.hold) { this.view = p.hold; this.held = p.hold }
    this.along = p.hold || reduced ? 1 : p.step === 'home' ? 0 : 1
    if (this.along < 1) this.from = this.opening()
  }
  private opening() { const v = viewFor('home', this.aspect); return [v[0] + 6, v[1] + 10, v[2] - 6, v[3] + .3, v[4] + .12, v[5] * 1.3, v[6] * 1.3] as View }
  resize(w: number, h: number) {
    const aspect = w / h
    if (aspect === this.aspect) return
    this.aspect = aspect
    if (!this.held && this.along >= 1) this.view = this.from = viewFor(this.live.step, aspect)
    else if (this.live.step === 'home' && this.along === 0) this.from = this.opening()
  }
  orbitBy(dx: number, dy: number, zoom = 1, pan = false) {
    if (this.inside) return
    const v = [...this.view] as View
    if (pan) {
      const s = v[5] * 1.1
      v[0] -= (Math.cos(v[3]) * dx) * s; v[2] += (Math.sin(v[3]) * dx) * s
      v[1] = bound(v[1] + dy * s, -8, 90)
      v[0] = bound(v[0], -90, 100); v[2] = bound(v[2], -100, 80)
    } else { v[3] -= dx * 3.1; v[4] = bound(v[4] + dy * 1.7, .03, 1.35) }
    v[5] = bound(v[5] * zoom, 3.4, 260); v[6] = bound(v[6] * zoom, 3.4, 420)
    this.view = this.held = v
    this.grip = true
  }
  /** The hour a step asks for. */
  private goal(p: Guide) {
    if (p.step === 'night') return this.t
    if (p.step === 'evening') return story.evening.hour + this.t * 1.1
    if (p.step === 'home') return story.home.hour + .5 * smooth(this.stay, 1, 16)
    if (p.step === 'windows') return story.windows.hour + 1.75 * smooth(this.stay, .6, 17)
    return story[p.step].hour
  }
  private aimFor(p: Guide): View {
    if (p.step === 'garden') return blend(viewFor('garden', this.aspect), liftedView(this.aspect), smooth(this.action))
    if (p.step === 'storm') return spotView(p.spot, this.aspect)
    if (p.step === 'lift') {
      const { liftY } = topRide(this.action)
      return rideView(this.aspect, liftY, (liftY - floorY(1)) / (floorY(LEVELS) - floorY(1)))
    }
    const v = viewFor(p.step, this.aspect)
    if (p.step === 'home' || p.step === 'windows' || p.step === 'night') v[3] += .05 * Math.sin(this.stay * .09)
    return v
  }
  tick(p: Guide, dt: number, seconds: number, reduced: boolean) {
    const f = this.f, entered = p.visit !== this.visit
    if (entered) {
      this.visit = p.visit; this.trial = p.trial; this.action = p.acted ? 1 : 0
      this.stay = 0; this.held = p.hold
      this.t = p.t; this.seek = p.seek
      this.from = this.view; this.along = this.inside || reduced ? 1 : 0
      this.cut = 0
    } else if (p.trial !== this.trial) {
      this.trial = p.trial
      if (story[p.step].again) this.action = 0
      if (this.held) { this.from = this.view; this.along = 0; this.held = undefined }
    }
    if (p.seek !== this.seek) { this.seek = p.seek; this.t = p.t }
    if (!p.hold && this.held && !this.grip) { this.held = undefined; this.from = this.view; this.along = 0 }
    if (p.hold) this.grip = false
    this.stay += dt
    // One clock per step. The day goes round, the other two stop at the end.
    if (timed(p.step) && p.running) {
      this.t += dt * paceOf(p.step)
      if (p.step === 'night') this.t %= 24
      else this.t = Math.min(limitOf(p.step), this.t)
    }
    const goal = this.goal(p)
    if (reduced || p.step === 'night' && this.stay > 1.4 && Math.abs(this.hour - goal) < 1.2) this.hour = goal
    else {
      let gap = goal - this.hour
      if (p.step === 'night' && Math.abs(gap) > 12) gap -= Math.sign(gap) * 24
      const go = Math.sign(gap) * Math.min(Math.abs(gap), Math.max(Math.abs(gap) * 3.1, .55) * dt)
      this.hour = (this.hour + go + 24) % 24
    }
    const wanted = p.acted ? 1 : 0, rate = dt / (takes[p.step] ?? .8)
    this.action = reduced ? wanted : wanted > this.action ? Math.min(1, this.action + rate) : Math.max(0, this.action - rate * (p.step === 'lift' ? 1 : 1.3))

    // The picture as the builders understand it.
    const ev = p.step === 'evening' ? evening(this.t) : undefined
    const storm = p.step === 'storm' ? gardenAt(p.soil, this.t) : undefined
    this.rain = lerp(this.rain, storm ? storm.rate : 0, reduced ? 1 : 1 - Math.exp(-dt * 3.2))
    if (this.rain < .4 && !storm) this.rain = 0
    const off = p.step === 'windows' && p.acted
    this.cut = off ? this.cut + dt : 0
    Object.assign(f, {
      // The storm runs on its own clock, so a paused storm stands still.
      time: storm ? this.t / trialSpeed : seconds, dt, step: p.step, night: Math.max(darkness(this.hour), storm ? .25 : 0),
      place: ev?.place ?? (p.step === 'lift' ? 'core' : 'site'),
      focus: ev?.focus ?? (p.step === 'lift' ? 'lift' : p.step === 'storm' ? p.spot === 'sump' ? 'sump' : 'lane' : ''),
      rise: p.step === 'garden' ? smooth(this.action) : 0,
      grid: !off, emergency: true, backup: off && this.cut > GENERATOR_DELAY, pump: !off,
      drive: ev ? ev.drive : 1, person: ev ? this.t : 0, homeDoor: ev?.homeDoor ?? 0, evs: off ? 0 : 24,
      liftY: floorY(1), doors: 1, rider: 0, y: DECK, floor: HOME, roof: ev && (ev.focus === 'hall' || ev.focus === 'door') ? 1 : 0,
      rain: this.rain, wet: 0, street: 0, sump: .3, flood: 0, pumping: false, crestLps: undefined, rampLps: undefined, pumpLps: undefined,
      progress: this.t, paused: timed(p.step) && !p.running,
    })
    if (ev) {
      Object.assign(f, ev.lift)
      const s = ev.state
      Object.assign(f.powered, { lights: s >= 6, ac: s >= 7, heater: s >= 8, hob: s >= 9, tv: s >= 10 })
      f.flows.shower = s >= 8 ? .15 : 0
      f.evs = this.t < .236 ? 23 : 24
      f.night = Math.max(.4, f.night)
    } else Object.assign(f.powered, { lights: true, ac: false, heater: false, hob: false, tv: false })
    if (p.step === 'lift') {
      Object.assign(f, topRide(this.action))
      f.y = f.liftY < (B1 + floorY(LEVELS)) / 2 ? floorY(1) : floorY(LEVELS)
    }
    if (storm) {
      const s = storm.rain
      Object.assign(f, {
        street: streetDepth(s) / 1000, sump: s.sump / SUMP_L, flood: bayDepth(s) / 1000, pumping: storm.pumpLps > 0,
        crestLps: storm.overLps, rampLps: storm.rampLps, pumpLps: storm.pumpLps,
      })
    }
    f.wet = bound(this.rain / 90 + f.street * 20)
    const pumped = p.step === 'water' ? 1 - smooth(this.action, 0, 1) : 1
    Object.assign(this.live, {
      step: p.step, hour: this.hour, t: this.t, done: timed(p.step) && p.step !== 'night' && this.t >= limitOf(p.step),
      action: this.action, pumped, level: levelAt(pumped), power: off ? 0 : 1, cut: this.cut,
    })

    // Where to stand.
    this.inside = !!ev
    this.live.shot = ev ? homeShot(this.t, this.aspect) : undefined
    if (ev) { this.along = 1; this.view = this.from = viewFor('evening', this.aspect); this.live.moving = p.running; return this.live }
    const to = this.aimFor(p)
    if (this.held) this.view = this.held
    else if (this.along < 1 && !reduced) {
      const slow = p.step === 'home' ? 5.2 : 1.9
      this.along = Math.min(1, this.along + dt / slow)
      const target = [...to] as View
      this.from = [...this.from] as View
      this.from[3] = nearest(target[3], this.from[3])
      this.view = travel(this.from, target, smooth(this.along))
    } else this.view = to
    this.live.moving = this.along < 1 || Math.abs(this.hour - goal) > .02 || this.action !== wanted
    return this.live
  }
}
