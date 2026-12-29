import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { fadeFloors, floorFocus } from './focus'
import { changes, runNight, ZHOU } from './model'
import { nightStops, publishNight, restoreNight, shotFor } from './story'
import { FLOORS } from './places'
import { doors } from './words'

describe('lighting a section of the hospital', () => {
  const night = runNight()
  it('keeps the emergency department, blood sample and scanner distinct despite the shared lamps', () => {
    const [start, end] = night.paths[ZHOU].scan!
    expect(floorFocus('triage', night, 111).slice(0, 3)).toEqual([.5, 0, .5])
    expect(floorFocus('exam', night, start - 1)[2]).toBe(0)
    expect(floorFocus('exam', night, start)[0]).toBe(0)
    expect(floorFocus('exam', night, end - 1)[2]).toBeGreaterThan(.5)
    expect(floorFocus('exam', night, end)[2]).toBe(0)
    expect(floorFocus('exam', night, night.paths[ZHOU].decided)[1]).toBe(0)
  })
  it('waits until the camera has pulled back to the ward before dimming the emergency bay', () => {
    for (const screen of ['upright', 'wide', 'low'] as const) {
      const at = (t: number) => floorFocus('board', night, t, undefined, shotFor('board', t, { x: 8, y: 0 }, screen))
      expect(at(304)[1]).toBe(0)
      expect(at(431)[1]).toBeGreaterThan(0)
      expect(at(431)[4]).toBe(0)
    }
  })
  it('keeps the wards and emergency bays visible together when a bed becomes free', () => {
    const levels = floorFocus('morning', night, night.paths[ZHOU].left)
    expect([levels[4], levels[5], levels[1]]).toEqual([0, 0, 0])
    for (const { floor } of doors) {
      const mask = floorFocus('rooms', night, 330, floor)
      expect(mask[floor]).toBe(0)
      expect(mask.filter(x => x === 0)).toHaveLength(1)
    }
  })
  it('derives the light from the link and the simulated decision without adding another share key', () => {
    for (const [change, main] of [['bay', 1], ['bed', 4], ['early', 2]] as const) {
      const state = restoreNight('change', decodeShareState('step:change,change:' + change + ',t:268,play:0'))
      const replay = restoreNight('change', decodeShareState(encodeShareState(publishNight(state))))
      expect(replay).toEqual(state)
      expect(floorFocus(replay.stop, runNight(replay.change), replay.minute)[main]).toBe(0)
    }
  })
  it('fades smoothly, independently of frame rate, and snaps for reduced motion', () => {
    for (const change of changes) for (const stop of nightStops) {
      const goal = floorFocus(stop, runNight(change), 188)
      expect(goal).toHaveLength(FLOORS.length + 1)
      expect(Math.min(...goal)).toBe(0)
      expect(Math.max(...goal)).toBeLessThanOrEqual(1)
    }
    const goal = floorFocus('triage', night, 100)
    const slow = new Float32Array(goal.length), fast = slow.slice()
    for (let n = 0; n < 30; n++) fadeFloors(slow, goal, 1 / 30, false)
    for (let n = 0; n < 90; n++) fadeFloors(fast, goal, 1 / 90, false)
    expect(slow[0]).toBeCloseTo(fast[0], 5)
    expect(slow[0]).toBeCloseTo(.5, 1)
    fadeFloors(slow, goal, 0, true)
    expect([...slow]).toEqual(goal)
  })
})
