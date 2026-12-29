import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { CUTS, GOAL, TRAVEL, profile, supported } from './model'
import { KEYS, MANAGER } from './mechanisms'
import { CHAPTERS, crossing, poseFrom, publish, resolveStudy } from './pose'

function restored(fields: Record<string, string>) {
  const p = poseFrom(fields)
  resolveStudy(p)
  return p
}

describe('lock links', () => {
  it('preserves all nine stops of the seven chapters including in-between positions', () => {
    const states: Record<string, string>[] = [
      { step: 'turn', in: String(TRAVEL), angle: '1.2' },
      { step: 'inside', in: '6.781' },
      { step: 'line', angle: '.7', ...Object.fromEntries(GOAL.map((y, i) => ['h' + i, String(y)])) },
      { step: 'cut', teeth: '07137', touched: '10' },
      { step: 'gap', sample: '.371', changed: '1', load: '.627' },
      { step: 'spool', spool: '.84' },
      { step: 'master', key: '1', door: '2', visited: '3', opened: '7', wrong: '1' },
      { step: 'wafer', door: '1', swap: '.39' },
      { step: 'wood', time: '.55' },
    ]
    expect(states.map(s => s.step)).toEqual(CHAPTERS)
    for (const fields of states) {
      const p = restored({ ...fields, zoom: '1.25' })
      const link = encodeShareState(publish(p))
      const q = restored(decodeShareState(link))
      expect(encodeShareState(publish(q))).toBe(link)
      expect(q.zoom).toEqual(1.25)
      expect(q.pressure).toBeCloseTo(p.pressure, 5)
      expect(q.step).toBe(p.step)
      expect(q.heights.length).toBe(5)
      q.heights.forEach((y, i) => expect(y).toBeCloseTo(p.heights[i], 5))
    }
  })
  it('keeps the plug locked for a lifted but misaligned pin and rejects bogus inputs', () => {
    expect(restored({ step: 'turn', in: '13', angle: '1' }).angle).toBe(0)
    expect(restored({ step: 'line', h0: '1', angle: '.7' }).angle).toBe(0)
    expect(restored({ step: 'turn', in: 'NaN', angle: 'Infinity' }).angle).toBe(0)
    const p = restored({ step: 'cut', teeth: '-1987', touched: '92' })
    expect(p.cuts).toEqual(CUTS)
    expect(p.touched).toBe(31)
    expect(restored({ step: 'bad' }).step).toBe('turn')
  })
})

describe('the cylinder between views', () => {
  it('lets the old key leave before changing to a different pin stack', () => {
    for (const swap of ['0', '1']) {
      const old = restored({ step: 'wafer', door: '2', swap })
      const next = restored({ step: 'wood' })
      const key = profile(KEYS[swap === '0' ? 2 : MANAGER])
      for (let j = 0; j <= 200; j++) {
        const q = crossing(old, { ...next, enter: j / 200 })
        if (j >= 94 && j <= 106) expect(q.travel).toBeCloseTo(0, 6)
        expect(q.heights).toEqual(supported(q.travel, q.step === 'wafer' ? key : undefined))
      }
    }
  })
  it('returns an open plug to zero before withdrawing the key', () => {
    const old = restored({ step: 'wood', time: '1' })
    const next = restored({ step: 'turn' })
    expect(old.angle).toBeGreaterThan(0)
    for (let j = 0; j <= 200; j++) {
      const q = crossing(old, { ...next, enter: j / 200 })
      if (q.angle > 0) expect(q.travel).toBe(TRAVEL)
      expect(q.heights).toEqual(supported(q.travel))
    }
  })
})
