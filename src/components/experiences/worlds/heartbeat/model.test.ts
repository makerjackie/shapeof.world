import { describe, expect, it } from 'vitest'
import { ecgAt, FASTEST, FULL, poseAt, SLOWEST, speedAt, STROKE, timesAt, volumeAt, workAndRest } from './model'

const RATES = [SLOWEST, 52, 70, 110, 140, FASTEST]
describe('one heartbeat', () => {
  it('runs in the right order at every rate: signal, atria, inlet shut, outlet open, outlet shut, filling', () => {
    for (const rate of RATES) { const t = timesAt(rate); expect(t.kick).toBeLessThan(t.qrs); expect(t.qrs).toBeLessThan(t.shut); expect(t.shut).toBeLessThan(t.eject); expect(t.eject).toBeLessThan(t.stop); expect(t.stop).toBeLessThan(t.fill); expect(t.fill).toBeLessThan(t.beat + t.shut) }
  })
  it('agrees with the measured systolic intervals at rest', () => {
    const t = timesAt(70); expect(t.stop - t.eject).toBeCloseTo(413 - 1.7 * 70, 6); expect(t.eject - t.qrs).toBeCloseTo(131 - .4 * 70, 6)
  })
  it('sends out one stroke and fills again without a jump', () => {
    for (const rate of RATES) {
      const t = timesAt(rate); expect(volumeAt(t.shut, t)).toBeCloseTo(FULL, 1); expect(volumeAt(t.stop, t)).toBeCloseTo(FULL - STROKE, 1)
      for (let ms = 0; ms < t.beat * 2; ms++) expect(Math.abs(volumeAt(ms + 1, t) - volumeAt(ms, t))).toBeLessThan(3)
    }
  })
  it('is about four fifths full before the atria push', () => { const t = timesAt(70), share = (volumeAt(t.beat + t.kick - 1, t) - (FULL - STROKE)) / STROKE; expect(share).toBeGreaterThan(.7); expect(share).toBeLessThan(.81) })
  it('never has inlet and outlet open together, and moves no blood past a shut valve', () => {
    const route = { length: 300, inlet: 90, outlet: 200 }
    for (const rate of RATES) { const t = timesAt(rate); for (let ms = 0; ms < t.beat; ms += 2) { const p = poseAt(ms, t); expect(Math.min(p.inlet, p.outlet)).toBe(0); if (!p.inlet) expect(speedAt(90, route, p)).toBe(0); if (!p.outlet) expect(speedAt(200, route, p)).toBe(0) } }
  })
  it('gives up rest rather than work when it speeds up', () => { const a = workAndRest(70), b = workAndRest(170); expect((a.rest - b.rest) / a.rest).toBeGreaterThan(1.8 * (a.work - b.work) / a.work) })
  it('draws the tall spike when the ventricles are reached', () => { const t = timesAt(70); let at = 0; for (let ms = 0; ms < t.beat; ms++) if (ecgAt(ms, t) > ecgAt(at, t)) at = ms; expect(at).toBeGreaterThan(t.qrs); expect(at).toBeLessThan(t.eject) })
})
