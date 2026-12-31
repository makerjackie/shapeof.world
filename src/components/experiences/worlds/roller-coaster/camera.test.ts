import { describe, expect, it } from 'vitest'
import { Lens } from './camera'
import { POSTS, RANGES, seatOffset } from './line'
import { Ride } from './ride'

function view(ride: Ride, w = 1440, h = 900) {
  const lens = new Lens()
  lens.w = w
  lens.h = h
  lens.update(ride, 0)
  return lens
}

describe('the same ride from different seats', () => {
  it('starts a seat transfer at the current gaze after a look around, without moving the train', () => {
    const ride = new Ride()
    ride.enter('ride')
    ride.circuit.yaw = 1.39
    ride.circuit.pitch = 0.42
    const lens = view(ride)
    const { eye } = lens
    const prior = eye.quaternion.clone(),
      at = eye.position.clone(),
      train = { ...ride.circuit.train }
    ride.switchSeat('back')
    lens.update(ride, 0)
    expect(eye.quaternion.angleTo(prior)).toBeLessThan(1e-6)
    expect(eye.position.distanceTo(at)).toBeLessThan(1e-6)
    expect(lens.transition).toBe(true)
    for (let i = 0; i < 90; i++) lens.update(ride, 1 / 60)
    expect(lens.transition).toBe(false)
    expect(lens.seat).toBeCloseTo(seatOffset('back'))
    expect(eye.position.distanceTo(at)).toBeGreaterThan(6)
    expect(ride.circuit.train).toEqual(train)
  })
  it('holds a level side view in reduced motion, including at the bottom of the drop', () => {
    const ride = new Ride()
    ride.calm = true
    ride.enter('ride')
    const lens = view(ride, 390, 844),
      { eye } = lens
    const rotation = eye.quaternion.clone(),
      start = eye.position.clone(),
      field = eye.fov
    for (let i = 0; i < 480; i++) {
      ride.tick(1 / 60)
      lens.update(ride, 1 / 60)
      if (i === 270) ride.switchSeat('back')
      if (eye.quaternion.angleTo(rotation) > 1e-6 || Math.abs(eye.position.y - start.y) > 1e-5 || eye.fov !== field || lens.transition)
        throw new Error('The observer tilted, rose or zoomed during the descent')
    }
    expect(eye.position.x - start.x).toBeGreaterThan(30)
  })
  it('keeps each drag target reachable at both limits in the five reviewed viewports', () => {
    const ride = new Ride()
    ride.enter('build')
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [360, 640],
      [844, 390],
      [667, 375],
    ]) {
      const lens = view(ride, width, height)
      for (const [i, bounds] of RANGES.entries())
        for (const y of bounds) {
          const pin = lens.screen([POSTS[i], y, 0])
          expect(pin.x).toBeGreaterThan(20)
          expect(pin.x).toBeLessThan(width - 20)
          expect(pin.y).toBeGreaterThan(78)
          expect(pin.y).toBeLessThan(height - 66)
        }
    }
  })
})
