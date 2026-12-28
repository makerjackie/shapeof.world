import {
  checkDose, clamp, commit, current, defaultReagent, doseVolume, elapse, EPS, MIN_DOSE_ML, prepare, scarcePartner, undo,
  type Bench, type CupId, type Dose, type Event, type Refusal, type Strength, type Vessel,
} from './bench'
import { CAPACITY_ML, FEED_MOLAR, type Experiment, type Reagent } from './model'
import { atStep, chapter, example, featured, focusOf, freshLens, hasShown, type Place, type Stop } from './tour'
import type { SoundEvent, Track } from './frame'

export type Panel = 'bench' | 'compare' | 'facts' | 'particle' | 'reactions' | null
export type Message = Refusal | 'undone' | 'reset' | 'stirred' | 'clear' | 'paused' | 'saved' | 'divided' | 'changed'
export interface Setup extends Place {
  paused: boolean
  slow: boolean
  indicator: boolean
  inclusive: boolean
  reagent: Reagent
  amount: number
  aim: number
}
type Flight = { dose: Dose; start: number; duration: number }
type Stream = { dose: Dose; count: number; next: number; demo: boolean }
export function initial(): Setup {
  return {
    bench: prepare(), cup: 'A', focus: null, lens: freshLens('snow'), paused: false, slow: false,
    indicator: true, inclusive: false, reagent: 'carbonate', amount: 1, aim: .12,
  }
}
export interface View extends Setup {
  stop: Stop
  panel: Panel
  message: Message | null
  shown: boolean
  flowing: boolean
  busy: boolean
  reading: ReturnType<typeof current>['reading']
}

const zoomSeconds = .86
export const filmSeconds = 5.6
const cadence = .48

/**
 * One clock drives the scene, chemistry, UI, sound and hit tests. Controls can
 * interrupt a demo at any point. There are no independent timeouts adding material.
 */
export class Runner {
  state: Setup
  panel: Panel = null
  flight: Flight | null = null
  stream: Stream | null = null
  reduced = false
  message: Message | null = null
  private messageTime = 0
  private freezeAt = Infinity
  private nextBubble = 0
  private demo = false
  private uiTime = 0
  private extra: Dose[] = []
  private saved = new Map<Experiment, Setup>()
  notify: () => void = () => {}
  sound: (event: SoundEvent) => void = () => {}

