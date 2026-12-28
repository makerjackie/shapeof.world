import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState, readNumber, readOption } from '~/lib/share-state'
import { crossed, ecgAt, FASTEST, FULL, leftHeartAt, poseAt, SLOWEST, STROKE, timesAt } from './model'
import { limitedHeart, lowerHeartDensity } from './quality'
import { addMark, closureAt, CYCLE, INTERVAL, LAST_MS, onsetAt, onTick, SOUND, SOUNDMARKS, SOUNDS, soundWindow, valveSound } from './sounds'

describe('two closures on the same left ventricle', () => {
  it('keeps the small textures under resource or data constraints, without treating absent hints as zero', () => {
    expect(limitedHeart({})).toBe(false)
    expect(limitedHeart({ hardwareConcurrency: 0, deviceMemory: 0 })).toBe(false)
    expect(limitedHeart({ hardwareConcurrency: 8, deviceMemory: 8 })).toBe(false)
    expect(limitedHeart({ hardwareConcurrency: 4 })).toBe(true)
    expect(limitedHeart({ deviceMemory: 2 })).toBe(true)
    expect(limitedHeart({ connection: { saveData: true } })).toBe(true)
    expect(limitedHeart({ connection: { effectiveType: 'slow-2g' } })).toBe(true)
  })
  it('keeps native detail through isolated stalls but reduces the buffer when most samples stay slow', () => {
    const slow = Array(8).fill(14)
    expect(lowerHeartDensity(2, 3, slow)).toBeCloseTo(1.35)
    expect(lowerHeartDensity(1.35, 3, slow)).toBe(1)
    expect(lowerHeartDensity(1, 3, slow)).toBe(.85)
    expect(lowerHeartDensity(.85, 1, slow)).toBe(.85)
    expect(lowerHeartDensity(2, 1, slow)).toBe(.85)
    expect(lowerHeartDensity(2, 1, [0, 5])).toBe(2)
    expect(lowerHeartDensity(1, 2, [4, 19, 24, 15, 10, 23, 39, 33])).toBe(1)
    expect(lowerHeartDensity(1, 2, [4, 19, 24, 15, 10, 23, 24, 33])).toBe(.85)
    expect(lowerHeartDensity(2, 2, [6, 29, 28, 30, 36, 35, 42, 32])).toBeCloseTo(1.65)
  })
  it('lets the same two decisions be checked in either order, only once per sound', () => {
    for (const id of SOUNDS) {
      const other = id === 's1' ? 's2' : 's1'
      expect(addMark('none', id)).toBe(id)
      expect(addMark('demo', id)).toBe(id)
      expect(addMark(id, id)).toBe(id)
      expect(addMark(id, other)).toBe('both')
      expect(addMark('both', id)).toBe('both')
      expect(valveSound(SOUND[id].pin)).toBe(id)
    }
    expect(valveSound('lv')).toBeNull()
  })

  it('stops on the real boundary, not the rounded tick immediately before S1', () => {
    expect(CYCLE.shut).toBeCloseTo(209.44, 6)
    expect(CYCLE.stop).toBe(557)
    expect(INTERVAL).toBe(348)
    for (const id of SOUNDS) {
      const { at, pin } = SOUND[id], [before, end] = soundWindow(id)
      const gate = id === 's1' ? 'inlet' : 'outlet'
      expect(onTick(Math.round(at))).toBe(end)
      expect(onTick(at - .00001)).toBe(end)
      expect(onTick(at - .01)).toBe(at - .01)
      expect(poseAt(before, CYCLE)[gate]).toBeGreaterThan(.2)
      expect(poseAt(end, CYCLE)[gate]).toBe(0)
      expect(crossed(before, end, at, CYCLE.beat)).toBe(true)
      expect(crossed(end, end + 1, at, CYCLE.beat)).toBe(false)
      const state = decodeShareState(encodeShareState({ mode: 'open', step: 'sounds', still: 1, ms: at, pin, marks: 'both' }))
      const restored = readNumber(state, 'ms', 0, { min: 0, max: LAST_MS })
      expect(closureAt(restored)).toBe(id)
      expect(poseAt(restored, CYCLE)[gate]).toBe(0)
      expect(readOption(state, 'marks', SOUNDMARKS, 'none')).toBe('both')
      expect(closureAt(restored + 4)).toBeNull()
    }
    expect(readOption({ marks: 'other' }, 'marks', SOUNDMARKS, 'none')).toBe('none')
  })

  it('shows one onset per sound across a full replay even with one valve selected', () => {
    const seen = new Set<string>()
    for (let ms = 0; ms <= LAST_MS; ms++) {
      const cue = onsetAt(ms)
      if (cue) {
        expect(ms).toBeGreaterThanOrEqual(SOUND[cue].at)
        seen.add(cue)
      }
    }
    expect([...seen]).toEqual(['s1', 's2'])
    for (const id of SOUNDS) {
      expect(onsetAt(SOUND[id].at - .001)).toBeNull()
      expect(onsetAt(SOUND[id].at)).toBe(id)
      expect(onsetAt(SOUND[id].at + 55)).toBeNull()
    }
  })

  it('locates the electrical peaks before the associated valve markers', () => {
    function peak(from: number, to: number) {
      let best = from
      for (let ms = from; ms <= to; ms++) if (ecgAt(ms, CYCLE) > ecgAt(best, CYCLE)) best = ms
      return best
    }
    expect(peak(150, 240)).toBe(193)
    expect(peak(340, 600)).toBe(469)
    expect(193).toBeLessThan(SOUND.s1.at)
    expect(469).toBeLessThan(SOUND.s2.at)
  })

  it('matches the pressure phase, open gate and actual flow rather than assuming an open valve means flow', () => {
    const t = CYCLE
    expect(leftHeartAt(t.shut, t)).toMatchObject({ stage: 'compress', volume: FULL, flow: 'still' })
    expect(leftHeartAt(t.eject + 30, t)).toMatchObject({ stage: 'eject', flow: 'out' })
    expect(leftHeartAt(t.stop, t)).toMatchObject({ stage: 'relax', volume: FULL - STROKE, flow: 'still' })
    expect(leftHeartAt(t.fill + 60, t)).toMatchObject({ stage: 'fill', flow: 'in' })
    expect(leftHeartAt(25, t)).toMatchObject({ stage: 'fill', flow: 'still' })
    for (const rate of [SLOWEST, 70, 110, FASTEST]) {
      const time = timesAt(rate)
      for (let ms = 0; ms < time.beat * 2; ms += 5) {
        const frame = leftHeartAt(ms, time)
        if (frame.flow === 'out') expect(frame.stage === 'eject' && frame.outlet > 0).toBe(true)
        if (frame.flow === 'in') expect(frame.stage === 'fill' && frame.inlet > 0).toBe(true)
        if (frame.stage === 'compress' || frame.stage === 'relax') expect(frame.flow).toBe('still')
      }
    }
  })
})
