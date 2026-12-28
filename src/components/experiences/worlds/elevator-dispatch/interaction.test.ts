import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSiteBgmController, resetSiteBgmControllerForTests } from '~/lib/site-bgm'
import { setWorldAudioMuted } from '~/lib/world-playback'
import { simulate } from './model'
import { LiftSounds, moments } from './sound'

function output() {
  const document = { hidden: false }
  const close = vi.fn(async () => {}), suspend = vi.fn(async () => {}), resume = vi.fn(async () => {})
  const start = vi.fn(), stop = vi.fn()
  const samples: Float32Array[] = []
  const pans: { value: number }[] = []
  const node = () => ({ connect: (other: unknown) => other, disconnect: vi.fn() })
  class Context {
    state = 'running'
    sampleRate = 44100
    close = close
    suspend = suspend
    resume = resume
    createBufferSource = () => ({ ...node(), start, stop })
    createStereoPanner() {
      const pan = { value: 0 }
      pans.push(pan)
      return { ...node(), pan }
    }
    createBuffer(_: number, length: number) {
      const data = new Float32Array(length)
      samples.push(data)
      return { getChannelData: () => data }
    }
  }
  vi.stubGlobal('AudioContext', Context)
  vi.stubGlobal('document', document)
  return { engine: new LiftSounds(), document, close, suspend, resume, start, stop, samples, pans }
}

afterEach(() => {
  resetSiteBgmControllerForTests()
  setWorldAudioMuted(false)
  vi.unstubAllGlobals()
})

/** One person, one lift: it opens at the lobby, she walks in, it closes, and opens again on three. */
const trip = () => simulate([{ at: 1, from: 1, to: 3 }], 'total', { starts: [{ floor: 1 }] })

describe('Lift effects', () => {
  it('requires activation, respects both mutes and stops on hiding or disposal', () => {
    const { engine, start, stop, close, resume, suspend, document } = output()
    engine.call()
    getSiteBgmController().setMuted(true)
    engine.unlock()
    engine.call()
    getSiteBgmController().setMuted(false)
    engine.unlock()
    setWorldAudioMuted(true)
    engine.call()
    expect(start).not.toHaveBeenCalled()
    setWorldAudioMuted(false)
    engine.call()
    document.hidden = true
    engine.visibility()
    engine.call()
    expect(start).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalledTimes(1)
    expect(suspend).toHaveBeenCalledTimes(1)
    document.hidden = false
    engine.visibility()
    expect(resume).toHaveBeenCalledTimes(1)
    engine.close()
    engine.close()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('hears the doors and the feet of the run in order', () => {
    const list = moments(trip())
    expect(list.map(m => m.cue)).toEqual(['open', 'steps', 'close', 'open', 'close'])
    expect(list.every((m, i) => !i || m.time >= list[i - 1].time)).toBe(true)
  })

  it('makes one sound per shaft when a coarse frame spans several events, and none for a seek', () => {
    const { engine, start } = output(), run = trip(), [open, , close] = moments(run)
    engine.unlock()
    engine.update(run, 0, true)
    engine.update(run, close.time + .1, true)
    expect(start).toHaveBeenCalledTimes(1)
    engine.update(run, open.time - .5, true)
    engine.update(run, run.end + 60, true)
    engine.update(run, run.end + 61, false)
    expect(start).toHaveBeenCalledTimes(1)
    engine.close()
  })

  it('plays once on actual crossings and synthesizes bounded dispatch, door and footstep samples', () => {
    const { engine, start, samples, pans } = output(), run = trip()
    engine.unlock()
    engine.call()
    engine.update(run, 0, true)
    for (let t = .2; t <= 9; t += .2) {
      engine.update(run, t, true)
      engine.update(run, t, true)
    }
    expect(start).toHaveBeenCalledTimes(4)
    expect(pans[0].value).toBe(0)
    expect(pans[1].value).toBeLessThan(0)
    expect(samples).toHaveLength(4)
    for (const data of samples) {
      const peak = data.reduce((largest, v) => Math.max(largest, Math.abs(v)), 0)
      expect(peak).toBeGreaterThan(.001)
      expect(peak).toBeLessThan(.2)
    }
    engine.close()
  })
})
