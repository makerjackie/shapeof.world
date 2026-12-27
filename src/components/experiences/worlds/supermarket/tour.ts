import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import {
  BAYS,
  CLOSE,
  DEFAULT,
  DELIVERY,
  SUGGESTED,
  bareTime,
  busyTime,
  clamp,
  mix,
  sample,
  simulate,
  type Day,
  type Plan,
  type Trip,
} from './model'

export const SHOTS = [
  'take',
  'rewind',
  'dock',
  'cold',
  'restock',
  'store',
  'gap',
  'layout',
  'supply',
  'queue',
  'day',
  'result',
] as const
export type Shot = (typeof SHOTS)[number]
export const POINTS = ['milk', 'delivery', 'cooler', 'cart', 'produce', 'bread', 'goods', 'checkout', 'guest'] as const
export type Detail = (typeof POINTS)[number]
export const sectionCount = (item: Detail | null) =>
  item === 'goods' ? 8 : item === 'produce' || item === 'checkout' ? 4 : item === 'cooler' ? 3 : 1
const firstSection = (item: Detail | null) => (item === 'produce' ? 2 : item === 'goods' ? 4 : 0)
export type Milestone = 'shelf' | 'line'
export type ReplayVisit = (id: number, moment: Milestone, original: boolean) => void
export type Orbit = { x: number; y: number; z: number; radius: number; yaw: number; pitch: number }
export type ScenePin = { id: Detail; x: number; y: number }
export const manage = (shot: Shot) => ['layout', 'supply', 'queue', 'day', 'result'].includes(shot)
export const demonstration = (shot: Shot) => ['cold', 'gap', 'layout', 'supply', 'queue'].includes(shot)
export const film = (shot: Shot) => ['take', 'rewind', 'dock', 'cold', 'restock'].includes(shot)
export const needsScrub = (shot: Shot) => ['rewind', 'dock', 'restock'].includes(shot)
export const lengthOf = (shot: Shot) =>
  (({ take: 4.85, rewind: 9.4, dock: 8, cold: 5, restock: 10.5 }) as Partial<Record<Shot, number>>)[shot] ?? 0
export const RATES = [2, 60, 600] as const
const numeric = <T extends number>(raw: number, choices: readonly T[], fallback: T): T =>
  choices.find((n) => n === raw) ?? fallback

export type DayPlan = {
  day: Day
  peak: number
  empty: number
}
const bake = (p: Plan): DayPlan => {
  const day = simulate(p)
  return { day, peak: busyTime(day), empty: bareTime(day) }
}
export const planKey = (p: Plan) => [p.bay, p.every, p.lanes].join('.')
export const samePlan = (a: Plan, b: Plan) => planKey(a) === planKey(b)

/**
 * The guide and free exploration share a clock. A new plan replaces the
 * replay at the same timestamp, with precisely the same exogenous inputs.
 * Keep only two days in memory (original and current).
 */
export class MarketSession {
  readonly base = bake(DEFAULT)
  work = this.base
  shot: Shot = 'take'
  plan: Plan
  u = 0
  t = 0
  rate: number = 2
  playing = true
  cut = 0
  shown = false
  original = false
  detail: Detail | null = null
  guest = -1
  section = 0
  orbit: Orbit | null = null
  poseKey = 0
  eventKey = 0
  pins = true
  private jump?: { from: number; to: number; dt: number }
  private edited = false
  private resumeRate: number | null = null
  reading = false

