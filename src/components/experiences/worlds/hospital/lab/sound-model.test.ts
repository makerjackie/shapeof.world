import { afterEach, describe, expect, it, vi } from 'vitest'
import { setWorldAudioMuted } from '~/lib/world-playback'
import { HospitalSound, type HospitalCue } from '../sound'
import { LAB } from './path'
import { beatNumber, pulseRate, vitalTrace } from '../monitor'

/** Exercise the decoded cuts, ECG tone and contact logic without a speaker or a browser. */
function fixture() {
  const document = { hidden: false }
  const close = vi.fn(async () => {}), suspend = vi.fn(async () => {}), resume = vi.fn(async () => {})
  const start = vi.fn(), stop = vi.fn()
  const buffers: Float32Array[] = []
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() })
  const node = () => ({ connect: (other: unknown) => other, disconnect: vi.fn() })
  class Context {
    sampleRate = 44100
    state = 'running'
    currentTime = 3
    close = close
    suspend = suspend
    resume = resume
    decodeAudioData = async () => ({ duration: 31 })
    createChannelSplitter = () => node()
    createGain = () => ({ ...node(), gain: param() })
    createBufferSource = () => ({ ...node(), start, stop, playbackRate: param() })
    createBiquadFilter = () => ({ ...node(), frequency: param(), Q: param() })
    createOscillator = () => ({ ...node(), start, frequency: param() })
    createDelay = () => ({ ...node(), delayTime: param() })
    createStereoPanner = () => ({ ...node(), pan: param() })
    createBuffer(channels: number, length: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      if (channels === 1) buffers.push(data[0])
      return { getChannelData: (i: number) => data[i], duration: length / this.sampleRate }
    }
  }
  vi.stubGlobal('document', document)
  vi.stubGlobal('window', { AudioContext: Context })
  vi.stubGlobal('AudioContext', Context)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })))
  vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true } })
  const ready = () => new Promise<void>(resolve => setTimeout(resolve, 0))
  return { ready, audio: new HospitalSound(), start, stop, close, suspend, resume, document, buffers }
}

afterEach(() => {
  setWorldAudioMuted(false)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Hospital Foley', () => {
  it('cuts pending sounds on pause and prevents a jump across a contact from replaying it', async () => {
    const { audio, stop, ready } = fixture()
    audio.unlock()
    await ready()
    audio.cue('door')
    audio.update(0, { zone: 'lab', progress: LAB.read - .001 })
    audio.interrupt()
    audio.interrupt()
    expect(stop).toHaveBeenCalledTimes(2)
    const cue = vi.spyOn(audio, 'cue')
    audio.update(.05, { zone: 'lab', progress: LAB.read })
    expect(cue).not.toHaveBeenCalled()
    audio.close()
  })

  it('waits for sound activation, gates hidden or muted playback, and releases once', async () => {
    const f = fixture()
    f.audio.cue('lift')
    f.document.hidden = true
    f.audio.unlock()
    expect(f.start).not.toHaveBeenCalled()
    f.document.hidden = false
    f.audio.unlock()
    await f.ready()
    f.audio.cue('click')
    f.audio.cue('click')
    expect(f.buffers).toHaveLength(1)
    f.document.hidden = true
    f.audio.visibility()
    expect(f.stop).toHaveBeenCalledOnce()
    expect(f.start).toHaveBeenCalledOnce()
    f.document.hidden = false
    f.audio.visibility()
    expect(f.start).toHaveBeenCalledOnce()
    setWorldAudioMuted(true)
    f.audio.cue('report')
    expect(f.start).toHaveBeenCalledOnce()
    expect(f.buffers).toHaveLength(1)
    f.audio.close()
    f.audio.close()
    expect(f.close).toHaveBeenCalledOnce()
  })

  it('ends in-flight effects before closing or reopening the mix', async () => {
    const f = fixture()
    f.audio.unlock()
    await f.ready()
    f.audio.cue('report')
    f.audio.close()
    f.audio.close()
    expect(f.stop).toHaveBeenCalledOnce()
    expect(f.close).toHaveBeenCalledOnce()
    f.audio.unlock()
    await f.ready()
    f.audio.cue('click')
    f.audio.close()
    expect(f.stop).toHaveBeenCalledTimes(2)
    expect(f.close).toHaveBeenCalledTimes(2)
  })

  it('sounds contacts on continuous forward travel, without replaying a seek or scene jump', () => {
    const { audio } = fixture()
    audio.unlock()
    const cue = vi.spyOn(audio, 'cue')
    const update = (t: number, progress: number) => audio.update(t, { zone: 'lab', progress })
    update(0, LAB.read - 0.005)
    update(0.1, LAB.read)
    update(0.15, LAB.read + 0.005)
    update(0.2, LAB.read - 0.005)
    update(0.25, 1)
    expect(cue).toHaveBeenCalledOnce()
    expect(cue.mock.calls[0][0]).toBe('barcode')
    audio.update(0.3, { zone: 'volume', progress: 0.15 })
    expect(cue).toHaveBeenCalledOnce()
    audio.update(0.33, { zone: 'volume', progress: 0.22 })
    expect(cue.mock.calls[1][0]).toBe('slice')
    audio.close()
  })

  it('keeps each audible tick and the ECG crest on a shared clock', () => {
    const { audio } = fixture()
    audio.unlock()
    const cue = vi.spyOn(audio, 'cue')
    for (let f = 0; f <= 600; f++) {
      const t = f / 60
      audio.update(t, { zone: 'ward', monitor: true })
      if (f && beatNumber(t) !== beatNumber(t - 1 / 60)) {
        expect(Math.max(vitalTrace(0, t), vitalTrace(0, t - 1 / 60))).toBeGreaterThan(.34)
      }
    }
    expect(cue).toHaveBeenCalledTimes(pulseRate / 6)
    expect(cue.mock.calls.every(([key]) => key === 'pulse')).toBe(true)
    audio.update(12, { zone: 'ward' })
    audio.update(12.4, { zone: 'ward', monitor: true, moving: false })
    // The whole ward must not pulse when the monitor is out of focus.
    for (let i = 1; i <= 50; i++) audio.update(12.4 + i / 10, { zone: 'ward' })
    expect(cue).toHaveBeenCalledTimes(pulseRate / 6)
    audio.close()
  })

  it('shares the voice limit across clips and an exact 793 Hz ECG marker', async () => {
    const { audio, buffers, start, ready } = fixture()
    const cues: HospitalCue[] = ['lift', 'report', 'arrival', 'door', 'click', 'barcode', 'slice', 'switch', 'pulse']
    audio.unlock()
    await ready()
    for (const cue of cues) audio.cue(cue)
    expect(start).toHaveBeenCalledTimes(cues.length)
    expect(buffers).toHaveLength(1)
    const pulse = buffers[0]
    const peak = pulse.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    expect(peak).toBeGreaterThan(.22)
    expect(peak).toBeLessThan(.3)
    const cycles = pulse.reduce((n, v, i) => n + Number(v > 0 && pulse[i-1] <= 0), 0)
    expect(Math.abs(cycles - .091 * 793)).toBeLessThan(1)
    audio.close()
  })
})
