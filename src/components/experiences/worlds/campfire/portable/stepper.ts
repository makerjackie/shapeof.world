import type { Effects } from '../bed'
import type { FastMeasurement, InstantMeasurement } from '../measurements'
import { Cinders, type Fleck } from './cinders'
import { Grid } from './grid'
import { fastSample, inspect } from './measurement'
import { Plume } from './solver'

export const DT = 1 / 40

export type Advance = {
  type: 'advance'; steps: number; fuel: number; gravity: number; gustUntil: number
  pop: number; sample: boolean; buffer?: ArrayBuffer; effects?: Effects
}
export type Snapshot = {
  type: 'frame'; field: Float32Array<ArrayBuffer>; time: number; power: number; tip: number
  sparks: Fleck[]; metrics: InstantMeasurement | null; fast: FastMeasurement[]
}
export type WorkerRequest = Advance | { type: 'init'; n: number }

/** Same stepping path on a worker and on browsers where workers are disabled.
 * Only the published snapshot may be transferred. Neither solver buffer leaves
 * this class. A renderer can pause, orbit and re-sample the last published field. */
export class Stepper {
  readonly sim: Plume
  private readonly cinders = new Cinders()
  private tick = 0

  constructor(grid: Grid) { this.sim = new Plume(grid) }

  advance(message: Advance): Snapshot {
    const { sim, cinders } = this
    sim.fuel = message.fuel
    sim.gravity = message.gravity
    sim.gustUntil = message.gustUntil
    if (message.effects) sim.effects = message.effects
    if (message.pop) cinders.burst(message.pop)
    const fast: FastMeasurement[] = []
    let inspectNow = message.sample
    for (let j = 0; j < message.steps; j++) {
      sim.step(DT)
      cinders.advance(DT, sim.grid, sim.field, sim.chemicalKw, sim.fuel, sim.gravity)
      this.tick++
      if (this.tick % 2 === 0) fast.push(fastSample(sim))
      if (this.tick % 10 === 0) inspectNow = true
    }
    const metrics = inspectNow ? inspect(sim, cinders.measure()) : null
    const field = new Float32Array(message.buffer ?? new ArrayBuffer(sim.field.byteLength))
    field.set(sim.field)
    return {
      type: 'frame', field, time: sim.time, power: sim.chemicalKw, tip: sim.tip,
      sparks: cinders.sparks.map(s => ({ ...s })), metrics, fast,
    }
  }
}
