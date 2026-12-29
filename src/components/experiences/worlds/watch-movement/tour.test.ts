import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { readTrial, trialStep } from './challenge'
import { CROWN_TURNS, DEFAULT_SETTINGS, frequency, RESERVE_HOURS, wheel } from './model'
import { publish, restore, stageOf, stepOf } from './share'
import { demonstrates, DIAL, tourAt } from './tour'

describe('from the wrist to a single tick', () => {
  it('takes no more than sixteen screens including the three demonstrations', () => {
    const main = tourAt('worn')
    expect(main).toEqual(['worn', 'held', 'apart', 'spring', 'train', 'gate', 'push', 'kick', 'lock', 'balance', 'stalled', 'trace', 'contact'])
    expect(main.filter(demonstrates)).toEqual(['spring', 'train', 'trace'])
    expect(main.length + main.filter(demonstrates).length).toBeLessThanOrEqual(16)
    for (const id of main) expect(tourAt(id)).toEqual(main)
  })

  it('keeps the entire dial sequence between the balance and the stopped watch for each old link', () => {
    expect(DIAL).toEqual(['seconds', 'minutes', 'hours', 'hands'])
    for (const step of DIAL) {
      const initial = restore({ mode: 'how', step, beat: '83.375', pulled: '440', turn: '.6', range: '.93', shown: '1' })
      const again = restore(decodeShareState(encodeShareState(publish(initial))))
      expect(again).toMatchObject({ mode: 'how', step, shown: true, state: { beats: 83, phase: .375, pulled: 440 }, bearing: { turn: .6, range: .93 } })
      expect(stageOf(again)).toBe(step)
      const stops = tourAt(stepOf(again))
      expect(stops.slice(stops.indexOf('balance'), stops.indexOf('stalled') + 1)).toEqual(['balance', ...DIAL, 'stalled'])
      expect(stops.filter(id => !DIAL.some(s => s === id))).toEqual(tourAt('stalled'))
    }
  })

  it('preserves an unfinished dial demonstration without imposing it on a reduced-motion visit', () => {
    const link = { mode: 'how', step: 'minutes', act: 'run', to: '3600', progress: '.625', duration: '9', beat: '40.75' }
    const via = decodeShareState(encodeShareState(publish(restore(link))))
    expect(restore(via)).toMatchObject({ step: 'minutes', act: { kind: 'run', t: .625, to: 3600, seconds: 9 } })
    expect(restore(via, true)).toMatchObject({ step: 'minutes', act: null, state: { beats: 40, phase: .75 } })
    expect(restore({ mode: 'how', step: 'invalid', act: 'run' })).toMatchObject({ step: 'spring', act: null })
  })

  it('can inspect a single piece, then rejoin at the mainspring without entering the dial chapter', () => {
    const old = restore({ mode: 'apart', part: 'motion', open: '.83' })
    const stops = tourAt(stepOf(old))
    expect(stops.slice(2, 5)).toEqual(['apart', 'part', 'spring'])
    expect(stops.filter(s => s !== 'part')).toEqual(tourAt('spring'))
    const repair = readTrial({ mode: 'repair', view: 'contact', beat: '39', tooth: '8', shown: '1' })!
    expect(repair.trial).toMatchObject({ outcome: 'shared', tooth: 8, stepped: true })
    expect(tourAt(trialStep(repair.trial)).at(-1)).toBe('contact')
  })

  it('derives the displayed times from this movement, including its half-tooth releases', () => {
    const hz = frequency(DEFAULT_SETTINGS)
    expect(1 / hz).toBe(.25)
    expect(hz * 2).toBe(8)
    expect(wheel('escape').teeth / hz).toBe(3.75)
    expect(3600 / Math.abs(wheel('escape').ratio)).toBe(3.75)
    expect(1 / Math.abs(wheel('barrel').ratio)).toBe(8)
    expect([CROWN_TURNS, RESERVE_HOURS]).toEqual([20, 40])
  })
})