  constructor(shot: Shot = 'take', plan: Plan = DEFAULT, edited = false) {
    this.plan = { ...plan }
    const custom = !samePlan(this.plan, DEFAULT)
    this.edited = edited || custom
    if (custom) this.work = bake(this.plan)
    this.enter(shot)
  }
  get journey() {
    return manage(this.shot) && !this.original ? this.work : this.base
  }
  get day() {
    return this.journey.day
  }
  get ledger() {
    return sample(this.day, this.t)
  }
  /** The cutaway reuses the inventory just after receiving at 14:00.
   * The crate meshes and the inspection card must always agree. */
  get coldLedger() {
    return !film(this.shot) ? this.ledger : sample(this.base.day, this.shot === 'cold' ? DELIVERY : 0)
  }
  get restock(): Trip {
    return this.base.day.trips[0]
  }
  get shelfX() {
    return BAYS[this.day.plan.bay]
  }
  get inMotion() {
    return this.playing || Boolean(this.jump)
  }
  get gapArrival() {
    return this.day.trips.find((r) => r.arrive > this.base.empty && r.early + r.fresh > 0)
  }
  get draggingTime() {
    return Boolean(this.jump)
  }
  get shared(): ShareState {
    return {
      shot: this.shot,
      ...this.plan,
      edited: this.edited,
      t: String(this.t),
      u: Math.round(this.u * 1000) / 1000,
      cut: this.cut,
      rate: this.rate,
      a: this.original,
      shown: this.shown,
      play: this.playing,
      item: this.detail ?? '',
      guest: this.guest,
      section: this.section,
      pins: this.pins,
      ...this.orbit,
    }
  }
  enter(shot: Shot) {
    this.shot = shot
    this.eventKey++
    this.home()
    this.shown = false
    this.u = 0
    this.original = false
    this.playing = true
    this.jump = undefined
    this.rate = 2
    this.cut = ['take', 'cold'].includes(shot) ? 0 : 1
    if ((shot === 'day' || shot === 'result') && !this.edited) this.setPlan(SUGGESTED, false)
    switch (shot) {
      case 'take':
      case 'rewind':
      case 'dock':
      case 'restock':
        this.t = 0
        break
      case 'cold':
        this.t = 0
        this.playing = false
        break
      case 'gap':
        this.t = this.base.empty
        this.rate = 2
        break
      case 'day':
        this.t = 0
        this.rate = 600
        break
      case 'store':
      case 'layout':
      case 'supply': {
        // Begin in the evening rush with a loaded trolley just leaving the door.
        const run = this.day.trips.find((r) => r.leave >= 10 * 3600 && r.early + r.fresh > 0)
        this.t = run ? run.leave + 43 : this.base.peak
        break
      }
      default:
        this.t = this.base.peak
    }
  }
  setPlan(next: Plan, manual = true) {
    if (!samePlan(next, this.plan)) {
      this.plan = { ...next }
      this.work = samePlan(this.plan, DEFAULT) ? this.base : bake(this.plan)
    }
    this.original = false
    this.edited = true
    if (manual) {
      this.shown = true
      if (this.detail) this.home()
      this.jump = undefined
      this.eventKey++
    }
  }
  change(next: Partial<Plan>) {
    this.setPlan({ ...this.plan, ...next })
  }
  toggleOriginal() {
    this.original = !this.original
    // Hold the instant being compared. Playback can be resumed explicitly.
    this.playing = false
    this.eventKey++
    this.home()
  }
  home() {
    if (this.resumeRate !== null) {
      this.rate = this.resumeRate
      this.resumeRate = null
    }
    this.detail = null
    this.guest = -1
    this.section = 0
    this.orbit = null
    this.poseKey++
  }
  reset() {
    if (manage(this.shot)) this.setPlan(DEFAULT, false)
    this.enter(this.shot)
    this.pins = true
  }
  inspect(item: Detail | null, guest = -1, section = firstSection(item)) {
    if (item !== null && this.shot === 'take' && item === 'milk') {
      this.enter('take')
      return
    }
    this.home()
    if (item === 'cooler' || item === 'delivery' || item === 'cart') this.cut = 1
    if (item === 'guest' && this.rate > 2) {
      this.resumeRate = this.rate
      this.rate = 2
    }
    this.detail = item
    this.guest = guest
    this.section = clamp(section, 0, sectionCount(item) - 1)
  }
  moveDetail(direction: number) {
    const count = sectionCount(this.detail)
    if (count <= 1) return
    this.section = (((this.section + direction) % count) + count) % count
    this.orbit = null
    this.poseKey++
  }
  /** A/B here matches a shopping decision. Its clock can differ by walking
   * time. The main time control, in contrast, matches wall-clock instants. */
  replayVisit(id: number, moment: Milestone, original: boolean) {
    if (!this.base.day.visits[id]) return
    if (this.shot !== 'day') this.enter('day')
    this.home()
    this.original = original
    const visit = this.day.visits[id]
    this.jump = undefined
    this.playing = false
    this.t = moment === 'shelf' && visit.basket.milk ? visit.pick : visit.join
    this.cut = 1
    this.rate = 2
    this.eventKey++
    this.inspect('guest', id)
  }
  setCut(open: number) {
    this.cut = clamp(open)
    if (this.shot === 'cold') {
      this.shown = this.cut > 0.52
      this.playing = this.shown && this.u < 1
    }
    if (this.cut < 0.5 && ['cooler', 'delivery', 'cart'].includes(this.detail ?? '')) this.home()
  }
  perform() {
    if (this.detail || this.orbit) this.home()
    this.shown = true
    switch (this.shot) {
      case 'cold':
        this.setCut(1)
        this.playing = true
        this.u = 0
        this.poseKey++
        break
      case 'gap': {
        const to = this.gapArrival?.arrive ?? this.t
        this.jump = { from: Math.min(this.t, to - 1), to: to + 0.3, dt: 0 }
        this.playing = true
        break
      }
      case 'layout':
        this.change({ bay: this.plan.bay === 0 ? 1 : 0 })
        break
      case 'supply':
        this.change({ every: this.plan.every === 30 ? 15 : 30 })
        break
      case 'queue':
        this.change({ lanes: this.plan.lanes === 3 ? 4 : 3 })
        break
    }
  }
  seekSeconds(t: number) {
    this.jump = undefined
    this.playing = false
    this.eventKey++
    this.t = clamp(t, 0, this.day.end)
  }
  seek(f: number) {
    if (!film(this.shot)) {
      // A slider can put an exact minute a tiny fraction below its boundary.
      this.seekSeconds(Math.round(clamp(f) * this.day.end * 1000) / 1000)
      return
    }
    this.jump = undefined
    this.playing = false
    this.eventKey++
    this.u = clamp(f)
  }
  play() {
    if (!this.playing && this.u >= 1) this.u = 0
    if (!this.playing && this.t >= this.day.end) this.t = 0
    this.playing = !this.playing
  }
  tick(dt: number) {
    if (!this.playing || this.reading) return
    if (this.jump) {
      this.jump.dt += dt
      // Compress the wait, then slow down for the last metres of the cart.
      const f = clamp(this.jump.dt / 5.4)
      const { from, to } = this.jump
      const split = Math.max(from, to - 88)
      this.t = f < 0.18 ? mix(from, split, f / 0.18) : mix(split, to, (f - 0.18) / 0.82)
      if (f >= 1) this.jump = undefined
      return
    }
    if (film(this.shot)) {
      if (this.shot === 'cold' && !this.shown) return
      this.u = clamp(this.u + dt / lengthOf(this.shot))
      if (this.u >= 1) this.playing = false
      return
    }
    this.t += dt * this.rate
    if (this.shot === 'day') {
      if (this.t >= this.day.end) {
        this.t = this.day.end
        this.playing = false
      }
    } else if (this.shot === 'gap' && !this.shown && this.t > (this.gapArrival?.arrive ?? CLOSE) - 6) {
      this.t = this.base.empty
    } else if (this.t >= CLOSE - 180) {
      this.t = this.journey.peak
    }
  }
}

