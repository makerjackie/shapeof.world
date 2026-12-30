import { beforeEach, expect, it } from 'vitest'

import { CEILING, installSharpness, tooSlow } from './sharpness'

beforeEach(() => localStorage.clear())

it('puts a ceiling on how sharp a weak phone draws, and leaves the rest alone', () => {
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 2.6 })
  installSharpness('high')
  expect(window.devicePixelRatio).toBe(2.6)
  installSharpness('low')
  expect(window.devicePixelRatio).toBe(CEILING.low)
  localStorage.setItem('sow.app.sharpness.lock', '1.1')
  installSharpness('mid', 'lock')
  expect(window.devicePixelRatio).toBe(1.1)
  installSharpness('mid', 'dougong')
  expect(window.devicePixelRatio).toBe(CEILING.mid)
})

it('judges by the middle frame, not by one long one', () => {
  expect(tooSlow([16, 17, 16, 240, 16])).toBe(false)
  expect(tooSlow([40, 38, 16, 41, 44])).toBe(true)
})
