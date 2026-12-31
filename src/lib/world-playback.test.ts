import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bindWorldAudio,
  bindWorldMuteGate,
  holdWorldAudio,
  cancelWorldFrame,
  installWorldPlaybackGuards,
  isWorldPaused,
  leaveWorldAudio,
  requestWorldFrame,
  resetWorldPlaybackForTests,
  setWorldAudioMuted,
  setWorldPaused,
  subscribeWorldPlayback,
  type WorldPlaybackHost,
} from './world-playback'

type QueuedFrame = { id: number; callback: FrameRequestCallback }

function createFrameHost() {
  let nextNativeId = 1
  const queue: QueuedFrame[] = []
  const host: WorldPlaybackHost & { flush: (time?: number) => void } = {
    requestAnimationFrame(callback) {
      const id = nextNativeId
      nextNativeId += 1
      queue.push({ id, callback })
      return id
    },
    cancelAnimationFrame(id) {
      const index = queue.findIndex((item) => item.id === id)
      if (index >= 0) queue.splice(index, 1)
    },
    flush(time = 16) {
      const batch = queue.splice(0)
      for (const item of batch) item.callback(time)
    },
  }
  return host
}

async function flushAudioOperations() {
  for (let index = 0; index < 8; index += 1) await Promise.resolve()
}

function createAudioContextHost(initialState: AudioContextState = 'running') {
  type Operation = 'suspend' | 'resume' | 'close'
  class FakeAudioContext {
    state: AudioContextState = initialState
    calls: Operation[] = []
    pending: Array<{ operation: Operation; resolve: () => void; reject: (error: Error) => void }> = []

    transition(operation: Operation) {
      this.calls.push(operation)
      return new Promise<void>((resolve, reject) => {
        this.pending.push({
          operation,
          resolve: () => {
            if (this.state !== 'closed') {
              this.state = operation === 'close' ? 'closed' : operation === 'resume' ? 'running' : 'suspended'
            }
            resolve()
          },
          reject,
        })
      })
    }

    suspend() { return this.transition('suspend') }
    resume() { return this.transition('resume') }
    close() { return this.transition('close') }

    async complete(operation: Operation, index = 0) {
      const [next] = this.pending.splice(index, 1)
      expect(next?.operation).toBe(operation)
      next?.resolve()
      await flushAudioOperations()
    }

    async fail(operation: Operation) {
      const next = this.pending.shift()
      expect(next?.operation).toBe(operation)
      next?.reject(new Error(`${operation} failed`))
      await flushAudioOperations()
    }
  }

  const host = { ...createFrameHost(), AudioContext: FakeAudioContext as unknown as typeof AudioContext }
  installWorldPlaybackGuards(host)
  return { create: () => new host.AudioContext() as unknown as FakeAudioContext }
}

function createMediaHost() {
  class FakeAudio {
    paused = true
    playCalls = 0
    pauseCalls = 0
    play() {
      this.playCalls += 1
      this.paused = false
      return Promise.resolve()
    }
    pause() {
      this.pauseCalls += 1
      this.paused = true
    }
  }
  const host = { ...createFrameHost(), Audio: FakeAudio as unknown as typeof Audio }
  installWorldPlaybackGuards(host)
  return { create: () => new host.Audio() as unknown as FakeAudio }
}

afterEach(() => {
  resetWorldPlaybackForTests()
})

describe('world playback lifecycle', () => {
  it('invokes pause and resume hooks without unmounting the loaded world identity', () => {
    const host = createFrameHost()
    installWorldPlaybackGuards(host)
    const world = { id: 'double-slit', mounted: true }
    const frames: number[] = []
    let pauseHooks = 0
    let resumeHooks = 0

    const unsubscribe = subscribeWorldPlayback({
      onPause: () => {
        pauseHooks += 1
        expect(world.mounted).toBe(true)
        expect(world.id).toBe('double-slit')
      },
      onResume: () => {
        resumeHooks += 1
        expect(world.mounted).toBe(true)
        expect(world.id).toBe('double-slit')
      },
    })

    const loop = (time: number) => {
      frames.push(time)
      requestWorldFrame(loop)
    }
    requestWorldFrame(loop)
    host.flush(16)
    expect(frames).toEqual([16])

    setWorldPaused(true)
    expect(isWorldPaused()).toBe(true)
    expect(pauseHooks).toBe(1)
    expect(world.mounted).toBe(true)
    host.flush(32)
    expect(frames).toEqual([16])

    setWorldPaused(false)
    expect(isWorldPaused()).toBe(false)
    expect(resumeHooks).toBe(1)
    expect(world.mounted).toBe(true)
    host.flush(48)
    expect(frames.length).toBeGreaterThan(1)
    expect(world.mounted).toBe(true)

    unsubscribe()
  })

  it('pauses AudioContext output while the world stays mounted', async () => {
    const host = createAudioContextHost()
    const world = { id: 'black-hole-flyby', mounted: true }
    const context = host.create()
    expect(context.state).toBe('running')

    setWorldPaused(true)
    expect(world.mounted).toBe(true)
    await context.complete('suspend')
    expect(context.state).toBe('suspended')
    await context.resume()
    expect(context.state).toBe('suspended')

    setWorldPaused(false)
    expect(world.mounted).toBe(true)
    await context.complete('resume')
    expect(context.state).toBe('running')
  })

  it('does not fire a cancelled frame after pause', () => {
    const host = createFrameHost()
    installWorldPlaybackGuards(host)
    let calls = 0
    const id = requestWorldFrame(() => {
      calls += 1
    })
    cancelWorldFrame(id)
    setWorldPaused(true)
    setWorldPaused(false)
    host.flush(16)
    expect(calls).toBe(0)
  })
})

