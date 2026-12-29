import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { spots } from './garden-replay'
import { limitOf, start, startOf, timed, type Guide } from './director'
import { ids, story, type StepId } from './story'
import type { View } from './view'

/** The first version walked through twenty-odd stops, most of them inside one flat. Links to them
 * open the moment of the day that tells the same thing now. */
const moved: Record<string, StepId> = {
  floor: 'home', peel: 'home', measure: 'home', air: 'home', climate: 'home',
  pressure: 'water', plug: 'water', trap: 'water', tap: 'water',
  hall: 'lift', shaft: 'lift',
  drive: 'garden', ceiling: 'garden', charge: 'garden', weight: 'garden', foundation: 'garden', square: 'garden',
  socket: 'windows', power: 'windows', packet: 'windows', wifi: 'windows', outage: 'windows',
  bell: 'evening', free: 'night',
}
/** Limits for a camera in a link: centre, turn, tilt, height and width. */
const ranges = [[-90, 100], [-8, 90], [-100, 80], [-40, 40], [.03, 1.35], [3.4, 260], [3.4, 420]]

export function restore(link: Record<string, string>): Guide {
  const wanted = link.step && Object.hasOwn(moved, link.step) ? moved[link.step] : link.step
  const step = readOption({ ...link, step: wanted ?? '' }, 'step', ids, 'home')
  const p = start(step)
  if (step === 'storm') {
    // The street scene next door sends its own second of the same rain. It opens paused.
    if (Object.hasOwn(link, 't') && !Object.hasOwn(link, 'state')) {
      p.t = Math.floor(readNumber(link, 't', 0, { min: 0, max: limitOf(step) }))
      p.running = !readBoolean(link, 'hold', true)
    }
    p.soil = readBoolean(link, 'soil', false) ? 1 : 0
    p.spot = readOption(link, 'spot', spots, 'site')
    p.acted = p.soil === 1
  } else if (step === 'evening' || step === 'night') {
    const old = Object.hasOwn(link, 'state')
    const key = old && step === 'evening' ? 'p' : 't'
    if (Object.hasOwn(link, key)) {
      p.t = readNumber(link, key, startOf(step), { min: 0, max: limitOf(step) })
      p.running = !old && !readBoolean(link, 'hold', true)
    }
  } else if (story[step].action) p.acted = readBoolean(link, 'act', false)
  if (p.acted) p.trial = 1
  p.detail = readBoolean(link, 'detail', false)
  const v = ranges.map(([min, max], i) => readNumber(link, 'v' + i, NaN, { min, max }))
  if (v.every(Number.isFinite) && step !== 'evening') p.hold = v as View
  return p
}

export function describe(p: Guide, t: number): ShareState {
  if (p.step === 'storm') return { step: 'storm', t: Math.floor(t), soil: p.soil, spot: p.spot, hold: p.running ? 0 : 1 }
  const state: ShareState = { step: p.step }
  if (timed(p.step)) { state.t = Math.round(t * 1000) / 1000; state.hold = p.running ? 0 : 1 }
  else if (p.acted) state.act = true
  if (p.detail) state.detail = true
  if (p.hold) p.hold.forEach((value, i) => { state['v' + i] = Math.round(value * 10000) / 10000 })
  return state
}
