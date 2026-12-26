import { describe, expect, it } from 'vitest'
import { BEAT, STEPS, WAVE, WAVES } from './content'
import { crossed, FASTEST, poseAt, REST, retime, SLOWEST, timesAt, volumeAt } from './model'

describe('motion, sound and readout use one clock', () => {
  it('crosses each sound once, even if the second sound is in the next electrical beat', () => {
    for (const rate of [SLOWEST, REST, 110, 157, FASTEST]) {
      const t = timesAt(rate)
      const sounds: string[] = []
      const until = t.shut - 1 + 5 * t.beat
      for (let from = t.shut - 1; from < until; from += 63) {
        const to = Math.min(from + 63, until)
        if (crossed(from, to, t.shut, t.beat)) sounds.push('S1')
        if (crossed(from, to, t.stop, t.beat)) sounds.push('S2')
      }
      expect(sounds.join(' ')).toBe('S1 S2 S1 S2 S1 S2 S1 S2 S1 S2')
      expect(crossed(t.shut, t.shut + 10, t.shut, t.beat)).toBe(false)
      expect(crossed(t.shut - 10, t.shut, t.shut, t.beat)).toBe(true)
    }
  })

  it('keeps every valve event at its boundary when changing rate', () => {
    const from = timesAt(REST)
    for (let rate = SLOWEST; rate <= FASTEST; rate++) {
      const to = timesAt(rate)
      for (const key of ['shut', 'eject', 'stop', 'fill'] as const) {
        expect(retime(from[key], from, to)).toBeCloseTo(to[key], 7)
      }
      // The electrical clock can wrap while the ventricles are still contracting.
      expect(Math.abs(volumeAt(to.beat - .01, to) - volumeAt(.01, to))).toBeLessThan(.05)
      expect(Math.abs(poseAt(to.beat - .01, to).kick - poseAt(.01, to).kick)).toBeLessThan(.001)
    }
  })

  it('keeps S1 and S2 alternating when dragging the slider in both directions', () => {
    let ms = 0, t = timesAt(SLOWEST)
    const sounds: number[] = []
    for (let i = 0; i < 420; i++) {
      const rate = Math.round(110 - 70 * Math.cos(i / 32)), next = timesAt(rate)
      const before = retime(ms, t, next)
      ms = before + 25
      if (crossed(before, ms, next.shut, next.beat)) sounds.push(1)
      if (crossed(before, ms, next.stop, next.beat)) sounds.push(2)
      t = next
    }
    expect(sounds.length).toBeGreaterThan(20)
    expect(sounds.slice(1).every((s, i) => s !== sounds[i])).toBe(true)
  })

  it('shows each closure during the matching narrated step', () => {
    const t = timesAt(REST)
    for (const step of [...STEPS.map(id => BEAT[id]), ...WAVES.map(id => WAVE[id])]) {
      if (!step.span) continue
      const [a, b] = step.span(t)
      expect(a).toBeLessThan(b)
      expect((b - a) * step.slow).toBeGreaterThan(1500)
    }
    const push = BEAT.push.span!(t), rest = BEAT.rest.span!(t)
    expect(crossed(...push, t.shut, t.beat)).toBe(true)
    expect(crossed(...push, t.stop, t.beat)).toBe(false)
    expect(crossed(...rest, t.shut, t.beat)).toBe(false)
    expect(crossed(...rest, t.stop, t.beat)).toBe(true)
    expect(poseAt(t.shut, t).inlet).toBe(0)
    expect(poseAt(t.stop, t).outlet).toBe(0)
  })
})
