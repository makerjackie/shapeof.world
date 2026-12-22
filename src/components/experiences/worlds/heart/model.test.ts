import { describe, expect, it } from 'vitest'
import {
  advanceCardiacClock,
  buildShareState,
  computeCycleTiming,
  DEFAULT_HEART_STATE,
  evaluateCardiacFrame,
  parseHeartShareState,
  sampleEcgMv,
} from './model'

describe('heart physiological model', () => {
  it('shortens diastole faster than systole as heart rate rises', () => {
    const rest = computeCycleTiming(60, 'sinus')
    const exercise = computeCycleTiming(160, 'sinus')
    expect(exercise.rrSec).toBeLessThan(rest.rrSec)
    expect(exercise.systoleFraction).toBeGreaterThan(rest.systoleFraction)
    expect(rest.s1Phase).toBeLessThan(rest.slValveOpen)
    expect(rest.slValveOpen).toBeLessThan(rest.s2Phase)
    expect(rest.s2Phase).toBeLessThan(rest.avValveOpen)
  })

  it('closes all four valves during isovolumetric phases and keeps conduction ordered', () => {
    const timing = computeCycleTiming(72, 'sinus')
    const isoCon = evaluateCardiacFrame((timing.avValveClose + timing.slValveOpen) * 0.5, 0, 72, 'sinus', 'none')
    expect(isoCon.mitralOpen).toBe(0)
    expect(isoCon.tricuspidOpen).toBe(0)
    expect(isoCon.aorticOpen).toBe(0)
    expect(isoCon.pulmonaryOpen).toBe(0)

    const isoRel = evaluateCardiacFrame((timing.slValveClose + timing.avValveOpen) * 0.5, 0, 72, 'sinus', 'none')
    expect(isoRel.mitralOpen).toBe(0)
    expect(isoRel.aorticOpen).toBe(0)

    const eject = evaluateCardiacFrame((timing.slValveOpen + timing.slValveClose) * 0.5, 0, 72, 'sinus', 'none')
    expect(eject.aorticOpen).toBeGreaterThan(0.5)
    expect(eject.pulmonaryOpen).toBeGreaterThan(0.5)
    expect(eject.mitralOpen).toBe(0)
    expect(eject.lvPressureMmHg).toBeGreaterThan(eject.rvPressureMmHg * 2.5)

    const saPeak = timing.pStart + 0.018
    const avPeak = timing.pEnd + 0.025
    const hisPeak = timing.qrsStart + 0.004
    const pkPeak = timing.qrsStart + 0.056
    expect(saPeak).toBeLessThan(avPeak)
    expect(avPeak).toBeLessThan(hisPeak)
    expect(hisPeak).toBeLessThan(pkPeak)
  })

  it('models AFib, VTach, and 2:1 AV block accurately', () => {
    const sinus = evaluateCardiacFrame(0.08, 0, 72, 'sinus', 'none')
    const afib = evaluateCardiacFrame(0.08, 0, 72, 'afib', 'none')
    expect(afib.atrialFibrillation).toBeGreaterThan(0.5)
    expect(afib.strokeVolumeMl).toBeLessThan(sinus.strokeVolumeMl)

    const vtach = evaluateCardiacFrame(0.3, 0, 72, 'vtach', 'none')
    expect(vtach.effectiveBpm).toBeGreaterThanOrEqual(155)
    expect(vtach.strokeVolumeMl).toBeLessThan(sinus.strokeVolumeMl)

    const conducted = evaluateCardiacFrame(0.35, 0, 72, 'avblock', 'none')
    const blocked = evaluateCardiacFrame(0.35, 1, 72, 'avblock', 'none')
    expect(conducted.conduction.blockedAtAv).toBe(false)
    expect(blocked.conduction.blockedAtAv).toBe(true)
    expect(blocked.ventricularContraction).toBe(0)
    expect(blocked.conduction.purkinje).toBe(0)
  })

  it('reflects LAD coronary occlusion via anterior ischemia, lower contractility, and ST elevation', () => {
    const timing = computeCycleTiming(72, 'sinus')
    const stPhase = timing.qrsEnd + 0.05
    const normalMv = sampleEcgMv(stPhase, 0, 'sinus', 'none', timing)
    const ladMv = sampleEcgMv(stPhase, 0, 'sinus', 'lad', timing)
    expect(ladMv).toBeGreaterThan(normalMv + 0.15)

    const normalFrame = evaluateCardiacFrame(0.4, 0, 72, 'sinus', 'none')
    const ladFrame = evaluateCardiacFrame(0.4, 0, 72, 'sinus', 'lad')
    expect(ladFrame.ischemia.anteriorLv).toBe(1)
    expect(ladFrame.strokeVolumeMl).toBeLessThan(normalFrame.strokeVolumeMl)
  })

  it('triggers S1 and S2 boundary crossings accurately', () => {
    const timing = computeCycleTiming(60, 'sinus')
    const res1 = advanceCardiacClock({ phase: timing.s1Phase - 0.01, beatIndex: 0 }, 0.03, 60, 'sinus')
    expect(res1.crossedS1).toBe(true)
    const res2 = advanceCardiacClock({ phase: timing.s2Phase - 0.01, beatIndex: 0 }, 0.03, 60, 'sinus')
    expect(res2.crossedS2).toBe(true)
  })

  it('round-trips shareable state safely and clamps hostile input', () => {
    const custom = {
      ...DEFAULT_HEART_STATE,
      heartRate: 138,
      rhythm: 'avblock' as const,
      occlusion: 'lad' as const,
      view: 'circulation' as const,
    }
    const packed = buildShareState(custom)
    const asStrings = Object.fromEntries(
      Object.entries(packed).map(([k, v]) => [k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v)]),
    )
    const restored = parseHeartShareState(asStrings)
    expect(restored.heartRate).toBe(138)
    expect(restored.rhythm).toBe('avblock')
    expect(restored.occlusion).toBe('lad')
    expect(restored.view).toBe('circulation')

    const hostile = parseHeartShareState({
      hr: '9999',
      rh: 'invalid',
      oc: '__proto__',
      vw: 'hacked',
      cd: '-99',
    })
    expect(hostile.heartRate).toBe(180)
    expect(hostile.rhythm).toBe('sinus')
    expect(hostile.occlusion).toBe('none')
    expect(hostile.view).toBe('cutaway')
    expect(hostile.cut.depth).toBe(-1.2)
  })
})