describe('AudioContext playback intent', () => {
  it('keeps an already suspended context suspended through overlapping blockers', () => {
    const context = createAudioContextHost('suspended').create()
    setWorldPaused(true)
    setWorldAudioMuted(true)
    setWorldPaused(false)
    setWorldAudioMuted(false)
    expect(context.calls).toEqual([])
    expect(context.state).toBe('suspended')
  })

  it('restores system-suspended audio once the last blocker clears', async () => {
    const context = createAudioContextHost().create()
    setWorldPaused(true)
    setWorldAudioMuted(true)
    await context.complete('suspend')
    setWorldPaused(false)
    expect(context.calls).toEqual(['suspend'])
    setWorldPaused(true)
    setWorldAudioMuted(false)
    expect(context.calls).toEqual(['suspend'])
    setWorldPaused(false)
    await context.complete('resume')
    expect(context.calls).toEqual(['suspend', 'resume'])
  })

  it('does not undo a world suspend that is still in flight when the shell pauses', async () => {
    const context = createAudioContextHost().create()
    const suspended = context.suspend()
    setWorldPaused(true)
    setWorldPaused(false)
    await context.complete('suspend')
    await suspended
    expect(context.state).toBe('suspended')
    expect(context.calls).toEqual(['suspend'])
  })

  it('allows an explicit suspend while blocked to cancel system restoration', async () => {
    const context = createAudioContextHost().create()
    setWorldPaused(true)
    const suspended = context.suspend()
    setWorldPaused(false)
    await context.complete('suspend')
    await suspended
    expect(context.state).toBe('suspended')
    expect(context.calls).toEqual(['suspend'])
  })

  it('remembers an explicit resume while blocked, and a subsequent suspend can cancel it', async () => {
    const context = createAudioContextHost('suspended').create()
    setWorldPaused(true)
    await context.resume()
    expect(context.calls).toEqual([])
    await context.suspend()
    setWorldPaused(false)
    expect(context.calls).toEqual([])
    setWorldAudioMuted(true)
    await context.resume()
    setWorldPaused(true)
    setWorldAudioMuted(false)
    expect(context.calls).toEqual([])
    setWorldPaused(false)
    await context.complete('resume')
    expect(context.state).toBe('running')
  })

  it('does not start a context created suspended while the shell is blocked', () => {
    const host = createAudioContextHost('suspended')
    setWorldAudioMuted(true)
    const context = host.create()
    setWorldAudioMuted(false)
    expect(context.calls).toEqual([])
  })

  it('suspends and restores a running context created while the shell is blocked', async () => {
    const host = createAudioContextHost()
    setWorldAudioMuted(true)
    const context = host.create()
    setWorldAudioMuted(false)
    await context.complete('suspend')
    await context.complete('resume')
    expect(context.state).toBe('running')
  })

  it('forwards changed targets while coalescing overlapping blockers', async () => {
    const context = createAudioContextHost().create()
    setWorldPaused(true)
    setWorldPaused(false)
    setWorldPaused(true)
    setWorldAudioMuted(true)
    expect(context.calls).toEqual(['suspend', 'resume', 'suspend'])
    await context.complete('suspend')
    await context.complete('resume')
    await context.complete('suspend')
    setWorldPaused(false)
    expect(context.calls).toEqual(['suspend', 'resume', 'suspend'])
    setWorldAudioMuted(false)
    await context.complete('resume')
    expect(context.state).toBe('running')
  })

  it('corrects a late native resume after a newer suspension has already completed', async () => {
    const context = createAudioContextHost('suspended').create()
    const resumed = context.resume()
    setWorldAudioMuted(true)
    await context.complete('suspend', 1)
    await context.complete('resume')
    await resumed
    expect(context.calls).toEqual(['resume', 'suspend', 'suspend'])
    await context.complete('suspend')
    expect(context.state).toBe('suspended')
  })

  it('forwards a new user-gesture resume when autoplay left the first resume pending', async () => {
    let allowed = false
    class AutoplayAudioContext {
      state: AudioContextState = 'suspended'
      resumeCalls = 0
      pending: Array<() => void> = []

      resume() {
        this.resumeCalls += 1
        const result = new Promise<void>((resolve) => { this.pending.push(resolve) })
        if (allowed) {
          this.state = 'running'
          for (const resolve of this.pending.splice(0)) resolve()
        }
        return result
      }
      suspend() { this.state = 'suspended'; return Promise.resolve() }
      close() { this.state = 'closed'; return Promise.resolve() }
    }
    const host = { ...createFrameHost(), AudioContext: AutoplayAudioContext as unknown as typeof AudioContext }
    installWorldPlaybackGuards(host)
    const context = new host.AudioContext() as unknown as AutoplayAudioContext
    const first = context.resume()
    expect(context.state).toBe('suspended')
    allowed = true
    const unlocked = context.resume()
    expect(context.resumeCalls).toBe(2)
    await Promise.all([first, unlocked])
    expect(context.state).toBe('running')
  })

  it('does not restore a closed context after an outstanding system suspension', async () => {
    const context = createAudioContextHost().create()
    setWorldPaused(true)
    const closed = context.close()
    setWorldPaused(false)
    await context.complete('suspend')
    await context.complete('close')
    await closed
    setWorldAudioMuted(true)
    setWorldAudioMuted(false)
    expect(context.calls).toEqual(['suspend', 'close'])
    expect(context.state).toBe('closed')
  })

  it('absorbs a rejected system suspension without retrying or resuming running audio', async () => {
    const context = createAudioContextHost().create()
    setWorldPaused(true)
    await context.fail('suspend')
    setWorldPaused(false)
    expect(context.calls).toEqual(['suspend'])
    expect(context.state).toBe('running')
  })

  it('propagates a rejected user resume without converting later unmute into a retry', async () => {
    const context = createAudioContextHost('suspended').create()
    const resumed = expect(context.resume()).rejects.toThrow('resume failed')
    await context.fail('resume')
    await resumed
    setWorldAudioMuted(true)
    setWorldAudioMuted(false)
    expect(context.calls).toEqual(['resume'])
    expect(context.state).toBe('suspended')
  })
})