  constructor(setup = initial()) { this.state = setup }
  get bench() { return this.state.bench }
  get stop() { return atStep(this.state) }
  get flowing() { return this.stream?.count === Infinity }
  get busy() { return !!this.stream || !!this.flight || this.extra.length > 0 }
  /** Once sediment, stirring and any open-system gas exchange have finished,
   * only the hanging drop moves. Frozen B can never keep the clock awake. */
  get quiet() {
    if (this.busy) return false
    const { A, B, comparison, time } = this.bench
    const settled = (v: Vessel) => time - v.stirred >= 10 &&
      (!v.changes.length || time - v.at >= (v.reading.gas > 0 ? 120 : 25))
    return settled(A) && (comparison !== 'split' || settled(B!))
  }
  get frozen() { return this.state.cup === 'B' && this.bench.comparison === 'snapshot' }
  get shown() {
    const full = this.bench[this.state.cup]!.reading.volume > CAPACITY_ML - MIN_DOSE_ML + EPS && this.stop !== 'balance'
    return full || hasShown({ ...this.state, demonstrating: this.demo })
  }
  view(): View {
    const s = this.state
    return {
      ...s, lens: { ...s.lens }, stop: this.stop, panel: this.panel, message: this.message,
      shown: this.shown, flowing: this.flowing, busy: this.busy, reading: current(s.bench, s.cup).reading,
    }
  }
  private signal(message: Message | null = null) {
    this.message = message
    this.messageTime = message ? 2.6 : 0
    this.uiTime = 0
    this.notify()
  }
  private play(kind: SoundEvent['kind'], intensity = .6) {
    this.sound({ kind, intensity: clamp(intensity), pan: this.state.aim * 1.8 })
  }
  private cancel() {
    this.extra = []
    this.flight = null
    this.stream = null
    this.freezeAt = Infinity
    this.demo = false
  }
  restore(setup: Setup) {
    this.cancel()
    this.state = setup
    this.panel = null
    this.nextBubble = 0
    this.signal()
  }
  reset() {
    const mode = this.bench.mode
    this.restore({ ...initial(), bench: prepare(mode), lens: freshLens(mode), reagent: defaultReagent[mode] })
    this.play('glass', .4)
    this.signal('reset')
  }
  toggle(panel: Panel) {
    this.panel = panel === this.panel ? null : panel
    this.signal()
  }
  select(cup: CupId) {
    if (!this.bench[cup] || cup === this.state.cup) return
    this.cancel()
    this.state.cup = cup
    this.panel = null
    this.play('glass', .32)
    this.signal()
  }
  choose(reagent: Reagent) {
    this.stopFlow()
    this.state.reagent = reagent
    this.signal(this.invalid() === 'unmodeled' ? 'unmodeled' : null)
  }
  amount(ml: number) {
    if (!Number.isFinite(ml)) return
    this.state.amount = doseVolume(ml)
    this.signal()
  }
  aim(x: number) {
    if (!Number.isFinite(x)) return
    this.state.aim = clamp(x, -.32, .32)
    if (this.flowing) this.stream!.dose.x = this.state.aim
  }
  private dose(reagent = this.state.reagent, ml = this.state.amount): Dose {
    return { reagent, ml, x: this.state.aim }
  }
  invalid(dose = this.dose()) { return checkDose(this.bench, this.state.cup, dose) }
  pause() {
    if (this.state.lens.open) return this.playFilm()
    this.freezeAt = Infinity
    this.state.paused = !this.state.paused
    if (this.flowing) this.stopFlow()
    this.signal(this.state.paused ? 'paused' : null)
  }
  speed() {
    this.state.slow = !this.state.slow
    this.state.paused = false
    this.freezeAt = Infinity
    this.signal()
  }
  setIndicator(on: boolean) { this.state.indicator = on; this.signal() }
  boundary(inclusive: boolean) {
    this.state.inclusive = inclusive
    if (this.bench.mode === 'gas') this.state.focus = 'balance'
    this.signal()
  }
  private release(dose: Dose) {
    const problem = this.invalid(dose)
    if (problem) { this.cancel(); this.signal(problem); return false }
    this.flight = { dose: { ...dose }, start: this.bench.time, duration: this.reduced ? .07 : .31 }
    return true
  }
  private land(audible: boolean) {
    const { dose, start } = this.flight!
    const s = this.state, v = s.bench[s.cup]!
    const b = commit(s.bench, { type: 'add', cup: s.cup, ...dose, releasedAt: start })
    this.flight = null
    if (s.bench === b) { this.cancel(); this.signal('full'); return }
    s.bench = b
    const after = b[s.cup]!.reading
    if (audible) this.play('drop', .32 + .32 * Math.sqrt(dose.ml))
    if (after.generated > v.reading.generated) this.nextBubble = b.time + .1
    // A single, first visible cloud waits for inspection. Holding the tube or
    // tapping repeatedly takes control of the clock and bypasses the stop.
    if (this.stop === 'snow' && !this.stream && !this.extra.length && v.reading.solid === 0 && after.solid > 0)
      this.freezeAt = b.time + 1.32
    if (!this.stream && !this.extra.length) this.demo = false
    const noVisibleChange = s.bench.mode === 'blank' ||
      (s.bench.mode === 'snow' && after.solid < 1e-10 && v.reading.solid < 1e-10)
    if (audible) this.signal(noVisibleChange && !this.busy ? 'clear' : null)
  }
  /** A continued press and repeated taps use the very same flight and impact code. */
  drop(reagent = this.state.reagent, ml = this.state.amount) {
    if (this.state.lens.open) return
    const dose = this.dose(reagent, ml)
    const invalid = this.invalid(dose)
    if (invalid) { this.signal(invalid); return }
    this.stream = null
    this.demo = false
    this.freezeAt = Infinity
    this.state.paused = false
    if (this.flight) {
      if (this.extra.length < 12) this.extra.push(dose)
    } else this.release(dose)
    this.signal()
  }
  private batch(dose: Dose, count: number, demo: boolean) {
    const problem = this.invalid(dose)
    if (problem) { this.signal(problem); return }
    this.cancel()
    this.state.paused = false
    this.demo = demo
    this.release(dose)
    if (count > 1) this.stream = { dose, count: count - 1, next: this.bench.time + cadence, demo }
    this.signal()
  }
  startFlow() {
    if (this.state.lens.open) return
    if (this.flight && !this.demo) {
      this.stream = { dose: this.dose(), count: Infinity, next: this.flight.start + cadence, demo: false }
      this.state.paused = false
      this.signal()
    } else this.batch(this.dose(), Infinity, false)
  }
  stopFlow() {
    if (this.stream) {
      this.stream = null
      this.demo = false
      this.signal()
    }
  }
  edit(event: Event) {
    const b = commit(this.bench, event)
    if (b === this.bench) { this.signal(this.frozen ? 'frozen' : null); return }
    this.cancel()
    this.state.bench = b
    this.state.cup = event.type === 'stir' ? event.cup : 'A'
    if (event.type === 'stir') {
      this.state.paused = false
      this.play('stir', event.effort ?? .6)
      this.signal('stirred')
    } else {
      this.play('glass', (event.type === 'split' ? .45 : .29) + .45 * b.A.reading.volume / CAPACITY_ML)
      this.signal(event.type === 'snapshot' ? 'saved' : event.type === 'split' ? 'divided' : event.type === 'strength' ? 'changed' : null)
    }
  }
  /** The optional free-exploration shortcut uses one dose of the chosen size.
   * Preserve an existing pair and leave the site guide at the same step. */
  replenish() {
    if (this.busy || this.frozen || this.stop !== 'snow') return
    const reagent = scarcePartner(this.bench[this.state.cup]?.changes.at(-1))
    if (!reagent) return
    const problem = this.invalid(this.dose(reagent))
    if (problem) { this.signal(problem); return }
    if (!this.bench.B) this.edit({ type: 'snapshot' })
    this.state.reagent = reagent
    this.drop()
  }
  strength(value: Strength) {
    if (this.bench.comparison === 'split' || this.bench.strength === value) return
    if (!this.bench.B && this.bench.A.changes.length) this.edit({ type: 'snapshot' })
    this.edit({ type: 'strength', value })
  }
  undo() {
    const released = this.flight?.start
    this.cancel()
    this.state.bench = released === undefined ? undo(this.bench) : { ...this.bench, time: released }
    if (!this.bench.B || this.bench.comparison === 'snapshot') this.state.cup = 'A'
    const a = this.bench[this.state.cup]!.reading
    if ((this.bench.mode === 'snow' && !a.solid) || (this.bench.mode === 'gas' && !a.generated) ||
      (this.bench.mode === 'ph' && !a.added.base)) {
      this.state.focus = null
      this.state.inclusive = false
    }
    this.state.lens = freshLens(this.bench.mode)
    this.state.paused = true
    this.panel = null
    this.nextBubble = 0
    this.signal('undone')
  }

