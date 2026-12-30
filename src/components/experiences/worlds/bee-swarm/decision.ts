import { random } from './model.ts'

/**
 * Stochastic two-site version of Pais et al., eq. 1 (see SOURCES).
 * A supporter may be inspecting the cavity, or back at the swarm. Arrivals
 * and returns redistribute supporters. They do not mint extra votes.
 */
export const THRESHOLDS = [5, 15, 25, 35] as const
export type Quorum = (typeof THRESHOLDS)[number]
export type End = 0 | 1
export type Pair = [number, number]
export const SCOUTS = 180
export const SMALL = 12.5,
  LARGE = 75
export const GOOD = 2.1,
  POOR = 1.55
const STOP = 2.8,
  VISIT = 1.6,
  RETURN = 1.45

export function entranceValue(area: number) {
  return area === SMALL ? GOOD : POOR
}

export class Debate {
  private rng: ReturnType<typeof random>
  private nextSeed = 0
  private rates = new Float64Array(10)
  private pending = 0
  private delay = 0
  time = 0
  supporters: Pair = [0, 0]
  present: Pair = [0, 0]
  constructor(
    seed: number,
    public values: Pair = [GOOD, POOR],
    saved?: { supporters: Pair; present: Pair; delay: number },
  ) {
    this.rng = random(seed)
    if (saved) {
      this.supporters = [...saved.supporters]
      this.present = [...saved.present]
    }
    this.schedule()
    if (saved) this.delay = Math.min(this.delay, saved.delay)
  }
  // Re-sampling the pending event from this state avoids accepting an
  // arbitrary arrival, return or abandonment from a shared URL.
  checkpoint() {
    return { seed: this.nextSeed, delay: this.delay }
  }
  setValues(values: Pair) {
    this.values = values
    this.schedule()
  }
  private schedule() {
    const x = this.supporters,
      n = this.present
    const free = SCOUTS - x[0] - x[1]
    let total = 0
    for (const i of [0, 1] as const) {
      const v = this.values[i],
        atSwarm = x[i] - n[i],
        k = i * 5
      total += this.rates[k] = free * v // discovery
      total += this.rates[k + 1] = (free * v * x[i]) / SCOUTS // recruitment
      total += this.rates[k + 2] = atSwarm * (1 / v + (STOP * x[1 - i]) / SCOUTS) // decay and stop
      total += this.rates[k + 3] = atSwarm * VISIT
      total += this.rates[k + 4] = n[i] * RETURN
    }
    this.nextSeed = this.rng.state()
    this.delay = -Math.log(1 - this.rng()) / total
    let choice = this.rng() * total
    let k = 0
    while (choice >= this.rates[k] && k < this.rates.length - 1) choice -= this.rates[k++]
    this.pending = k
  }
  event() {
    const side: End = this.pending < 5 ? 0 : 1
    switch (this.pending % 5) {
      case 0:
      case 1:
        this.supporters[side]++
        break
      case 2:
        this.supporters[side]--
        break
      case 3:
        this.present[side]++
        break
      case 4:
        this.present[side]--
        break
    }
    this.time += this.delay
    this.schedule()
    return side
  }
  advance(dt: number) {
    const until = this.time + dt
    while (this.time + this.delay <= until) this.event()
    this.delay -= until - this.time
    this.time = until
  }
}

export const TRIALS = 100
const START = 4329247
export type Example = { count: number; time: number }
export type Result = { need: Quorum; seconds: number; errors: number; example: Example[]; winner: End }

/** Paired trials. Continue each realisation past a lower threshold to compare
 * all four stopping rules under identical discovery and recruitment noise.
 * Only retain one path for the illustration. Include departures. */
export function compare(trials = TRIALS, seed = START, values: Pair = [GOOD, POOR]) {
  const results: Result[] = THRESHOLDS.map((need) => ({ need, seconds: 0, errors: 0, example: [], winner: 0 }))
  const paths: [Example[], Example[]] = [[], []]
  for (let trial = 0; trial < trials; trial++) {
    const race = new Debate(seed + Math.imul(trial, 0x9e3779b9), values)
    let i = 0
    while (i < results.length) {
      const side = race.event(),
        count = race.present[side]
      if (!trial && (paths[side].at(-1)?.count ?? 0) !== count) paths[side].push({ count, time: race.time })
      const stop = results[i]
      if (count < stop.need) continue
      stop.seconds += race.time / trials
      if (values[side] < values[1 - side]) stop.errors++
      if (!trial) {
        stop.example = paths[side].slice()
        stop.winner = side
      }
      i++
    }
  }
  return results
}

let batch: Result[] | undefined
export function result(need: Quorum) {
  batch ??= compare()
  return batch[THRESHOLDS.indexOf(need)]
}

/** This is the film clock, not the simulation clock. Allow each arrival to be
 * seen even where two agents landed a millisecond apart in the example. */
export function arrivals(need: Quorum) {
  let at = 0.5,
    previous = 0
  return result(need).example.map(({ time, count }) => {
    at += Math.min(0.39, 0.119 + 5 * (time - previous))
    previous = time
    // Match the five decimal places preserved by share-state. Rounding a
    // landing down only in the URL could turn the last visitor away.
    return { at: Math.round(at * 1e5) / 1e5, count }
  })
}
