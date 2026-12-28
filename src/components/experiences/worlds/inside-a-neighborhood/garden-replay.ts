import { rainAt, STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { bound, catchment, options, PUMP_LPS, stormStart, stormStep, type Storm } from './model'

export type Surface = 0 | 1
export const spots = ['site', 'ramp', 'sump'] as const
export type Spot = typeof spots[number]
export type GarageTrial = { soil: Surface; spot: Spot }
export const trialSpeed = 30
export const peakSample = 480

// A setting of 1 in the local model retains 90% of rain on the garden alone.
// These are dimensionless scenarios, not measured infiltration rates.
export const gardenSetting = [.1, .9] as const
export const gardenRetention = (soil: Surface) => Math.round(90 * gardenSetting[soil])
export const trialSecond = (t: number) => Number.isFinite(t) ? Math.floor(bound(t, 0, STORM_SECONDS) + 1e-8) : 0

type Reading = {
  readonly rain: Readonly<Storm>
  readonly rate: number
  readonly overLps: number
  readonly rampLps: number
  readonly pumpLps: number
}

// Use the same four quarter-second steps as the free experiment. At an integer
// second, storage is the amount already present. Flows are the first fluxes
// at the new intensity. Even when rain stops, the crest can still spill.
function run(soil: Surface): Reading[] {
  const o = options()
  o.porous = gardenSetting[soil]
  const water = stormStart()
  const frames: Reading[] = []
  for (let t = 0; t <= STORM_SECONDS; t++) {
    o.rain = rainAt(t)
    const rain = { ...water }
    const overLps = stormStep(water, o, true, .25) * 4
    const pumpLps = (water.lifted - rain.lifted) * 4
    const rampLps = overLps + o.rain * catchment.ramp / 3600
    frames.push({ rain, rate: o.rain, overLps, rampLps, pumpLps })
    if (t < STORM_SECONDS) {
      for (let tick = 1; tick < 4; tick++) stormStep(water, o, true, .25)
    }
  }
  return frames
}

// Nothing is built on the default tour. A scrub or a surface change costs
// one lookup and cannot depend on frame rate, previous seeks or elapsed time.
const cache: Partial<Record<Surface, Reading[]>> = {}
const framesFor = (soil: Surface) => cache[soil] ??= run(soil)

export function gardenAt(soil: Surface, t: number): Reading {
  return framesFor(soil)[trialSecond(t)]
}

// Both columns stay on one clock. Find the first reading with flow in the
// dense-soil run, even if the player is looking at the porous surface.
// Do not infer a threshold crossing from the rounded, pre-step water level.
let events: Record<Spot, number> | undefined
export function gardenEventSecond(spot: Spot): number | undefined {
  if (!events) {
    const dense = framesFor(0)
    const over = dense.findIndex(frame => frame.overLps > 0)
    const second = dense.findIndex(frame => frame.pumpLps > PUMP_LPS + 1e-6)
    events = { site: over, ramp: over, sump: second }
  }
  return events[spot] < 0 ? undefined : events[spot]
}
