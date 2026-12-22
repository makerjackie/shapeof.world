import { describe, expect, it } from 'vitest'
import { BANK, BEAT, DROP_SWING, FIRST_LOCK, forkAngle, HALF_LIFT, LEVER, LOCK, PIN_R, stageAt, stageMarks, touching, wheelTravel, ENTRY_REST } from './escapement'
import { advance, crossing, DEFAULT_SETTINGS, ESCAPEMENT_TURN, forkAngle as forkOf, initialState, wheel, wheelAngle } from './model'

describe('lever escapement', () => {
  it('carries the fork from one banking to the other while the pin is in the slot, and only then', () => {
    expect(forkAngle(-180)).toBeCloseTo(BANK, 6)
    expect(forkAngle(-HALF_LIFT)).toBeCloseTo(BANK, 6)
    expect(forkAngle(0)).toBeCloseTo(0, 6)
    expect(forkAngle(HALF_LIFT)).toBeCloseTo(-BANK, 6)
    // The pin stays on the centre line of the slot all the way across.
    for (let a = -HALF_LIFT; a <= HALF_LIFT; a += 2) {
      const r = a * Math.PI / 180, f = forkAngle(a) * Math.PI / 180
      expect(PIN_R * Math.sin(r) * Math.cos(f) + (LEVER - PIN_R * Math.cos(r)) * Math.sin(f)).toBeCloseTo(0, 9)
    }
  })
  it('starts to move the fork before the centre and recoils the wheel before it lets a tooth go', () => {
    for (const side of ['entry', 'exit'] as const) {
      const marks = stageMarks(side)
      expect(marks.impulse).toBeLessThan(-10)
      const recoil = Math.min(...Array.from({ length: 120 }, (_, i) => wheelTravel(side, -HALF_LIFT + i / 10)))
      expect(recoil).toBeLessThan(-0.1)
      expect(recoil).toBeGreaterThan(-0.6)
      expect(forkAngle(marks.impulse)).toBeGreaterThan(BANK - LOCK - 0.6)
      expect(forkAngle(marks.impulse)).toBeLessThan(BANK - LOCK + 0.6)
    }
  })
  it('recoils, pushes, drops and locks in that order', () => {
    for (const side of ['entry', 'exit'] as const) {
      const m = stageMarks(side)
      expect(m.unlock).toBeLessThan(m.impulse); expect(m.impulse).toBeLessThan(m.drop); expect(m.drop + DROP_SWING).toBeCloseTo(m.lock)
      expect(m.lock).toBeLessThan(HALF_LIFT)
      expect([-60, -22, 0, m.drop + 1, m.lock + .2, 90].map(a => stageAt(side, a))).toEqual(['swing', 'unlock', 'impulse', 'drop', 'lock', 'swing'])
      const fall = wheelTravel(side, m.lock) - wheelTravel(side, m.drop)
      expect(fall).toBeGreaterThan(1); expect(fall).toBeLessThan(2.2)
      for (let a = m.impulse + .5; a < m.lock; a += .5) expect(wheelTravel(side, a + .5)).toBeGreaterThan(wheelTravel(side, a))
    }
  })
  it('lets half a pitch through on each beat and one whole tooth on two', () => {
    expect(wheelTravel('entry', 90)).toBeCloseTo(BEAT, 1)
    expect(wheelTravel('exit', 90)).toBeCloseTo(BEAT, 1)
    expect(wheelTravel('entry', 90) + wheelTravel('exit', 90)).toBeCloseTo(2 * BEAT, 2)
  })
  it('locks with a real depth on the stone', () => {
    expect(touching(ENTRY_REST - .05, BANK)).toBe('entry')
    expect(touching(ENTRY_REST - .05, BANK - LOCK + .2)).toBe('entry')
    expect(FIRST_LOCK).toBeGreaterThan(.5)
  })
  it('never lets a tooth pass through a stone', () => {
    let state = { ...initialState(), beats: 0, phase: .5 }
    let hits = 0
    for (let i = 0; i < 4000; i++) {
      const local = (wheelAngle(wheel('escape'), state) - ESCAPEMENT_TURN) * 180 / Math.PI
      if (touching(local + .03, forkOf(state, DEFAULT_SETTINGS) * 180 / Math.PI)) hits++
      const near = Math.abs(crossing(state, DEFAULT_SETTINGS).swing) < 30
      state = advance(state, near ? .00001 : .0004, DEFAULT_SETTINGS)
    }
    expect(hits).toBe(0)
  })
})
