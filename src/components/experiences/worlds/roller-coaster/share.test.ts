import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { DESIGNS } from './line'
import { CREST } from './model'
import { INITIAL, Ride } from './ride'
import { openRide, publish } from './share'

const pack = (ride: Ride) => encodeShareState(publish(ride))
const restore = (ride: Ride) => openRide(decodeShareState(pack(ride)))

describe('links to the wooden coaster', () => {
  it('sends all five handles, the selected row and chapter in under 50 characters', () => {
    const draft = new Ride()
    const values = [34.25, 6.75, 28.25, 4.25, 16.75]
    for (const page of ['build', 'ride'] as const) {
      draft.enter(page)
      draft.layout(values)
      draft.switchSeat('back')
      const copy = restore(draft)
      expect(pack(draft).length).toBeLessThan(50)
      expect(copy.page).toBe(page)
      expect(copy.circuit.route.heights).toEqual(values)
      expect(copy.circuit.seat).toBe('back')
      expect(copy.playing).toBe(page === 'ride')
    }
  })
  it('discards a partial or corrupt track and rejects unknown options', () => {
    expect(openRide({ at: 'broken' }).page).toBe('lift')
    expect(openRide({ at: 'lift', s: 'x' }).train.s).toBe(INITIAL)
    for (const bad of ['0', '141', '61.75', 'Infinity', '1e1000', '12cm', '', 'NaN', '-16']) {
      const copy = openRide({ at: 'build', row: 'middle', a: '80', b: '28', c: bad, d: '20', e: '68' })
      expect(copy.circuit.route.heights).toEqual(DESIGNS.wild)
      expect(copy.circuit.seat).toBe('front')
    }
    const partial = openRide(decodeShareState('at:ride,a:112,b:16,c:96,d:20,e:%'))
    expect(partial.circuit.route.heights).toEqual(DESIGNS.wild)
    expect(restore(new Ride()).page).toBe('lift')
    expect(pack(new Ride())).toBe('')
  })
  it('restores lift, hill, spring, loop, crown and wheel experiments', () => {
    const ride = new Ride()
    ride.lift(-4)
    expect(restore(ride).train.s).toBe(-4)
    ride.enter('drop')
    ride.raise(CREST)
    expect(restore(ride).course.height).toBeCloseTo(CREST)
    ride.enter('spring')
    ride.shapeCrest(0.82)
    expect(restore(ride).riderLoad).toBeCloseTo(ride.riderLoad, 4)
    ride.enter('loops')
    ride.reshape(0.58)
    expect(restore(ride).shape).toBe(0.58)
    ride.enter('top')
    ride.inspectTop(ride.critical - 1)
    expect(restore(ride).weight).toBeCloseTo(ride.weight, 4)
    ride.enter('wheels')
    ride.testAxle(false)
    expect(restore(ride).axle.fixed).toBe(false)
  })
})
