import { afterEach, expect, it, vi } from 'vitest'

import { APP_BRIDGE_VERSION, haptic, inApp, tellApp, TimedHaptics, touchWords } from './app-bridge'

afterEach(() => {
  delete window.ShapeOfWorldApp
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('does nothing on the website', () => {
  expect(inApp()).toBe(false)
  expect(tellApp('ready')).toBe(false)
  expect(() => haptic('thud')).not.toThrow()
})

it('sends a versioned message to the app', () => {
  const postMessage = vi.fn()
  window.ShapeOfWorldApp = { postMessage }
  expect(tellApp('ready', { worldId: 'lock' })).toBe(true)
  expect(JSON.parse(postMessage.mock.calls[0][0])).toEqual({
    version: APP_BRIDGE_VERSION, type: 'ready', payload: { worldId: 'lock' },
  })
})

it('keeps contacts apart, and strength between nothing and everything', () => {
  const postMessage = vi.fn()
  window.ShapeOfWorldApp = { postMessage }
  const clock = vi.spyOn(performance, 'now')
  const at = (ms: number, strength?: number) => { clock.mockReturnValue(ms); haptic('tick', strength) }
  at(100_000); at(100_010); at(100_040, 7); at(100_090, -1)
  const sent = postMessage.mock.calls.map(([message]) => JSON.parse(message).payload)
  expect(sent).toEqual([{ kind: 'tick', strength: 1 }, { kind: 'tick', strength: 1 }])
})

it('speaks of fingers only where there is no mouse', () => {
  const hints = ['拖动旋转 · 滚轮或双指缩放', '拖动旋转 · 滚轮放大', 'Drag to orbit  ·  Scroll or pinch to zoom']
  expect(hints.map(touchWords)).toEqual(hints)
  window.ShapeOfWorldApp = { postMessage: vi.fn() }
  expect(hints.map(touchWords)).toEqual(['拖动旋转 · 双指缩放', '拖动旋转 · 双指放大', 'Drag to orbit  ·  Pinch to zoom'])
})

it('schedules a single physical contact and drops pending ones on pause, hide, or exit', () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.spyOn(performance, 'now').mockReturnValue(500_000)
  const postMessage = vi.fn()
  window.ShapeOfWorldApp = { postMessage }
  const pulses = new TimedHaptics()
  pulses.after(340, 'tap', .76)
  vi.advanceTimersByTime(339)
  expect(postMessage).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(postMessage).toHaveBeenCalledOnce()
  expect(JSON.parse(postMessage.mock.calls[0][0]).payload).toEqual({ kind: 'tap', strength: .76 })
  for (const cancel of [
    () => window.dispatchEvent(new Event('shapeofworld:pause')),
    () => document.dispatchEvent(new Event('visibilitychange')),
    () => window.dispatchEvent(new Event('pagehide')),
    pulses.clear,
  ]) {
    pulses.after(720, 'thud')
    pulses.after(1200, 'rumble')
    cancel()
    expect(vi.getTimerCount()).toBe(0)
  }
  expect(postMessage).toHaveBeenCalledOnce()
})
