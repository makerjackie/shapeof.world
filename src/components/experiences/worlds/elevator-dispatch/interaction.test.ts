import { afterEach, describe, expect, it, vi } from 'vitest'
import { DECISION, dispatch, frameAt, MARKED, simulate } from '~/lib/elevator-dispatch'
import { getSiteBgmController, resetSiteBgmControllerForTests } from '~/lib/site-bgm'
import { setWorldAudioMuted } from '~/lib/world-playback'
import { LiftSounds } from './sound'
import { carStory, riderStory } from './story'

describe('Dispatch cards', () => {
  it('explains the full car even while its doors close, then allows the empty one', () => {
    const run = simulate(10)
    expect(carStory('zh', frameAt(run, .5).cars[0], false).body).toContain('满载')
    expect(carStory('en', frameAt(run, 2).cars[0], false).body).toContain('Full')
    const waiting = frameAt(run, DECISION).cars[1]
    expect(carStory('en', waiting, true).body).toContain('drag B')
    expect(carStory('en', waiting, false).body).not.toContain('drag')
  })

  it('reveals the full wait on boarding and separates it from the ride', () => {
    const person = simulate(27, 'nearest', 1).people[MARKED]
    expect(riderStory('zh', person, 1.8)).toContain('已等 1 秒')
    expect(riderStory('en', person, person.board)).toContain(`waited ${person.wait} s`)
    expect(riderStory('zh', person, person.exit)).toContain(`乘梯 ${person.exit - person.board} 秒`)
    expect(riderStory('en', person, person.exit)).not.toMatch(/\p{Script=Han}/u)
  })
})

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

  it('keeps the marked boarding cue when a reduced-motion frame spans two events', () => {
    const { engine, start, samples } = output()
    const run = dispatch([{ floor: 1 }], [{ at: 1, from: 1, to: 3 }])
    engine.unlock()
    engine.update(run, 0, true)
    engine.update(run, 2.68, true)
    expect(start).toHaveBeenCalledTimes(1)
    expect(samples[0].length / 44100).toBeCloseTo(.235)
    engine.update(run, 4, false)
    expect(start).toHaveBeenCalledTimes(1)
    engine.close()
  })

  it('plays once on actual crossings and synthesizes bounded dispatch, door and footstep samples', () => {
    const { engine, start, samples, pans } = output()
    const run = dispatch([{ floor: 1 }], [{ at: 1, from: 1, to: 3 }])
    engine.unlock()
    engine.call()
    engine.update(run, 0, true)
    for (let t = 1; t <= 4; t++) {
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
    engine.update(run, run.duration, true)
    engine.update(run, 1, true)
    engine.update(run, 2, false)
    engine.update(simulate(10), DECISION, false)
    expect(start).toHaveBeenCalledTimes(4)
    engine.close()
  })
})
