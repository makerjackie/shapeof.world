import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { crossing, DEFAULT_SETTINGS, handSeconds, pull, smallSeconds } from './model'
import { atTime, publish, restore, stageOf, stepOf } from './share'
import { progress, seek } from './slowmo'

function roundTrip(state: ReturnType<typeof restore>) {
  const packed = encodeShareState(publish(state))
  expect(packed.length).toBeGreaterThan(0)
  return restore(decodeShareState(packed))
}

describe('sharing a movement', () => {
  it('keeps reduced-motion deep links still without discarding a saved phase', () => {
    const frame = restore({ mode: 'how', step: 'lock' }, true)
    expect(frame).toMatchObject({ running: false, spin: false, hold: null, focus: { landing: true } })
    expect(crossing(frame.state, DEFAULT_SETTINGS).stage).toBe('lock')
    const exact = restore({ mode: 'how', step: 'lock', beat: '8.2', playing: '1' }, true)
    expect(exact.running).toBe(false)
    expect(exact.state.beats).toBe(8)
    expect(exact.state.phase).toBeCloseTo(.2, 9)
    expect(restore({ mode: 'apart', open: '.32', act: 'open', progress: '.36' }, true))
      .toMatchObject({ open: .32, act: null, running: false, spin: false })
  })
  it('keeps the reverse side, the user’s orbit and the stopped turntable', () => {
    const held = restore({ mode: 'whole', on: 'no', back: '1', turn: '-.55', tilt: '.19', range: '1.25' })
    expect(stageOf(held)).toBe('held')
    expect(roundTrip(held)).toMatchObject({ back: true, shown: true, spin: false, bearing: { turn: -.55, tilt: .19, range: 1.25 } })
  })
  it('restores the selected part separately from an explanatory card', () => {
    const part = roundTrip(restore({ mode: 'apart', open: '.68', part: 'hairspring' }))
    expect([part.open, part.piece, stepOf(part)]).toEqual([.68, 'hairspring', 'part'])
    const card = roundTrip(restore({ mode: 'how', step: 'gate', part: 'stone' }))
    expect([card.piece, stepOf(card), stageOf(card)]).toEqual(['stone', 'gate', 'escape'])
  })
  it('preserves the regulator and the winding demonstration halfway through', () => {
    const rate = roundTrip(restore({ mode: 'how', step: 'balance', rate: '-.74' }))
    expect(rate).toMatchObject({ rate: -.74, shown: true, running: true })
    const winding = roundTrip(restore({ mode: 'how', step: 'spring', beat: '17.7', reserve: '.55', act: 'wind', from: '.1', to: '1', progress: '.5', duration: '5' }))
    expect(winding.shown).toBe(true)
    expect(atTime(winding.act!)).toBeCloseTo(winding.state.reserve)
  })
  it('keeps both the dial setting and the independent position of the small seconds', () => {
    const time = restore({ mode: 'how', step: 'hands', shown: '1' })
    time.state = pull(time.state, -4119.25)
    const result = roundTrip(time)
    expect(handSeconds(result.state)).toBeCloseTo(handSeconds(time.state), 3)
    expect(smallSeconds(result.state)).toBeCloseTo(smallSeconds(time.state), 3)
    expect(result.shown).toBe(true)
  })
  it('distinguishes a step link from a paused contact or a scrubbed second beat', () => {
    const cue = restore({ mode: 'how', step: 'kick' })
    expect(cue.running).toBe(true)
    const held = roundTrip({ ...cue, running: false, hold: .9 })
    expect(held).toMatchObject({ running: false, hold: .9, focus: cue.focus })
    const scrubbed = roundTrip({ ...held, focus: null, hold: null, state: seek(cue.state, .86) })
    expect(progress(scrubbed.state)).toBeCloseTo(.86, 3)
    expect(scrubbed.focus).toBeNull()
  })
  it('clamps untrusted input and rejects impossible combinations', () => {
    const state = restore({ mode: 'how', step: 'balance', beat: '1.5', reserve: '3', rate: '500', act: 'open', part: 'fake' })
    expect(state).toMatchObject({ rate: 1, act: null, piece: null, state: { reserve: 1 } })
    expect(restore({ mode: 'apart', part: 'pin', open: 'NaN' })).toMatchObject({ piece: null, open: 1 })
  })
})
