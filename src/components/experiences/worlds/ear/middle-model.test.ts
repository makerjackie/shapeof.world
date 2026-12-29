import { describe, it, expect } from 'vitest'
import {
  AREA_RATIO,
  DRUM_AREA,
  DRUM_RX,
  DRUM_RY,
  FOOT_RX,
  FOOT_RY,
  FOOT_AREA,
  REFLECTED,
  chain,
  JOINT,
  NECK,
  HANDLE,
  PLATE,
} from './middle-model'

describe('middle ear', () => {
  it('shows both areas at the same scale, without asserting a fixed pressure gain', () => {
    expect(Math.PI * DRUM_RX * DRUM_RY).toBeCloseTo(DRUM_AREA)
    expect(Math.PI * FOOT_RX * FOOT_RY).toBeCloseTo(FOOT_AREA)
    expect(Math.round(AREA_RATIO)).toBe(17)
  })
  it('reflects nearly all normally incident acoustic energy at a bare air / water surface', () => {
    expect(REFLECTED).toBeGreaterThan(0.998)
    expect(REFLECTED).toBeLessThan(1)
  })
  it('keeps the lenticular joint in contact throughout the stroke', () => {
    for (let i = -100; i <= 100; i++) {
      const q = chain(i / 100)
      expect(q.end.distanceTo(JOINT.clone().applyQuaternion(q.tilt).add(q.shift))).toBeLessThan(1e-6)
      expect(q.foot.distanceTo(PLATE.clone().applyQuaternion(q.tilt).add(q.shift))).toBeLessThan(1e-6)
      expect(q.handle.distanceTo(NECK)).toBeCloseTo(HANDLE.distanceTo(NECK), 9)
      expect(q.foot.x).toBe(PLATE.x)
      if (i !== 0) {
        const ratio = (HANDLE.z - q.handle.z) / (PLATE.z - q.foot.z)
        expect(ratio).toBeGreaterThan(1)
        expect(ratio).toBeLessThan(2)
        expect(Math.sign(PLATE.z - q.foot.z)).toBe(Math.sign(i))
      }
    }
  })
})
