import { describe, expect, it } from 'vitest'
import { advance, amplitude, arborAngle, CROWN_TURNS, dailyRate, DEFAULT_SETTINGS, escapeAdvance, ESCAPE_PINION_PHASE, frequency, handSeconds, indicationSeconds, initialState, runFree, setHands, settle, TRAIN_MESHES, wheelAngle, wheel, WHEELS, wind } from './model'

describe('original 4 Hz hand-wound movement', () => {
  it('satisfies every signed gear ratio and pitch-center distance', () => {
    for (const mesh of TRAIN_MESHES) {
      const a = WHEELS.find(w => w.id === mesh.driver)!
      const b = WHEELS.find(w => w.id === mesh.driven)!
      expect(b.ratio / a.ratio).toBeCloseTo(-mesh.driving / mesh.pinion, 10)
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(mesh.module * (mesh.driving + mesh.pinion) / 2, 10)
    }
  })
  it('counts 28,800 half-swings per hour, 16 escape turns per minute, one fourth-wheel turn per minute', () => {
    const from = initialState(), state = advance(from, 60, DEFAULT_SETTINGS)
    expect(state.beats).toBe(480)
    expect(state.indicated).toBe(60)
    const fourth = WHEELS.find(w => w.id === 'fourth')!
    const escape = WHEELS.find(w => w.id === 'escape')!
    // Seen from the bridges: seconds run counter-clockwise, the escape wheel clockwise.
    expect((wheelAngle(fourth, state) - wheelAngle(fourth, from)) / (Math.PI * 2)).toBeCloseTo(1)
    expect((wheelAngle(escape, state) - wheelAngle(escape, from)) / (Math.PI * 2)).toBeCloseTo(-16)
    expect(advance(initialState(), 3600, DEFAULT_SETTINGS).beats).toBe(28800)
  })
  it('holds the train while a pallet locks and releases exactly one half-tooth per beat', () => {
    const state = initialState()
    // Beat 17 is over at .3 and beat 18 has not begun at .9.
    expect(escapeAdvance({ ...state, beats: 17, phase: .3 })).toBeCloseTo(18, 2)
    expect(escapeAdvance({ ...state, beats: 17, phase: .9 })).toBeCloseTo(escapeAdvance({ ...state, beats: 17, phase: .3 }), 10)
    expect(escapeAdvance({ ...state, beats: 18, phase: .3 })).toBeCloseTo(19, 2)
    expect(escapeAdvance({ ...state, beats: 19, phase: .3 }) - escapeAdvance({ ...state, beats: 17, phase: .3 })).toBeCloseTo(2, 5)
  })
  it('sets every tooth opposite a gap at each mesh', () => {
    TRAIN_MESHES.forEach(mesh => {
      const a = WHEELS.find(w => w.id === mesh.driver)!, b = WHEELS.find(w => w.id === mesh.driven)!
      const toward = Math.atan2(b.y - a.y, b.x - a.x), own = b.id === 'escape' ? ESCAPE_PINION_PHASE : 0
      const tooth = (toward - a.phase) * mesh.driving / (Math.PI * 2), leaf = (toward + Math.PI - b.phase - own) * mesh.pinion / (Math.PI * 2)
      const sum = tooth + leaf - .5
      expect(Math.abs(sum - Math.round(sum))).toBeLessThan(1e-6)
    })
  })
  it('drives hands and center wheel from the same release interpolation', () => {
    const center = WHEELS.find(w => w.id === 'center')!
    const state = { ...initialState(), beats: 331, phase: .09 }
    expect(wheelAngle(center, state) - center.phase).toBeCloseTo(indicationSeconds(state) / 3600 * Math.PI * 2, 12)
  })
  it('slows down as the effective spring length or balance inertia increases', () => {
    expect(frequency(DEFAULT_SETTINGS)).toBe(4)
    expect(frequency({ ...DEFAULT_SETTINGS, length: 4 })).toBe(2)
    expect(frequency({ ...DEFAULT_SETTINGS, inertia: 4 })).toBe(2)
    expect(dailyRate(DEFAULT_SETTINGS)).toBe(0)
    expect(dailyRate({ ...DEFAULT_SETTINGS, length: 1.01 })).toBeLessThan(0)
  })
  it('conserves the reference energy store and stops at empty, even for a very large time jump', () => {
    const full = { ...initialState(), reserve: 1 }
    const empty = advance(full, 50 * 3600, DEFAULT_SETTINGS)
    expect(empty.reserve).toBe(0)
    expect(empty.elapsed).toBe(40 * 3600)
    expect(advance(empty, 1, DEFAULT_SETTINGS)).toBe(empty)
    expect(amplitude(empty, DEFAULT_SETTINGS)).toBe(0)
    expect(wind(empty, CROWN_TURNS).reserve).toBe(1)
  })
  it('keeps the arbor still while the watch runs and turns it a quarter turn for each turn of the crown', () => {
    const from = initialState(), later = advance(from, 3600, DEFAULT_SETTINGS)
    expect(arborAngle(later)).toBeCloseTo(arborAngle(from), 9)
    expect(arborAngle(wind(from, 1)) - arborAngle(from)).toBeCloseTo(-Math.PI / 2, 9)
  })
  it('spends the spring at the same rate when the train runs free, and stops between two teeth', () => {
    const from = initialState(), empty = settle(runFree(from, 0)), barrel = wheel('barrel')
    expect(empty.reserve).toBe(0)
    expect((wheelAngle(barrel, empty) - wheelAngle(barrel, from)) / (Math.PI * 2)).toBeCloseTo(-.76 * 5, 3)
    // Compared with the balance at the same place, since an empty spring leaves it at rest in the middle.
    const teeth = (wheelAngle(wheel('escape'), { ...empty, reserve: from.reserve }) - wheelAngle(wheel('escape'), from)) / (Math.PI * 2) * 15
    expect(Math.abs(teeth - Math.round(teeth))).toBeLessThan(1e-6)
  })
  it('sets the hands without moving the train', () => {
    const from = initialState(), set = setHands(from, 5 * 3600)
    expect(handSeconds(set)).toBeCloseTo(5 * 3600, 6)
    for (const w of WHEELS) expect(wheelAngle(w, set)).toBe(wheelAngle(w, from))
  })
  it('uses load for reserve and amplitude without inventing an intrinsic rate change', () => {
    const settings = { ...DEFAULT_SETTINGS, friction: 2 }
    const state = advance({ ...initialState(), reserve: 1 }, 3600, settings)
    expect(state.reserve).toBeCloseTo(.95)
    expect(state.indicated).toBe(3600)
    expect(amplitude(state, settings)).toBeLessThan(amplitude(state, DEFAULT_SETTINGS))
  })
  it('keeps results independent of animation-frame subdivision', () => {
    let stepped = initialState()
    for (let i = 0; i < 1000; i++) stepped = advance(stepped, .01, DEFAULT_SETTINGS)
    const direct = advance(initialState(), 10, DEFAULT_SETTINGS)
    expect(stepped.elapsed).toBeCloseTo(direct.elapsed, 8)
    expect(stepped.beats + stepped.phase).toBeCloseTo(direct.beats + direct.phase, 8)
  })
})
