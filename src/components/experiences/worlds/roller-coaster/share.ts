import { readNumber, readOption, type ShareState } from '~/lib/share-state'
import { DESIGNS, RANGES } from './line'
import { CREST, MIN_HILL, SECOND } from './model'
import { INITIAL, Ride, type Page } from './ride'

const pages: Page[] = ['lift', 'drop', 'spring', 'loops', 'top', 'wheels', 'build', 'ride']
const keys = ['a', 'b', 'c', 'd', 'e']
// Link coordinates are quarter metres. A handle has one integer tick per
// available position. Reject a malformed coordinate instead of clamping it
// silently to an extreme hill and changing how the run ends.
const ticks = 4

export function openRide(source: Record<string, string>) {
  const page = readOption(source, 'at', pages, 'lift')
  const ride = new Ride()
  if (page === 'build' || page === 'ride') {
    // Treat a partial track as a broken layout. Do not silently join half of
    // somebody's track to half of an unrelated preset.
    const h = RANGES.map(([min, max], i) => {
      const tick = readNumber(source, keys[i], NaN, { min: min * ticks - 1, max: max * ticks + 1 })
      return Number.isInteger(tick) && tick >= min * ticks && tick <= max * ticks ? tick / ticks : NaN
    })
    ride.layout(h.every(Number.isFinite) ? h : DESIGNS.wild)
    ride.switchSeat(readOption(source, 'row', ['front', 'back'] as const, 'front'))
    ride.enter(page)
  } else if (page === 'lift') {
    ride.lift(readNumber(source, 's', INITIAL, { min: INITIAL, max: 0 }))
  } else if (page === 'drop') {
    ride.enter(page)
    const hill = readNumber(source, 'h', SECOND, { min: MIN_HILL, max: CREST })
    if (hill !== SECOND) {
      ride.raise(hill)
      ride.release()
    }
  } else if (page === 'spring') {
    ride.enter(page)
    const bend = readNumber(source, 'b', 0, { min: 0, max: 1 })
    if (bend > 0) ride.shapeCrest(bend)
  } else if (page === 'loops' || page === 'top') {
    ride.enter('loops')
    const shape = readNumber(source, 'p', 1, { min: 0, max: 1 })
    ride.reshape(shape)
    if (page === 'top') {
      ride.enter('top')
      ride.inspectTop(readNumber(source, 'v', ride.crownSpeed, { min: 4, max: 13 }))
    }
  } else {
    ride.enter('wheels')
    if (readOption(source, 'w', ['on', 'off'] as const, 'on') === 'off') ride.testAxle(false)
  }
  return ride
}

export function publish(ride: Ride): ShareState {
  const state: ShareState = { at: ride.page }
  switch (ride.page) {
    case 'lift':
      if (ride.train.s === INITIAL) return {}
      state.s = ride.train.s
      break
    case 'drop':
      state.h = ride.course.height
      break
    case 'spring':
      state.b = ride.bend
      break
    case 'top':
      state.v = ride.crownSpeed
      state.p = ride.shape
      break
    case 'loops':
      state.p = ride.shape
      break
    case 'wheels':
      state.w = ride.axle.fixed ? 'on' : 'off'
      break
    case 'ride':
    case 'build':
      keys.forEach((k, i) => {
        state[k] = ride.circuit.route.heights[i] * ticks
      })
      if (ride.circuit.seat === 'back') state.row = 'back'
      break
  }
  return state
}
