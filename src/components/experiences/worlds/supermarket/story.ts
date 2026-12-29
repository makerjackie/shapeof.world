import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import {
  BARE, DAY, DEEP, ENOUGH, EVERY_STEP, HOURLY, LANES, LONGEST, SHORTEST,
  clamp, dayOf, momentAt, randomStream, type Day, type Moment, type Plan,
} from './model'

export const STEPS = ['open', 'behind', 'day', 'often', 'watch', 'store'] as const
export type StepId = (typeof STEPS)[number]

/** Links shared before the shop was rebuilt around one shelf. */
const OLD: Record<string, StepId> = {
  take: 'open', gap: 'open', rewind: 'behind', dock: 'behind', cold: 'behind', restock: 'day',
  layout: 'often', supply: 'often', queue: 'often', day: 'day', result: 'watch', store: 'store',
}

/** The part of the day that repeats while the visitor turns the knob: before, during and after the rush. */
const RUSH = [8.5 * 60, 11.5 * 60] as const
const DAY_SECONDS = 46
const RUSH_SPEED = 5
/** Opening: seconds between two cartons, and how long the empty shelf is held. */
const PULL = 0.62
const HOLD = 4.6

export const snap = (every: number) => clamp(Math.round(every / EVERY_STEP) * EVERY_STEP, SHORTEST, LONGEST)

/**
 * Everything the visitor can change, and the clock. The scene reads it once a
 * frame; React reads it when `version` moves.
 */
export class Shop {
  step: StepId = 'open'
  plan: Plan = { ...HOURLY }
  t = 0
  playing = true
  shown = false
  /** The opening has its own shelf, because the visitor may take cartons from it. */
  hand: number[] = Array.from({ length: LANES }, () => DEEP)
  private wait = 1.4
  private random = randomStream(90210)
  private glide: { from: number; to: number; u: number } | null = null

  constructor(step: StepId = 'open') {
    this.enter(step)
  }

  get day(): Day {
    return dayOf(this.plan)
  }
  get now(): Moment {
    return momentAt(this.day, this.t)
  }
  get lanes(): readonly number[] {
    if (this.step === 'open') return this.hand
    if (this.step === 'behind') return BARE.lanes
    return this.now.lanes
  }
  /** The two paper stacks: up to this minute while the day runs, the whole day once the timetable is being chosen. */
  get tally(): { trips: number; missed: number } | null {
    if (this.step === 'day') return this.now
    return this.step === 'often' || this.step === 'watch' ? this.day.end : null
  }
  get shared(): ShareState {
    return { step: this.step, every: this.plan.every, watch: this.plan.watch, t: Math.round(this.t), shown: this.shown }
  }

  enter(step: StepId) {
    this.step = step
    this.shown = false
    this.playing = true
    this.glide = null
    if (step === 'open') {
      this.hand.fill(DEEP)
      this.wait = 1.4
    }
    // Each step can be reached from anywhere, so it always brings its own timetable.
    this.plan = { every: step === 'watch' ? ENOUGH : HOURLY.every, watch: false }
    this.t = step === 'day' ? 0 : step === 'behind' ? BARE.t : RUSH[0]
  }

  setEvery(every: number) {
    this.glide = null
    this.plan = { every: snap(every), watch: false }
    this.shown = true
  }
  setWatch(watch: boolean) {
    this.plan = { ...this.plan, watch }
    if (watch) this.shown = true
  }
  /** The button does it for anyone who has not tried. */
  perform() {
    this.shown = true
    if (this.step === 'watch') this.plan = { ...this.plan, watch: true }
    else this.glide = { from: this.plan.every, to: ENOUGH, u: 0 }
  }
  take(lane: number) {
    if (this.step !== 'open' || !this.hand[lane]) return false
    this.hand[lane]--
    this.wait = Math.max(this.wait, 1)
    if (this.hand.every(n => n === 0)) this.wait = HOLD
    return true
  }
  seek(t: number) {
    this.t = clamp(t, 0, DAY)
    this.playing = false
  }
  toggle() {
    if (!this.playing && this.step === 'day' && this.t >= DAY) this.t = 0
    this.playing = !this.playing
  }

  tick(dt: number) {
    if (this.glide) {
      this.glide.u = Math.min(1, this.glide.u + dt / 1.6)
      this.plan = { every: snap(this.glide.from + (this.glide.to - this.glide.from) * this.glide.u), watch: false }
      if (this.glide.u >= 1) this.glide = null
    }
    if (!this.playing) return
    if (this.step === 'open') {
      this.wait -= dt
      if (this.wait > 0) return
      const stocked = this.hand.flatMap((n, lane) => (n ? [lane] : []))
      if (!stocked.length) {
        this.hand.fill(DEEP)
        this.wait = 2.2
        return
      }
      this.hand[stocked[Math.floor(this.random() * stocked.length)]]--
      this.wait = this.hand.every(n => n === 0) ? HOLD : PULL
    } else if (this.step === 'day') {
      this.t = Math.min(DAY, this.t + (dt * DAY) / DAY_SECONDS)
      if (this.t >= DAY) this.playing = false
    } else if (this.step === 'often' || this.step === 'watch') {
      this.t += dt * RUSH_SPEED
      if (this.t > RUSH[1]) this.t = RUSH[0]
    } else if (this.step === 'store') this.t += dt * RUSH_SPEED
  }
}

/** Only checked values reach the model; anything missing falls back to the step's own start. */
export function openShop(link: Record<string, string> = {}): Shop {
  const shot = readOption<string>(link, 'shot', Object.keys(OLD), ''), old = shot ? OLD[shot as keyof typeof OLD] : undefined
  const step = readOption<StepId>(link, 'step', STEPS, old ?? 'open')
  const shop = new Shop(step)
  const every = readNumber(link, 'every', Number.NaN)
  if (Number.isFinite(every) && (step === 'often' || step === 'store')) shop.plan = { every: snap(every), watch: false }
  if (step === 'watch' && readBoolean(link, 'watch', false)) shop.plan = { ...shop.plan, watch: true }
  if (step === 'day' && !old) shop.t = readNumber(link, 't', shop.t, { min: 0, max: DAY })
  shop.shown = (step === 'often' && shop.plan.every !== HOURLY.every) || shop.plan.watch
  return shop
}