describe('the door in front of the loudspeaker', () => {
  class Param {
    value = 1
    ramps: [number, number][] = []
    cancelScheduledValues() { return this }
    setValueAtTime(to: number) { this.value = to; return this }
    linearRampToValueAtTime(to: number, at: number) { this.ramps.push([to, at]); this.value = to; return this }
  }
  class Node {
    gain = new Param()
    cut = false
    constructor(readonly context: unknown) {}
    connect(to: unknown) { return to }
    disconnect() { this.cut = true }
  }
  class Source extends Node { stopped = false; stop() { this.stopped = true } }
  class Context {
    state: AudioContextState = 'running'
    currentTime = 2
    destination = new Node(this)
    createGain() { return new Node(this) }
    createBufferSource() { return new Source(this) }
    async suspend() { this.state = 'suspended' }
    async resume() { this.state = 'running' }
    async close() { this.state = 'closed' }
  }
  const make = () => {
    vi.stubGlobal('AudioNode', Node)
    vi.stubGlobal('AudioParam', Param)
    vi.stubGlobal('AudioScheduledSourceNode', Source)
    const host = { ...createFrameHost(), AudioContext: Context as unknown as typeof AudioContext }
    installWorldPlaybackGuards(host)
    const context = new host.AudioContext() as unknown as Context
    return { context, door: context.destination, voice: context.createBufferSource(), level: context.createGain() }
  }
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('is shut before anything that is taken apart on the way out can be heard', async () => {
    const { context, door, voice, level } = make()
    leaveWorldAudio()
    voice.stop()
    level.gain.setValueAtTime(0)
    level.disconnect()
    void context.close()
    expect(door.gain.ramps.at(-1)).toEqual([0, 2.12])
    expect([voice.stopped, level.cut, level.gain.value, context.state]).toEqual([false, false, 1, 'running'])
    await vi.advanceTimersByTimeAsync(200)
    expect([voice.stopped, level.cut, level.gain.value, context.state]).toEqual([true, true, 0, 'closed'])
  })

  it('turns the sound down for a pause and up again afterwards, also when that comes at once', async () => {
    const { context, door } = make()
    setWorldPaused(true)
    expect(context.state).toBe('running')
    await vi.advanceTimersByTimeAsync(200)
    expect(context.state).toBe('suspended')
    setWorldPaused(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(context.state).toBe('running')
    expect(door.gain.ramps.at(-1)![0]).toBe(1)
    setWorldPaused(true)
    setWorldPaused(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(context.state).toBe('running')
    expect(door.gain.ramps.at(-1)![0]).toBe(1)
  })

  it('opens again for a clock that is kept', async () => {
    const { context, door } = make()
    leaveWorldAudio()
    await vi.advanceTimersByTimeAsync(200)
    expect(context.state).toBe('running')
    expect(door.gain.ramps.map(([to]) => to)).toEqual([0, 1])
  })
})

describe('media playback ownership', () => {
  it('restores only media that the shell paused after every blocker clears', async () => {
    const host = createMediaHost()
    const playing = host.create()
    const idle = host.create()
    await playing.play()
    setWorldPaused(true)
    setWorldAudioMuted(true)
    setWorldPaused(false)
    expect(playing.playCalls).toBe(1)
    setWorldAudioMuted(false)
    expect(playing.playCalls).toBe(2)
    expect(playing.paused).toBe(false)
    expect(idle.playCalls).toBe(0)
  })

  it('does not restart media explicitly paused or disposed during a shell pause', async () => {
    const audio = createMediaHost().create()
    await audio.play()
    setWorldPaused(true)
    audio.pause()
    setWorldPaused(false)
    expect(audio.playCalls).toBe(1)
    expect(audio.paused).toBe(true)
  })

  it('defers a play request made while blocked and allows a later pause to cancel it', async () => {
    const host = createMediaHost()
    setWorldAudioMuted(true)
    const audio = host.create()
    await audio.play()
    expect(audio.playCalls).toBe(0)
    audio.pause()
    setWorldAudioMuted(false)
    expect(audio.playCalls).toBe(0)
    setWorldPaused(true)
    await audio.play()
    setWorldPaused(false)
    expect(audio.playCalls).toBe(1)
    expect(audio.paused).toBe(false)
  })
})

describe('world audio controls', () => {
  it('mutes an instrument without stopping its animation clock and still freezes it on pause', async () => {
    const { create } = createAudioContextHost()
    const clock = create(), changes: boolean[] = []
    bindWorldMuteGate(clock as unknown as AudioContext, muted => changes.push(muted))
    setWorldAudioMuted(true)
    expect(clock.calls).toEqual([])
    const release = holdWorldAudio()
    await clock.complete('suspend')
    setWorldAudioMuted(false)
    setWorldAudioMuted(true)
    expect(clock.calls).toEqual(['suspend'])
    release()
    await clock.complete('resume')
    expect(changes).toEqual([false, true, false, true])
  })

  it('applies a stored mute before the first pluck, even with a pending suspend', async () => {
    const { create } = createAudioContextHost()
    setWorldAudioMuted(true)
    const clock = create(), changes: boolean[] = []
    bindWorldMuteGate(clock as unknown as AudioContext, muted => changes.push(muted))
    expect(changes).toEqual([true])
    await clock.complete('suspend')
    await clock.complete('resume')
    expect(clock.state).toBe('running')
    setWorldAudioMuted(false)
    expect(changes).toEqual([true, false])
  })

  it('keeps explicit transport pauses, mute and back/forward cache independent', async () => {
    const page = new EventTarget()
    const { create } = createAudioContextHost()
    const context = create()
    let muted = true
    let refresh = () => {}
    const dispose = bindWorldAudio(page, {
      isMuted: () => muted,
      subscribe(fn) { refresh = fn; return () => { refresh = () => {} } },
    })
    await context.complete('suspend')
    const release = holdWorldAudio()
    page.dispatchEvent(new Event('pagehide'))
    page.dispatchEvent(new Event('pagehide'))
    expect(isWorldPaused()).toBe(false)
    muted = false
    refresh()
    release()
    release()
    await context.resume()
    expect(context.calls).toEqual(['suspend'])
    page.dispatchEvent(new Event('pageshow'))
    await context.complete('resume')
    dispose()
    page.dispatchEvent(new Event('pagehide'))
    expect(context.calls).toEqual(['suspend', 'resume'])
  })

  it('does not replay a track yielded while its control is paused', async () => {
    const track = createMediaHost().create()
    await track.play()
    const release = holdWorldAudio()
    expect(track.paused).toBe(true)
    track.pause()
    release()
    expect(track.playCalls).toBe(1)
  })
})
