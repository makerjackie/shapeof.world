import { Debate, entranceValue, SMALL, LARGE, SCOUTS, type End, type Pair } from './decision'
import { along, clamp, mix, PI, random, smooth, wrap, type Pose } from './model'

export type Passenger = { x: number; y: number; angle: number; walk: number; rock: number; paint: number; depth: number }
function resting(x: number, y: number): Passenger {
  return { x, y, angle: 0, walk: 0, rock: 0, paint: 0, depth: 0 }
}

/** Followers stay in contact with their antennae. They turn towards the
 * abdomen, while their own feet have to work around one another. */
export class Followers {
  private bees = [resting(-11, 1), resting(11, 1), resting(0, -15), resting(11, -11)]
  private lag = 0
  private wake = { x: 0, y: 0 }
  private last = -10
  private previous?: Pose

  track(p: Pose, time: number) {
    const dt = time - this.last,
      old = this.previous
    if (!old || dt <= 0 || dt > 0.42) {
      // A still view must also respond if the tree moves at a frozen clock.
      if (old !== p) this.place(p.x, p.y, p.angle, time, 0)
    } else {
      const n = Math.ceil(dt * 75)
      for (let i = 1; i <= n; i++) {
        const t = i / n
        this.place(
          mix(old.x, p.x, t),
          mix(old.y, p.y, t),
          old.angle + wrap(p.angle - old.angle) * t,
          this.last + dt * t,
          dt / n,
        )
      }
    }
    this.last = time
    this.previous = p
    return this.bees
  }

  private place(cx: number, cy: number, heading: number, time: number, dt: number) {
    const delay = dt ? 1 - Math.exp(-dt * 10) : 1
    this.lag += wrap(heading - this.lag) * delay
    this.wake.x = mix(this.wake.x, cx, delay)
    this.wake.y = mix(this.wake.y, cy, delay)
    const belly = along(this.lag, -2.7)
    const x = this.wake.x + belly.x,
      y = this.wake.y + belly.y
    for (const [i, bee] of this.bees.entries()) {
      // Two close attendants flank the waggle run. Two more approach from
      // behind, one of them dropping back whenever the others crowd in.
      const drift = 0.197 * Math.sin(3.1 * time + i) + 0.123 * Math.cos(5.7 * time + 2 * i)
      const azimuth = this.lag + [-1.41, 1.33, 3.44, 2.4][i] + drift
      const dist = [10.12, 10.51, 11.76, 15.03][i] + (i === 3 ? 2.18 : 0.72) * Math.sin(4 * time + i)
      const aim = along(azimuth, dist)
      // Approach along an arc. A direct line to the target during a tight
      // return loop would take a follower straight through the dancer.
      const ax = bee.x - x,
        ay = bee.y - y
      const bearing = Math.atan2(ax, ay)
      const delta = wrap(azimuth - bearing)
      const pace = 1 - 0.16 * Math.sin(time * 29.7 + i * 2.7)
      const turn = dt ? clamp(delta * (1 - Math.exp(-dt * 6 * pace)), -dt * 2.62, dt * 2.62) : delta
      const reach = dt ? mix(Math.hypot(ax, ay), dist, 1 - Math.exp(-dt * 7.4 * pace)) : dist
      const spot = along(bearing + turn, reach)
      bee.x = x + spot.x
      bee.y = y + spot.y
      const diff = wrap(Math.atan2(x - bee.x, y - bee.y) - bee.angle)
      bee.angle += dt ? clamp(diff * (1 - Math.exp(-dt * 13)), -dt * 7, dt * 7) : diff
      bee.walk = clamp(Math.hypot(aim.x - ax, aim.y - ay) * 0.35, 0.19, 1)
      bee.depth = i === 3 ? -1.1 : 0
    }
    // Clear neighbouring thoraces, then the longer abdomen. Project onto
    // the edge of the dancer's footprint in millimetres, leaving the feet
    // and antennae free to reach across the remaining gap.
    const forward = along(heading, 1)
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 0; i < this.bees.length; i++) {
        const a = this.bees[i]
        for (let j = i + 1; j < this.bees.length; j++) {
          const b = this.bees[j]
          const dx = a.x - b.x,
            dy = a.y - b.y,
            d = Math.hypot(dx, dy)
          if (d >= 8.1) continue
          const gap = (0.52 * (8.1 - d)) / Math.max(0.0001, d)
          a.x += dx * gap
          a.y += dy * gap
          b.x -= dx * gap
          b.y -= dy * gap
        }
        const dx = a.x - cx,
          dy = a.y - cy,
          d = Math.max(0.0001, Math.hypot(dx, dy))
        const axial = (dx * forward.x + dy * forward.y) / d
        const radius = 9.14 + axial * axial * 3.76
        if (d < radius) {
          a.x = cx + (dx * radius) / d
          a.y = cy + (dy * radius) / d
        }
      }
    }
  }
}

const teams = (better: End): Pair => [
  entranceValue(better === 0 ? SMALL : LARGE),
  entranceValue(better === 1 ? SMALL : LARGE),
]

/** Counts and the clock of the next event, then one character per painted
 * worker. No replay of a potentially long or untrusted history of taps. */
