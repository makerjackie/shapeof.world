import { describe, expect, it } from 'vitest'
import { press } from '~/components/experiences/world-kit/steps'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { elapsedOnDial, freshTrial, inspect, INSPECT, lockedTrial, lockFocus, playback, publishTrial, readTrial, retryTrial, trialShown, trialStep } from './challenge'
import { advance, crossing, DEFAULT_SETTINGS as ref, smallSeconds, wheel, wheelAngle, wind } from './model'
import { jammed, referenceTooth, release, stepLock } from './repair'
import { publish, restore } from './share'
import { demonstrates, tourAt } from './tour'

const steps = tourAt('stalled').slice(-3).map(id => ({ id, chapter: 'repair', show: demonstrates(id) ? () => {} : undefined }))

describe('the stopped watch', () => {
  it('never treats winding, choosing an arbor or a first touch on the stop as a repair', () => {
    const stopped = jammed()
    const trial = freshTrial()
    const entry = retryTrial(trial)
    for (const part of [...INSPECT, 'stop'] as const) {
      for (const closed of [trial, { ...entry.trial, open: .79 }]) {
        expect(inspect(closed, stopped, part).trial).toBe(closed)
      }
      const choice = inspect(entry.trial, stopped, part)
      expect(choice.trial.outcome).toBeNull()
      expect(choice.state).toBe(stopped)
      for (const wheel of INSPECT) {
        const next = inspect(choice.trial, choice.state, wheel)
        expect(next.state).toBe(stopped)
        expect(trialShown(next.trial)).toBe(false)
      }
    }
    const full = wind(stopped, 200)
    expect(full.reserve).toBe(1)
    expect(advance(full, 3600, ref)).toBe(full)
    expect(elapsedOnDial(full)).toBe(0)
  })

  it('changes one condition at the same charge and repeats the exact comparison', () => {
    const { state, trial } = retryTrial({ ...freshTrial(), charge: .94 }, true)
    const still = inspect(trial, state, 'third')
    const free = inspect(trial, state, 'stop')
    expect(free.trial.outcome).toBe('hand')
    expect(free.state).toEqual({ ...still.state, jammed: false })
    expect(inspect(free.trial, free.state, 'stop').state).toBe(free.state)
    expect(press(steps, trialStep(still.trial), trialShown(still.trial))).toBe('show')
    expect(press(steps, trialStep(free.trial), trialShown(free.trial))).toBe(steps.findIndex(step => step.id === 'contact'))
    for (const outcome of ['hand', 'demo', 'shared'] as const) {
      expect(retryTrial({ ...free.trial, outcome }, true)).toMatchObject({ trial, state })
    }
    const a = advance(still.state, 1, ref), b = advance(free.state, 1, ref)
    expect(b.beats - a.beats).toBe(8)
    expect(smallSeconds(b) - smallSeconds(a)).toBeCloseTo(1, 8)
    expect(wheelAngle(wheel('escape'), b) - wheelAngle(wheel('escape'), a)).toBeCloseTo(-96 * Math.PI / 180, 8)
  })

  it('only routes explicit repair links to the stopped watch', () => {
    expect(readTrial(decodeShareState('mode:repair'))?.trial).toEqual(freshTrial())
    for (const packed of ['', 'on:no', 'mode:whole', 'mode:apart', 'mode:how,step:lock', 'view:contact,free:1',
      'mode:bad,view:train,free:1', 'mode:repair%20,view:contact', 'mode:REPAIR,beat:8']) {
      expect(readTrial(decodeShareState(packed)), packed).toBeNull()
    }
    const dial = readTrial(decodeShareState('mode:repair,view:unknown,free:1,shown:1,beat:8'))
    expect(dial?.trial).toEqual(freshTrial())
    expect(dial?.state).toEqual(jammed())
    const stopped = readTrial(decodeShareState('mode:repair,view:train,wheel:unknown,free:maybe'))
    expect(stopped?.trial).toMatchObject({ view: 'train', selected: null, outcome: null })
    expect(stopped?.state).toEqual(jammed())
  })

  it('restores a stopped scene without trusting elapsed time or success flags from another view', () => {
    const a = readTrial({ mode: 'repair', view: 'train', wheel: 'fourth', beat: '7.27', charge: '0', open: '.52', turn: 'NaN', shown: '1' })!
    expect(a.trial).toMatchObject({ view: 'train', open: .52, selected: null, outcome: null })
    expect(a.state).toEqual(jammed())
    expect(a.bearing).toBeNull()
    const b = readTrial({ mode: 'repair', view: 'contact', beat: '1e900', tooth: '9000', turn: '-19', range: '-19', charge: '2' })!
    expect(b.trial).toMatchObject({ charge: 1, tooth: 14, outcome: 'shared', playing: false })
    expect(b.bearing).toMatchObject({ turn: -Math.PI, range: .02 })
    expect(crossing(b.state, ref).stage).toBe('lock')
  })

  it('keeps the same tooth across paused changes of view, but chooses anew after normal running', () => {
    for (const beat of [8, 9]) {
      const { trial, state } = readTrial({ mode: 'repair', view: 'contact', beat: String(beat), lock: '1' })!
      for (const by of [1, 2] as const) {
        const next = stepLock(state, by)
        expect(referenceTooth(next)).not.toBe(trial.tooth)
        const face = playback({ ...trial, view: 'face' }, false)
        const proof = playback({ ...face, view: 'proof' }, false)
        const back = lockedTrial(proof, next)
        expect(back).toMatchObject({ tooth: trial.tooth, locked: true, outcome: 'shared', playing: false })
        expect(playback(back, true).tooth).toBe(trial.tooth)
        const running = playback(proof, true)
        expect(running.tooth).toBeUndefined()
        const later = stepLock(advance(next, 1, ref), 0)
        expect(lockedTrial(playback(running, false), later).tooth).toBe(referenceTooth(later))
        expect(retryTrial(back, true).trial.tooth).toBeUndefined()
      }
    }
  })
  it('recovers both contact sides and the same physical tooth even after link rounding', () => {
    const bearing = { turn: -.91, tilt: .45, range: 1.2 }
    const trial = readTrial({ mode: 'repair', view: 'contact', shown: '1' })!.trial
    const tooth = referenceTooth(release(jammed()))
    for (let beat = 0; beat < 32; beat++) {
      const lock = stepLock(advance(release(jammed()), beat / 8, ref), 0)
      const packed = encodeShareState(publishTrial({ ...trial, tooth }, lock, bearing))
      expect(packed.length).toBeLessThan(150)
      const found = readTrial(decodeShareState(packed))!
      expect(found.bearing).toEqual(bearing)
      expect(found.trial).toMatchObject({ tooth, stepped: true, locked: true, outcome: 'shared' })
      expect(crossing(found.state, ref)).toMatchObject({ beat, stage: 'lock' })
      expect(found.state.phase).toBeCloseTo(lock.phase, 9)
      expect(press(steps, trialStep(found.trial), trialShown(found.trial))).toBe('leave')
      const tour = restore({ mode: 'how', step: 'kick' })
      const shared = publish({ ...tour, state: lock, running: false, focus: lockFocus(lock), hold: null })
      const back = restore(decodeShareState(encodeShareState(shared)))
      expect(back.step).toBe('kick')
      expect(back.running).toBe(false)
      expect(back.focus).toEqual(lockFocus(lock))
      expect(crossing(back.state, ref)).toMatchObject({ beat, stage: 'lock' })
    }
  })
})
