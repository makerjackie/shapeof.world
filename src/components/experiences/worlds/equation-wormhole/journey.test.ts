import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { bambooChair } from './chair'
import { pennants } from './flags'
import { Geometry, STRIDE } from './geometry'
import { atPass, Journey, restore, type Visit } from './journey'
import { END, MOUTH, START } from './model'
import { coverage, frame, HOME } from './projection'
import { pomegranate } from './tree'

function trip(state = '') {
  const path = new Journey(restore(decodeShareState(state)))
  const visits: Visit[] = []
  path.onChange = v => visits.push(v)
  return { path, visits, current: () => visits.at(-1)! }
}

describe('walking around and through the mouth', () => {
  it('opens old gallery links in the courtyard and round-trips a new pose', () => {
    const old = trip('scene:blackhole,step:3,portrait:einstein,az:1.4,at:1')
    expect(old.path.pose).toEqual(HOME)
    expect(restore({ trip: 'unrelated', at: '10' }).step).toBe('court')
    const { path, current } = trip('trip:walk')
    path.press(100, 420)
    path.drag(218, 420, 390, 844)
    path.release()
    path.enter('cross')
    path.tick(2)
    path.push(.46)
    const { step, travel, yaw } = current()
    const link = encodeShareState({ trip: step, at: travel, az: yaw })
    const copy = trip(link).path.pose
    expect(copy.yaw).toBeCloseTo(path.pose.yaw, 5)
    expect(copy.travel).toBeCloseTo(.46)
    expect(copy.centre).toBe(1)
  })

  it('responds to a finger during an animation and completes a full orbit', () => {
    const { path, current } = trip()
    path.press(20, 420)
    path.drag(31, 420, 390, 844)
    expect(current().step).toBe('walk')
    expect(current().seen).toBe(false)
    path.tick(.27)
    const d = 390 * .73
    path.drag(20 + d / 2, 420, 390, 844)
    expect(current().seen).toBe(true)
    path.tick(2)
    expect(path.pose.yaw).toBeCloseTo(Math.PI / 2)
    path.drag(20 + d * 2, 420, 390, 844)
    path.release()
    expect(current().yaw).toBeCloseTo(0)
    expect(current().seen).toBe(true)
    path.enter('court')
    path.tick(2)
    expect(path.pose).toEqual(HOME)
  })

  it('keeps a continuous path, reports the crossing during a push and reverses at once', () => {
    const { path, current } = trip()
    path.press(700, 650)
    path.drag(700, 570, 1440, 900)
    path.tick(.21)
    expect(current().step).toBe('cross')
    expect(path.pose.travel).toBeCloseTo(.2)
    expect(atPass(path.pose.travel)).toBe(false)
    path.drag(700, 450, 1440, 900)
    expect(atPass(current().travel)).toBe(true)
    path.drag(700, 50, 1440, 900)
    expect(current().travel).toBe(1)
    path.drag(700, 54, 1440, 900)
    path.tick(2)
    expect(path.pose.travel).toBeCloseTo(.99)
    path.drag(700, 654, 1440, 900)
    path.release()
    expect(current().travel).toBe(0)
  })

  it('shows the answer at the side and preserves that bearing when entering', () => {
    const { path, current } = trip('trip:walk,az:-0.36')
    path.show()
    path.tick(.35)
    expect(current().seen).toBe(false)
    path.tick(1.3)
    expect(current().seen).toBe(true)
    expect(current().yaw).toBeCloseTo(-Math.PI / 2)
    path.enter('cross')
    path.tick(2)
    path.show()
    path.tick(.8)
    expect(atPass(current().travel)).toBe(true)
    path.tick(1)
    expect(current().travel).toBe(1)
    expect(current().yaw).toBeCloseTo(-Math.PI / 2)
    expect(path.moving).toBe(false)
  })
})

describe('screen area and scene budget', () => {
  it('counts only the visible fraction of the snow sky for sound', () => {
    expect(coverage(2, 2, 1, 1, 1)).toBeCloseTo(Math.PI / 4)
    expect(coverage(2, 2, 0, 0, 1)).toBeCloseTo(Math.PI / 16)
    expect(coverage(4, 4, 2, 0, 2)).toBeCloseTo(Math.PI / 8)
    expect(coverage(2, 3, .7, 1, 20)).toBe(1)
    for (const [w, h] of [[1440, 900], [390, 844], [667, 375]]) {
      let previous = 0
      for (let i = 0; i <= 200; i++) {
        const view = frame(w, h, { ...HOME, centre: 1, travel: i / 200 })
        expect(view.fraction).toBeGreaterThanOrEqual(previous - 1e-8)
        expect(view.fraction).toBeLessThanOrEqual(1)
        if (view.l >= -MOUTH.a) expect(view.fraction).toBe(1)
        previous = view.fraction
      }
      expect(frame(w, h, HOME).l).toBe(START)
      expect(frame(w, h, { ...HOME, travel: 1 }).l).toBeCloseTo(END)
    }
  })

  it('has finite, indexed geometry and fits both lensed images and the reflection', () => {
    const data = new Geometry()
    bambooChair(data)
    pomegranate(data)
    const reflection = data.indices.length / 3
    pennants(data)
    const count = data.vertices.length / STRIDE
    expect(Number.isInteger(count)).toBe(true)
    expect(data.vertices.every(Number.isFinite)).toBe(true)
    expect(data.indices.every(i => i >= 0 && i < count)).toBe(true)
    expect(data.indices.length % 3).toBe(0)
    expect(reflection + 2 * data.indices.length / 3 + 1).toBeLessThanOrEqual(600000)
  })
})
