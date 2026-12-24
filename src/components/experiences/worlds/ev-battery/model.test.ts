import { expect, it } from 'vitest'
import { shells } from './model'

it('closes at zero and opens in order', () => {
  expect(shells(0).every(({ offset }) => Math.abs(offset) === 0)).toBe(true)
  const offsets = shells(1).map(({ offset }) => offset)
  expect(offsets).toEqual([...offsets].sort((a, b) => b - a))
})
