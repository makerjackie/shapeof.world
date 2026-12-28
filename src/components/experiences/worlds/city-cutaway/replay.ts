import { rainAt, STORM_SECONDS } from '~/lib/storm-to-garage/rain'
import { advance, clamp, initialDrainage, type Drainage } from './model'

export type StormStep = 'storm' | 'tide'
export type Replay = {
  second: number
  clearAt?: number
  lowAt?: number
  baseline: readonly Drainage[]
  changed?: readonly Drainage[]
}

export const secondOf = (n: number) => Number.isFinite(n) ? clamp(Math.round(n), 0, STORM_SECONDS) : 0
const eventTime = (n?: number) => n === undefined ? undefined : Math.min(secondOf(n), STORM_SECONDS - 1)

/** Both runs start with the same stored water. Each row is an instant on the
 * clock, not the end of a render frame. Show the flow through that instant
 * using the next half-second flux, but book that volume only after it flows.
 * Thus opening the grate changes the flow immediately, never the stored water. */
function simulate(clearAt = Infinity, lowAt = Infinity) {
  let water = initialDrainage(44, 2.1)
  const rows: Drainage[] = []
  for (let t = 0; t <= STORM_SECONDS; t++) {
    const weather = { rain: rainAt(t), clear: t >= clearAt, tide: t < lowAt ? 1 : 0 }
    const half = advance(water, weather, .5)
    const { inletRate, outletRate, pumpRate, pumping } = half
    rows.push({ ...water, inletRate, outletRate, pumpRate, pumping })
    if (t < STORM_SECONDS) water = advance(half, weather, .5)
  }
  return rows
}

/** Recompute only when a branch changes, never while dragging the cursor.
 * At the river BOTH runs reproduce the same earlier grate intervention. */
export function compareStorm(step: StormStep, t = 0, clear?: number, low?: number): Replay {
  const clearAt = eventTime(clear) ?? (step === 'tide' ? 0 : undefined)
  const lowAt = eventTime(low)
  const baseline = simulate(step === 'tide' ? clearAt : undefined)
  const changed = step === 'storm'
    ? clearAt === undefined ? undefined : simulate(clearAt)
    : lowAt === undefined ? undefined : simulate(clearAt, lowAt)
  return { second: secondOf(t), clearAt, lowAt, baseline, changed }
}

export function measurement(replay: Replay, acted: boolean) {
  return (acted && replay.changed ? replay.changed : replay.baseline)[replay.second]
}

export function timeLabel(t: number) {
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')
}