  zoom(open: boolean, track?: Track) {
    const s = this.state
    this.cancel()
    this.panel = null
    s.paused = true
    if (open) {
      s.lens = { ...freshLens(this.bench.mode), open: true, zoom: this.reduced ? 1 : s.lens.zoom,
        playing: !this.reduced, progress: this.reduced ? 1 : 0, time: this.reduced ? filmSeconds : 0, track: track ?? trackForSample(s) }
    } else {
      s.lens.open = false
      s.lens.playing = false
      if (this.reduced) s.lens.zoom = 0
    }
    this.play('zoom', open ? .7 : .35)
    this.signal()
  }
  follow(track: Track, card = true) {
    this.state.lens.track = track
    this.panel = card ? 'particle' : null
    this.signal()
  }
  seek(progress: number) {
    this.state.lens.progress = clamp(progress)
    this.state.lens.time = this.state.lens.progress * filmSeconds
    this.state.lens.playing = false
    this.signal()
  }
  playFilm() {
    const lens = this.state.lens
    if (lens.progress >= 1) { lens.progress = 0; lens.time = 0 }
    lens.playing = !lens.playing
    this.signal()
  }

  /** Complete a still-running guided dose when the next view requires its products. */
  private finishDemo() {
    if (!this.demo) return
    for (let i = 0; this.busy && i < 60; i++) this.advance(.5, false)
    this.cancel()
  }
  enter(stop: Stop, keepPaused = false) {
    const mode = chapter(stop)
    const same = this.bench.mode === mode
    if (same && stop !== this.stop && this.demo) this.finishDemo()
    if (!same) {
      // StepBar remembers where each unfinished chapter was left. Keep its
      // actual cup too. A saved setup has no in-flight drops or running timers.
      const again = this.stop === 'blank' && stop === 'snow' && this.shown
      if (again) this.saved.clear()
      else {
        const s = this.state
        this.saved.set(s.bench.mode, { ...s, lens: { ...s.lens }, paused: s.paused || this.busy || Number.isFinite(this.freezeAt) })
        const prior = this.saved.get(mode)
        this.saved.delete(mode)
        if (prior && atStep(prior) === stop) {
          this.restore(prior)
          this.play('glass', .3)
          return
        }
      }
    }
    this.cancel()
    this.panel = null
    const s = this.state
    const fromMicro = s.lens.open
    const from = this.stop
    const a = this.bench[s.cup]!.reading
    const keep = same && (
      (fromMicro && stop === mode) ||
      ((stop === 'ions' || stop === 'limit') && a.solid > 1e-9) ||
      (stop === 'supply' && a.carbonate > a.calcium) ||
      ((stop === 'carbon' || stop === 'balance') && a.generated > 0) ||
      (stop === 'dilute' && a.added.base > 0))
    if (!keep) {
      const bench = example(stop)
      this.state = { ...initial(), bench, lens: freshLens(mode), paused: mode === 'snow' && stop !== mode }
      this.nextBubble = 0
    } else {
      if (s.lens.open) this.zoom(false)
      if (this.frozen && !['carbon', 'ions'].includes(stop)) s.cup = 'A'
      s.paused = keepPaused || mode === 'snow' || (fromMicro && stop === mode)
      s.slow = false
    }
    this.state.focus = focusOf(stop)
    this.state.reagent = featured(stop)
    this.state.amount = 1
    this.state.inclusive = false
    if (stop === 'ions' || stop === 'carbon') this.zoom(true)
    else if (from !== stop && !same) this.play('glass', .3)
    this.signal()
  }
  show() {
    const stop = this.stop
    if (this.state.lens.open) this.zoom(false)
    this.panel = null
    if (this.frozen) this.state.cup = 'A'
    if (stop === 'balance') { this.boundary(true); return }
    if ((stop === 'limit' || stop === 'dilute') && !this.bench.B) this.edit({ type: 'snapshot' })
    const a = this.bench[this.state.cup]!.reading
    const room = CAPACITY_ML - a.volume
    if (room < MIN_DOSE_ML - EPS) { this.signal('full'); return }
    const reagent = featured(stop)
    const target = stop === 'limit' ? Math.ceil((a.calcium - a.carbonate) / FEED_MOLAR - 1e-6) + 4
      : stop === 'supply' || stop === 'gas' ? 3 : stop === 'ph' ? Math.round(a.acid / FEED_MOLAR)
      : stop === 'dilute' || stop === 'blank' ? 4 : 1
    const ml = Math.min(stop === 'dilute' || stop === 'blank' ? 5 : 1, Math.floor((room + EPS) * 20) / 20)
    this.state.reagent = reagent
    this.state.amount = ml
    this.state.slow = false
    this.batch(this.dose(reagent, ml), Math.max(1, Math.min(target, Math.floor((room + EPS) / ml))), true)
  }

