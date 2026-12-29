import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { celsiusAt, factsOf, heatReading, heatSamples, heatingAt, phase, placeOf, ROOM } from './looks'
import { sharedHeat } from './museum-entry'

const specimens = [
  ['Ga', 29.7646, 2229], ['Pb', 327.462, 1749], ['Au', 1064.18, 2836], ['W', 3414, 5555],
] as const
const states = (t: number) => heatSamples.map(({ symbol }) => phase(symbol, t))

describe('the four enlarged specimens', () => {
  it('reads the atlas in the same order as the melting points', () => {
    expect(heatSamples.map(m => [m.symbol, m.melt, m.boil])).toEqual(specimens)
    expect(states(ROOM)).toEqual(['solid', 'solid', 'solid', 'solid'])
  })
  it.each(specimens)('starts melting %s at its RSC fixed point and shows vapour only at boiling', (symbol, melt, boil) => {
    expect(factsOf(symbol)).toMatchObject({ melt, boil })
    expect(phase(symbol, melt - .00001)).toBe('solid')
    expect(phase(symbol, melt)).toBe('liquid')
    expect(phase(symbol, boil - .00001)).toBe('liquid')
    expect(phase(symbol, boil)).toBe('gas')
    expect(heatReading(melt)).toBe(melt)
    for (const t of [melt - .00001, melt, melt + .1, boil - .00001, boil, boil + .1]) {
      expect(phase(symbol, heatReading(t))).toBe(phase(symbol, t))
      const copy = encodeShareState({ step: 'table', look: 'heat', t })
      expect(sharedHeat(decodeShareState(copy))).toEqual(Number(t.toFixed(5)))
    }
  })
  it('holds three puddles in view, finishes short of tungsten and lets the slider go further', () => {
    const curve = Array.from({ length: 101 }, (_, i) => heatingAt(ROOM, i / 100))
    expect(curve.every((n, i) => i === 0 || n > curve[i - 1])).toBe(true)
    for (const t of curve.slice(55, 77)) expect(states(t)).toEqual(['liquid', 'liquid', 'liquid', 'solid'])
    expect(curve[100]).toBe(3300)
    expect(states(curve[100])).toEqual(['gas', 'gas', 'gas', 'solid'])
    expect(states(celsiusAt(1))).toEqual(['gas', 'gas', 'gas', 'gas'])
    expect(heatingAt(4500, 1)).toBe(3300)
  })
  it('keeps the dial and the reading on the same side of every sample threshold', () => {
    for (let n = 0; n <= 500; n++) {
      const t = celsiusAt(n / 500)
      expect(states(heatReading(t))).toEqual(states(t))
      expect(placeOf(t)).toBeCloseTo(n / 500, 7)
    }
  })
  it('reads legacy heat links, including the rounded end stops', () => {
    for (const t of [20, 447, 3300, 5700]) expect(sharedHeat(decodeShareState('step:table,look:heat,t:' + t))).toBe(t)
    expect(sharedHeat({ t: '5730' })).toBe(celsiusAt(1))
    expect(sharedHeat({ t: '-270' })).toBe(celsiusAt(0))
    for (const t of ['NaN', 'Infinity', '35oops', '']) expect(sharedHeat({ t })).toBe(ROOM)
  })
})
