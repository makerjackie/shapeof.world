import { afterEach, expect, it, vi } from 'vitest'
import { getSiteBgmController, resetSiteBgmControllerForTests } from '~/lib/site-bgm'
import { isWorldAudioMuted, setWorldAudioMuted } from '~/lib/world-playback'
import { ratchet } from './sound'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  resetSiteBgmControllerForTests()
})

it('honours the toolbar mute before and after an audio gesture, independent of the playback guard', async () => {
  const site = getSiteBgmController()
  const prior = site.isMuted(),
    guarded = isWorldAudioMuted()
  const request = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }))
  vi.stubGlobal('fetch', request)
  const start = vi.fn(),
    stop = vi.fn(),
    close = vi.fn(async () => {})
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  class Context {
    state = 'running'
    sampleRate = 16000
    currentTime = 1
    close = close
    async decodeAudioData() { return { duration: 1 } }
    createGain() { return { gain: { value: 0 }, connect() {}, disconnect() {} } }
    createBufferSource() {
      return { connect() {}, disconnect() {}, start, stop, playbackRate: { value: 0 } }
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
    expect(request).not.toHaveBeenCalled()
    ring.arm()
    await new Promise(done => setTimeout(done, 0))
    expect(request).toHaveBeenCalledTimes(2)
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
    for (const [, offset, length] of start.mock.calls) {
      expect(offset).toBeGreaterThan(.07)
      expect(length).toBeGreaterThan(0)
      expect(length).toBeLessThan(.25)
    }
  } finally {
    ring.dispose()
    setWorldAudioMuted(guarded)
    site.setMuted(prior)
  }
  expect(close).toHaveBeenCalledTimes(1)
  expect(stop).toHaveBeenCalledTimes(3)
})