export const VOTE_PATTERN = /^(?:[0-9a-z]{1,7}\.){9}[0-9a-z]{20}$/
function readVote(data: string) {
  if (data.length > 64 || !VOTE_PATTERN.test(data)) return
  const entries = data.split('.')
  const [a, b, c, d, seed, delay, elapsed, share, clock] = entries.slice(0, 9).map((v) => parseInt(v, 36))
  if (
    a + b > SCOUTS ||
    c > a ||
    d > b ||
    seed > 0xffffffff ||
    delay > 1e8 ||
    elapsed > 6000 ||
    share > 1e4 ||
    clock > 36e5
  )
    return
  return {
    supporters: [a, b] as Pair,
    present: [c, d] as Pair,
    seed,
    delay: delay / 1e8,
    elapsed: elapsed / 1e3,
    share: share / 1e4,
    clock: clock / 1e3,
    spots: entries[9],
  }
}

/** A stratified sample of the supporters back from their visits. A bee
 * retiring into the cluster gives up her spot to another marked bee. */
export class Caucus {
  private debate: Debate
  private spots: { bee: Passenger; x: number; y: number; seed: number; rank: number; out: number; side: End }[] = []
  private share = 0.5
  private clock = 0
  private elapsed = 0
  constructor(
    public better: End,
    data = '',
  ) {
    const saved = readVote(data)
    this.debate = new Debate(saved?.seed ?? 3497, teams(better), saved)
    if (saved) {
      this.elapsed = saved.elapsed
      this.clock = saved.clock
      this.share = saved.share
    } else this.debate.advance(8)
    const rng = random(2039)
    const n = 20
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 5),
        col = i % 5
      const x = (col - 2) * 9.92 + (row % 2 ? -2.46 : 1.96) + (rng() - 0.5) * 3.72
      const y = (row - 1.5) * 13.72 + Math.sin(col * 3.71 + row * 0.93) * 2.28 + (rng() - 0.5) * 3.32
      this.spots.push({ bee: resting(x, y), x, y, seed: rng(), rank: (((i * 13 + 4) % n) + 0.5) / n, out: 0, side: 0 })
    }
    if (saved)
      this.spots.forEach((s, i) => {
        const value = parseInt(saved.spots[i], 36)
        s.side = value >= 18 ? 1 : 0
        s.out = (value % 18) / 17
      })
    this.advance(0, !saved)
  }
  checkpoint() {
    const { supporters, present } = this.debate
    const { seed, delay } = this.debate.checkpoint()
    const numbers = [
      ...supporters,
      ...present,
      seed,
      delay * 1e8,
      Math.min(6, this.elapsed) * 1e3,
      this.share * 1e4,
      Math.min(3600, this.clock) * 1e3,
    ]
    const spots = this.spots.map((s) => (s.side * 18 + Math.round(17 * s.out)).toString(36)).join('')
    return numbers.map((n) => Math.round(n).toString(36)).join('.') + '.' + spots
  }
  get changing() {
    return this.elapsed < 8
  }
  swap() {
    this.better = this.better === 0 ? 1 : 0
    this.debate.setValues(teams(this.better))
    this.elapsed = 0
  }
  get support() {
    return this.share
  }
  get bees() {
    return this.spots.map((s) => s.bee)
  }
  advance(dt: number, instant = false) {
    this.clock += dt
    this.elapsed = instant && dt ? 6 : this.elapsed + dt
    // Observe a finite interval after the change. A long pause on the page
    // cannot promote a site by accumulating visits from several trials.
    const span = Math.max(0, Math.min(dt, 6 + dt - this.elapsed))
    this.debate.advance(instant ? (dt ? 25.5 : 0) : span * 4.25)
    const { supporters: x, present: v } = this.debate
    const a = x[0] - v[0],
      b = x[1] - v[1]
    const fraction = a / Math.max(1, a + b)
    this.share = mix(this.share, fraction, instant ? 1 : 1 - Math.exp(-dt * 3.2))
    for (const s of this.spots) {
      const { bee, seed } = s
      const side: End = this.share >= s.rank ? 0 : 1
      if (instant) {
        s.side = side
        s.out = 0
      } else if (side !== s.side) {
        s.out = clamp(s.out + dt * 2.5)
        if (s.out === 1) s.side = side
      } else s.out = clamp(s.out - dt * 2.7)
      const t = this.clock + seed * 132.4
      const keen = s.side === this.better
      const q = (t % 1.93) / 1.93
      const run = Math.floor(t / 1.93)
      const excited = run % 6 < (keen ? 5 : 1)
      const energy = excited ? smooth(Math.min(q, 1 - q) * 8) : 0
      const waggle = energy * (1 - smooth((q - 0.33) / 0.08))
      const turn = 2 * PI * smooth((q - 0.37) / 0.63)
      const angle = (s.side ? 0.66 : -0.68) + (seed - 0.5) * 0.934
      const ox = (run % 2 ? -1 : 1) * (0.5 - 0.5 * Math.cos(turn)) * 2
      const oy = q < 0.37 ? q * 5.41 - 1 : 1 - 2 * smooth((q - 0.37) / 0.63)
      const pace = along(angle, energy * oy * 2.55, energy * ox)
      bee.walk = 0.23 + 0.67 * energy
      bee.rock = Math.sin(t * 79.61) * waggle
      bee.paint = s.side + 1
      bee.depth = -s.out * 10
      bee.x = s.x + pace.x + 0.25 * Math.cos(t * 3.15) + s.out * (s.side ? 4 : -4)
      bee.y = s.y + pace.y + 0.44 * Math.sin(t * 2.4) - s.out * 3.7
      bee.angle = angle + (excited ? (run % 2 ? -turn : turn) : 0.29 * Math.cos(2 * t)) + 0.11 * bee.rock
    }
  }
}