/** Construct a fresh store first so omitted fields inherit the chosen shot's
 * clock, camera and playback defaults. Only validated values enter the model. */
export function readMarketSession(link: Record<string, string> = {}): MarketSession {
  const shot = readOption<Shot | ''>(link, 'shot', SHOTS, '')
  if (!shot) return new MarketSession()
  const plan: Plan = {
    bay: numeric(readNumber(link, 'bay', DEFAULT.bay), [0, 1, 2], DEFAULT.bay),
    every: numeric(readNumber(link, 'every', DEFAULT.every), [15, 30, 60], DEFAULT.every),
    lanes: numeric(readNumber(link, 'lanes', DEFAULT.lanes), [1, 2, 3, 4], DEFAULT.lanes),
  }
  const v = new MarketSession(shot, plan, readBoolean(link, 'edited', false))
  v.u = readNumber(link, 'u', v.u, { min: 0, max: 1 })
  v.t = readNumber(link, 't', v.t, { min: 0, max: v.work.day.end })
  v.rate = numeric(readNumber(link, 'rate', v.rate), RATES, v.rate)
  v.shown = readBoolean(link, 'shown', false)
  v.original = readBoolean(link, 'a', false) && (shot === 'result' || shot === 'day')
  v.playing = readBoolean(link, 'play', v.playing)
  v.cut = readNumber(link, 'cut', v.cut, { min: 0, max: 1 })
  v.pins = readBoolean(link, 'pins', v.pins)
  v.detail = readOption<Detail | ''>(link, 'item', POINTS, '') || null
  if (v.detail === 'guest') {
    const id = readNumber(link, 'guest', -1)
    if (Number.isInteger(id) && id >= 0 && id < v.day.visits.length) v.guest = id
    else v.detail = null
  }
  v.section = Math.round(
    readNumber(link, 'section', firstSection(v.detail), { min: 0, max: sectionCount(v.detail) - 1 }),
  )

  // A partial camera should leave the subject framed by the guide.
  const radius = readNumber(link, 'radius', Number.NaN, { min: 0.29, max: 300 })
  const yaw = readNumber(link, 'yaw', Number.NaN, { min: -Math.PI, max: Math.PI })
  const pitch = readNumber(link, 'pitch', Number.NaN, { min: -0.26, max: 1.54 })
  if ([radius, yaw, pitch].every(Number.isFinite)) {
    v.orbit = {
      x: readNumber(link, 'x', 0, { min: -24, max: 16 }),
      y: readNumber(link, 'y', 1, { min: 0.1, max: 6 }),
      z: readNumber(link, 'z', 0, { min: -14, max: 15 }),
      radius,
      yaw,
      pitch,
    }
  }
  return v
}
