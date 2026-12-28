import { assist, fly, limits, type Flight, type Pilot } from './lander'

type Ground = Parameters<typeof fly>[3]
type Check = Parameters<typeof fly>[4]
export type Snapshot = { flight: Flight; pilot: Pilot; aided: boolean }
export const neutral = (): Pilot => ({ x: 0, z: 0, burn: false })

// Advice only. Approximate the distance to brake at 0.95 m/s² and
// leave a small sink rate when releasing, allowing for engine lag.
export function thrustCue(speed: number, height: number, held: boolean) {
  if (held) return speed > .5 ? 'hold' : 'release'
  if (speed > limits.down && speed * speed > height * 1.9) return 'brake'
}

/** At a tick boundary there is no fractional simulation time to restore.
 * The pilot's three aim states (not checked, clear, divert) are distinct. */
export function capture(flight: Flight, pilot: Pilot, aided: boolean): Snapshot {
  return {
    flight: { ...flight, hit: { ...flight.hit } },
    pilot: { ...pilot, aim: pilot.aim && { ...pilot.aim } },
    aided,
  }
}

export function advance(f: Flight, p: Pilot, input: Pilot, aided: boolean, ground: Ground, check: Check) {
  if (aided) {
    // A held stick chooses the site. Keep vertical braking, but don't
    // compute (and immediately discard) a new divert target every tick.
    // Recheck hazards once the pilot gives lateral control back.
    const steering = input.x !== 0 || input.z !== 0
    if (steering) p.aim = undefined
    assist(p, f, ground, steering ? undefined : check)
    if (steering) {
      p.x = input.x
      p.z = input.z
    }
    if (input.burn) p.burn = true
  } else {
    p.x = input.x
    p.z = input.z
    p.burn = input.burn
    p.aim = undefined
  }
  fly(f, p, 1 / 120, ground, check)
}

/** A positive result is a witness, not a claim that all other paths fail.
 * Keep the search finite even for extreme positions in shared links. */
function recoverable(s: Snapshot, ground: Ground, check: Check) {
  const { flight, pilot } = capture(s.flight, s.pilot, s.aided)
  const input = neutral()
  for (let i = 0; i < 45 * 120 && flight.state === 'flying'; i++) {
    advance(flight, pilot, input, true, ground, check)
  }
  return flight.state === 'down'
}

export const samples = 241
/** 24 seconds at 10 Hz. Each stored state is exact, never interpolated.
 * Previous samples are only read by the comparison and line renderer. */
export class Descent {
  private ticks = 0
  readonly samples: Snapshot[] = []
  previous: readonly Snapshot[] = []
  readonly start: Snapshot
  checkpoint?: Snapshot
  constructor(f: Flight, aided: boolean) {
    this.start = capture(f, neutral(), aided)
    this.samples.push(this.start)
  }
  record(f: Flight, pilot: Pilot, aided: boolean, ground: Ground, check: Check) {
    if (++this.ticks % 12 && f.state === 'flying') return
    const s = capture(f, pilot, aided)
    this.samples.push(s)
    if (this.samples.length > samples) this.samples.shift()
    // Keep the same decision point across attempts. Repeatedly selecting
    // the last third of a short descent would eventually erase the choice.
    if (f.state === 'flying' || this.checkpoint) return
    // Try eight seconds back, then earlier instants. A very short attempt
    // can still have a useful decision a few seconds after handover.
    const n = this.samples.length
    const first = Math.max(n - 81, Math.floor(n / 3))
    for (let i = first; i > 0; i -= 20) {
      const point = this.samples[i]
      if (f.time - point.flight.time >= 1 && recoverable(point, ground, check)) {
        this.checkpoint = point
        break
      }
    }
  }
  retry(last: boolean) {
    const point = last && this.checkpoint ? this.checkpoint : this.start
    this.previous = this.samples.slice()
    this.samples.length = 0
    this.samples.push(point)
    this.ticks = 0
    if (!last) this.checkpoint = undefined
    return capture(point.flight, point.pilot, point.aided)
  }
  get prior() { return this.previous.at(-1)?.flight }
}

export function comparison(now: Flight, old: Flight) {
  return {
    offset: Math.hypot(now.x - old.x, now.z - old.z),
    fuel: now.fuel - old.fuel,
    down: now.hit.down - old.hit.down,
    side: now.hit.side - old.hit.side,
  }
}
