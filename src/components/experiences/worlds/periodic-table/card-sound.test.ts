import {afterEach, expect, it, vi} from 'vitest'
import {setWorldAudioMuted} from '~/lib/world-playback'
import {CardSound} from './card-sound'

afterEach(() => {
  setWorldAudioMuted(false)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('discards older switch clicks while audio is unlocking and stays silent after disposal or mute', async () => {
  const click = vi.fn(), close = vi.fn(async () => {})
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.stubGlobal('AudioContext', class {
    currentTime = 0
    resume() { return Promise.resolve() }
    close = close
    createOscillator() {
      return {frequency: {setValueAtTime: click}, connect() {}, start() {}, stop() {}}
    }
    createGain() {
      return {connect() {}, gain: {setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}}}
    }
  })
  const sound = new CardSound()
  sound.switchPower(true)
  sound.switchPower(false)
  await Promise.resolve()
  expect(click).toHaveBeenCalledExactlyOnceWith(575, 0)

  sound.switchPower(true)
  sound.dispose()
  await Promise.resolve()
  expect(close).toHaveBeenCalledTimes(1)
  expect(click).toHaveBeenCalledTimes(1)

  setWorldAudioMuted(true)
  sound.switchPower(true)
  await Promise.resolve()
  expect(click).toHaveBeenCalledTimes(1)
})
