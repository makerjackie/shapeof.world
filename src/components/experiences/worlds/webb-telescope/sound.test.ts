import { afterEach, expect, it, vi } from 'vitest'
import { getSiteBgmController, resetSiteBgmControllerForTests } from '~/lib/site-bgm'
import { isWorldAudioMuted, setWorldAudioMuted } from '~/lib/world-playback'
import { ratchet } from './sound'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  resetSiteBgmControllerForTests()
})

it('honours the toolbar mute before and after an audio gesture, independent of the playback guard', () => {
  const site = getSiteBgmController()
  const prior = site.isMuted(),
    guarded = isWorldAudioMuted()
  const sounds: Float32Array[] = []
  const start = vi.fn(),
    stop = vi.fn(),
    close = vi.fn(async () => {})
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  class Context {
    state = 'running'
    sampleRate = 16000
    currentTime = 1
    close = close
    createBuffer(_: number, n: number) {
      const data = new Float32Array(n)
      sounds.push(data)
      return { getChannelData: () => data }
    }
    createBufferSource() {
      return { connect() {}, disconnect() {}, start, stop }
    }
  }
  vi.stubGlobal('AudioContext', Context)
  const ring = ratchet()
  try {
    setWorldAudioMuted(false)
    site.setMuted(true)
    ring.arm()
    ring.click(true)
    site.setMuted(false)
    ring.click(true)
    ring.lock()
    expect(start).not.toHaveBeenCalled()
    ring.arm()
    ring.click()
    expect(start).toHaveBeenCalledTimes(1)
    site.toggleMuted()
    expect(stop).toHaveBeenCalledTimes(1)
    ring.click(true)
    ring.lock()
    expect(start).toHaveBeenCalledTimes(1)
    site.toggleMuted()
    setWorldAudioMuted(true)
    ring.click(true)
    ring.lock()
    expect(start).toHaveBeenCalledTimes(1)
    setWorldAudioMuted(false)
    ring.click(true)
    expect(start).toHaveBeenCalledTimes(2)
    ring.lock()
    expect(start).toHaveBeenCalledTimes(3)
    const [tick, first, last] = sounds
    expect(tick.length).toBeLessThan(first.length)
    expect(last.length).toBeGreaterThan(first.length * 3)
    const peak = (s: Float32Array) => Math.max(...s.map(Math.abs))
    expect(peak(last.subarray(400, 900))).toBeGreaterThan(0.19)
    expect(peak(last.subarray(-500))).toBeLessThan(0.003)
  } finally {
    ring.dispose()
    setWorldAudioMuted(guarded)
    site.setMuted(prior)
  }
  expect(close).toHaveBeenCalledTimes(1)
  expect(stop).toHaveBeenCalledTimes(3)
})
