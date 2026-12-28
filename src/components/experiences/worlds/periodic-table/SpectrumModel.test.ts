import { expect, test } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { another, compare, connect, gases, inspect, lines, nearest, orders, restore, share, start, xPercent } from './SpectrumModel'

test('NIST air wavelengths in nm, linear 400–700 scale and snapping', () => {
  expect(lines.Ne).toEqual([540.06, 585.25, 640.22, 692.95])
  expect(lines.He).toEqual([447.15, 501.57, 587.56, 667.82])
  expect(lines.H).toEqual([410.17, 434.05, 486.14, 656.29])
  expect([400, 550, 700].map(xPercent)).toEqual([0, 50, 100])
  expect(nearest(lines.Ne, 586)).toBe(1)
  expect(compare(lines.Ne, lines.He).pairs[1].delta).toBe(2.31)
  expect(compare(lines.Ne, lines.He).pairs[2].delta).toBe(27.6)
})

test('all targets and permutations work without hue, order or name as an input to matching', () => {
  for (const [target, t] of gases.entries()) for (const [order, rack] of orders.entries()) {
    const initial = start(target, order)
    expect(inspect(initial).lit).toBe(false)
    expect(connect(initial)).toBe(initial)
    expect(new Set(rack).size).toBe(gases.length)
    for (const [slot, gas] of rack.entries()) {
      const result = connect({ ...initial, slot })
      const info = inspect(result)
      expect(info.lit).toBe(gas === t)
      expect(info.comparison!.pairs[result.line].delta === 0).toBe(info.lit)
      expect(restore(decodeShareState(encodeShareState(share(result))))).toEqual(result)
    }
    for (const n of [0, .5, .9999]) {
      const next = another(initial, () => n)
      expect(next.target).not.toBe(target)
      expect(next.order).not.toBe(order)
    }
  }
})

test('ambiguous and missing candidates are not forced into one result', () => {
  const matches = (rack: number[][]) => rack.filter(v => compare(lines.Ne, v).match)
  expect(matches([lines.H, lines.He, lines.Ne.slice(1)])).toHaveLength(0)
  expect(matches([lines.Ne, [...lines.Ne]])).toHaveLength(2)
  expect(matches([[540.06, 585.25, 640.22, 692.94]])).toHaveLength(0)
})

test('malformed links degrade to bounded states, never a false match', () => {
  const r = restore({ target: 'NaN', order: '99', tube: '-5', step: 'invent', line: '1.75', try: '1' })
  expect(r).toEqual(start(0, 5))
  expect(inspect(restore({ step: 'scan', target: '0', tube: '2', try: '1' })).lit).toBe(false)
})
