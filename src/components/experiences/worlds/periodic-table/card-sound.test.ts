import { afterEach, expect, it, vi } from 'vitest'
import { setWorldAudioMuted } from '~/lib/world-playback'
import { CardSound } from './card-sound'

afterEach(() => {
  setWorldAudioMuted(false)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('never queues clicks while unlocking, cuts an old relay and stays quiet on mute or disposal', async () => {
  const click = vi.fn(), stop = vi.fn(), close = vi.fn(async () => {})
  const node = () => ({ connect: (other: unknown) => other, disconnect() {} })
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })))
  vi.stubGlobal('AudioContext', class {
    currentTime = 0
    state = 'running'
    close = close
    decodeAudioData = async () => ({ duration: 2 })
    createBufferSource = () => ({ ...node(), playbackRate: {}, start: click, stop })
    createGain = () => ({ ...node(), gain: {} })
  })
  const events = vi.spyOn(window as Window, 'addEventListener')
  const sound = new CardSound(), release = sound.listen()
  const unlock = events.mock.calls.find(([name]) => name === 'pointerdown')![1] as EventListener
  expect(fetch).not.toHaveBeenCalled()
  unlock({ isTrusted: true } as Event)
  sound.switchPower(true)
  sound.switchPower(false)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(click).not.toHaveBeenCalled()
  sound.switchPower(true)
  sound.switchPower(false)
  expect(stop).toHaveBeenCalledOnce()
  setWorldAudioMuted(true)
  expect(stop).toHaveBeenCalledTimes(2)
  sound.switchPower(true)
  release()
  setWorldAudioMuted(false)
  sound.switchPower(true)
  expect(close).toHaveBeenCalledOnce()
  expect(click).toHaveBeenCalledTimes(2)
})
