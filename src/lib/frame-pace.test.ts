import { afterEach, expect, it } from 'vitest'

import { rhythm, rhythmOf, setRhythm, strain, unhurried } from './frame-pace'

afterEach(() => setRhythm(undefined))

it('tells a screen that shows 30 pictures a second from a page that is busy', () => {
  expect(rhythmOf([33.4, 33.3, 66.7, 33.3, 33.4])).toBeCloseTo(33.3, 1)
  expect(rhythmOf([33.4, 16.7, 50, 16.6, 33.3])).toBeCloseTo(16.7, 1)
  expect(rhythmOf([8.3, 8.4, 8.3])).toBeCloseTo(16.7, 1)
  expect(rhythmOf([])).toBeCloseTo(16.7, 1)
})

it('does not call a frame late that comes slowly on purpose', () => {
  expect(strain(0.0333)).toBeCloseTo(0.0333)
  expect(unhurried()).toBe(false)
  setRhythm(() => 1000 / 30)
  expect(strain(0.0333)).toBeCloseTo(0.0167, 3)
  expect(strain(33.3)).toBeCloseTo(16.7, 0)
  expect(strain(66)).toBeGreaterThan(30)
  expect(unhurried()).toBe(true)
  setRhythm(() => 1000 / 8)
  expect(strain(125)).toBeCloseTo(16.7, 1)
  setRhythm(() => 5)
  expect(rhythm()).toBeCloseTo(16.7, 1)
})
