import { describe, expect, it } from 'vitest'
import { DEFAULT_EYE_STATE, decodeEyeStateFromParams, encodeEyeStateToParams } from './state'

describe('eye-myopia URL state round-trip', () => {
  it('encodes and restores full prescription and view mode state', () => {
    const sample = {
      ...DEFAULT_EYE_STATE,
      mode: 'vision' as const,
      axialLengthMm: 26.25,
      objectDistanceM: 0.45,
      accommodationD: 1.5,
      autoFocus: true,
      ageYears: 52,
      pupilMm: 5.5,
      cylinderD: -1.75,
      axisDeg: 165,
      correction: 'glasses' as const,
      showChromatic: true,
      visionScene: 'classroom' as const,
      splitVision: false,
      colorVision: 'deuteranopia' as const,
      blindSpotEye: 'OS' as const,
    }
    const qs = encodeEyeStateToParams(sample).toString()
    const restored = decodeEyeStateFromParams(qs)
    expect(restored.mode).toBe('vision')
    expect(restored.axialLengthMm).toBeCloseTo(26.25, 2)
    expect(restored.objectDistanceM).toBeCloseTo(0.45, 2)
    expect(restored.autoFocus).toBe(true)
    expect(restored.ageYears).toBe(52)
    expect(restored.cylinderD).toBeCloseTo(-1.75, 2)
    expect(restored.axisDeg).toBe(165)
    expect(restored.correction).toBe('glasses')
    expect(restored.showChromatic).toBe(true)
    expect(restored.visionScene).toBe('classroom')
    expect(restored.splitVision).toBe(false)
    expect(restored.colorVision).toBe('deuteranopia')
    expect(restored.blindSpotEye).toBe('OS')
  })

  it('safely clamps out-of-range and unknown query parameters', () => {
    const restored = decodeEyeStateFromParams('?mode=hacked&L=999&rx=magic&cyl=-99&eye=ZZ')
    expect(restored.mode).toBe(DEFAULT_EYE_STATE.mode)
    expect(restored.axialLengthMm).toBe(29.0)
    expect(restored.correction).toBe(DEFAULT_EYE_STATE.correction)
    expect(restored.cylinderD).toBe(-5.0)
    expect(restored.blindSpotEye).toBe('OD')
  })
})
