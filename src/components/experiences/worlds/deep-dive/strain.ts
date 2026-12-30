import { MAX_DEPTH, waterPressureAtm } from './model'
import { sequence } from './organic'

/** Audible changes in load, spaced by both pressure and elapsed time.
 * Stopping, gliding upwards or crossing many thresholds in one frame cannot
 * queue up a string of impacts. The spacing is sound design, not a sensor. */
export class LoadChanges {
  private readonly random: () => number
  private anchor = 0
  private interval = 1
  private earliest = 0

  constructor(depth: number, seed = Math.floor(Math.random() * 4294967296)) {
    this.random = sequence(seed)
    this.reset(depth, 0)
  }

  reset(depth: number, time: number) {
    this.anchor = waterPressureAtm(depth)
    this.interval = .65 + .85*this.random()
    this.earliest = time + (.78 + 1.84*(depth/MAX_DEPTH)**.72)*(.84 + .76*this.random())
  }

  advance(depth: number, previous: number, time: number) {
    const pressure = waterPressureAtm(depth)
    this.anchor = Math.min(this.anchor, pressure)
    if (depth <= previous || depth > MAX_DEPTH-280 || time < this.earliest) return
    if (pressure-this.anchor < (3.5+.167*this.anchor)*this.interval) return
    this.reset(depth, time)
    return Math.floor(this.random()*4294967296)
  }
}