  tick(dt: number) {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const s = this.state, lens = s.lens
    if (this.message && (this.messageTime -= dt) <= 0) this.signal()
    if (lens.open || lens.zoom > 0) {
      lens.zoom = this.reduced ? Number(lens.open) : clamp(lens.zoom + (lens.open ? 1 : -1) * dt / zoomSeconds)
      if (lens.playing && lens.zoom === 1) {
        lens.progress = clamp(lens.progress + dt / filmSeconds)
        lens.time = lens.progress * filmSeconds
        if (lens.progress >= 1) {
          lens.playing = false
          this.signal()
        }
      }
    } else if (!s.paused) this.advance(dt * (s.slow ? .25 : 1), true)
    this.uiTime += dt
    if (this.uiTime >= (lens.open ? .065 : .14)) {
      this.uiTime = 0
      if ((lens.open && lens.playing) || this.busy || (!s.paused && !this.quiet)) this.notify()
    }
  }

  private advance(dt: number, audible: boolean) {
    const end = Math.min(this.freezeAt, this.bench.time + dt)
    while (this.bench.time < end) {
      const next = this.flight ? this.flight.start + this.flight.duration : this.stream?.next ?? Infinity
      const now = Math.max(this.bench.time, Math.min(end, next))
      this.state.bench = elapse(this.bench, now - this.bench.time)
      if (now < next) break
      if (this.flight) {
        this.land(audible)
        const extra = this.extra.shift()
        if (extra) this.release(extra)
      } else if (this.stream) {
        const stream = this.stream
        if (!this.release(stream.dose)) break
        stream.next = now + cadence
        if (--stream.count <= 0) this.stream = null
      } else break
    }
    if (this.bench.time >= this.freezeAt) {
      this.freezeAt = Infinity
      this.state.paused = true
      if (audible) this.signal()
    }
    if (audible && this.bench.mode === 'gas' && !this.frozen && this.bench.time >= this.nextBubble) {
      const gas = current(this.bench, this.state.cup).reading.gas
      const power = clamp(gas / .095)
      this.nextBubble = this.bench.time + .7 - power * .35
      if (gas > .0004) this.play('bubble', .15 + .8 * Math.sqrt(power))
    }
  }
}

function trackForSample(s: Setup): Track {
  if (s.bench.mode === 'ph' && (s.bench[s.cup]!.reading.ph ?? 7) > 7) return 'OH'
  return freshLens(s.bench.mode).track
}
