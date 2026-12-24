import { describe, expect, it } from 'vitest'
import { firstSplit, ringDrop, secondSplit, towerDrop } from './ascent'
import { handover } from './lander'
import { clockAt, LANDED, recordings, rideSeconds, startOf } from './mission'
import { contactLine, cuesBetween, events, hardware, launchEnd, partsMix, pilotMix, rideMix, type Cue, type Mix } from './soundscape'
import { calls } from './words'

const at = (second: number, slow = false) => rideMix(second / rideSeconds, slow, false)
function heard(from: Mix | null, to: Mix) {
  const cues: Cue[] = []
  cuesBetween(from, to, cue => cues.push(cue))
  return cues.map(([id]) => id)
}

describe('Apollo sound, driven by mission time', () => {
  it.each([1, 0.25])('keeps a bed through every chapter and crosses each cue once at %sx', rate => {
    const slow = rate !== 1, cues: string[] = []
    let previous = at(0, slow), silent = 0, offSpeedSpeech = 0
    // Alternate short and long frames, including the renderer’s longest step.
    for (let t = 0, i = 0; t < rideSeconds; i++) {
      t = Math.min(rideSeconds, t + rate * (i % 2 ? 0.1 : 0.017))
      const m = at(t, slow)
      if (t < rideSeconds && !(m.cabin + m.engine + m.ascent > 0)) silent++
      if (slow && m.voice) offSpeedSpeech++
      cues.push(...heard(previous, m))
      previous = m
    }
    expect(silent).toBe(0)
    expect(offSpeedSpeech).toBe(0)
    expect(cues).toEqual(events.map(([, [id]]) => id))
  })

  it('carries the roll report across the camera cut and starts the landing tape on its cue', () => {
    const cut = startOf('climb') * rideSeconds
    expect(at(cut + 0.5).voice?.id).toBe('launch')
    expect(at(cut + 0.5).voice!.at - at(cut - 0.5).voice!.at).toBeCloseTo(1)
    expect(calls.climb?.[0].en).toEqual(calls.pad?.at(-1)?.en)
    expect(at(launchEnd + 0.01).voice).toBeUndefined()
    const t = startOf('land') * rideSeconds + recordings.land.from
    expect(at(t - 0.1).voice).toBeUndefined()
    expect(at(t).voice?.id).toBe('landing')
    expect(at(t).voice?.at).toBeCloseTo(0, 2)
    expect(at(t + 24).voice?.at).toBeCloseTo(24, 2)
  })

  it('places separations on the model clock, including the skipped stretches of flight', () => {
    for (const [get, id] of [[firstSplit, 'bolt'], [ringDrop, 'bolt'], [towerDrop, 'jet'], [secondSplit, 'bolt'], [LANDED, 'contact']] as const) {
      const cue = events.find(([s, [key]]) => key === id && Math.abs(clockAt(s / rideSeconds) - get) < 0.01)
      expect(cue).toBeDefined()
    }
    expect(at(42.5).engine).toBe(0)
    expect(at(45).engine).toBeGreaterThan(0)
    expect(at(75.2).engine).toBe(0)
    expect(at(90).engine).toBeGreaterThan(0)
    expect(at(115).engine).toBe(0)
    expect(at(137).engine).toBeGreaterThan(0)
    expect(at(200).engine).toBe(0)
    expect(at(29).ascent).toBeGreaterThan(0)
    expect(at(41).ascent).toBe(0)
    expect(events.filter(([t, [key]]) => t >= 134 && t < 143 && ['radio', 'close'].includes(key))).toEqual([])
  })

  it('never replays stale cues on a jump, rewind, pause or mode change', () => {
    expect(heard(at(20), at(154))).toEqual([])
    expect(heard(at(107), at(106.69))).toEqual([])
    expect(heard(null, at(106.75))).toEqual([])
    expect(heard(at(106.69), at(106.74))).toEqual(['latch'])
    expect(heard(at(106.74), at(106.74))).toEqual([])
    expect(heard(partsMix(0.066, 6), at(3.07))).toEqual([])
    expect(heard(partsMix(0.066, 6), partsMix(0.067, 6))).toEqual(['latch'])
  })

  it('follows hand throttle and steering, with different outcomes for a crash and a soft landing', () => {
    const f = handover()
    const idle = pilotMix(f, true, -1, false, 0)!
    const burn = pilotMix({ ...f, thrust: 0.52, time: 0.05 }, true, -1, true, 1)!
    expect(burn.engine).toBeGreaterThan(idle.engine)
    expect(burn.rpm).toBeGreaterThan(idle.rpm)
    expect(heard(idle, burn)).toEqual(['valve', 'puff'])
    expect(pilotMix({ ...f, fuel: 0 }, true, -1, true, 0)?.engine).toBe(0)
    const end = (state: 'crashed' | 'down', reply = 0) => pilotMix({ ...f, state, time: 0.1 }, true, reply, false, 0)!
    expect(heard(burn, end('crashed'))).toEqual(['contact', 'bolt'])
    expect(end('crashed', 1).voice).toBeUndefined()
    expect(heard(burn, end('down'))).toEqual(['contact'])
    expect(heard(end('down'), end('down', 0.05))).toEqual([])
    expect(end('down', 0.5).voice?.at).toBeCloseTo(contactLine - recordings.land.from)
    expect(end('down', 10)).toBeNull()
  })

  it('keeps the ten short samples within their own ranges', () => {
    let cursor = 0
    for (const [from, length] of Object.values(hardware)) {
      expect(from).toBeCloseTo(cursor)
      expect(length).toBeGreaterThan(0)
      cursor = from + length
    }
    expect(cursor).toBeCloseTo(7.58)
  })
})
